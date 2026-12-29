<?php

namespace App\Services\General;

use App\Models\AdminArea;
use App\Models\Bus;
use App\Models\Place;
use App\Models\Street;
use App\Support\Geometry;
use App\Support\SearchIndex;
use Illuminate\Database\Eloquent\Builder;

class SearchService
{
    private const DEFAULT_CENTER = [36.295, 33.513];

    public function search(string $query, string $categorySlug = ''): array
    {
        $query = trim($query);

        if ($query === '' || mb_strlen($query) < 2) {
            return [
                'results' => [],
                'grouped' => [],
                'counts' => ['all' => 0],
                'query' => $query,
            ];
        }

        $variants = SearchIndex::variants($query);
        $normalizedQuery = SearchIndex::normalize($query);

        $municipalities = $this->municipalities($query, $variants);
        $neighborhoods = $this->neighborhoods($query, $variants);
        $streets = $this->streets($query, $variants);
        $places = $this->places($query, $variants, $categorySlug);
        $buses = $this->buses($variants);

        // ترتيب كل مجموعة حسب درجة المطابقة.
        foreach ([
            &$municipalities,
            &$neighborhoods,
            &$streets,
            &$places,
            &$buses,
        ] as &$items) {
            usort(
                $items,
                fn (array $a, array $b) =>
                    $this->score($b, $normalizedQuery, $variants)
                    <=> $this->score($a, $normalizedQuery, $variants)
            );
        }
        unset($items);

        // نفس حدود التجميع المستخدمة في Django.
        $groupedForResults = [
            'municipalities' => array_slice($municipalities, 0, 6),
            'neighborhoods' => array_slice($neighborhoods, 0, 8),
            'streets' => array_slice($streets, 0, 8),
            'places' => array_slice($places, 0, 10),
            'buses' => array_slice($buses, 0, 4),
        ];

        $combined = array_merge(
            $groupedForResults['municipalities'],
            $groupedForResults['neighborhoods'],
            $groupedForResults['streets'],
            $groupedForResults['places'],
            $groupedForResults['buses'],
        );

        usort(
            $combined,
            fn (array $a, array $b) =>
                $this->score($b, $normalizedQuery, $variants)
                <=> $this->score($a, $normalizedQuery, $variants)
        );

        // إزالة التكرار حسب النوع والمعرف.
        $seen = [];
        $results = [];

        foreach ($combined as $item) {
            $key = $item['type'].':'.$item['id'];

            if (isset($seen[$key])) {
                continue;
            }

            $seen[$key] = true;
            $results[] = $item;
        }

        return [
            'query' => $query,
            'count' => count($results),
            'results' => $results,

            // grouped يحتوي النتائج الكاملة، وليس فقط نتائج العرض المختصرة.
            'grouped' => [
                'municipalities' => $municipalities,
                'neighborhoods' => $neighborhoods,
                'streets' => $streets,
                'places' => $places,
                'buses' => $buses,
            ],

            'counts' => [
                'all' => count($municipalities)
                    + count($neighborhoods)
                    + count($streets)
                    + count($places)
                    + count($buses),

                'results' => count($results),

                'municipalities' => count($municipalities),
                'neighborhoods' => count($neighborhoods),
                'streets' => count($streets),
                'places' => count($places),
                'buses' => count($buses),
            ],
        ];
    }

    private function municipalities(string $query, array $variants): array
    {
        return AdminArea::query()
            ->where('level', 9)
            ->matching($query, $variants)
            ->limit(20)
            ->get()
            ->map(fn (AdminArea $area) => [
                'type' => 'municipality',
                'id' => $area->id,
                'title' => $area->name_ar,
                'subtitle' => 'بلدية رسمية • محافظة دمشق',
                'code' => $area->code,
                'level' => 9,
                'icon' => 'landmark',
                'color' => '#c8a76a',
                'coordinates' => $area->centroid(),
                'boundary' => $area->boundary,
            ])
            ->all();
    }

    private function neighborhoods(string $query, array $variants): array
    {
        return AdminArea::query()
            ->where('level', 10)
            ->matching($query, $variants)
            ->with('parent:id,name_ar')
            ->limit(30)
            ->get()
            ->map(function (AdminArea $area) {
                $parentTitle = $area->parent
                    ? 'دائرة '.str_replace(
                        'دائرة خدمات ',
                        '',
                        $area->parent->name_ar
                    )
                    : 'دمشق';

                return [
                    'type' => 'neighborhood',
                    'id' => $area->id,
                    'title' => $area->name_ar,
                    'subtitle' => 'حي سكني • '.$parentTitle,
                    'code' => $area->code,
                    'level' => 10,
                    'icon' => 'home',
                    'color' => '#3a6962',
                    'coordinates' => $area->centroid(),
                    'boundary' => $area->boundary,
                ];
            })
            ->all();
    }

    private function streets(string $query, array $variants): array
    {
        return Street::query()
            ->active()
            ->matching($query, $variants)
            ->with('adminArea:id,name_ar')
            ->limit(30)
            ->get()
            ->map(function (Street $street) {
                $highwayLabel = Street::HIGHWAY_LABELS[
                    $street->highway_type
                ] ?? 'شارع';

                return [
                    'type' => 'street',
                    'id' => $street->id,
                    'title' => $street->name_ar,
                    'subtitle' => $highwayLabel.' • '.(
                        $street->adminArea?->name_ar ?? 'دمشق'
                    ),
                    'highway_type' => $street->highway_type,
                    'icon' => 'route',
                    'color' => '#4f46e5',
                    'coordinates' => [
                        $street->center_lon,
                        $street->center_lat,
                    ],
                    'bbox' => $street->bbox,
                    'geometry' => $street->geometry,
                ];
            })
            ->all();
    }

    private function places(
        string $query,
        array $variants,
        string $categorySlug
    ): array {
        $places = Place::query()
            ->where('is_visible', true)
            ->whereNotNull('latitude')
            ->whereNotNull('longitude')
            ->with([
                'subCategory.category',
                'adminArea',
            ])
            ->where(function (Builder $builder) use ($query, $variants) {
                $this->applySearchConditions(
                    $builder,
                    'search_text',
                    'title_en',
                    $query,
                    $variants
                );
            });

        if ($categorySlug !== '') {
            $places->whereHas(
                'subCategory.category',
                fn (Builder $builder) =>
                    $builder->where('slug', $categorySlug)
            );
        }

        return $places
            ->limit(35)
            ->get()
            ->map(function (Place $place) {
                $category = $place->subCategory?->category;

                return [
                    'type' => 'place',
                    'id' => $place->id,
                    'title' => $place->title_ar,
                    'subtitle' => ($category?->name_ar ?? '')
                        .' • '.($place->adminArea?->name_ar ?? 'دمشق'),
                    'icon' => $category?->icon ?? 'map-pin',
                    'color' => '#064239',
                    'coordinates' => [
                        $place->longitude,
                        $place->latitude,
                    ],
                    'category_slug' => $category?->slug ?? '',
                ];
            })
            ->all();
    }

    private function buses(array $variants): array
    {
        return Bus::query()
            ->where('is_active', true)
            ->where(function (Builder $builder) use ($variants) {
                foreach ($variants as $variant) {
                    $builder->orWhere(
                        'name',
                        'ilike',
                        $this->like($variant)
                    );
                }
            })
            ->limit(10)
            ->get()
            ->map(fn (Bus $bus) => [
                'type' => 'bus',
                'id' => $bus->id,
                'title' => 'خط سرفيس: '.$bus->name,
                'subtitle' => 'رمز الخط: '.$bus->id,
                'icon' => 'bus',
                'color' => $bus->color ?: '#3a6962',
                'coordinates' => self::DEFAULT_CENTER,
            ])
            ->all();
    }

    private function applySearchConditions(
        Builder $builder,
        string $searchColumn,
        string $englishColumn,
        string $query,
        array $variants
    ): void {
        foreach ($variants as $variant) {
            $builder->orWhere(
                $searchColumn,
                'ilike',
                $this->like($variant)
            );
        }

        $builder->orWhere(
            $englishColumn,
            'ilike',
            $this->like($query)
        );
    }

    private function like(string $value): string
    {
        return '%'.addcslashes($value, '\\%_').'%';
    }

    private function score(
        array $item,
        string $normalizedQuery,
        array $variants
    ): int {
        $normalizedTitle = SearchIndex::normalize($item['title'] ?? '');

        if ($normalizedTitle === $normalizedQuery) {
            $score = 150;
        } elseif (in_array($normalizedTitle, $variants, true)) {
            $score = 120;
        } elseif (
            str_starts_with($normalizedTitle, $normalizedQuery)
            || $this->startsWithAny($normalizedTitle, $variants)
        ) {
            $score = 80;
        } elseif ($this->containsAny($normalizedTitle, $variants)) {
            $score = 50;
        } else {
            $score = 10;
        }

        return $score + match ($item['type']) {
            'municipality' => 25,
            'neighborhood' => 20,
            'street' => 15,
            default => 0,
        };
    }

    private function startsWithAny(string $value, array $variants): bool
    {
        foreach ($variants as $variant) {
            if (str_starts_with($value, $variant)) {
                return true;
            }
        }

        return false;
    }

    private function containsAny(string $value, array $variants): bool
    {
        foreach ($variants as $variant) {
            if (str_contains($value, $variant)) {
                return true;
            }
        }

        return false;
    }
}