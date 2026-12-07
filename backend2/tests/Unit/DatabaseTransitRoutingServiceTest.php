<?php

use App\Services\App\DatabaseTransitRoutingService;
use Tests\TestCase;

uses(TestCase::class);

it('inserts endpoint projections into route geometry in travel order', function () {
    config(['routing.transit.candidates_per_end' => 1]);

    $service = (new ReflectionClass(
        DatabaseTransitRoutingService::class
    ))->newInstanceWithoutConstructor();

    $routes = [
        1 => [
            'coordinates' => [[36.0, 33.5], [36.01, 33.5]],
            'cumulative' => [0.0, 930.0],
            'distance' => 930.0,
        ],
    ];

    $method = new ReflectionMethod(
        DatabaseTransitRoutingService::class,
        'addEndpointProjections'
    );
    $arguments = [&$routes, [[36.005, 33.501]]];
    $method->invokeArgs($service, $arguments);

    expect(count($routes[1]['coordinates']))->toBe(3)
        ->and($routes[1]['coordinates'][1][0])->toBeGreaterThan(36.004)
        ->toBeLessThan(36.006)
        ->and($routes[1]['coordinates'][1][1])->toBe(33.5)
        ->and($routes[1]['projected_indices'])->toBe([1])
        ->and($routes[1]['cumulative'][1])
        ->toBeLessThan($routes[1]['cumulative'][2]);
});

it('prefers reachable intersections for alighting over arbitrary projections', function () {
    config([
        'routing.transit.candidates_per_end' => 3,
        'routing.transit.max_crow_access_metres' => 1500,
    ]);

    $service = (new ReflectionClass(
        DatabaseTransitRoutingService::class
    ))->newInstanceWithoutConstructor();

    $method = new ReflectionMethod(
        DatabaseTransitRoutingService::class,
        'ends'
    );
    $result = $method->invoke(
        $service,
        [36.0, 33.5],
        [
            [
                'route_id' => 1,
                'coordinate' => [36.0001, 33.5],
                'is_intersection' => false,
                'is_destination_projection' => true,
                'measure' => 1000.0,
            ],
            [
                'route_id' => 1,
                'coordinate' => [36.00005, 33.5],
                'is_intersection' => true,
                'measure' => 900.0,
            ],
            [
                'route_id' => 1,
                'coordinate' => [36.0002, 33.5],
                'is_intersection' => true,
                'measure' => 1100.0,
            ],
        ],
        true
    );

    expect($result)->toHaveCount(1)
        ->and($result[0]['is_intersection'])->toBeTrue()
        ->and($result[0]['measure'])->toBe(1100.0);
});
