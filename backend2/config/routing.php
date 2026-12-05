<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Routing Engine
    |--------------------------------------------------------------------------
    */

    'engine' => env('ROUTING_ENGINE', 'brouter'),

    /*
    |--------------------------------------------------------------------------
    | Geographic Bounds
    |--------------------------------------------------------------------------
    */

    'car_bounds' => [
        36.18,
        33.43,
        36.38,
        33.58,
    ],

    'car_max_snap_metres' => 500,

    'walk_profile' => 'shortest',

    'walk_bounds' => [
        36.18,
        33.43,
        36.38,
        33.58,
    ],

    'walk_max_snap_metres' => 100,

    /*
    |--------------------------------------------------------------------------
    | Transit Routing
    |--------------------------------------------------------------------------
    */

    'transit' => [
        'max_routes_scanned' => (int) env('TRANSIT_MAX_ROUTES_SCANNED', 120),

        'candidates_per_end' => (int) env('TRANSIT_CANDIDATES_PER_END', 3),

        'max_walking_pairs' => (int) env('TRANSIT_MAX_WALKING_PAIRS', 6),

        'max_crow_access_metres' => (float) env('TRANSIT_MAX_CROW_ACCESS_METRES', 1500),

        'min_ride_metres' => (float) env('TRANSIT_MIN_RIDE_METRES', 100),

        'min_walk_saving_metres' => (float) env('TRANSIT_MIN_WALK_SAVING_METRES', 400),

        'circular_gap_metres' => (float) env('TRANSIT_CIRCULAR_GAP_METRES', 150),

        'default_bus_speed_kmh' => (float) env('TRANSIT_DEFAULT_BUS_SPEED_KMH', 18),

        'transfer_penalty_seconds' => (float) env('TRANSIT_TRANSFER_PENALTY_SECONDS', 300),

        'max_ride_detour_ratio' => (float) env('TRANSIT_MAX_RIDE_DETOUR_RATIO', 4),

        'boarding_spacing_metres' => (float) env('TRANSIT_BOARDING_SPACING_METRES', 250),

        'max_boarding_snap_metres' => (float) env('TRANSIT_MAX_BOARDING_SNAP_METRES', 2),

        'max_user_snap_metres' => (float) env('TRANSIT_MAX_USER_SNAP_METRES', 30),

        'max_access_walk_metres' => (float) env('TRANSIT_MAX_ACCESS_WALK_METRES', 1800),

        'transfer_crow_metres' => (float) env('TRANSIT_TRANSFER_CROW_METRES', 200),

        'max_transfer_walk_metres' => (float) env('TRANSIT_MAX_TRANSFER_WALK_METRES', 600),

        'max_transfer_pairs' => (int) env('TRANSIT_MAX_TRANSFER_PAIRS', 24),
    ],

];
