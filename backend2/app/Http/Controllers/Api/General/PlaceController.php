<?php

namespace App\Http\Controllers\Api\General;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\General\Place\PlaceSectorsRequest;
use App\Http\Requests\Api\General\Place\PlaceGeojsonRequest;
use App\Http\Resources\PlaceDetailResource;
use App\Http\Resources\PlaceFeatureCollection;
use App\Services\General\PlaceService;
use Dedoc\Scramble\Attributes\Group;
use Dedoc\Scramble\Attributes\Response;
use Illuminate\Http\JsonResponse;

#[Group('Places', description: 'الأماكن والمنشآت ونقاط الاهتمام')]
class PlaceController extends Controller
{
    public function __construct(private readonly PlaceService $service) {}

    /**
     * نقاط الأماكن للخريطة
     *
     * FeatureCollection بصيغة GeoJSON للأماكن الظاهرة، مرتبة بالاسم. (views.list_places_geojson)
     */
    #[Response(400, 'معامل فلترة غير صالح: {اسم المعامل: الرسالة}', type: 'array<string, string>')]
    public function geojson(PlaceGeojsonRequest $request): PlaceFeatureCollection
    {
        return new PlaceFeatureCollection($this->service->mapPoints($request->query()));
    }

    /**
     * قطاعات تصنيف فرعي
     *
     * القطاعات (عام / خاص / مشترك) الموجودة بالأماكن الظاهرة لتصنيف فرعي. (views.list_place_sectors)
     */
    public function sectors(PlaceSectorsRequest $request): JsonResponse
    {
        return response()->json([
            'results' => $this->service->sectors($request->categorySlug(), $request->subcategorySlug()),
        ]);
    }

    /**
     * بطاقة المنشأة
     *
     * التفاصيل الكاملة لمكان ظاهر. 404 إذا مو موجود أو مخفي. (views.get_place_detail)
     */
    public function show(int $placeId): PlaceDetailResource
    {
        return new PlaceDetailResource($this->service->findVisible($placeId));
    }
}