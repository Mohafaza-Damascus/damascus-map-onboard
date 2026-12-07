<?php

namespace App\Services\App;

use App\Models\BusRoute;
use App\Models\Street;
use App\Services\Admin\BRouterService;
use Illuminate\Support\Facades\Log;
use Throwable;

class TransitRoutingService
{
    private const EARTH_RADIUS = 6371000;

    public function __construct(
        private readonly BRouterService $bRouterService,
    ) {
    }

    /**
     * Calculate transit route using BRouter and active bus routes.
     *
     * This follows Django's candidate-based algorithm:
     * - Project start/end onto route segments.
     * - Prefer the longest useful bus ride.
     * - Validate access distance and detour.
     * - Verify walking access and egress through BRouter.
     * - Keep route diversity when shortlisting candidates.
     */
    public function calculateTransitRoute(array $start, array $end): array
    {
        $start = $this->normalizePoint($start);
        $end = $this->normalizePoint($end);

        // Direct walking route is also used as the fallback and alternative.
        $direct = $this->bRouterService->calculateWalkingRoute(
            [$start['lon'], $start['lat']],
            [$end['lon'], $end['lat']]
        );

        $maxAccess = (float) config(
            'routing.transit.max_crow_access_metres',
            1500
        );

        $perEnd = (int) config(
            'routing.transit.candidates_per_end',
            3
        );

        $ranked = [];

        $routes = BusRoute::query()
            ->where('is_active', true)
            ->whereHas('bus', function ($query) {
                $query->where('is_active', true);
            })
            ->with('bus')
            ->orderBy('id')
            ->limit((int) config('routing.transit.max_routes_scanned', 120))
            ->get();

        foreach ($routes as $route) {
            $geometry = $route->lineString;

            if (is_string($geometry)) {
                $geometry = json_decode($geometry, true);
            }

            if (!is_array($geometry)) {
                $this->diagnostic($route->id, 'invalid_geometry');
                continue;
            }

            if (($geometry['type'] ?? null) !== 'LineString') {
                $this->diagnostic(
                    $route->id,
                    'unsupported_geometry_type',
                    ['geometry_type' => $geometry['type'] ?? null]
                );

                continue;
            }

            try {
                $coordinates = $this->normalizeCoordinates(
                    $geometry['coordinates'] ?? []
                );
            } catch (Throwable) {
                $this->diagnostic($route->id, 'invalid_geometry');
                continue;
            }

            if (count($coordinates) < 2) {
                $this->diagnostic(
                    $route->id,
                    'geometry_too_short',
                    ['points' => count($coordinates)]
                );

                continue;
            }

            $cumulative = $this->cumulative($coordinates);
            $total = $cumulative[count($cumulative) - 1];

            $minimumRide = (float) config(
                'routing.transit.min_ride_metres',
                100
            );

            if ($total < $minimumRide) {
                $this->diagnostic(
                    $route->id,
                    'route_too_short',
                    ['route_metres' => round($total)]
                );

                continue;
            }

            $boards = self::nearestCandidates(
                [$start['lon'], $start['lat']],
                $coordinates,
                $cumulative,
                $perEnd
            );

            $alights = self::nearestCandidates(
                [$end['lon'], $end['lat']],
                $coordinates,
                $cumulative,
                $perEnd
            );

            $circularGap = (float) config(
                'routing.transit.circular_gap_metres',
                150
            );

            $circular = self::distance(
                $coordinates[0],
                $coordinates[count($coordinates) - 1]
            ) <= $circularGap;

            $rejectionCounts = [
                'ride_too_short_or_wrong_order' => 0,
                'access_too_far' => 0,
                'excessive_detour' => 0,
            ];

            $accepted = 0;

            foreach ($boards as $board) {
                foreach ($alights as $alight) {
                    $ride = $alight['measure'] - $board['measure'];

                    if ($circular && $ride <= 0) {
                        $ride += $total;
                    }

                    if ($ride < $minimumRide) {
                        $rejectionCounts['ride_too_short_or_wrong_order']++;
                        continue;
                    }

                    if (
                        $board['offset'] > $maxAccess ||
                        $alight['offset'] > $maxAccess
                    ) {
                        $rejectionCounts['access_too_far']++;
                        continue;
                    }

                    $detour = $ride / max(
                        self::distance(
                            $board['coordinate'],
                            $alight['coordinate']
                        ),
                        1
                    );

                    $maxDetour = (float) config(
                        'routing.transit.max_ride_detour_ratio',
                        4
                    );

                    if ($detour > $maxDetour) {
                        $rejectionCounts['excessive_detour']++;
                        continue;
                    }

                    $accepted++;

                    // Longest useful onboard segment has first priority.
                    $ranked[] = [
                        'sort' => [
                            -$ride,
                            $board['offset'] + $alight['offset'],
                            $detour,
                        ],
                        'route' => $route,
                        'coordinates' => $coordinates,
                        'circular' => $circular,
                        'board' => $board,
                        'alight' => $alight,
                        'ride' => $ride,
                    ];
                }
            }

            $this->diagnostic(
                $route->id,
                'projected_candidates',
                [
                    'accepted' => $accepted,
                    'rejected' => $rejectionCounts,
                    'direction' => $route->direction,
                    'circular' => $circular,
                ]
            );
        }

        // Sort all candidates by the Django priority tuple.
        usort($ranked, function ($a, $b) {
            return $a['sort'] <=> $b['sort'];
        });

        // Retain route diversity before filling remaining shortlist slots.
        $diverse = [];
        $seenRoutes = [];

        foreach ($ranked as $candidate) {
            $routeId = $candidate['route']->id;

            if (isset($seenRoutes[$routeId])) {
                continue;
            }

            $diverse[] = $candidate;
            $seenRoutes[$routeId] = true;
        }

        $shortlisted = $diverse;

        foreach ($ranked as $candidate) {
            if (count($shortlisted) >= count($diverse) + count($ranked)) {
                break;
            }

            $alreadyIncluded = false;

            foreach ($shortlisted as $existing) {
                if (
                    $existing['route']->id === $candidate['route']->id &&
                    $existing['board']['measure'] === $candidate['board']['measure'] &&
                    $existing['alight']['measure'] === $candidate['alight']['measure']
                ) {
                    $alreadyIncluded = true;
                    break;
                }
            }

            if (!$alreadyIncluded) {
                $shortlisted[] = $candidate;
            }
        }

        $shortlisted = array_slice(
            $shortlisted,
            0,
            (int) config('routing.transit.max_walking_pairs', 6)
        );

        $best = null;

        foreach ($shortlisted as $candidate) {
            $route = $candidate['route'];
            $board = $candidate['board'];
            $alight = $candidate['alight'];
            $ride = $candidate['ride'];

            try {
                $access = $this->bRouterService->calculateWalkingRoute(
                    [$start['lon'], $start['lat']],
                    [
                        $board['coordinate'][0],
                        $board['coordinate'][1],
                    ]
                );

                $egress = $this->bRouterService->calculateWalkingRoute(
                    [
                        $alight['coordinate'][0],
                        $alight['coordinate'][1],
                    ],
                    [$end['lon'], $end['lat']]
                );
            } catch (Throwable $exception) {
                $this->diagnostic(
                    $route->id,
                    'walking_access_failed',
                    ['message' => $exception->getMessage()]
                );

                continue;
            }

            $routeDistance = (float) $route->distance;
            $tripTime = (int) $route->trip_time;

            $defaultSpeed = (float) config(
                'routing.transit.default_bus_speed_kmh',
                18
            );

            if ($tripTime > 0 && $routeDistance > 0) {
                $busSeconds = (
                    $tripTime * 60 * $ride
                ) / $routeDistance;
            } else {
                $busSeconds = $ride / ($defaultSpeed / 3.6);
            }

            $walkingDistance =
                (float) $access['distance_m'] +
                (float) $egress['distance_m'];

            $generalized =
                (float) $access['duration_s'] +
                (float) $egress['duration_s'] +
                $busSeconds +
                (float) config(
                    'routing.transit.transfer_penalty_seconds',
                    300
                );

            // Prefer longest bus ride, then less walking, then shorter time.
            $priority = [
                -$ride,
                $walkingDistance,
                $generalized,
            ];

            $busCoordinates = $this->routeSegment(
                $candidate['coordinates'],
                $board,
                $alight,
                $candidate['circular']
            );

            $result = [
                'priority' => $priority,
                'generalized' => $generalized,
                'walking_distance' => $walkingDistance,
                'bus_seconds' => $busSeconds,
                'route' => $route,
                'board' => $board,
                'alight' => $alight,
                'ride' => $ride,
                'access' => $access,
                'egress' => $egress,
                'bus_coordinates' => $busCoordinates,
            ];

            if (
                $best === null ||
                $result['priority'] < $best['priority']
            ) {
                $best = $result;
            }
        }

        $directLeg = $this->walkLeg($direct);

        if ($best === null) {
            $this->diagnostic(
                null,
                'no_viable_transit',
                [
                    'ranked' => count($ranked),
                    'shortlisted' => count($shortlisted),
                ]
            );

            return [
                'recommended_mode' => 'walk',
                'summary' => 'المشي هو الخيار الأنسب لهذه الرحلة',
                'distance_m' => $direct['distance_m'],
                'duration_s' => $direct['duration_s'],
                'walking_distance_m' => $direct['distance_m'],
                'walking_duration_s' => $direct['duration_s'],
                'cost' => 0,
                'legs' => [$directLeg],
                'route_geojson' => $directLeg['geojson'],
            ];
        }

        $route = $best['route'];
        $board = $best['board'];
        $alight = $best['alight'];
        $ride = $best['ride'];
        $access = $best['access'];
        $egress = $best['egress'];
        $busSeconds = $best['bus_seconds'];
        $walkingDistance = $best['walking_distance'];

        $boardingLabel = $this->describeLocation(
            $board['coordinate'][0],
            $board['coordinate'][1]
        );

        $alightingLabel = $this->describeLocation(
            $alight['coordinate'][0],
            $alight['coordinate'][1]
        );

        $legs = [
            $this->walkLeg($access),
            [
                'mode' => 'bus',
                'distance_m' => round($ride, 1),
                'duration_seconds' => round($busSeconds, 1),
                'geojson' => $this->feature(
                    [
                        'type' => 'LineString',
                        'coordinates' => $best['bus_coordinates'],
                    ],
                    'bus',
                    '#D99432'
                ),
                'boarding' => $board['coordinate'],
                'alighting' => $alight['coordinate'],
                'boarding_label' => $boardingLabel,
                'alighting_label' => $alightingLabel,
            ],
            $this->walkLeg($egress),
        ];

        $steps = [
            [
                'instruction' => "امشِ إلى نقطة الصعود المقترحة في {$boardingLabel}",
                'icon' => 'walk',
                'duration_mins' => round($access['duration_s'] / 60),
            ],
            [
                'instruction' => "اركب {$route->bus->name} باتجاه المسار المحدد، ثم انزل عند نقطة النزول المقترحة في {$alightingLabel}",
                'icon' => 'bus',
                'duration_mins' => round($busSeconds / 60),
            ],
            [
                'instruction' => "تابع مشياً إلى الوجهة من {$alightingLabel}",
                'icon' => 'walk',
                'duration_mins' => round($egress['duration_s'] / 60),
            ],
        ];

        // Actual journey duration excludes the generalized transfer penalty.
        $duration =
            (float) $access['duration_s'] +
            $busSeconds +
            (float) $egress['duration_s'];

        $this->diagnostic(
            $route->id,
            'selected',
            [
                'direction' => $route->direction,
                'walking_metres' => round($walkingDistance),
                'riding_metres' => round($ride),
            ]
        );

        return [
            'recommended_mode' => 'transit',
            'summary' => "باص / سرفيس {$route->bus->name}",
            'line_name' => $route->bus->name,
            'direction' => $route->direction,
            'cost' => (float) $route->bus->new_price,
            'distance_m' => $walkingDistance + $ride,
            'duration_s' => $duration,
            'walking_distance_m' => $walkingDistance,
            'walking_duration_s' =>
                (float) $access['duration_s'] +
                (float) $egress['duration_s'],
            'bus_distance_m' => $ride,
            'bus_duration_s' => $busSeconds,
            'boarding' => $board['coordinate'],
            'alighting' => $alight['coordinate'],
            'boarding_label' => $boardingLabel,
            'alighting_label' => $alightingLabel,
            'boarding_safety_verified' => false,
            'waiting_time_minutes' => null,
            'steps' => $steps,
            'legs' => $legs,
            'route_geojson' => $legs[1]['geojson'],
            'alternatives' => [
                [
                    'mode' => 'walk',
                    'summary' => 'المشي المباشر',
                    'distance_m' => $direct['distance_m'],
                    'duration_s' => $direct['duration_s'],
                    'legs' => [$directLeg],
                ],
            ],
        ];
    }

    /**
     * Return a human-readable street label near a coordinate.
     */
    public static function describeLocation(
        float $lon,
        float $lat,
        string $fallback = 'الموقع المقترح'
    ): string {
        $streets = Street::query()
            ->where('is_active', true)
            ->whereNotNull('geometry')
            ->limit(5000)
            ->get(['name_ar', 'geometry']);

        $nearestName = null;
        $nearestDistance = INF;

        foreach ($streets as $street) {
            $geometry = $street->geometry;

            if (is_string($geometry)) {
                $geometry = json_decode($geometry, true);
            }

            if (!is_array($geometry)) {
                continue;
            }

            $type = $geometry['type'] ?? null;
            $coordinates = $geometry['coordinates'] ?? [];

            $lines = match ($type) {
                'LineString' => [$coordinates],
                'MultiLineString' => $coordinates,
                default => [],
            };

            foreach ($lines as $line) {
                if (!is_array($line) || count($line) < 2) {
                    continue;
                }

                for ($i = 0; $i < count($line) - 1; $i++) {
                    $a = $line[$i];
                    $b = $line[$i + 1];

                    if (
                        !is_array($a) ||
                        !is_array($b) ||
                        count($a) < 2 ||
                        count($b) < 2
                    ) {
                        continue;
                    }

                    $projection = self::project(
                        [$lon, $lat],
                        [(float) $a[0], (float) $a[1]],
                        [(float) $b[0], (float) $b[1]],
                        0,
                        0
                    );

                    if ($projection['offset'] < $nearestDistance) {
                        $nearestDistance = $projection['offset'];
                        $nearestName = $street->name_ar;
                    }
                }
            }
        }

        if ($nearestName === null || $nearestDistance > 180) {
            return $fallback;
        }

        $name = trim((string) $nearestName);

        if (str_starts_with($name, 'شارع ')) {
            $name = mb_substr($name, mb_strlen('شارع '));
        }

        return "شارع {$name}";
    }

    private function normalizePoint(array $point): array
    {
        $lon = $point['lon'] ?? $point[0] ?? null;
        $lat = $point['lat'] ?? $point[1] ?? null;

        if (
            !is_numeric($lon) ||
            !is_numeric($lat) ||
            !is_finite((float) $lon) ||
            !is_finite((float) $lat)
        ) {
            throw new \InvalidArgumentException('Invalid coordinate.');
        }

        $lon = (float) $lon;
        $lat = (float) $lat;

        if ($lon < -180 || $lon > 180 || $lat < -90 || $lat > 90) {
            throw new \InvalidArgumentException('Invalid coordinate.');
        }

        return ['lon' => $lon, 'lat' => $lat];
    }

    private function normalizeCoordinates(array $coordinates): array
    {
        $normalized = [];

        foreach ($coordinates as $point) {
            if (
                !is_array($point) ||
                count($point) < 2 ||
                !is_numeric($point[0]) ||
                !is_numeric($point[1])
            ) {
                throw new \InvalidArgumentException('Invalid route coordinate.');
            }

            $lon = (float) $point[0];
            $lat = (float) $point[1];

            if (
                !is_finite($lon) ||
                !is_finite($lat) ||
                $lon < -180 ||
                $lon > 180 ||
                $lat < -90 ||
                $lat > 90
            ) {
                throw new \InvalidArgumentException('Invalid route coordinate.');
            }

            $normalized[] = [$lon, $lat];
        }

        return $normalized;
    }

    private static function distance(array $a, array $b): float
    {
        $lat1 = deg2rad($a[1]);
        $lat2 = deg2rad($b[1]);

        $dLat = deg2rad($b[1] - $a[1]);
        $dLon = deg2rad($b[0] - $a[0]);

        $value =
            sin($dLat / 2) ** 2 +
            cos($lat1) * cos($lat2) * sin($dLon / 2) ** 2;

        return 2 * self::EARTH_RADIUS * asin(
            min(1, sqrt($value))
        );
    }

    private function cumulative(array $coordinates): array
    {
        $values = [0.0];

        for ($i = 0; $i < count($coordinates) - 1; $i++) {
            $values[] =
                $values[$i] +
                self::distance($coordinates[$i], $coordinates[$i + 1]);
        }

        return $values;
    }

    private static function project(
        array $point,
        array $a,
        array $b,
        int $segment,
        float $before
    ): array {
        $lat0 = deg2rad($point[1]);

        $scaleX = cos($lat0) * 111320;

        $px = ($point[0] - $a[0]) * $scaleX;
        $py = ($point[1] - $a[1]) * 110540;

        $bx = ($b[0] - $a[0]) * $scaleX;
        $by = ($b[1] - $a[1]) * 110540;

        $denominator = ($bx * $bx) + ($by * $by);

        $fraction = $denominator > 0
            ? max(0, min(1, (($px * $bx) + ($py * $by)) / $denominator))
            : 0;

        $coordinate = [
            $a[0] + (($b[0] - $a[0]) * $fraction),
            $a[1] + (($b[1] - $a[1]) * $fraction),
        ];

        $segmentLength = self::distance($a, $b);

        return [
            'coordinate' => $coordinate,
            'segment' => $segment,
            'fraction' => $fraction,
            'measure' => $before + ($segmentLength * $fraction),
            'offset' => self::distance($point, $coordinate),
        ];
    }

    public static function nearestCandidates(
        array $point,
        array $coordinates,
        array $cumulative,
        int $limit
    ): array {
        $candidates = [];

        for ($i = 0; $i < count($coordinates) - 1; $i++) {
            $candidates[] = self::project(
                $point,
                $coordinates[$i],
                $coordinates[$i + 1],
                $i,
                $cumulative[$i]
            );
        }

        usort(
            $candidates,
            fn ($a, $b) => $a['offset'] <=> $b['offset']
        );

        $selected = [];

        foreach ($candidates as $candidate) {
            $separated = true;

            foreach ($selected as $existing) {
                if (
                    abs(
                        $candidate['measure'] -
                        $existing['measure']
                    ) < 100
                ) {
                    $separated = false;
                    break;
                }
            }

            if (!$separated) {
                continue;
            }

            $selected[] = $candidate;

            if (count($selected) >= $limit) {
                break;
            }
        }

        return $selected;
    }

    private function routeSegment(
        array $coordinates,
        array $board,
        array $alight,
        bool $circular
    ): array {
        $segment = [$board['coordinate']];

        if (
            !$circular ||
            $alight['measure'] > $board['measure']
        ) {
            for (
                $i = $board['segment'] + 1;
                $i <= $alight['segment'];
                $i++
            ) {
                if (isset($coordinates[$i])) {
                    $segment[] = $coordinates[$i];
                }
            }
        } else {
            for (
                $i = $board['segment'] + 1;
                $i < count($coordinates);
                $i++
            ) {
                $segment[] = $coordinates[$i];
            }

            for ($i = 1; $i <= $alight['segment']; $i++) {
                if (isset($coordinates[$i])) {
                    $segment[] = $coordinates[$i];
                }
            }
        }

        $segment[] = $alight['coordinate'];

        return $segment;
    }

    private function walkLeg(array $route): array
    {
        return [
            'mode' => 'walk',
            'distance_m' => round((float) $route['distance_m'], 1),
            'duration_seconds' => round((float) $route['duration_s'], 1),
            'geojson' => $this->feature(
                $route['geometry'],
                'walk',
                '#2684C7'
            ),
        ];
    }

    private function feature(
        array $geometry,
        string $mode,
        string $color
    ): array {
        return [
            'type' => 'Feature',
            'geometry' => $geometry,
            'properties' => [
                'mode' => $mode,
                'leg_type' => $mode,
                'color' => $color,
            ],
        ];
    }

    private function diagnostic(
        int|string|null $routeId,
        string $reason,
        array $details = []
    ): void {
        if (!config('app.debug')) {
            return;
        }

        Log::warning('transit_candidate', [
            'route_id' => $routeId,
            'reason' => $reason,
            'details' => $details,
        ]);
    }
}
