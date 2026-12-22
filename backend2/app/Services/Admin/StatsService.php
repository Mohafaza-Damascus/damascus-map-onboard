<?php

namespace App\Services\Admin;

use App\Models\Bus;
use App\Models\BusRoute;
use App\Models\Category;
use App\Models\Place;
use App\Models\SubCategory;

class StatsService
{
    /**
     * أرقام الصفحة الرئيسية للوحة التحكم.
     */
    public function overview(): array
    {
        $places = Place::query()
            ->toBase()
            ->selectRaw('COUNT(*) AS total')
            ->selectRaw('COUNT(CASE WHEN is_visible THEN 1 END) AS visible')
            ->selectRaw('COUNT(CASE WHEN is_verified THEN 1 END) AS verified')
            ->first();

        $total = (int) $places->total;
        $visible = (int) $places->visible;
        $verified = (int) $places->verified;

        $categories = Category::query()
            ->with(['subcategories' => fn ($query) => $query
                ->withCount('places')
                ->orderBy('id')])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(fn (Category $category): array => [
                'id' => $category->id,
                'slug' => $category->slug,
                'name_ar' => $category->name_ar,
                'total' => (int) $category->subcategories->sum('places_count'),
                'subcategories' => $category->subcategories
                    ->map(fn (SubCategory $subcategory): array => [
                        'id' => $subcategory->id,
                        'parent_id' => $subcategory->parent_id,
                        'name_ar' => $subcategory->name_ar,
                        'total' => (int) $subcategory->places_count,
                    ])
                    ->values()
                    ->all(),
            ])
            ->all();

        return [
            'places' => [
                'total' => $total,
                'visible' => $visible,
                'hidden' => $total - $visible,
                'verified' => $verified,
                'unverified' => $total - $verified,
            ],
            'categories' => $categories,
            'transit' => [
                'buses' => Bus::query()->count(),
                'active_buses' => Bus::query()->where('is_active', true)->count(),
                'active_routes' => BusRoute::query()->where('is_active', true)->count(),
            ],
        ];
    }
}
