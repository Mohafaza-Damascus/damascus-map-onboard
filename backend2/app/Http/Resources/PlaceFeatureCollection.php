<?php

namespace App\Http\Resources;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\ResourceCollection;

/**
 * FeatureCollection بصيغة GeoJSON للأماكن.
 */
class PlaceFeatureCollection extends ResourceCollection
{
    public static $wrap = null;

    public $collects = PlaceFeatureResource::class;

    public function toArray(Request $request): array
    {
        return [
            'type' => 'FeatureCollection',
            'count' => $this->collection->count(),
            'features' => $this->collection,
        ];
    }

    /** مثل @never_cache بـ Django: ما بيتخزّن بالمتصفح ولا بالـ proxy */
    public function withResponse(Request $request, JsonResponse $response): void
    {
        $response->header('Cache-Control', 'max-age=0, no-cache, no-store, must-revalidate, private');
    }
}