<?php

use App\Http\Controllers\Api\Admin\PlaceController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\Admin\PlaceMediaUploadController;
use App\Http\Controllers\Api\Admin\MapAssetController;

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

Route::get('tiles/damascus/{z}/{x}/{y}', [MapAssetController::class, 'tile'])
    ->whereNumber('z')
    ->whereNumber('x')
    ->whereNumber('y')
    ->name('damascus_tile');

Route::get('fonts/{fontstack}/{font_range}.pbf', [MapAssetController::class, 'font'])
    ->name('map_font');
