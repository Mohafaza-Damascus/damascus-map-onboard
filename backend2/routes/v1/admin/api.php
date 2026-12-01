<?php

use App\Http\Controllers\Api\Admin\PlaceController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\Admin\PlaceMediaUploadController;

Route::prefix('admin/places')->group(function () {

    Route::get('metadata/', [PlaceController::class, 'metadata'])
        ->name('admin.places.metadata');

    Route::get('geojson/', [PlaceController::class, 'map'])
        ->name('admin.places.geojson');

    Route::get('/', [PlaceController::class, 'index'])
        ->name('admin.places.index');

    Route::post('/', [PlaceController::class, 'store'])
        ->name('admin.places.store');

    Route::get('{place}/', [PlaceController::class, 'show'])
        ->whereNumber('place')
        ->name('admin.places.show');

    Route::put('{place}/', [PlaceController::class, 'update'])
        ->whereNumber('place')
        ->name('admin.places.update');

    Route::patch('{place}/', [PlaceController::class, 'update'])
        ->whereNumber('place')
        ->name('admin.places.partial-update');

    Route::delete('{place}/', [PlaceController::class, 'destroy'])
        ->whereNumber('place')
        ->name('admin.places.destroy');
        
    Route::post('media/', PlaceMediaUploadController::class)
    ->name('admin.places.media');
});
