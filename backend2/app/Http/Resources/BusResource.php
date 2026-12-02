<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'name_en' => '',
            'code' => (string) $this->id,
            'color' => $this->color,

            'old_price' => $this->old_price,
            'new_price' => $this->new_price,
            'price' => $this->new_price,

            'is_active' => $this->is_active,

            'routes' => BusRouteResource::collection(
                $this->whenLoaded('routes')
            ),
        ];
    }
}
