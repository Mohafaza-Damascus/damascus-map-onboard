<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusRouteResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'bus_id' => $this->bus_id,

            'version' => $this->version,
            'direction' => $this->direction,
            'direction_name' => $this->direction === 'outbound'
                ? 'ذهاب'
                : 'إياب',

            'start_point' => $this->start_point,
            'end_point' => $this->end_point,

            'geometry' => $this->lineString,
            'lineString' => $this->lineString,

            'distance' => $this->distance,
            'distance_m' => $this->distance,

            'trip_time' => $this->trip_time,
            'trip_time_s' => $this->trip_time * 60,

            'is_active' => $this->is_active,

            'cost' => $this->whenLoaded(
                'bus',
                fn () => $this->bus->new_price
            ),
        ];
    }
}
