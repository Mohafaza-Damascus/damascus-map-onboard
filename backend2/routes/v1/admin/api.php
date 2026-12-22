<?php

use App\Http\Controllers\Api\Admin\PlaceController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\Admin\PlaceMediaUploadController;
use App\Http\Controllers\Api\Admin\MapAssetController;
use App\Http\Controllers\Api\Admin\PlaceSubmissionMediaUploadController;
use App\Http\Controllers\Api\Admin\PlaceSubmissionController;
use App\Http\Controllers\Api\Admin\BusController;
use App\Http\Controllers\Api\Admin\StatsController;

Route::get('admin/stats', [StatsController::class, 'index'])
    ->name('admin.stats');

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
Route::prefix('admin/routes')->group(function () {

    Route::get('/', [BusController::class, 'index'])
    ->name('admin.routes.index');

    // عرض المسارات النشطة مع الهندسة للخريطة.
    Route::get('map', [BusController::class, 'routesMap'])
        ->name('admin.routes.map');

    // معاينة المسار باستخدام BRouter.
    Route::post('preview', [BusController::class, 'preview'])
        ->name('admin.routes.preview');

    // المسار القديم البديل لمعاينة BRouter.
    Route::post('brouter-waypoints', [BusController::class, 'preview'])
        ->name('admin.routes.brouter-waypoints');

    // إنشاء باص جديد مع أول مسار.
    Route::post('/', [BusController::class, 'store'])
        ->name('admin.routes.store');

    // إضافة اتجاه جديد لباص موجود.
    Route::post('buses/{busId}/routes', [BusController::class, 'addDirection'])
        ->whereNumber('busId')
        ->name('admin.routes.buses.routes.store');

    // تعطيل باص وجميع مساراته.
    Route::delete('buses/{busId}', [BusController::class, 'destroyBus'])
        ->whereNumber('busId')
        ->name('admin.routes.buses.destroy');

    // تعديل مسار.
    Route::put('{routeId}', [BusController::class, 'update'])
        ->whereNumber('routeId')
        ->name('admin.routes.update');

    // تعطيل مسار.
    Route::delete('{routeId}', [BusController::class, 'destroyRoute'])
        ->whereNumber('routeId')
        ->name('admin.routes.destroy');
    
    // جلب جميع إصدارات مسارات باص حسب الاتجاه.
    Route::get('buses/{busId}/routes', [BusController::class, 'busRouteVersions'])
        ->whereNumber('busId')
        ->name('admin.routes.buses.routes.index');
        
    // تفعيل أو تعطيل إصدار معين.
Route::patch('{routeId}/status', [BusController::class, 'updateRouteStatus'])
    ->whereNumber('routeId')
    ->name('admin.routes.status');
});
