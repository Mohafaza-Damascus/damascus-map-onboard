<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PlaceAdminResource extends JsonResource
{
    public static $wrap = null;

    public function toArray(Request $request): array
    {
        $place = $this->resource;

        $subcategory = $place->subCategory;
        $category = $subcategory?->category;

        return [
            'id' => $place->id,

            'title_ar' => $place->title_ar,
            'title_en' => $place->title_en,
            'description' => $place->description,

            'sector' => $place->sector,

            'latitude' => $place->latitude,
            'longitude' => $place->longitude,
            'location_text' => $place->location_text,

            'opening_hours' => $place->opening_hours,

            'is_visible' => $place->is_visible,
            'is_verified' => $place->is_verified,

            'sub_category_id' => $place->sub_category_id,
            'admin_area_id' => $place->admin_area_id,

            'category_id' => $category?->id,
            'category_name' => $category?->name_ar ?? '',
            'sub_category_name' => $subcategory?->name_ar ?? '',
            'admin_area_name' => $place->adminArea?->name_ar ?? '',

            'communication_info' => $place->communicationInfo
                ->map(fn ($item) => [
                    'type' => $item->type,
                    'value' => $item->value,
                ])
                ->values()
                ->all(),

            'media' => $place->media
                ->map(fn ($item) => [
                    'file_url' => $item->file_url,
                    'media_type' => $item->media_type,
                    'caption' => $item->caption,
                    'is_cover' => $item->is_cover,
                ])
                ->values()
                ->all(),

            'created_at' => $place->created_at,
            'updated_at' => $place->updated_at,
        ];
    }
}