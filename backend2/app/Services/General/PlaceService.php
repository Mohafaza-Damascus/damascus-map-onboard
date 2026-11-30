<?php

namespace App\Services\General;

use App\Models\Place;
use App\Models\SubCategory;
use App\Support\PlaceContactSerializer;

class PlaceService
{
    /**
     * IDs المعالم الدائمة التي لا تظهر على الخريطة افتراضياً.
     */
    private const PERMANENT_LANDMARK_IDS = [
        14729, 14730, 13059, 10340, 13080, 14731, 14732, 13175,
        14733, 14734, 14735, 13023, 14736, 14512, 14737, 14738,
        14739, 14740, 14741, 10809, 11208, 14742, 14743, 13014,
        13100, 13085, 14744, 13083, 14745, 13069, 13096, 13239,
        13060, 14746, 13178, 13193, 14747, 13077, 13082, 13234,
        13214, 14748,
    ];

    /**
     * القطاعات التي لا تعرض قطاعات فرعية ضمنها.
     *
     * مطابق لسلوك Django list_place_sectors.
     */
    private const CATEGORIES_WITHOUT_SECTORS = [
        'public-facilities',
        'communications',
        'economy',
        'religious',
        'culture',
        'tourism',
        'damascus-governorate',
        'government',
    ];

    /**
     * إرجاع القطاعات المتاحة ضمن تصنيف فرعي.
     */
    
public function listSectors(string $subcategory, string $category): array
{
    if ($subcategory === '') {
        return ['results' => []];
    }

    // إذا كان التصنيف الفرعي أباً وله أبناء، لا نعرض القطاعات له.
    $hasChildren = SubCategory::query()
        ->whereHas('parent', function ($query) use ($subcategory) {
            $query->where('slug', $subcategory);
        })
        ->when($category !== '', function ($query) use ($category) {
            $query->whereHas('category', function ($categoryQuery) use ($category) {
                $categoryQuery->where('slug', $category);
            });
        })
        ->exists();

    if ($hasChildren) {
        return ['results' => []];
    }

    // استثناءات القطاعات حسب التصنيف.
    if (
        (
            in_array($category, self::CATEGORIES_WITHOUT_SECTORS, true)
            && !($category === 'economy' && $subcategory === 'banks')
        )
        || (
            $category === 'healthcare'
            && in_array($subcategory, ['blood-banks', 'pharmacies'], true)
        )
    ) {
        return ['results' => []];
    }

    $sectors = Place::query()
        ->where('is_visible', true)
        ->whereHas('subCategory', function ($query) use ($subcategory, $category) {
            $query->where('slug', $subcategory);

            if ($category !== '') {
                $query->whereHas('category', function ($categoryQuery) use ($category) {
                    $categoryQuery->where('slug', $category);
                });
            }
        })
        ->select('sector')
        ->distinct()
        ->pluck('sector');

    $results = $sectors
        ->filter(fn ($sector) => (bool) $sector)
        ->map(fn ($sector) => [
            'slug' => strtolower($sector),
            'label' => $this->sectorLabel($sector),
        ])
        ->values()
        ->all();

    return ['results' => $results];
}


    /**
     * تحويل قيمة القطاع إلى الاسم العربي المعروض.
     */
    private function sectorLabel(?string $sector): string
    {
        return match (strtolower($sector ?? '')) {
            'public' => 'قطاع عام / حكومي',
            'private' => 'قطاع خاص',
            'joint' => 'قطاع مشترك',
            default => $sector ?? '',
        };
    }

    /**
     * إرجاع الأماكن بصيغة GeoJSON.
     *
     * يفترض أن المدخلات تم التحقق منها مسبقاً في PlaceGeoJsonRequest.
     */
    public function geojson(array $params): array
    {
        $includePermanent = (bool) ($params['include_permanent'] ?? false);

        // Django: default 1500, minimum 1, maximum 5000.
        $limit = (int) ($params['limit'] ?? 1500);
        $limit = max(1, min($limit, 5000));

        $query = Place::query()
            ->where('is_visible', true)
            ->whereNotNull('latitude')
            ->whereNotNull('longitude')
            ->with([
                'subCategory.category',
                'adminArea',
                'communicationInfo',
            ]);

        // استبعاد المعالم الدائمة افتراضياً.
        if (!$includePermanent) {
            $query->whereNotIn('id', self::PERMANENT_LANDMARK_IDS);
        }

        // التصفية حسب Slugs التصنيفات الرئيسية.
        if (!empty($params['categories'])) {
            $slugs = array_filter(
                array_map('trim', explode(',', $params['categories']))
            );

            if ($slugs !== []) {
                $query->whereHas('subCategory.category', function ($subQuery) use ($slugs) {
                    $subQuery->whereIn('slug', $slugs);
                });
            }
        }

        // التصفية حسب Slugs التصنيفات الفرعية.
        if (!empty($params['subcategories'])) {
            $slugs = array_filter(
                array_map('trim', explode(',', $params['subcategories']))
            );

            if ($slugs !== []) {
                $query->whereHas('subCategory', function ($subQuery) use ($slugs) {
                    $subQuery->whereIn('slug', $slugs);
                });
            }
        }

        // التصفية حسب ID التصنيف الرئيسي.
        if (isset($params['category_id']) && $params['category_id'] !== '') {
            $query->whereHas('subCategory', function ($subQuery) use ($params) {
                $subQuery->where('category_id', $params['category_id']);
            });
        }

        // التصفية حسب ID التصنيف الفرعي.
        if (isset($params['subcategory_id']) && $params['subcategory_id'] !== '') {
            $query->where('sub_category_id', $params['subcategory_id']);
        }

        // التصفية حسب المنطقة الإدارية.
        if (isset($params['admin_area_id']) && $params['admin_area_id'] !== '') {
            $query->where('admin_area_id', $params['admin_area_id']);
        }

        // التصفية حسب حالة التحقق.
        if (isset($params['is_verified']) && $params['is_verified'] !== '') {
            $isVerified = filter_var(
                $params['is_verified'],
                FILTER_VALIDATE_BOOLEAN
            );

            $query->where('is_verified', $isVerified);
        }

        // البحث ضمن الاسم العربي والإنجليزي.
        if (!empty($params['search'])) {
            $search = trim($params['search']);

            $query->where(function ($searchQuery) use ($search) {
                $searchQuery
                    ->whereRaw('title_ar ILIKE ?', ["%{$search}%"])
                    ->orWhereRaw('title_en ILIKE ?', ["%{$search}%"]);
            });
        }

        // التصفية حسب حدود الخريطة.
        if (!empty($params['bbox'])) {
            [$west, $south, $east, $north] = array_map(
                'floatval',
                explode(',', $params['bbox'])
            );

            $query->whereBetween('longitude', [$west, $east])
                ->whereBetween('latitude', [$south, $north]);
        }

        $places = $query
            ->orderBy('title_ar')
            ->limit($limit)
            ->get();

        $features = [];

        foreach ($places as $place) {
            $category = $place->subCategory?->category;
            $subCategory = $place->subCategory;

            $contact = PlaceContactSerializer::serialize($place);

            $features[] = [
                'type' => 'Feature',
                'id' => $place->id,

                'geometry' => [
                    'type' => 'Point',
                    'coordinates' => [
                        (float) $place->longitude,
                        (float) $place->latitude,
                    ],
                ],

                'properties' => [
                    'id' => $place->id,
                    'title' => $place->title_ar,
                    'title_en' => $place->title_en,

                    'category_slug' => $category?->slug ?? '',
                    'category_name' => $category?->name_ar ?? '',
                    'category_icon' => $category?->icon ?? 'map-pin',
                    'category_color' => $category?->color ?? '#064239',

                    'sub_category_slug' => $subCategory?->slug ?? '',
                    'sub_category_name' => $subCategory?->name_ar ?? '',
                    'sub_category_icon' => $subCategory?->effective_icon ?? 'map-pin',
                    'sub_category_color' => $subCategory?->effective_color ?? '#064239',

                    'sector' => strtolower($place->sector ?? ''),
                    'sector_label' => $this->sectorLabel($place->sector),

                    'admin_area_name' => $place->adminArea?->name_ar ?? '',

                    'phone' => $contact['phone'],
                    'mobile' => $contact['mobile'],
                    'short_number' => $contact['short_number'],
                    'whatsapp' => $contact['whatsapp'],

                    'is_verified' => $place->is_verified,
                ],
            ];
        }

        return [
            'type' => 'FeatureCollection',
            'count' => count($features),
            'features' => $features,
        ];
    }

    /**
     * جلب تفاصيل مكان ظاهر مع العلاقات المطلوبة.
     *
     * إذا لم يكن المكان موجوداً أو غير ظاهر، يرجع 404.
     */
    public function detail(int $placeId): Place
    {
        return Place::query()
            ->with([
                'subCategory.category',
                'adminArea.parent',
                'media',
                'communicationInfo',
            ])
            ->where('is_visible', true)
            ->findOrFail($placeId);
    }
}
