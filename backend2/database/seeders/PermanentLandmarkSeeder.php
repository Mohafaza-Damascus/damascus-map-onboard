<?php

namespace Database\Seeders;

use App\Models\Place;
use App\Models\SubCategory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use RuntimeException;

class PermanentLandmarkSeeder extends Seeder
{
    /**
     * (category_slug|type) بملف الفرونت => [التصنيف، التصنيف الفرعي].
     * افتراض مني: ملف الفرونت ما فيه التصنيف الفرعي الأصلي. عدّلها إذا بتعرف الأصلي.
     * المعالم اللي اسمها موجود بملفات الأماكن بيتحدّث تصنيفها تلقائياً من PlaceSeeder.
     */
    private const SUBCATEGORIES = [
        'tourism|square' => ['public-facilities', 'squares'],
        'tourism|monument' => ['tourism', 'historic-landmarks'],
        'public-services|park' => ['public-facilities', 'parks'],
        'public-services|monument' => ['tourism', 'stadiums'],
        'government|monument' => ['government', 'central-directorates'],
        'education|monument' => ['education', 'damascus-university'],
        'economy|monument' => ['economy', 'banks'],
    ];

    public function run(): void
    {
        $path = database_path('seeders/data/permanent_landmarks.geojson');

        if (! File::exists($path)) {
            throw new RuntimeException("Landmarks file not found: {$path}");
        }

        $features = json_decode(
            File::get($path),
            true,
            512,
            JSON_THROW_ON_ERROR
        )['features'];

        DB::transaction(function () use ($features) {
            // unguarded لأن id مو بالـ $fillable ونحن بدنا نحافظ على نفس الـ ids
            Model::unguarded(function () use ($features) {
                foreach ($features as $feature) {
                    $p = $feature['properties'];
                    [$longitude, $latitude] = $feature['geometry']['coordinates'];

                    $key = "{$p['category_slug']}|{$p['type']}";

                    if (! isset(self::SUBCATEGORIES[$key])) {
                        throw new RuntimeException("Unmapped landmark type: {$key} ({$p['title']})");
                    }

                    [$category, $subcategory] = self::SUBCATEGORIES[$key];

                    $subcategoryId = SubCategory::query()
                        ->where('slug', $subcategory)
                        ->whereHas('category', fn ($q) => $q->where('slug', $category))
                        ->value('id');

                    if (! $subcategoryId) {
                        throw new RuntimeException("Subcategory not found: {$category}/{$subcategory}");
                    }

                    Place::updateOrCreate(['id' => $p['id']], [
                        'title_ar' => $p['title'],
                        'title_en' => $p['title_en'] ?? '',
                        'description' => $p['description'] ?? '',
                        'sub_category_id' => $subcategoryId,
                        'latitude' => $latitude,
                        'longitude' => $longitude,
                        'sector' => '',
                        'is_visible' => true,
                        'is_verified' => true,
                    ]);
                }
            });

            // أدخلنا ids يدوياً، لازم نحرّك الـ sequence وإلا أي إدخال جديد رح يتعارض
            if (DB::getDriverName() === 'pgsql') {
                DB::statement("SELECT setval(pg_get_serial_sequence('places', 'id'), (SELECT COALESCE(MAX(id), 1) FROM places))");
            }
        });
    }
}
