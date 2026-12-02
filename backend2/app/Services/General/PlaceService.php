<?php

namespace App\Services\General;

use App\Exceptions\InvalidPlaceFilterException;
use App\Models\Place;
use App\Models\SubCategory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Str;

class PlaceService
{
    public const DEFAULT_LIMIT = 1500;

    public const MAX_LIMIT = 5000;

    /** تصنيفات ما بتعرض فلتر القطاع (categories_without_sectors بـ Django) */
    private const CATEGORIES_WITHOUT_SECTORS = [
        'public-facilities', 'communications', 'economy', 'religious',
        'culture', 'tourism', 'damascus-governorate', 'government',
    ];

    public function __construct(private readonly PlaceFilterService $filters) {}

    /**
     * نقاط الأماكن الظاهرة للخريطة (list_places_geojson).
     * ترتيب: الاسم ثم id، والحد الأقصى limit (الافتراضي 1500 والأعلى 5000).
     *
     * @param  array<string, mixed>  $params  معاملات الطلب (query string)
     * @return Collection<int, Place>
     *
     * @throws InvalidPlaceFilterException
     */
    public function mapPoints(array $params): Collection
    {
        $query = Place::query()
            ->where('is_visible', true)
            ->with([
                'subCategory.category',
                'adminArea',
                'communicationInfo' => fn ($q) => $q->orderBy('id'),
            ]);

        // المعالم الثابتة بتنعرض بطبقة خاصة، فبنستبعدها إلا إذا طُلبت
        if (($params['include_permanent'] ?? '0') !== '1') {
            $query->whereNotIn('id', config('damascus.permanent_landmark_ids'));
        }

        $categories = $this->csv($params['categories'] ?? null);

        if ($categories !== []) {
            $query->whereHas('subCategory.category', fn (Builder $q) => $q->whereIn('slug', $categories));
        }

        $subcategories = $this->csv($params['subcategories'] ?? null);

        if ($subcategories !== []) {
            $query->whereHas('subCategory', fn (Builder $q) => $q->whereIn('slug', $subcategories));
        }

        // الزوار ما بيقدروا يغيّروا ظهور الأماكن
        unset($params['is_visible']);

        $this->filters->apply($query, $params);

        return $query->orderBy('title_ar')->orderBy('id')->limit($this->limit($params['limit'] ?? null))->get();
    }

    /**
     * القطاعات الموجودة بتصنيف فرعي (list_place_sectors).
     *
     * @return list<array{slug: string, label: string}>
     */
    public function sectors(string $category, string $subcategory): array
    {
        if ($subcategory === '') {
            return [];
        }

        // تصنيف فرعي أب (إلو فروع): ما في قطاعات
        $isParent = SubCategory::query()
            ->whereHas('parent', fn (Builder $q) => $q->where('slug', $subcategory))
            ->whereHas('category', fn (Builder $q) => $q->where('slug', $category))
            ->exists();

        if ($isParent || ! self::showsSectors($category, $subcategory)) {
            return [];
        }

        $sectors = Place::query()
            ->where('is_visible', true)
            ->whereHas('subCategory', fn (Builder $q) => $q->where('slug', $subcategory))
            ->when($category !== '', fn (Builder $q) => $q->whereHas('subCategory.category', fn (Builder $c) => $c->where('slug', $category)))
            ->distinct()
            ->orderBy('sector')
            ->pluck('sector');

        return $sectors
            ->filter()
            ->map(fn (string $sector) => [
                'slug' => mb_strtolower($sector),
                'label' => Place::sectorLabelFor($sector),
            ])
            ->values()
            ->all();
    }

    /**
     * تفاصيل مكان ظاهر (get_place_detail). بيرمي 404 إذا ما لقيه أو مخفي.
     */
    public function findVisible(int $id): Place
    {
        return Place::query()
            ->with([
                'subCategory.category',
                'adminArea.parent',
                'media' => fn ($q) => $q->orderBy('id'),
                'communicationInfo' => fn ($q) => $q->orderBy('id'),
            ])
            ->where('is_visible', true)
            ->findOrFail($id);
    }

    /** هل بيعرض التصنيف فلتر القطاع؟ (شرط categories_without_sectors بـ Django) */
    public static function showsSectors(string $category, string $subcategory): bool
    {
        $withoutSectors = in_array($category, self::CATEGORIES_WITHOUT_SECTORS, true)
            && ! ($category === 'economy' && $subcategory === 'banks');

        $healthWithoutSectors = $category === 'healthcare'
            && in_array($subcategory, ['blood-banks', 'pharmacies'], true);

        return ! ($withoutSectors || $healthWithoutSectors);
    }

    /** @return list<string> */
    private function csv(mixed $value): array
    {
        if (! is_string($value)) {
            return [];
        }

        return array_values(array_filter(
            array_map(fn (string $s) => Str::trim($s), explode(',', $value)),
            fn (string $s) => $s !== ''
        ));
    }

    /** limit: القيمة الغلط بترجع للافتراضي، ثم بتنحصر بين 1 و5000 */
    private function limit(mixed $value): int
    {
        $limit = is_string($value) && preg_match('/^\s*[+-]?[0-9]+\s*$/', $value) === 1
            ? (int) $value
            : self::DEFAULT_LIMIT;

        return max(1, min($limit, self::MAX_LIMIT));
    }
}