<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransitLineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this['id'],
            'name' => $this['name'],
            'name_en' => $this['name_en'],
            'code' => $this['code'],

            'color' => $this['color'],
            'group_id' => $this['group_id'],
            'group_title' => $this['group_title'],

            'corridor' => $this['corridor'],
            'corridor_slug' => $this['corridor_slug'],

            'direction' => $this['direction'],
            'direction_name' => $this['direction_name'],

            'start_terminal' => $this['start_terminal'],
            'destination_terminal' => $this['destination_terminal'],

            'stops' => $this['stops'],
            'stops_count' => $this['stops_count'],

            'cost' => $this['cost'],
            'length_km' => $this['length_km'],
            'trip_time_mins' => $this['trip_time_mins'],

            'geometry' => $this['geometry'],
            'routes' => $this['routes'],
        ];
    }
}
