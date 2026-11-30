<?php

use App\Models\AdminArea;
use App\Models\Category;
use App\Models\Place;
use App\Models\SubCategory;

describe('GET /api/categories', function () {
    it('returns active categories ordered by sort_order with subcategories and visible places count', function () {
        $health = Category::create(['name_ar' => 'صحة', 'name_en' => 'Healthcare', 'slug' => 'healthcare', 'icon' => 'hospital', 'sort_order' => 5]);
        Category::create(['name_ar' => 'تربية وتعليم', 'name_en' => 'Education', 'slug' => 'education', 'icon' => 'graduation-cap', 'sort_order' => 2]);
        Category::create(['name_ar' => 'مخفي', 'slug' => 'hidden', 'is_active' => false]);

        $hospital = SubCategory::create(['category_id' => $health->id, 'name_ar' => 'مشفى حكومي', 'name_en' => 'Public Hospital', 'slug' => 'public-hospital']);
        $centers = SubCategory::create(['category_id' => $health->id, 'name_ar' => 'مراكز صحية', 'slug' => 'health-centers', 'icon' => 'heart-pulse']);
        SubCategory::create(['category_id' => $health->id, 'parent_id' => $centers->id, 'name_ar' => 'فرع', 'slug' => 'health-center-branch']);

        Place::create(['title_ar' => 'مشفى المواساة', 'sub_category_id' => $hospital->id, 'latitude' => 33.5123, 'longitude' => 36.2712]);
        Place::create(['title_ar' => 'مشفى مخفي', 'sub_category_id' => $hospital->id, 'latitude' => 33.51, 'longitude' => 36.27, 'is_visible' => false]);

        $this->getJson('/api/categories')
            ->assertOk()
            ->assertJsonCount(2, 'results')
            ->assertJsonPath('results.0.slug', 'education')
            ->assertJsonPath('results.0.places_count', 0)
            ->assertJsonPath('results.0.subcategories', [])
            ->assertJsonPath('results.1.slug', 'healthcare')
            ->assertJsonPath('results.1.sort_order', 5)
            ->assertJsonPath('results.1.places_count', 1)
            ->assertJsonCount(3, 'results.1.subcategories')
            // أيقونة التصنيف الفرعي: الرئيسي إذا ما عنده أيقونة خاصة
            ->assertJsonPath('results.1.subcategories.0.icon', 'hospital')
            ->assertJsonPath('results.1.subcategories.0.parent_slug', null)
            ->assertJsonPath('results.1.subcategories.1.icon', 'heart-pulse')
            ->assertJsonPath('results.1.subcategories.2.parent_slug', 'health-centers');
    });

    it('returns an empty results list when there are no active categories', function () {
        $this->getJson('/api/categories')
            ->assertOk()
            ->assertExactJson(['results' => []]);
    });
    it('uses the current map bounds (MAP_BOUNDS) for the lookup', function () {
        // خارج الحدود القديمة (lat >= 33.40) وداخل الحدود الحالية (lat >= 33.35)
        $area = AdminArea::factory()->neighborhood()->at(36.12, 33.36)->create();

        $this->getJson('/api/admin-areas/lookup?lat=33.36&lon=36.12')
            ->assertOk()
            ->assertExactJson(['admin_area' => ['id' => $area->id, 'name_ar' => $area->name_ar]]);
    });
});
