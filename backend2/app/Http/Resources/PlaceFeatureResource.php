<?php

namespace App\Http\Resources;

use App\Models\Place;
use App\Support\PlaceContact;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * مكان واحد بصيغة GeoJSON Feature (نقطة على الخريطة).
 * بيحتاج تحميل: subCategory.category و adminArea و communicationInfo.
 *
 * @mixin Place
 */
class PlaceFeatureResource extends JsonResource
{
    public static $wrap = null;

    public function toArray(Request $request): array
    {
        $subCategory = $this->subCategory;
        $category = $subCategory?->category;
        $contact = PlaceContact::build($this->communicationInfo, $this->openingHoursForApi());

        return [
            'type' => 'Feature',
            'id' => $this->id,
            'geometry' => [
                'type' => 'Point',
                'coordinates' => [$this->longitude, $this->latitude],
            ],
            'properties' => [
                'id' => $this->id,
                'title' => $this->title_ar,
                'title_en' => $this->title_en,
                'category_slug' => $category?->slug ?? '',
                'category_name' => $category?->name_ar ?? '',
                'category_icon' => $category?->icon ?? 'map-pin',
                // Category ما إلها لون بـ Django: القيمة الافتراضية دائماً
                'category_color' => '#064239',
                'sub_category_slug' => $subCategory?->slug ?? '',
                'sub_category_name' => $subCategory?->name_ar ?? '',
                'sub_category_icon' => $subCategory?->effective_icon ?? 'map-pin',
                'sub_category_color' => $subCategory?->effective_color ?? '#064239',
                'sector' => mb_strtolower($this->sector),
                'sector_label' => $this->sector_label,
                'admin_area_name' => $this->adminArea?->name_ar ?? '',
                'phone' => $contact['phone'],
                'phones' => $contact['phones'],
                'mobile' => $contact['mobile'],
                'short_number' => $contact['short_number'],
                'whatsapp' => $contact['whatsapp'],
                'fax' => $contact['fax'],
                'is_verified' => $this->is_verified,
            ],
        ];
    }
}