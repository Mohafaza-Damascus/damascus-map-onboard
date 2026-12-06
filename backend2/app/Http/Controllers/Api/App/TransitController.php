<?php

namespace App\Http\Controllers\Api\App;

use App\Http\Controllers\Controller;
use App\Http\Resources\TransitLineResource;
use App\Http\Resources\TransitRouteGeometryResource;
use App\Services\App\TransitService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Collection;

class TransitController extends Controller
{
    public function __construct(
        private readonly TransitService $transitService
    ) {}

    /**
     * عرض خطوط النقل العام.
     */
    public function lines(): JsonResponse
    {
        $result = $this->transitService->lines();

        $lines = collect($result['results'])
            ->map(fn (array $line) => (new TransitLineResource($line))->resolve());

        return response()->json([
            'count' => $result['count'],
            'results' => $lines,
        ]);
    }

    /**
     * عرض جميع مسارات النقل العام بصيغة GeoJSON.
     */
    public function allRoutesGeoJson(): JsonResponse
    {
        $result = $this->transitService->allRoutesGeoJson();

        $features = collect($result['features'])
            ->map(fn (array $feature) => (new TransitRouteGeometryResource($feature))->resolve());

        return response()->json([
            'type' => $result['type'],
            'count' => $result['count'],
            'features' => $features,
        ]);
    }

    /**
     * عرض مسار محدد بصيغة GeoJSON.
     */
    public function routeGeoJson(int $routeId): JsonResponse
    {
        $feature = $this->transitService->routeGeoJson($routeId);

        return response()->json(
            (new TransitRouteGeometryResource($feature))->resolve()
        );
    }
}
