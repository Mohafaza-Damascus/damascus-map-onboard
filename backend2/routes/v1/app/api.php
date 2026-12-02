
<?php

use App\Http\Controllers\Api\General\AdminAreaController;
use App\Http\Controllers\Api\General\CategoryController;
use App\Http\Controllers\Api\General\StreetController;
use App\Http\Controllers\Api\General\PlaceController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\App\PlaceSubmissionMediaUploadController;
use App\Http\Controllers\Api\App\PlaceSubmissionController;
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

Route::post('place-submissions/media/', PlaceSubmissionMediaUploadController::class)
    ->middleware('throttle:20,60')
    ->name('app.place-submissions.media');

    Route::prefix('place-submissions')->group(function () {
    Route::get('metadata/', [PlaceSubmissionController::class, 'metadata'])
        ->name('app.place-submissions.metadata');

    Route::post('/', [PlaceSubmissionController::class, 'store'])
        ->middleware('throttle:60,60')
        ->name('app.place-submissions.store');

    Route::get('places/', [PlaceSubmissionController::class, 'index'])
        ->name('app.place-submissions.index');

    Route::get('places/{place}/', [PlaceSubmissionController::class, 'show'])
        ->whereNumber('place')
        ->middleware('throttle:60,60')
        ->name('app.place-submissions.show');

    Route::put('places/{place}/', [PlaceSubmissionController::class, 'update'])
        ->whereNumber('place')
        ->middleware('throttle:60,60')
        ->name('app.place-submissions.update');

    Route::patch('places/{place}/', [PlaceSubmissionController::class, 'update'])
        ->whereNumber('place')
        ->middleware('throttle:60,60')
        ->name('app.place-submissions.partial-update');
});