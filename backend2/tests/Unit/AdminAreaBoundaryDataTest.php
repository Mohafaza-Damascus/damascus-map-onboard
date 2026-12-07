<?php

use App\Support\Geometry;

it('calculates bounds across nested polygon coordinates', function () {
    expect(Geometry::bounds([
        'type' => 'MultiPolygon',
        'coordinates' => [
            [[[36.1, 33.2], [36.4, 33.5], [36.1, 33.2]]],
            [[[36.0, 33.3], [36.6, 33.7], [36.0, 33.3]]],
        ],
    ]))->toBe([36.0, 33.2, 36.6, 33.7]);
});

it('contains the reconciled QGIS neighborhood hierarchy', function () {
    $data = json_decode(
        file_get_contents(dirname(__DIR__, 2).'/database/seeders/data/damascus_admin_areas.geojson'),
        true,
        512,
        JSON_THROW_ON_ERROR
    );
    $features = collect($data['features']);
    $areas = $features->keyBy('properties.id');

    expect($features)->toHaveCount(118)
        ->and($features->where('properties.level', 8))->toHaveCount(6)
        ->and($features->where('properties.level', 9))->toHaveCount(16)
        ->and($features->where('properties.level', 10))->toHaveCount(96)
        ->and($areas->has(352))->toBeFalse()
        ->and($areas->has(407))->toBeFalse()
        ->and($areas->has(422))->toBeFalse()
        ->and($areas->has(458))->toBeFalse()
        ->and($areas->get(462)['properties']['parent_id'])->toBe(361)
        ->and($areas->get(370)['properties']['boundary_source']['object_ids'])->toHaveCount(2)
        ->and(Geometry::pointInGeometry(
            36.2619498114,
            33.4979384621,
            $areas->get(370)['geometry']
        ))->toBeTrue()
        ->and(Geometry::pointInGeometry(
            36.2209957117,
            33.5266268301,
            $areas->get(462)['geometry']
        ))->toBeTrue();
});
