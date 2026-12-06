<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\SubCategory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use RuntimeException;

class SubCategorySeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('seeders/data/categories.json');

        if (! File::exists($path)) {
            throw new RuntimeException(
                "Categories JSON file not found: {$path}"
            );
        }

        $categories = json_decode(
            File::get($path),
            true,
            512,
            JSON_THROW_ON_ERROR
        );

        DB::transaction(function () use ($categories) {
            $total = 0;

            foreach ($categories as $categoryData) {
                $category = Category::where('slug', $categoryData['slug'])->first();

                if (! $category) {
                    throw new RuntimeException(
                        "Category not found: {$categoryData['slug']}. Run CategorySeeder first."
                    );
                }

                $items = $categoryData['subcategories'] ?? [];

                // 1) إنشاء/تحديث التصنيفات الفرعية. ما بنلمس icon (متل Django: مو بالـ defaults)
                foreach ($items as $item) {
                    SubCategory::updateOrCreate(
                        [
                            'category_id' => $category->id,
                            'slug' => $item['slug'],
                        ],
                        [
                            'name_ar' => $item['name_ar'],
                            'name_en' => $item['name_en'] ?? '',
                        ]
                    );

                    $total++;
                }

                // 2) ربط التصنيف الأب بعد ما انخلقوا كلهم (الأب ممكن يجي بعد ابنو بالملف)
                foreach ($items as $item) {
                    $parentId = ! empty($item['parent'])
                        ? SubCategory::where('category_id', $category->id)
                            ->where('slug', $item['parent'])
                            ->firstOrFail()
                            ->id
                        : null;

                    SubCategory::where('category_id', $category->id)
                        ->where('slug', $item['slug'])
                        ->update(['parent_id' => $parentId]);
                }
            }

            $this->command->info(
                "Successfully imported {$total} subcategories."
            );

            $this->command->info(
                'Total subcategories in database: '.SubCategory::count()
            );
        });
    }
}
