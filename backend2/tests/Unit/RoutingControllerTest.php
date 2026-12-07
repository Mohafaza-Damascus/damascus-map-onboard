<?php

use App\Services\App\DatabaseRoutingService;
use App\Services\App\DatabaseTransitRoutingService;
use Tests\TestCase;

uses(TestCase::class);

it('uses database routing for app car requests even when BRouter is requested', function () {
    $routing = Mockery::mock(DatabaseRoutingService::class);
    $routing->shouldReceive('calculate')
        ->once()
        ->with(
            ['lon' => 36.2, 'lat' => 33.5],
            ['lon' => 36.21, 'lat' => 33.51],
            'car'
        )
        ->andReturn([
            'distance_m' => 1200,
            'duration_s' => 300,
            'geometry' => [
                'type' => 'LineString',
                'coordinates' => [[36.2, 33.5], [36.21, 33.51]],
            ],
            'snapped_start' => [36.2, 33.5],
            'snapped_end' => [36.21, 33.51],
            'instructions' => [],
        ]);

    $this->app->instance(DatabaseRoutingService::class, $routing);
    $this->app->instance(
        DatabaseTransitRoutingService::class,
        Mockery::mock(DatabaseTransitRoutingService::class)
    );

    $this->getJson('/api/routing?mode=car&start_lat=33.5&start_lon=36.2&end_lat=33.51&end_lon=36.21&routing_engine=brouter')
        ->assertOk()
        ->assertJsonPath('mode', 'car')
        ->assertJsonPath('distance_m', 1200)
        ->assertJsonPath('snapped_start', [36.2, 33.5]);
});

it('uses database transit routing for app bus requests', function () {
    $transit = Mockery::mock(DatabaseTransitRoutingService::class);
    $transit->shouldReceive('calculateTransitRoute')
        ->once()
        ->with([36.2, 33.5], [36.21, 33.51])
        ->andReturn([
            'recommended_mode' => 'transit',
            'summary' => 'Bus route',
            'line_name' => 'Bus 1',
            'direction' => 'outbound',
            'cost' => 1000,
            'distance_m' => 1200,
            'duration_s' => 300,
            'walking_distance_m' => 200,
            'walking_duration_s' => 100,
            'bus_distance_m' => 1000,
            'bus_duration_s' => 200,
            'legs' => [],
            'steps' => [],
            'route_geojson' => [
                'type' => 'FeatureCollection',
                'features' => [],
            ],
        ]);

    $this->app->instance(
        DatabaseRoutingService::class,
        Mockery::mock(DatabaseRoutingService::class)
    );
    $this->app->instance(DatabaseTransitRoutingService::class, $transit);

    $this->getJson('/api/routing?mode=transit&start_lat=33.5&start_lon=36.2&end_lat=33.51&end_lon=36.21&routing_engine=auto')
        ->assertOk()
        ->assertJsonPath('mode', 'transit')
        ->assertJsonPath('line_name', 'Bus 1');
});
