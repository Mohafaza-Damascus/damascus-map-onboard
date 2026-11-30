<?php

namespace App\Http\Controllers\Api\General;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\General\Place\PlaceGeoJsonRequest;
use App\Http\Requests\Api\General\Place\PlaceSectorsRequest;
use App\Services\General\PlaceService;
use Illuminate\Http\JsonResponse;
use App\Http\Resources\PlaceGeoJsonResource;
use App\Http\Resources\PlaceDetailResource;

class PlaceController extends Controller
{
    public function __construct(
        private readonly PlaceService $service
    ) {}

    /**
     * القطاعات المتاحة ضمن تصنيف فرعي.
     */
    public function sectors(PlaceSectorsRequest $request): JsonResponse
    {
        $filters = $request->validated();

        return response()->json(
            $this->service->listSectors(
                trim($filters['subcategory'] ?? ''),
                trim($filters['category'] ?? '')
            )
        );
    }

    /**
     * الأماكن بصيغة GeoJSON.
     */
  public function geojson(PlaceGeoJsonRequest $request): PlaceGeoJsonResource
{
    return new PlaceGeoJsonResource(
        $this->service->geojson($request->validated())
    );
}
/**
 * تفاصيل مكان محدد.
 */
public function show(int $place): PlaceDetailResource
{
    return new PlaceDetailResource(
        $this->service->detail($place)
    );
}

}
