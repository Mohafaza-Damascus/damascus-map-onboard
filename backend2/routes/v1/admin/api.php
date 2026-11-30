<?php

use App\Http\Controllers\Api\Admin\PlaceController;
use Illuminate\Support\Facades\Route;

Route::prefix('places')->group(function () {
    // Metadata يجب أن يسبق المسار الديناميكي
    Route::get('metadata/', [PlaceController::class, 'metadata'])
        ->name('admin.places.metadata');

    Route::get('map/', [PlaceController::class, 'map'])
        ->name('admin.places.map');

    Route::get('/', [PlaceController::class, 'index'])
        ->name('admin.places.index');

    Route::post('/', [PlaceController::class, 'store'])
        ->name('admin.places.store');

    Route::put('{place}/', [PlaceController::class, 'update'])
        ->whereNumber('place')
        ->name('admin.places.update');

    Route::patch('{place}/', [PlaceController::class, 'update'])
        ->whereNumber('place')
        ->name('admin.places.partial-update');

    Route::delete('{place}/', [PlaceController::class, 'destroy'])
        ->whereNumber('place')
        ->name('admin.places.destroy');
});
