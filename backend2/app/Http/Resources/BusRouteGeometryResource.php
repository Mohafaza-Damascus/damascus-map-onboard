<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;

class BusRouteGeometryResource extends BusRouteResource
{
    public function toArray(Request $request): array
    {
        return array_merge(
            parent::toArray($request),
            [
                'geometry' => $this->lineString,
            ]
        );
    }
}
