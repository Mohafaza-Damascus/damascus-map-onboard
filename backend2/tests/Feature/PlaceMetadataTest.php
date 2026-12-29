<?php

use App\Models\AdminArea;
use App\Services\Admin\PlaceService;

it('returns only neighborhoods in place metadata', function () {
    AdminArea::factory()->create(['level' => 8, 'name_ar' => 'قطاع تجريبي']);
    AdminArea::factory()->municipality()->create(['name_ar' => 'بلدية تجريبية']);
    $neighborhood = AdminArea::factory()->neighborhood()->create(['name_ar' => 'حي تجريبي']);

    $adminAreas = app(PlaceService::class)->metadata()['admin_areas'];

    expect($adminAreas)->toBe([
        ['id' => $neighborhood->id, 'name_ar' => 'حي تجريبي'],
    ]);

    expect(app(PlaceService::class)->metadata()['contact_types'])
        ->toContain(['fax', 'فاكس']);
});
