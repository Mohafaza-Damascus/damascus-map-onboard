
<?php

use App\Http\Controllers\Api\General\AdminAreaController;
use App\Http\Controllers\Api\General\CategoryController;
use App\Http\Controllers\Api\General\StreetController;
use App\Http\Controllers\Api\General\PlaceController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\App\TransitController;
use App\Http\Controllers\Api\App\RoutingController;
use App\Http\Controllers\Api\General\SearchController;

Route::get('admin-areas/', [AdminAreaController::class, 'index'])
    ->name('admin_areas_geojson');

Route::get('admin-areas/lookup/', [AdminAreaController::class, 'lookup'])
    ->middleware('throttle:admin-area-lookup');

Route::get('streets/geojson', [StreetController::class, 'geojson'])
    ->name('streets_geojson');

Route::get('categories/', [CategoryController::class, 'index'])
    ->name('place_categories');

Route::get('places/geojson/', [PlaceController::class, 'geojson'])
    ->name('places_geojson');

Route::get('places/sectors/', [PlaceController::class, 'sectors'])
    ->name('place_sectors');

Route::get('places/{place_id}/', [PlaceController::class, 'show'])
    ->whereNumber('place_id')
    ->name('place_detail');

Route::get('/transit/lines/', [TransitController::class, 'lines'])
    ->name('transit.lines');

Route::get('/transit/all-routes-geojson/', [TransitController::class, 'allRoutesGeoJson'])
    ->name('transit.all-routes-geojson');

Route::get('/transit/routes/{routeId}/', [TransitController::class, 'routeGeoJson'])
    ->whereNumber('routeId')
    ->name('transit.routes.show');

Route::get('/routing/', [RoutingController::class, 'calculate']);
Route::get('search/', [SearchController::class, 'index'])
    ->name('search');