<?php

namespace App\Services\General;

use App\Models\Category;
use Illuminate\Database\Eloquent\Collection;

class CategoryService
{
    /**
     * إرجاع التصنيفات الفعالة مع التصنيفات الفرعية
     * وعدد الأماكن الظاهرة التابعة لكل تصنيف.
     */
    public function list(): Collection
    {
        return Category::query()
            ->where('is_active', true)
            ->with([
                'subcategories.parent:id,slug',
                'subcategories.category:id,icon',
            ])
            ->withCount([
                'places as places_count' => function ($query) {
                    $query->where('is_visible', true);
                },
            ])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();
    }
}
