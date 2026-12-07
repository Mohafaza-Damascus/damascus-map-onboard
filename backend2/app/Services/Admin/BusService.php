<?php

namespace App\Services\Admin;

use App\Models\Bus;
use App\Models\BusRoute;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use App\Services\Admin\BRouterService;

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
        $direction = $this->normalizeDirection($data['direction']);

        // حساب المسار قبل بدء المعاملة.
        $calculatedRoute = $this->bRouterService
            ->calculateCarRoute($data['waypoints']);

        // دعم المفتاح القديم price والجديد new_price.
        $price = $data['new_price'] ?? $data['price'];

        return DB::transaction(function () use (
            $data,
            $price,
            $direction,
            $calculatedRoute
        ) {
            // إعادة التحقق داخل المعاملة لتجنب تكرار الاسم بالتزامن.
            if (Bus::where('name', trim($data['name']))->exists()) {
                throw new HttpException(
                    409,
                    'اسم الباص مستخدم مسبقاً.'
                );
            }

            $bus = Bus::create([
                'name' => trim($data['name']),
                'color' => $data['color'] ?? '#3a6962',
                'old_price' => null,
                'new_price' => $price,
                'is_active' => true,
            ]);

            $route = BusRoute::create([
                'bus_id' => $bus->id,
                'version' => 1,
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
        $direction = $this->normalizeDirection($data['direction']);

        // حساب المسار قبل بدء المعاملة.
        $calculatedRoute = $this->bRouterService
            ->calculateCarRoute($data['waypoints']);

        return DB::transaction(function () use (
            $busId,
            $data,
            $calculatedRoute,
            $direction
        ) {
            // قفل الباص لمنع العمليات المتزامنة المتعارضة.
            $bus = Bus::whereKey($busId)
                ->lockForUpdate()
                ->first();

            if (! $bus || ! $bus->is_active) {
                throw new HttpException(
                    404,
                    'الباص غير موجود أو غير نشط.'
                );
            }

            // منع وجود مسارين نشطين للاتجاه نفسه.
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

            // تحديد الإصدار التالي للاتجاه.
            $latestVersion = BusRoute::where('bus_id', $bus->id)
                ->where('direction', $direction)
                ->max('version');

            $nextVersion = ($latestVersion ?? 0) + 1;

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
     *
     * إرسال waypoints ينشئ إصداراً جديداً.
     * تعديل start_point أو end_point وحدهما لا ينشئ إصداراً جديداً.
     */
    public function updateRoute(int $routeId, array $data): BusRoute
    {
        $currentRoute = BusRoute::whereKey($routeId)
            ->where('is_active', true)
            ->first();

        if (! $currentRoute) {
            throw new HttpException(
                404,
                'المسار غير موجود أو غير نشط.'
            );
        }

        // التأكد من عدم تغيير الاتجاه.
        if (array_key_exists('direction', $data)) {
            $requestedDirection = $this->normalizeDirection(
                $data['direction']
            );

            if ($requestedDirection !== $currentRoute->direction) {
                throw ValidationException::withMessages([
                    'direction' => [
                        'لا يمكن تغيير اتجاه المسار بعد إنشائه.',
                    ],
                ]);
            }
        }

        // إعادة حساب المسار فقط عند إرسال waypoints.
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
            // قفل الباص أولاً.
            $bus = Bus::whereKey($currentRoute->bus_id)
                ->lockForUpdate()
                ->first();

            if (! $bus) {
                throw new HttpException(404, 'الباص غير موجود.');
            }

            // قفل المسار والتأكد من أنه ما زال نشطاً.
            $route = BusRoute::whereKey($currentRoute->id)
                ->where('bus_id', $bus->id)
                ->where('is_active', true)
                ->lockForUpdate()
                ->first();

            if (! $route) {
                throw new HttpException(
                    404,
                    'المسار لم يعد نشطاً.'
                );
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

            // تعديل اللون.
            if (array_key_exists('color', $data)) {
                $bus->color = $data['color'];
            }

            // تحديث السعر عند إرسال price أو new_price.
            if (
                array_key_exists('price', $data)
                || array_key_exists('new_price', $data)
            ) {
                $newPrice = $data['new_price'] ?? $data['price'];

                $bus->old_price = $bus->new_price;
                $bus->new_price = $newPrice;
            }

            $bus->save();

            // الاحتفاظ بالقيم الحالية إذا لم تُرسل قيم جديدة.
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

                // إنشاء الإصدار الجديد.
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
                // تعديل نقاط البداية والنهاية دون إصدار جديد.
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

            $route->is_active = false;
            $route->save();

            // التحقق من وجود مسارات نشطة أخرى.
            $hasActiveRoutes = BusRoute::where('bus_id', $bus->id)
                ->where('is_active', true)
                ->exists();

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

            $bus->is_active = false;
            $bus->save();

            return [
                'bus_id' => $bus->id,
                'is_active' => false,
            ];
        });
    }

/**
 * عرض المسارات النشطة للباصات النشطة.
 * GET /api/admin/routes
 */
public function routesList()
{
    return BusRoute::query()
        ->with('bus')
        ->where('bus_routes.is_active', true)
        ->whereHas('bus', function ($query) {
            $query->where('is_active', true);
        })
        ->join('buses', 'buses.id', '=', 'bus_routes.bus_id')
        ->select('bus_routes.*')
        ->orderBy('buses.name')
        ->orderBy('bus_routes.direction')
        ->get();
}



/**
 * قائمة الإدارة:
 * - المسارات النشطة للباصات النشطة.
 * - الباصات غير النشطة، مرة واحدة لكل باص.
 * - اختيار آخر إصدار معروف للباص غير النشط.
 *
 * GET /api/admin/routes/
 */
public function adminRoutesList(): array
{
    // المسارات النشطة للباصات النشطة.
    $activeRoutes = BusRoute::query()
        ->with('bus')
        ->where('bus_routes.is_active', true)
        ->whereHas('bus', function ($query) {
            $query->where('is_active', true);
        })
        ->join('buses', 'buses.id', '=', 'bus_routes.bus_id')
        ->select('bus_routes.*')
        ->orderBy('buses.name')
        ->orderBy('bus_routes.direction')
        ->get();

    $result = [];

    // تحويل المسارات النشطة إلى شكل الاستجابة القديمة.
    foreach ($activeRoutes as $route) {
        $result[] = $this->adminRouteToArray($route);
    }

    // جلب الباصات غير النشطة.
    $inactiveBuses = Bus::query()
        ->where('is_active', false)
        ->orderBy('name')
        ->with([
            'routes' => function ($query) {
                $query->orderByDesc('version')
                    ->orderByDesc('id');
            },
        ])
        ->get();

    foreach ($inactiveBuses as $bus) {
        // آخر إصدار معروف لهذا الباص.
        $lastRoute = $bus->routes->first();

        if ($lastRoute) {
            $result[] = $this->adminRouteToArray(
                $lastRoute,
                false
            );

            continue;
        }

        // باص غير نشط لا يملك أي مسار.
        $result[] = [
            'id' => null,
            'bus_id' => $bus->id,
            'route_name' => $bus->name,
            'name' => $bus->name,
            'color' => $bus->color,
            'old_price' => $bus->old_price !== null
                ? (float) $bus->old_price
                : null,
            'new_price' => $bus->new_price !== null
                ? (float) $bus->new_price
                : null,
            'fare' => $bus->new_price !== null
                ? (float) $bus->new_price
                : null,
            'direction' => null,
            'version' => null,
            'start_point' => null,
            'end_point' => null,
            'distance_m' => null,
            'trip_time_s' => null,
            'is_active' => false,
        ];
    }

    return $result;
}

/**
 * تحويل المسار إلى شكل استجابة قائمة الإدارة.
 */
private function adminRouteToArray(
    BusRoute $route,
    bool $isActive = true
): array {
    $bus = $route->bus;

    return [
        'id' => $route->id,
        'bus_id' => $route->bus_id,
        'route_name' => $bus->name,
        'name' => $bus->name,
        'color' => $bus->color,
        'old_price' => $bus->old_price !== null
            ? (float) $bus->old_price
            : null,
        'new_price' => $bus->new_price !== null
            ? (float) $bus->new_price
            : null,
        'fare' => $bus->new_price !== null
            ? (float) $bus->new_price
            : null,
        'direction' => $route->direction === 'outbound'
            ? 'ذهاب'
            : 'إياب',
        'version' => $route->version,
        'start_point' => $route->start_point,
        'end_point' => $route->end_point,
        'distance_m' => $route->distance,
        'trip_time_s' => $route->trip_time * 60,
        'is_active' => $isActive,
    ];
}

/**
 * جلب جميع الباصات، النشطة وغير النشطة.
 * كل باص يظهر مرة واحدة فقط.
 */
public function busesList()
{
    return Bus::query()
        ->orderBy('name')
        ->orderBy('id')
        ->get();
}

/**
 * جلب جميع إصدارات مسارات باص معين حسب الاتجاه.
 * يشمل الإصدارات النشطة وغير النشطة.
 */
public function busRouteVersions(
    int $busId,
    string $direction
) {
    $bus = Bus::findOrFail($busId);

    $normalizedDirection = $this->normalizeDirection($direction);

    return BusRoute::query()
        ->with('bus')
        ->where('bus_id', $bus->id)
        ->where('direction', $normalizedDirection)
        ->orderBy('version')
        ->orderBy('id')
        ->get();
}


/**
 * تفعيل أو تعطيل إصدار معين من المسار.
 *
 * عند التفعيل:
 * - تعطيل جميع إصدارات الاتجاه نفسه.
 * - تفعيل الإصدار المحدد فقط.
 * - إعادة تفعيل الباص إذا كان غير نشط.
 *
 * عند التعطيل:
 * - تعطيل الإصدار المحدد.
 * - تعطيل الباص إذا لم يعد لديه أي مسار نشط.
 */
public function updateRouteStatus(
    int $routeId,
    bool $isActive
): array {
    $currentRoute = BusRoute::find($routeId);

    if (! $currentRoute) {
        throw new HttpException(404, 'الإصدار غير موجود.');
    }

    return DB::transaction(function () use (
        $currentRoute,
        $isActive
    ) {
        // قفل الباص أولاً لمنع العمليات المتزامنة.
        $bus = Bus::whereKey($currentRoute->bus_id)
            ->lockForUpdate()
            ->first();

        if (! $bus) {
            throw new HttpException(404, 'الباص غير موجود.');
        }

        // جلب الإصدار وقَفله.
        $route = BusRoute::whereKey($currentRoute->id)
            ->where('bus_id', $bus->id)
            ->lockForUpdate()
            ->first();

        if (! $route) {
            throw new HttpException(404, 'الإصدار غير موجود.');
        }

        if ($isActive) {
            // تعطيل جميع إصدارات الاتجاه نفسه أولاً.
            BusRoute::where('bus_id', $bus->id)
                ->where('direction', $route->direction)
                ->where('id', '!=', $route->id)
                ->where('is_active', true)
                ->update([
                    'is_active' => false,
                    'updated_at' => now(),
                ]);

            // تفعيل الإصدار المحدد.
            $route->is_active = true;
            $route->save();

            // لا يمكن أن يكون المسار نشطاً والباص غير نشط.
            if (! $bus->is_active) {
                $bus->is_active = true;
                $bus->save();
            }
        } else {
            // تعطيل الإصدار المحدد.
            $route->is_active = false;
            $route->save();

            // إذا لم يبقَ أي مسار نشط للباص، نعطل الباص.
            $hasActiveRoutes = BusRoute::where('bus_id', $bus->id)
                ->where('is_active', true)
                ->exists();

            if (! $hasActiveRoutes && $bus->is_active) {
                $bus->is_active = false;
                $bus->save();
            }
        }

        return [
            'message' => $isActive
                ? 'تم تفعيل الإصدار بنجاح.'
                : 'تم تعطيل الإصدار بنجاح.',

            'bus_id' => $bus->id,
            'bus_is_active' => $bus->fresh()->is_active,

            'route_id' => $route->id,
            'direction' => $route->direction === 'outbound'
                ? 'ذهاب'
                : 'إياب',
            'version' => $route->version,
            'is_active' => $route->fresh()->is_active,
        ];
    });
}

    /**
     * معاينة مسار باستخدام BRouter دون حفظه في قاعدة البيانات.
     */
    public function previewRoute(array $data): array
    {
        $calculatedRoute = $this->bRouterService
            ->calculateCarRoute($data['waypoints']);

        $durationSeconds = (float) $calculatedRoute['duration_s'];

        return [
            'geometry' => $calculatedRoute['geometry'],
            'distance_m' => $calculatedRoute['distance_m'],
            'trip_time_s' => $durationSeconds,
            'duration_seconds' => $durationSeconds,
            'duration_minutes' => (int) round(
                $durationSeconds / 60
            ),
        ];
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
