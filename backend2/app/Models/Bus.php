<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Bus extends Model
{
    protected $table = 'buses';

    protected $fillable = [
        'name',
        'color',
        'old_price',
        'new_price',
        'is_active',
    ];

    protected $casts = [
        'old_price' => 'decimal:2',
        'new_price' => 'decimal:2',
        'is_active' => 'boolean',
    ];

    public function routes(): HasMany
    {
        return $this->hasMany(BusRoute::class, 'bus_id');
    }
}
