<?php

namespace App\Http\Resources;

use App\Support\PlaceContactSerializer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PlaceDetailResource extends JsonResource
{
    public static $wrap = null;
    public function toArray(Request $request): array
    {
        $place = $this->resource;

        $category = $place->subCategory?->category;
        $subCategory = $place->subCategory;
        $adminArea = $place->adminArea;

        $neighborhoodName = $adminArea?->name_ar ?? '';

        $municipalityName = $adminArea?->parent?->name_ar ?? '';

        $sector = strtolower((string) ($place->sector ?? ''));

        $sectorLabel = match ($sector) {
            'public' => 'قطاع عام / حكومي',
            'private' => 'قطاع خاص',
            'joint' => 'قطاع مشترك',
            default => $place->sector ?? '',
        };

        return [
            'id' => $place->id,

            'title' => $place->title_ar,
            'title_en' => $place->title_en,
            'description' => $place->description,

            'sector' => $sector,
            'sector_label' => $sectorLabel,

            'category' => [
                'id' => $category?->id,
                'name_ar' => $category?->name_ar ?? '',
                'slug' => $category?->slug ?? '',
                'icon' => $category?->icon ?? 'map-pin',
                'color' => $category?->color ?? '#064239',
            ],

            'sub_category' => [
                'name_ar' => $subCategory?->name_ar ?? '',
                'icon' => $subCategory?->effective_icon ?? 'map-pin',
                'color' => $subCategory?->effective_color ?? '#064239',
            ],

            'location' => [
                'latitude' => $place->latitude,
                'longitude' => $place->longitude,
                'address_text' => $place->location_text
                    ?: "دمشق - {$neighborhoodName}",
                'neighborhood' => $neighborhoodName,
                'municipality' => $municipalityName,
            ],

            'contact' => PlaceContactSerializer::serialize($place),

            'communication_info' => $place->communicationInfo
                ->map(fn ($item) => [
                    'type' => $item->type,
                    'value' => $item->value,
                ])
                ->values()
                ->all(),

            'is_verified' => $place->is_verified,

            'media' => $place->media
                ->map(fn ($media) => [
                    'id' => $media->id,
                    'url' => $media->file_url,
                    'type' => $media->media_type,
                    'caption' => $media->caption,
                    'is_cover' => $media->is_cover,
                ])
                ->values()
                ->all(),
        ];
    }
}