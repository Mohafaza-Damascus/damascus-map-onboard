<?php

namespace App\Http\Resources;

use App\Models\SubCategory;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * تصنيف فرعي داخل قائمة التصنيفات.
 *
 * @mixin SubCategory
 */
class SubCategoryResource extends JsonResource
{
    public static $wrap = null;

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'icon' => $this->effective_icon,
            'parent_slug' => $this->parent_id ? $this->parent?->slug : null,
        ];
    }
}
