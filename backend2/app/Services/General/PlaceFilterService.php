<?php

namespace App\Services\General;

use App\Exceptions\InvalidPlaceFilterException;
use App\Models\Place;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;

class PlaceFilterService
{
    /**
     * نفس filtered_places بـ Django. $params = معاملات الطلب (query string).
     *
     * @param  Builder<Place>  $query
     * @param  array<string, mixed>  $params
     * @return Builder<Place>
     *
     * @throws InvalidPlaceFilterException
     */
    public function apply(Builder $query, array $params): Builder
    {
        foreach (['category_id', 'subcategory_id', 'admin_area_id'] as $key) {
            $raw = $this->param($params, $key);

            if ($raw === null) {
                continue;
            }

            $value = $this->positiveInt($raw);

            if ($value === null) {
                throw new InvalidPlaceFilterException($key, 'معرف غير صالح');
            }

            match ($key) {
                'category_id' => $query->whereHas('subCategory', fn (Builder $q) => $q->where('category_id', $value)),
                'subcategory_id' => $query->where('sub_category_id', $value),
                'admin_area_id' => $query->where('admin_area_id', $value),
            };
        }

        foreach (['is_visible', 'is_verified'] as $key) {
            $raw = $this->param($params, $key);

            if ($raw === null) {
                continue;
            }

            if ($raw !== 'true' && $raw !== 'false') {
                throw new InvalidPlaceFilterException($key, 'استخدم true أو false');
            }

            $query->where($key, $raw === 'true');
        }

        $search = $this->param($params, 'search');

        if ($search !== null) {
            $term = Str::trim($search);

            if ($term !== '') {
                $like = '%'.addcslashes($term, '\\%_').'%';

                $query->where(fn (Builder $q) => $q->whereLike('title_ar', $like)->orWhereLike('title_en', $like));
            }
        }

        $bbox = $this->param($params, 'bbox');

        if ($bbox !== null) {
            $box = $this->parseBbox($bbox);

            if ($box === null) {
                throw new InvalidPlaceFilterException('bbox', 'حدود غير صالحة');
            }

            [$west, $south, $east, $north] = $box;

            $query->whereBetween('longitude', [$west, $east])->whereBetween('latitude', [$south, $north]);
        }

        return $query;
    }

    /** قيمة المعامل كنص غير فاضي، وإلا null (مثل `if params.get(key)` بـ Django) */
    private function param(array $params, string $key): ?string
    {
        $value = $params[$key] ?? null;

        return is_string($value) && $value !== '' ? $value : null;
    }

    /** مثل int() بـ Python مع شرط >= 1، وإلا null */
    private function positiveInt(string $value): ?int
    {
        if (preg_match('/^\s*\+?[0-9]+\s*$/', $value) !== 1) {
            return null;
        }

        $int = (int) trim($value, " \t\n\r\0\x0B+");

        return $int >= 1 ? $int : null;
    }

    /**
     * "west,south,east,north" => [west, south, east, north] أو null إذا غير صالح.
     *
     * @return array{0: float, 1: float, 2: float, 3: float}|null
     */
    private function parseBbox(string $value): ?array
    {
        $parts = explode(',', $value);

        if (count($parts) !== 4) {
            return null;
        }

        foreach ($parts as $part) {
            if (! is_numeric($part)) {
                return null;
            }
        }

        [$west, $south, $east, $north] = array_map('floatval', $parts);

        foreach ([$west, $south, $east, $north] as $number) {
            if (! is_finite($number)) {
                return null;
            }
        }

        if (! (-180 <= $west && $west <= $east && $east <= 180 && -90 <= $south && $south <= $north && $north <= 90)) {
            return null;
        }

        return [$west, $south, $east, $north];
    }
}