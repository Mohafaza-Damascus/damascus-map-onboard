<?php

namespace App\Services\Admin;

use App\Models\AdminArea;
use App\Models\Category;
use App\Models\Place;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class PlaceService
{
    /**
     * عرض الأماكن مع الفلاتر و Pagination.
     */
    public function index(array $params): LengthAwarePaginator
    {
        $query = $this->filteredQuery($params)
            ->with([
                'subCategory.category',
                'adminArea',
                'communicationInfo',
                'media',
            ])
            ->orderBy('id');

        $pageSize = min(
            max((int) ($params['page_size'] ?? 25), 1),
            100
        );

        $page = max((int) ($params['page'] ?? 1), 1);

        return $query->paginate(
            $pageSize,
            ['*'],
            'page',
            $page
        );
    }

    /**
     * جلب الأماكن الظاهرة ضمن حدود الخريطة.
     */
    public function map(array $params): array
    {
        $query = $this->filteredQuery($params)
            ->with('subCategory')
            ->orderBy('id');

        // نطلب 5001 سجل لمعرفة إن كانت النتائج تتجاوز الحد.
        $places = $query->limit(5001)->get();

        $truncated = $places->count() > 5000;

        $features = $places
            ->take(5000)
            ->map(function (Place $place): array {
                return [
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
                        'color' => $place->subCategory?->effective_color
                            ?? '#064239',
                    ],
                ];
            })
            ->values()
            ->all();

        return [
            'type' => 'FeatureCollection',
            'truncated' => $truncated,
            'features' => $features,
        ];
    }

    /**
     * إنشاء مكان جديد مع بيانات التواصل والوسائط.
     */
    public function store(array $data): Place
    {
        return DB::transaction(function () use ($data): Place {
            $contacts = $data['communication_info'] ?? null;
            $media = $data['media'] ?? null;

            unset(
                $data['communication_info'],
                $data['media']
            );

            // Django يجعل القيمة الافتراضية false عند الإنشاء.
            $data['is_verified'] ??= false;

            $place = Place::create($data);

            $this->syncContacts($place, $contacts);
            $this->syncMedia($place, $media);

            return $this->loadPlaceRelations($place);
        });
    }

    /**
     * تعديل مكان موجود.
     */
    public function update(int $placeId, array $data): Place
    {
        return DB::transaction(function () use ($placeId, $data): Place {
            $place = Place::findOrFail($placeId);

            $contacts = $data['communication_info'] ?? null;
            $media = $data['media'] ?? null;

            $hasContacts = array_key_exists('communication_info', $data);
            $hasMedia = array_key_exists('media', $data);

            unset(
                $data['communication_info'],
                $data['media']
            );

            if ($data !== []) {
                $place->update($data);
            }

            // لا نستبدل البيانات إلا إذا أُرسلت المصفوفة.
            if ($hasContacts) {
                $this->syncContacts($place, $contacts);
            }

            if ($hasMedia) {
                $this->syncMedia($place, $media);
            }

            return $this->loadPlaceRelations($place);
        });
    }

    /**
     * عرض تفاصيل مكان.
     */
    public function show(int $placeId): Place
    {
        return Place::with([
            'subCategory.category',
            'adminArea',
            'communicationInfo',
            'media',
        ])->findOrFail($placeId);
    }

    /**
     * حذف مكان.
     */
    public function destroy(int $placeId): void
    {
        $place = Place::findOrFail($placeId);

        $place->delete();
    }

    /**
     * الفلاتر المشتركة بين القائمة والخريطة.
     */
    private function filteredQuery(array $params): Builder
    {
        $query = Place::query();

        foreach ([
            'category_id' => 'sub_category.category_id',
            'subcategory_id' => 'sub_category_id',
            'admin_area_id' => 'admin_area_id',
        ] as $parameter => $column) {
            if (isset($params[$parameter]) && $params[$parameter] !== '') {
                $query->where($column, (int) $params[$parameter]);
            }
        }

        foreach (['is_visible', 'is_verified'] as $field) {
            if (array_key_exists($field, $params)) {
                $query->where(
                    $field,
                    $params[$field] === 'true'
                );
            }
        }

        if (! empty($params['search'])) {
            $term = trim($params['search']);

            $query->where(function (Builder $builder) use ($term) {
                $builder
                    ->where('title_ar', 'ilike', "%{$term}%")
                    ->orWhere('title_en', 'ilike', "%{$term}%");
            });
        }

        if (! empty($params['bbox'])) {
            [$west, $south, $east, $north] = array_map(
                'floatval',
                explode(',', $params['bbox'])
            );

            $query
                ->where('longitude', '>=', $west)
                ->where('longitude', '<=', $east)
                ->where('latitude', '>=', $south)
                ->where('latitude', '<=', $north);
        }

        return $query;
    }

    /**
     * استبدال بيانات التواصل.
     */
    private function syncContacts(Place $place, ?array $contacts): void
    {
        if ($contacts === null) {
            return;
        }

        $place->communicationInfo()->delete();

        if ($contacts !== []) {
            $place->communicationInfo()->createMany($contacts);
        }
    }

    /**
     * استبدال الوسائط.
     */
    private function syncMedia(Place $place, ?array $media): void
    {
        if ($media === null) {
            return;
        }

        $place->media()->delete();

        if ($media !== []) {
            $place->media()->createMany($media);
        }
    }

    /**
     * تحميل العلاقات بعد الحفظ.
     */
    private function loadPlaceRelations(Place $place): Place
    {
        return $place->load([
            'subCategory.category',
            'adminArea',
            'communicationInfo',
            'media',
        ]);
    }

    /**
     * بيانات التصنيفات والمناطق والقطاعات.
     */
    public function metadata(): array
    {
        $categories = Category::query()
            ->with('subcategories')
            ->get()
            ->map(function (Category $category): array {
                return [
                    'id' => $category->id,
                    'name_ar' => $category->name_ar,
                    'subcategories' => $category->subcategories
                        ->map(fn ($subcategory) => [
                            'id' => $subcategory->id,
                            'name_ar' => $subcategory->name_ar,
                        ])
                        ->values()
                        ->all(),
                ];
            })
            ->all();

        $adminAreas = AdminArea::query()
            ->select('id', 'name_ar')
            ->get()
            ->toArray();

        $sectors = array_merge(
            ['Public', 'private', 'joint'],
            Place::query()
                ->whereNotNull('sector')
                ->distinct()
                ->orderBy('sector')
                ->pluck('sector')
                ->all()
        );

        $sectors = array_values(array_unique($sectors));
        sort($sectors, SORT_STRING);

        return [
            'categories' => $categories,
            'admin_areas' => $adminAreas,
            'sectors' => $sectors,
        ];
    }
}
