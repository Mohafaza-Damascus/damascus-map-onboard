<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Place;
use App\Models\SubCategory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AdditionalPlacesSeeder extends Seeder
{
    private array $groups = [
        [
            'category' => 'government',
            'subcategory' => 'courts',
            'places' => [
                ['قصر العدل', 33.5105739, 36.2997746],
                ['محكمة ريف دمشق البدايات المدنية', 33.5127867, 36.2980744],
                ['القضاء العسكري', 33.5100441, 36.2725895],
                ['محكمة صلح جزاء المزة الخامسة', 33.50502, 36.2516823],
                ['المحكمة العدلية القصر العدلي', 33.4983361, 36.2473478],
            ],
        ],
        [
            'category' => 'government',
            'subcategory' => 'embassies-consulates',
            'places' => [
                ['السفارة التركية', 33.5213456, 36.2836569],
                ['سفارة تشيلي', 33.5240249, 36.2826995],
                ['سفارة اليابان', 33.5161334, 36.2876131],
                ['السفارة المصرية', 33.5042369, 36.2794197],
            ],
        ],
        [
            'category' => 'government',
            'subcategory' => 'ministries',
            'places' => [
                ['وزارة الطوارئ وإدارة الكوارث', 33.5067786, 36.2872343],
                ['وزارة الصناعة', 33.5164546, 36.2925967],
                ['وزارة الصحة', 33.5174396, 36.291158],
                ['وزارة الداخلية السورية', 33.5045827, 36.2785058],
                ['وزارة المالية', 33.5217595, 36.2972295],
                ['وزارة الكهرباء', 33.5213076, 36.289209],
                ['وزارة الثقافة', 33.5229869, 36.2805817],
                ['وزارة التربية', 33.5254314, 36.2919751],
                ['وزارة الإدارة المحلية', 33.5049972, 36.2808781],
            ],
        ],
        [
            'category' => 'damascus-governorate',
            'subcategory' => 'municipality-buildings',
            'places' => [
                ['بلدية الشاغور', 33.5076131, 36.3012264],
                ['بلدية كفرسوسة', 33.5007323, 36.2773436],
                ['بلدية المزة الغربي', 33.5049543, 36.2519143],
                ['بلدية القدم', 33.4721723, 36.2873402],
                ['بلدية عين ترما', 33.5170036, 36.3510371],
                ['بلدية دمر', 33.5407364, 36.2391107],
                ['بلدية دوما', 33.5716645, 36.3948033],
            ],
        ],
    ];

    public function run(): void
    {
        DB::transaction(function () {
            $created = 0;
            $updated = 0;
            $skipped = 0;

            foreach ($this->groups as $group) {
                $category = Category::where('slug', $group['category'])->first();

                if (!$category) {
                    $this->command?->warn(
                        "Category not found: {$group['category']}"
                    );
                    $skipped += count($group['places']);
                    continue;
                }

                $subcategory = SubCategory::where('category_id', $category->id)
                    ->where('slug', $group['subcategory'])
                    ->first();

                if (!$subcategory) {
                    $this->command?->warn(
                        "Subcategory not found: {$group['subcategory']}"
                    );
                    $skipped += count($group['places']);
                    continue;
                }

                foreach ($group['places'] as [$name, $latitude, $longitude]) {
                    if (!$this->isInsideDamascus($latitude, $longitude)) {
                        $this->command?->warn(
                            "Skipped outside Damascus bounds: {$name}"
                        );
                        $skipped++;
                        continue;
                    }

                    $place = Place::firstOrNew([
                        'title_ar' => $name,
                        'sub_category_id' => $subcategory->id,
                    ]);

                    $isNew = !$place->exists;

                    $place->latitude = $latitude;
                    $place->longitude = $longitude;
                    $place->sector = '';

                    $place->save();

                    $isNew ? $created++ : $updated++;
                }
            }

            $this->command?->info(
                "Additional places processed. Created: {$created}, updated: {$updated}, skipped: {$skipped}."
            );
        });
    }

    private function isInsideDamascus(float $latitude, float $longitude): bool
    {
        $bounds = config('damascus.bounds');

        return $latitude >= $bounds['latitude']['min']
            && $latitude <= $bounds['latitude']['max']
            && $longitude >= $bounds['longitude']['min']
            && $longitude <= $bounds['longitude']['max'];
    }
}