<?php

namespace App\Http\Resources;

use App\Models\Place;
use App\Support\PlaceContact;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * تفاصيل مكان لبطاقة المنشأة (Market Card).
 * بيحتاج تحميل: subCategory.category و adminArea.parent و media و communicationInfo.
 *
 * @mixin Place
 */
class PlaceDetailResource extends JsonResource
{
    public static $wrap = null;

    public function toArray(Request $request): array
    {
        $subCategory = $this->subCategory;
        $category = $subCategory?->category;
        $neighborhood = $this->adminArea?->name_ar ?? '';
        $municipality = $this->adminArea?->parent?->name_ar ?? '';

        return [
            'id' => $this->id,
            'title' => $this->title_ar,
            'title_en' => $this->title_en,
            'description' => $this->description,
            'sector' => mb_strtolower($this->sector),
            'sector_label' => $this->sector_label,
            'category' => [
                'id' => $category?->id,
                'name_ar' => $category?->name_ar ?? '',
                'slug' => $category?->slug ?? '',
                'icon' => $category?->icon ?? 'map-pin',
                'color' => '#064239',
            ],
            'sub_category' => [
                'name_ar' => $subCategory?->name_ar ?? '',
                'icon' => $subCategory?->effective_icon ?? 'map-pin',
                'color' => $subCategory?->effective_color ?? '#064239',
            ],
            'location' => [
                'latitude' => $this->latitude,
                'longitude' => $this->longitude,
                'address_text' => $this->location_text ?: "دمشق - {$neighborhood}",
                'neighborhood' => $neighborhood,
                'municipality' => $municipality,
            ],
            'contact' => PlaceContact::build($this->communicationInfo, $this->openingHoursForApi()),
            'communication_info' => $this->communicationInfo
                ->map(fn ($row) => ['type' => $row->type, 'value' => $row->value])
                ->values()
                ->all(),
            'is_verified' => $this->is_verified,
            'media' => $this->media
                ->map(fn ($m) => [
                    'id' => $m->id,
                    'url' => $m->file_url,
                    'type' => $m->media_type,
                    'caption' => $m->caption,
                    'is_cover' => $m->is_cover,
                ])
                ->values()
                ->all(),
        ];
    }

    /** مثل @never_cache بـ Django */
    public function withResponse(Request $request, JsonResponse $response): void
    {
        $response->header('Cache-Control', 'max-age=0, no-cache, no-store, must-revalidate, private');
    }
}