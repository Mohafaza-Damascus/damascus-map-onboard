<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BusRoute extends Model
{
    protected $table = 'bus_routes';

    protected $fillable = [
        'bus_id',
        'version',
        'lineString',
        'distance',
        'trip_time',
        'direction',
        'start_point',
        'end_point',
        'is_active',
    ];

    protected $casts = [
        'lineString' => 'array',
        'version' => 'integer',
        'distance' => 'float',
        'trip_time' => 'integer',
        'is_active' => 'boolean',
    ];

    public function bus(): BelongsTo
    {
        return $this->belongsTo(Bus::class, 'bus_id');
    }
}
