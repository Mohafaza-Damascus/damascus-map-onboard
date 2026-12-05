<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusRouteResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $bus = $this->resource->relationLoaded('bus')
    ? $this->resource->bus
    : null;

        return [
            'id' => $this->id,
            'bus_id' => $this->bus_id,

            'route_name' => $bus->name ?? null,
            'name' => $bus->name ?? null,
            'color' => $bus->color ?? null,

            'old_price' => $bus->old_price ?? null,
            'new_price' => $bus->new_price ?? null,
            'fare' => $bus->new_price ?? null,

            'direction' => $this->direction === 'outbound'
                ? 'ذهاب'
                : 'إياب',

            'version' => $this->version,
            'start_point' => $this->start_point,
            'end_point' => $this->end_point,

            'distance_m' => $this->distance,
            'trip_time_s' => $this->trip_time * 60,

            'is_active' => $this->is_active,
        ];
    }
}
