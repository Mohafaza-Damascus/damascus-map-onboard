<?php

namespace App\Services;

use App\Models\Bus;
use App\Models\BusRoute;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class BusService
{
    public function __construct(
        private readonly BRouterService $bRouterService
    ) {
    }

    /**
     * إنشاء باص جديد مع أول مسار له.
     */
    public function createBusWithRoute(array $data): array
    {
        // التحقق من عدم تكرار اسم الباص.
        if (Bus::where('name', trim($data['name']))->exists()) {
            throw ValidationException::withMessages([
                'name' => ['اسم الباص مستخدم مسبقاً.'],
            ]);
        }

        // حساب المسار قبل بدء معاملة قاعدة البيانات.
        $calculatedRoute = $this->bRouterService
            ->calculateCarRoute($data['waypoints']);

        // دعم المفتاح القديم price والجديد new_price.
        $price = $data['new_price'] ?? $data['price'];

        return DB::transaction(function () use (
            $data,
            $price,
            $calculatedRoute
        ) {
            // إنشاء الباص.
            $bus = Bus::create([
                'name' => trim($data['name']),
                'color' => $data['color'] ?? '#3a6962',
                'old_price' => null,
                'new_price' => $price,
                'is_active' => true,
            ]);

            // إنشاء أول إصدار من المسار.
            $route = BusRoute::create([
                'bus_id' => $bus->id,
                'version' => 1,
                'lineString' => $calculatedRoute['geometry'],
                'distance' => $calculatedRoute['distance_m'],
                'trip_time' => max(
                    0,
                    (int) round($calculatedRoute['duration_s'] / 60)
                ),
                'direction' => $this->normalizeDirection(
                    $data['direction']
                ),
                'start_point' => trim($data['start_point']),
                'end_point' => trim($data['end_point']),
                'is_active' => true,
            ]);

            return [
                'bus' => $bus->fresh(),
                'route' => $route->load('bus'),
            ];
        });
    }

/**
 * إضافة اتجاه جديد إلى باص موجود.
 */
public function addDirection(int $busId, array $data): BusRoute
{
    // حساب المسار قبل بدء معاملة قاعدة البيانات.
    $calculatedRoute = $this->bRouterService
        ->calculateCarRoute($data['waypoints']);

    $direction = $this->normalizeDirection($data['direction']);

    return DB::transaction(function () use (
        $busId,
        $data,
        $calculatedRoute,
        $direction
    ) {
        // قفل الباص لمنع إضافة اتجاهين متزامنين بشكل متعارض.
        $bus = Bus::whereKey($busId)
            ->lockForUpdate()
            ->first();

        if (! $bus || ! $bus->is_active) {
            throw new HttpException(404, 'الباص غير موجود أو غير نشط.');
        }

        // لا نسمح بوجود أكثر من مسار نشط للاتجاه نفسه.
        $activeRouteExists = BusRoute::where('bus_id', $bus->id)
            ->where('direction', $direction)
            ->where('is_active', true)
            ->exists();

        if ($activeRouteExists) {
            throw new HttpException(
                409,
                'يوجد مسار نشط مسبقاً لهذا الاتجاه.'
            );
        }

        // تحديد رقم الإصدار التالي لهذا الاتجاه.
        $latestVersion = BusRoute::where('bus_id', $bus->id)
            ->where('direction', $direction)
            ->max('version');

        $nextVersion = ($latestVersion ?? 0) + 1;

        // إنشاء المسار الجديد.
        $route = BusRoute::create([
            'bus_id' => $bus->id,
            'version' => $nextVersion,
            'lineString' => $calculatedRoute['geometry'],
            'distance' => $calculatedRoute['distance_m'],
            'trip_time' => max(
                0,
                (int) round($calculatedRoute['duration_s'] / 60)
            ),
            'direction' => $direction,
            'start_point' => trim($data['start_point']),
            'end_point' => trim($data['end_point']),
            'is_active' => true,
        ]);

        return $route->load('bus');
    });
}


/**
 * تعديل مسار موجود وبيانات الباص المرتبط به.
 */
public function updateRoute(int $routeId, array $data): BusRoute
{
    // جلب المسار النشط مع الباص المرتبط به.
    $currentRoute = BusRoute::with('bus')
        ->whereKey($routeId)
        ->where('is_active', true)
        ->first();

    if (! $currentRoute) {
        throw new HttpException(404, 'المسار غير موجود أو غير نشط.');
    }

    // التأكد من أن الاتجاه لم يتغير.
    if (array_key_exists('direction', $data)) {
        $requestedDirection = $this->normalizeDirection(
            $data['direction']
        );

        if ($requestedDirection !== $currentRoute->direction) {
            throw ValidationException::withMessages([
                'direction' => ['لا يمكن تغيير اتجاه المسار بعد إنشائه.'],
            ]);
        }
    }

    // إذا أُرسلت waypoints فهذا يعني إنشاء إصدار جديد.
    // نحسب المسار قبل بدء معاملة قاعدة البيانات.
    $calculatedRoute = null;

    if (array_key_exists('waypoints', $data)) {
        $calculatedRoute = $this->bRouterService
            ->calculateCarRoute($data['waypoints']);
    }

    return DB::transaction(function () use (
        $currentRoute,
        $data,
        $calculatedRoute
    ) {
        // قفل الباص أولاً لضمان سلامة التعديلات المتزامنة.
        $bus = Bus::whereKey($currentRoute->bus_id)
            ->lockForUpdate()
            ->first();

        if (! $bus) {
            throw new HttpException(404, 'الباص غير موجود.');
        }

        // إعادة جلب المسار وقَفله للتأكد من أنه ما زال نشطاً.
        $route = BusRoute::whereKey($currentRoute->id)
            ->where('bus_id', $bus->id)
            ->where('is_active', true)
            ->lockForUpdate()
            ->first();

        if (! $route) {
            throw new HttpException(404, 'المسار لم يعد نشطاً.');
        }

        // تعديل اسم الباص مع منع التكرار.
        if (array_key_exists('name', $data)) {
            $name = trim($data['name']);

            $duplicateName = Bus::where('name', $name)
                ->where('id', '!=', $bus->id)
                ->exists();

            if ($duplicateName) {
                throw new HttpException(
                    409,
                    'اسم الباص مستخدم مسبقاً.'
                );
            }

            $bus->name = $name;
        }

        // تعديل اللون عند إرساله.
        if (array_key_exists('color', $data)) {
            $bus->color = $data['color'];
        }

        // تحديث السعر فقط إذا أُرسل أحد المفتاحين.
        if (
            array_key_exists('price', $data)
            || array_key_exists('new_price', $data)
        ) {
            $newPrice = $data['new_price'] ?? $data['price'];

            $bus->old_price = $bus->new_price;
            $bus->new_price = $newPrice;
        }

        $bus->save();

        // تحديد نقاط البداية والنهاية الجديدة عند إرسالها.
        $startPoint = array_key_exists('start_point', $data)
            ? trim($data['start_point'])
            : $route->start_point;

        $endPoint = array_key_exists('end_point', $data)
            ? trim($data['end_point'])
            : $route->end_point;

        if ($calculatedRoute !== null) {
            // تعطيل الإصدار السابق.
            $route->is_active = false;
            $route->save();

            // تحديد الإصدار التالي للاتجاه نفسه.
            $latestVersion = BusRoute::where('bus_id', $bus->id)
                ->where('direction', $route->direction)
                ->max('version');

            $nextVersion = ($latestVersion ?? 0) + 1;

            // إنشاء الإصدار الجديد بالهندسة المحسوبة.
            $route = BusRoute::create([
                'bus_id' => $bus->id,
                'version' => $nextVersion,
                'lineString' => $calculatedRoute['geometry'],
                'distance' => $calculatedRoute['distance_m'],
                'trip_time' => max(
                    0,
                    (int) round(
                        $calculatedRoute['duration_s'] / 60
                    )
                ),
                'direction' => $route->direction,
                'start_point' => $startPoint,
                'end_point' => $endPoint,
                'is_active' => true,
            ]);
        } else {
            // تعديل نقاط البداية والنهاية دون إنشاء إصدار جديد.
            $route->start_point = $startPoint;
            $route->end_point = $endPoint;
            $route->save();
        }

        return $route->load('bus');
    });
}

/**
 * تعطيل مسار، وتعطيل الباص إذا لم يبقَ له أي مسار نشط.
 */
public function deactivateRoute(int $routeId): array
{
    // نحتاج bus_id أولاً لتثبيت ترتيب الأقفال.
    $currentRoute = BusRoute::whereKey($routeId)->first();

    if (! $currentRoute) {
        throw new HttpException(404, 'المسار غير موجود.');
    }

    return DB::transaction(function () use ($currentRoute) {
        // قفل الباص أولاً.
        $bus = Bus::whereKey($currentRoute->bus_id)
            ->lockForUpdate()
            ->first();

        if (! $bus) {
            throw new HttpException(404, 'الباص غير موجود.');
        }

        // قفل المسار والتأكد من أنه نشط.
        $route = BusRoute::whereKey($currentRoute->id)
            ->where('is_active', true)
            ->lockForUpdate()
            ->first();

        if (! $route) {
            throw new HttpException(
                404,
                'المسار غير موجود أو غير نشط.'
            );
        }

        // تعطيل المسار فقط.
        $route->is_active = false;
        $route->save();

        // التحقق من وجود مسارات نشطة أخرى للباص.
        $hasActiveRoutes = BusRoute::where('bus_id', $bus->id)
            ->where('is_active', true)
            ->exists();

        // إذا لم يبقَ أي مسار نشط، نعطّل الباص.
        if (! $hasActiveRoutes) {
            $bus->is_active = false;
            $bus->save();
        }

        return [
            'route_id' => $route->id,
            'is_active' => false,
            'bus_id' => $bus->id,
            'bus_is_active' => $bus->fresh()->is_active,
        ];
    });
}

/**
 * تعطيل باص وجميع مساراته النشطة دون حذف أي بيانات.
 */
public function deactivateBus(int $busId): array
{
    return DB::transaction(function () use ($busId) {
        $bus = Bus::whereKey($busId)
            ->where('is_active', true)
            ->lockForUpdate()
            ->first();

        if (! $bus) {
            throw new HttpException(
                404,
                'الباص غير موجود أو غير نشط.'
            );
        }

        // تعطيل جميع المسارات النشطة التابعة للباص.
        BusRoute::where('bus_id', $bus->id)
            ->where('is_active', true)
            ->update([
                'is_active' => false,
                'updated_at' => now(),
            ]);

        // تعطيل الباص.
        $bus->is_active = false;
        $bus->save();

        return [
            'bus_id' => $bus->id,
            'is_active' => false,
        ];
    });
}




    /**
     * تحويل الاتجاه العربي إلى القيمة المخزنة في قاعدة البيانات.
     */
    private function normalizeDirection(string $direction): string
    {
        return match ($direction) {
            'ذهاب', 'outbound' => 'outbound',
            'إياب', 'inbound' => 'inbound',
            default => throw ValidationException::withMessages([
                'direction' => ['الاتجاه يجب أن يكون ذهاب أو إياب.'],
            ]),
        };
    }
}
