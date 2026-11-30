<?php

namespace App\Http\Resources;

use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * تصنيف رئيسي مع تصنيفاته الفرعية وعدد الأماكن الظاهرة.
 * بيحتاج: withCount places (باسم places_count) وتحميل subcategories.parent.
 *
 * @mixin Category
 */
class CategoryResource extends JsonResource
{
    public static $wrap = null;

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'icon' => $this->icon,
            'sort_order' => $this->sort_order,
            'places_count' => $this->places_count,
            'subcategories' => SubCategoryResource::collection($this->subcategories),
        ];
    }
}
