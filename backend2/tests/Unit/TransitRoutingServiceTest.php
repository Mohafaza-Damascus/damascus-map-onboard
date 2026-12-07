<?php

use App\Services\App\TransitRoutingService;
use Tests\TestCase;

uses(TestCase::class);

it('projects route points without requiring a service instance', function () {
    $project = new ReflectionMethod(TransitRoutingService::class, 'project');
    $result = $project->invoke(
        null,
        [36.1, 33.5],
        [36.0, 33.5],
        [36.2, 33.5],
        0,
        0.0
    );

    expect($result['coordinate'][0])->toBeGreaterThan(36.099)
        ->toBeLessThan(36.101)
        ->and($result['offset'])->toBeLessThan(0.01);
});
