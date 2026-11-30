<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SubCategory extends Model
{
    protected $table = 'subcategories';

    protected $fillable = [
        'category_id',
        'name_ar',
        'name_en',
        'slug',
        'icon',
        'parent_id',
    ];

    protected $attributes = [
        'name_en' => '',
    ];

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    public function places(): HasMany
    {
        return $this->hasMany(Place::class, 'sub_category_id');
    }

    public function getEffectiveIconAttribute(): string
    {
        return $this->icon
            ?: ($this->category?->icon ?: 'map-pin');
    }

    public function getEffectiveColorAttribute(): string
    {
        return '#064239';
    }

    /** التصنيف الفرعي الأب (مثلاً: "مراكز صحية" أب لفروعها) */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(SubCategory::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(SubCategory::class, 'parent_id');
    }
}
