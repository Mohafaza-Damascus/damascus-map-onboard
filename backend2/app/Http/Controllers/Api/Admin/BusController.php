<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Admin\Bus\PreviewBusRouteRequest;
use App\Http\Requests\Api\Admin\Bus\StoreBusRequest;
use App\Http\Requests\Api\Admin\BusRoute\StoreBusRouteRequest;
use App\Http\Requests\Api\Admin\BusRoute\UpdateBusRouteRequest;
use App\Http\Resources\BusResource;
use App\Http\Resources\BusRouteResource;
use App\Http\Resources\BusRouteGeometryResource;
use App\Services\Admin\BusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Http\Requests\Api\Admin\BusRoute\BusRouteVersionsRequest;
use App\Http\Requests\Api\Admin\BusRoute\UpdateBusRouteStatusRequest;
class BusController extends Controller
{
    public function __construct(
        private readonly BusService $busService
    ) {}

/**
 * عرض جميع الباصات النشطة وغير النشطة.
 */
public function index()
{
    return BusResource::collection(
        $this->busService->busesList()
    );
}


/**
 * عرض جميع إصدارات مسارات باص معين حسب الاتجاه.
 */
public function busRouteVersions(
    BusRouteVersionsRequest $request,
    int $busId
) {
    $routes = $this->busService->busRouteVersions(
        $busId,
        $request->validated()['direction']
    );

    return BusRouteGeometryResource::collection($routes);
}


/**
 * تغيير حالة إصدار المسار.
 */
public function updateRouteStatus(
    UpdateBusRouteStatusRequest $request,
    int $routeId
): JsonResponse {
    $result = $this->busService->updateRouteStatus(
        $routeId,
        $request->boolean('is_active')
    );

    return response()->json($result);
}

    /**
     * عرض المسارات النشطة مع Geometry للخريطة.
     */
    public function routesMap()
{
    return BusRouteGeometryResource::collection(
        $this->busService->routesList()
    );
}

    /**
     * معاينة مسار باستخدام BRouter دون حفظه.
     */
    public function preview(
        PreviewBusRouteRequest $request
    ): JsonResponse {
        $result = $this->busService->previewRoute(
            $request->validated()
        );

        return response()->json($result);
    }

    /**
     * إنشاء باص جديد مع مساره الأول.
     */
public function store(
    StoreBusRequest $request
): JsonResponse {
    $result = $this->busService->createBusWithRoute(
        $request->validated()
    );

    return response()->json([
        'bus' => new BusResource($result['bus']),
        'route' => new BusRouteGeometryResource($result['route']),
    ], 201);
}


    /**
     * إضافة اتجاه جديد لباص موجود.
     */
    public function addDirection(
        StoreBusRouteRequest $request,
        int $busId
    ): JsonResponse {
        $route = $this->busService->addDirection(
            $busId,
            $request->validated()
        );

        $route->load('bus');

        return response()->json([
            'message' => 'تمت إضافة اتجاه المسار بنجاح.',
            'route' => new BusRouteGeometryResource($route),
        ], 201);
    }

    /**
     * تعديل بيانات المسار أو بيانات الباص المرتبط به.
     */
    public function update(
        UpdateBusRouteRequest $request,
        int $routeId
    ): JsonResponse {
        $route = $this->busService->updateRoute(
            $routeId,
            $request->validated()
        );

        $route->load('bus');

        return response()->json([
            'message' => 'تم تحديث المسار بنجاح.',
            'route' => new BusRouteGeometryResource($route),
        ]);
    }

    /**
     * تعطيل مسار.
     */
    public function destroyRoute(int $routeId): JsonResponse
    {
        $result = $this->busService->deactivateRoute($routeId);

        return response()->json($result);
    }

    /**
     * تعطيل باص وجميع مساراته النشطة.
     */
    public function destroyBus(int $busId): JsonResponse
    {
        $result = $this->busService->deactivateBus($busId);

        return response()->json($result);
    }
}
