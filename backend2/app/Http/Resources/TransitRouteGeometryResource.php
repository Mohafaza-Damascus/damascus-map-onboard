<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransitRouteGeometryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'type' => $this['type'],
            'id' => $this['id'],
            'properties' => $this['properties'],
            'geometry' => $this['geometry'],
        ];
    }
}
