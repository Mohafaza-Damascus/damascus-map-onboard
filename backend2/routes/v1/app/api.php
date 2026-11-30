
<?php

use App\Http\Controllers\Api\General\AdminAreaController;
use App\Http\Controllers\Api\General\CategoryController;
use App\Http\Controllers\Api\General\StreetController;
use App\Http\Controllers\Api\General\PlaceController;
use Illuminate\Support\Facades\Route;

Route::get('admin-areas/', [AdminAreaController::class, 'index'])
    ->name('admin_areas_geojson');

Route::get('admin-areas/lookup/', [AdminAreaController::class, 'lookup'])
    ->middleware('throttle:admin-area-lookup');

Route::get('streets/geojson', [StreetController::class, 'geojson'])
    ->name('streets_geojson');

Route::get('categories/', [CategoryController::class, 'index'])
    ->name('place_categories');

Route::get('places/sectors/', [PlaceController::class, 'sectors'])
    ->name('place_sectors');

Route::get('places/geojson/', [PlaceController::class, 'geojson'])
    ->name('places_geojson');

Route::get('places/{place}/', [PlaceController::class, 'show'])
    ->whereNumber('place')
    ->name('place_detail');