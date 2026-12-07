<?php

namespace App\Services\App;

use App\Exceptions\DatabaseRoutingError;
use App\Models\BusRoute;
use App\Services\App\TransitRoutingService;
use App\Support\RoutingCache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class DatabaseTransitRoutingService
{
    private const EARTH_RADIUS = 6371000;

    private const WALK_COLOR = '#2684C7';
    private const BUS_COLOR = '#D99432';

    public function __construct(
        private readonly DatabaseRoutingService $databaseRoutingService
    ) {
    }

    /**
     * حساب مسار النقل العام باستخدام شبكة PostgreSQL.
     */
    public function calculateTransitRoute(array $start, array $end): array
    {
        $start = $this->validatePoint($start);
        $end = $this->validatePoint($end);

        if ($this->distance($start, $end) < 0.01) {
            throw new DatabaseRoutingError(
                'empty_route',
                'نقطتا البداية والنهاية متطابقتان'
            );
        }

        $direct = $this->walk($start, $end);

        $routes = $this->loadRoutes();

        if (!$routes) {
            return $this->walkingFallback($direct);
        }

        $this->addEndpointProjections($routes, [$start]);
        $this->addEndpointProjections($routes, [$end], true);
        $this->addIntersectionProjections($routes, $end);

        $candidates = $this->boardingCandidates($routes);

        if (!$candidates) {
            return $this->walkingFallback($direct);
        }

        $startCandidates = $this->ends($start, $candidates);
        $endCandidates = $this->ends(
            $end,
            $candidates,
            true
        );

        if (!$startCandidates || !$endCandidates) {
            return $this->walkingFallback($direct);
        }

        $graph = [];
        $nodes = [];
        $nextNodeId = 1;

        foreach ($candidates as $candidate) {
            $id = $nextNodeId++;

            $candidate['node_id'] = $id;

            $nodes[$id] = $candidate;
        }

/*
 * ربط نقاط الصعود والنزول مع العقد التي أنشأناها.
 */
$candidateByKey = [];

foreach ($nodes as $id => $candidate) {
    $key = $candidate['route_id'].':'.$candidate['index'];

    $candidateByKey[$key] = $id;
}

foreach ($startCandidates as &$candidate) {
    $key = $candidate['route_id'].':'.$candidate['index'];

    $candidate['node_id'] = $candidateByKey[$key] ?? null;
}
unset($candidate);

foreach ($endCandidates as &$candidate) {
    $key = $candidate['route_id'].':'.$candidate['index'];

    $candidate['node_id'] = $candidateByKey[$key] ?? null;
}
unset($candidate);

        /*
         * إنشاء مقاطع الركوب على كل خط.
         *
         * كل حافة تمثل رحلة مباشرة بين نقطتين على الخط نفسه،
         * حتى لا نحتاج إلى تقسيم رحلة الباص إلى عدة مقاطع ركوب.
         */
        $this->addRideEdges(
            $graph,
            $nodes,
            $routes
        );

/*
 * إضافة حواف المشي المؤجلة من نقطة البداية إلى نقاط الصعود.
 */
$source = 0;
$target = -1;

$graph[$source] = [];

foreach ($startCandidates as $candidate) {
    $nodeId = $candidate['node_id'] ?? null;

    if ($nodeId === null) {
        continue;
    }

    $offset = $this->distance(
        $start,
        $candidate['coordinate']
    );

    if ($offset < 1.0) {
        $this->addEdge(
            $graph,
            $source,
            $nodeId,
            ['type' => 'connector'],
            0.0
        );

        continue;
    }

    $this->addEdge(
        $graph,
        $source,
        $nodeId,
        [
            'type' => 'pending_walk',
            'from' => $start,
            'to' => $candidate['coordinate'],
            'transfer' => false,
            'kind' => 'access',
        ],
        0.0
    );
}

/*
 * إضافة حواف المشي المؤجلة من نقاط النزول إلى الوجهة.
 */
foreach ($endCandidates as $candidate) {
    $nodeId = $candidate['node_id'] ?? null;

    if ($nodeId === null) {
        continue;
    }

    $offset = $this->distance(
        $candidate['coordinate'],
        $end
    );

    if ($offset < 1.0) {
        $this->addEdge(
            $graph,
            $nodeId,
            $target,
            ['type' => 'connector'],
            0.0
        );

        continue;
    }

    $this->addEdge(
        $graph,
        $nodeId,
        $target,
        [
            'type' => 'pending_walk',
            'from' => $candidate['coordinate'],
            'to' => $end,
            'transfer' => false,
            'kind' => 'egress',
        ],
        0.0
    );
}


        /*
         * إضافة انتقالات المشي بين خطوط الباص المختلفة.
         */
        $this->addTransferEdges(
            $graph,
            $nodes,
            $routes
        );

        /*
         * البحث عن أفضل مسار باستخدام Dijkstra.
         *
         * لا يسمح بركوب باصين متتاليين دون مقطع مشي بينهما.
         * كما لا يقبل الوصول إلى الوجهة دون استخدام باص واحد على الأقل.
         */
        $path = $this->shortestPath(
            $graph,
            $source,
            $target
        );

        if (!$path) {
            return $this->walkingFallback($direct);
        }

        return $this->buildResult(
            $path,
            $direct
        );
    }

    /**
     * التحقق من الإحداثيات.
     *
     * المدخلات هنا [longitude, latitude].
     */
    private function validatePoint(array $point): array
    {
        if (
            !isset($point[0], $point[1]) ||
            !is_numeric($point[0]) ||
            !is_numeric($point[1])
        ) {
            throw new DatabaseRoutingError(
                'invalid_coordinates',
                'إحداثيات البداية أو النهاية غير صالحة'
            );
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
            throw new DatabaseRoutingError(
                'invalid_coordinates',
                'إحداثيات البداية أو النهاية غير صالحة'
            );
        }

        return [$lon, $lat];
    }

    /**
     * جلب خطوط النقل الفعالة.
     */
    private function loadRoutes(): array
    {
        $limit = (int) config(
            'routing.transit.max_routes_scanned',
            120
        );

        $records = BusRoute::query()
            ->where('bus_routes.is_active', true)
            ->whereHas(
                'bus',
                fn ($query) => $query->where('is_active', true)
            )
            ->with('bus')
            ->orderBy('bus_routes.id')
            ->limit($limit)
            ->get();

        $routes = [];

        foreach ($records as $route) {
            $geometry = $route->lineString;

            if (
                !is_array($geometry) ||
                ($geometry['type'] ?? null) !== 'LineString'
            ) {
                $this->diagnostic(
                    $route->id,
                    'invalid_geometry'
                );

                continue;
            }

            $coordinates = $this->normalizeCoordinates(
                $geometry['coordinates'] ?? null
            );

            if ($coordinates === null || count($coordinates) < 2) {
                $this->diagnostic(
                    $route->id,
                    'geometry_too_short'
                );

                continue;
            }

            $cumulative = $this->cumulative($coordinates);
            $total = (float) end($cumulative);

            if (
                $total < (float) config(
                    'routing.transit.min_ride_metres',
                    100
                )
            ) {
                continue;
            }

            $routes[(int) $route->id] = [
                'model' => $route,
                'id' => (int) $route->id,
                'bus_id' => (int) $route->bus_id,
                'coordinates' => $coordinates,
                'cumulative' => $cumulative,
                'distance' => $total,
                'candidates' => [],
            ];
        }

        return $routes;
    }

    /**
     * التحقق من إحداثيات هندسة الخط.
     */
    private function normalizeCoordinates(mixed $coordinates): ?array
    {
        if (!is_array($coordinates)) {
            return null;
        }

        $result = [];

        foreach ($coordinates as $point) {
            if (
                !is_array($point) ||
                !isset($point[0], $point[1]) ||
                !is_numeric($point[0]) ||
                !is_numeric($point[1])
            ) {
                return null;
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
                return null;
            }

            $result[] = [$lon, $lat];
        }

        return $result;
    }

    /**
     * حساب المسافة التراكمية على الخط.
     */
    private function cumulative(array $coordinates): array
    {
        $result = [0.0];

        for ($i = 0; $i < count($coordinates) - 1; $i++) {
            $result[] = $result[$i] + $this->distance(
                $coordinates[$i],
                $coordinates[$i + 1]
            );
        }

        return $result;
    }

    /**
     * إنشاء نقاط الصعود والنزول المؤهلة على خطوط الباص.
     *
     * النقطة لا تعتمد فقط على وجود رأس هندسي في الخط،
     * بل يجب أن تكون قريبة من حافة مشي في شبكة الطرق.
     */
    private function boardingCandidates(array &$routes): array
    {
        $spacing = (float) config(
            'routing.transit.boarding_spacing_metres',
            250
        );

        $maxSnap = (float) config(
            'routing.transit.max_boarding_snap_metres',
            2
        );

        $routeData = [];

        foreach ($routes as $routeId => $route) {
            $coordinates = $route['coordinates'];
            $cumulative = $route['cumulative'];

            $selected = [];
            $lastMeasure = null;
            $projectedIndices = array_fill_keys(
                $route['projected_indices'] ?? [],
                true
            );
            $intersectionIndices = array_fill_keys(
                $route['intersection_indices'] ?? [],
                true
            );
            $destinationProjectionIndices = array_fill_keys(
                $route['destination_projection_indices'] ?? [],
                true
            );

            foreach ($coordinates as $index => $coordinate) {
                $measure = $cumulative[$index];
                $isProjection = isset($projectedIndices[$index]);

                if (
                    !$isProjection &&
                    $lastMeasure !== null &&
                    ($measure - $lastMeasure) < min($spacing, 100)
                ) {
                    continue;
                }

                $selected[] = [
    'route_id' => $routeId,
    'bus_id' => $route['bus_id'],
    'index' => $index,
    'lon' => $coordinate[0],
    'lat' => $coordinate[1],
    'measure' => $measure,
    'is_intersection' => isset(
        $intersectionIndices[$index]
    ),
    'is_destination_projection' => isset(
        $destinationProjectionIndices[$index]
    ),
];

                $lastMeasure = $measure;
            }

            /*
             * الاحتفاظ بآخر نقطة من الخط إذا كانت بعيدة بما يكفي.
             */
            $lastIndex = count($coordinates) - 1;

            if (
                $lastIndex > 0 &&
                (
                    !$selected ||
                    ($cumulative[$lastIndex] - end($selected)['measure'])
                    > ($spacing / 2)
                )
            ) {
                $selected[] = [
                    'route_id' => $routeId,
                    'bus_id' => $route['bus_id'],
                    'index' => $lastIndex,
                    'lon' => $coordinates[$lastIndex][0],
                    'lat' => $coordinates[$lastIndex][1],
                    'measure' => $cumulative[$lastIndex],
                    'is_intersection' => isset(
                        $intersectionIndices[$lastIndex]
                    ),
                    'is_destination_projection' => isset(
                        $destinationProjectionIndices[$lastIndex]
                    ),
                ];
            }

            $routeData = array_merge($routeData, $selected);
        }

        if (!$routeData) {
            return [];
        }

        $json = json_encode(
            $routeData,
            JSON_THROW_ON_ERROR
        );

        $rows = DB::select(
            <<<'SQL'
                WITH candidates AS (
                    SELECT *
                    FROM jsonb_to_recordset(?::jsonb) AS p(
                        route_id bigint,
                        bus_id bigint,
                        index integer,
                        lon float8,
                        lat float8,
                        measure float8,
                        is_intersection boolean,
                        is_destination_projection boolean
                    )
                )
                SELECT
                    p.route_id,
                    p.bus_id,
                    p.index,
                    p.lon,
                    p.lat,
                    p.measure,
                    p.is_intersection,
                    p.is_destination_projection,
                    nearest.snap_m,
                    nearest.snapped_lon,
                    nearest.snapped_lat
                FROM candidates p
                CROSS JOIN LATERAL (
                    SELECT
                        ST_Distance(
                            e.geom::geography,
                            point.geom::geography
                        ) AS snap_m,
                        ST_X(
                            ST_ClosestPoint(e.geom, point.geom)
                        ) AS snapped_lon,
                        ST_Y(
                            ST_ClosestPoint(e.geom, point.geom)
                        ) AS snapped_lat
                    FROM routing_edges e
                    CROSS JOIN LATERAL (
                        SELECT ST_SetSRID(
                            ST_MakePoint(p.lon, p.lat),
                            4326
                        ) AS geom
                    ) point
                    WHERE e.edge_type = 'walk'
                      AND (
                        e.cost >= 0 OR e.reverse_cost >= 0
                      )
                      AND ST_DWithin(
                        e.geom::geography,
                        point.geom::geography,
                        ?
                      )
                    ORDER BY
                        e.geom <-> point.geom,
                        snap_m
                    LIMIT 1
                ) nearest
                WHERE nearest.snap_m <= ?
                ORDER BY p.route_id, p.measure
            SQL,
            [
                $json,
                $maxSnap,
                $maxSnap,
            ]
        );

        $result = [];

        foreach ($rows as $row) {
            $routeId = (int) $row->route_id;

            if (!isset($routes[$routeId])) {
                continue;
            }

            $candidate = [
                'route_id' => $routeId,
                'bus_id' => (int) $row->bus_id,
                'index' => (int) $row->index,
                'measure' => (float) $row->measure,
                'is_intersection' => (bool) $row->is_intersection,
                'is_destination_projection' =>
                    (bool) $row->is_destination_projection,
                'coordinate' => [
                    (float) $row->lon,
                    (float) $row->lat,
                ],
                'snapped_coordinate' => [
                    (float) $row->snapped_lon,
                    (float) $row->snapped_lat,
                ],
                'snap_m' => (float) $row->snap_m,
            ];

            $routes[$routeId]['candidates'][] = $candidate;
            $result[] = $candidate;
        }

        return $result;
    }

    private function addEndpointProjections(
        array &$routes,
        array $endpoints,
        bool $destination = false
    ): void {
        $limit = (int) config(
            'routing.transit.candidates_per_end',
            3
        );
        $projections = [];

        foreach ($routes as $routeId => $route) {
            foreach ($endpoints as $endpoint) {
                foreach (
                    TransitRoutingService::nearestCandidates(
                        $endpoint,
                        $route['coordinates'],
                        $route['cumulative'],
                        $limit
                    ) as $projection
                ) {
                    $position = $projection['segment']
                        + $projection['fraction'];
                    $coordinate = $projection['coordinate'];

                    if ($projection['fraction'] <= 0.000001) {
                        $position = (float) $projection['segment'];
                        $coordinate =
                            $route['coordinates'][$projection['segment']];
                    } elseif ($projection['fraction'] >= 0.999999) {
                        $position = (float) ($projection['segment'] + 1);
                        $coordinate =
                            $route['coordinates'][$projection['segment'] + 1];
                    }

                    $projections[$routeId][] = [
                        'position' => $position,
                        'coordinate' => $coordinate,
                        'intersection' => false,
                        'destination' => $destination,
                    ];
                }
            }
        }

        $this->insertRouteProjections(
            $routes,
            $projections
        );
    }

    private function addIntersectionProjections(
        array &$routes,
        array $endpoint
    ): void {
        $routeData = [];

        foreach ($routes as $routeId => $route) {
            $routeData[] = [
                'route_id' => $routeId,
                'bus_id' => $route['bus_id'],
                'geometry' => [
                    'type' => 'LineString',
                    'coordinates' => $route['coordinates'],
                ],
            ];
        }

        if (!$routeData) {
            return;
        }

        $maxDistance = (float) config(
            'routing.transit.max_crow_access_metres',
            1500
        );
        $maxSnap = (float) config(
            'routing.transit.max_boarding_snap_metres',
            2
        );

        $rows = DB::select(
            <<<'SQL'
                WITH route_lines AS (
                    SELECT
                        route_id,
                        bus_id,
                        ST_GeomFromGeoJSON(geometry::text) AS geom
                    FROM jsonb_to_recordset(?::jsonb) AS p(
                        route_id bigint,
                        bus_id bigint,
                        geometry jsonb
                    )
                ),
                endpoint AS (
                    SELECT ST_SetSRID(
                        ST_MakePoint(?, ?),
                        4326
                    )::geography AS geom
                ),
                nearby_nodes AS (
                    SELECT n.id, n.geom
                    FROM routing_nodes n
                    CROSS JOIN endpoint p
                    WHERE ST_DWithin(
                        n.geom::geography,
                        p.geom,
                        ?
                    )
                ),
                incident_neighbors AS (
                    SELECT n.id, e.target AS neighbor_id
                    FROM nearby_nodes n
                    JOIN routing_edges e ON e.source = n.id
                    WHERE e.edge_type = 'walk'
                      AND (e.cost >= 0 OR e.reverse_cost >= 0)

                    UNION

                    SELECT n.id, e.source AS neighbor_id
                    FROM nearby_nodes n
                    JOIN routing_edges e ON e.target = n.id
                    WHERE e.edge_type = 'walk'
                      AND (e.cost >= 0 OR e.reverse_cost >= 0)
                ),
                junctions AS (
                    SELECT
                        n.id,
                        n.geom,
                        COUNT(DISTINCT i.neighbor_id) AS degree
                    FROM nearby_nodes n
                    JOIN incident_neighbors i ON i.id = n.id
                    GROUP BY n.id, n.geom
                    HAVING COUNT(DISTINCT i.neighbor_id) >= 3
                )
                SELECT
                    r.route_id,
                    j.id AS node_id,
                    ST_X(j.geom) AS lon,
                    ST_Y(j.geom) AS lat,
                    ST_Distance(
                        j.geom::geography,
                        r.geom::geography
                    ) AS route_offset
                FROM route_lines r
                CROSS JOIN junctions j
                WHERE ST_DWithin(
                    j.geom::geography,
                    r.geom::geography,
                    ?
                )
                ORDER BY r.route_id, route_offset
            SQL,
            [
                json_encode($routeData, JSON_THROW_ON_ERROR),
                $endpoint[0],
                $endpoint[1],
                $maxDistance,
                $maxSnap,
            ]
        );

        $projections = [];
        $limit = (int) config(
            'routing.transit.candidates_per_end',
            3
        );

        foreach ($rows as $row) {
            $routeId = (int) $row->route_id;

            if (!isset($routes[$routeId])) {
                continue;
            }

            $route = $routes[$routeId];
            $junction = [(float) $row->lon, (float) $row->lat];

            foreach (
                TransitRoutingService::nearestCandidates(
                    $junction,
                    $route['coordinates'],
                    $route['cumulative'],
                    $limit
                ) as $projection
            ) {
                if ($projection['offset'] > $maxSnap) {
                    continue;
                }

                $position = $projection['segment']
                    + $projection['fraction'];

                if ($projection['fraction'] <= 0.000001) {
                    $position = (float) $projection['segment'];
                } elseif ($projection['fraction'] >= 0.999999) {
                    $position = (float) ($projection['segment'] + 1);
                }

                $projections[$routeId][] = [
                    'position' => $position,
                    'coordinate' => $projection['coordinate'],
                    'intersection' => true,
                ];
            }
        }

        $this->insertRouteProjections(
            $routes,
            $projections
        );
    }

    private function insertRouteProjections(
        array &$routes,
        array $projectionsByRoute
    ): void {
        foreach ($projectionsByRoute as $routeId => $projections) {
            if (!isset($routes[$routeId])) {
                continue;
            }

            $route = &$routes[$routeId];
            $projectedIndices = array_fill_keys(
                $route['projected_indices'] ?? [],
                true
            );
            $intersectionIndices = array_fill_keys(
                $route['intersection_indices'] ?? [],
                true
            );
            $destinationProjectionIndices = array_fill_keys(
                $route['destination_projection_indices'] ?? [],
                true
            );
            $points = [];

            foreach ($route['coordinates'] as $index => $coordinate) {
                $points[] = [
                    'position' => (float) $index,
                    'coordinate' => $coordinate,
                    'projected' => isset($projectedIndices[$index]),
                    'intersection' => isset(
                        $intersectionIndices[$index]
                    ),
                    'destination' => isset(
                        $destinationProjectionIndices[$index]
                    ),
                ];
            }

            foreach ($projections as $projection) {
                $matched = false;

                foreach ($points as &$point) {
                    if (
                        abs($point['position'] - $projection['position'])
                        < 0.000001
                    ) {
                        $point['projected'] = true;
                        $point['intersection'] =
                            $point['intersection'] ||
                            $projection['intersection'];
                        $point['destination'] =
                            $point['destination'] ||
                            ($projection['destination'] ?? false);
                        $matched = true;
                        break;
                    }
                }
                unset($point);

                if (!$matched) {
                    $points[] = [
                        'position' => $projection['position'],
                        'coordinate' => $projection['coordinate'],
                        'projected' => true,
                        'intersection' => $projection['intersection'],
                        'destination' =>
                            $projection['destination'] ?? false,
                    ];
                }
            }

            usort(
                $points,
                fn (array $a, array $b) =>
                    $a['position'] <=> $b['position']
            );

            $route['coordinates'] = [];
            $route['projected_indices'] = [];
            $route['intersection_indices'] = [];
            $route['destination_projection_indices'] = [];

            foreach ($points as $point) {
                $index = count($route['coordinates']);
                $route['coordinates'][] = $point['coordinate'];

                if ($point['projected']) {
                    $route['projected_indices'][] = $index;
                }

                if ($point['intersection']) {
                    $route['intersection_indices'][] = $index;
                }

                if ($point['destination']) {
                    $route['destination_projection_indices'][] = $index;
                }
            }

            $route['cumulative'] = $this->cumulative(
                $route['coordinates']
            );
            $route['distance'] = (float) end($route['cumulative']);
            unset($route);
        }
    }

    /**
     * اختيار أقرب نقاط الصعود أو النزول لكل خط.
     */
    private function ends(
        array $point,
        array $candidates,
        bool $preferIntersections = false
    ): array {
        $maxDistance = (float) config(
            'routing.transit.max_crow_access_metres',
            1500
        );

        $limitPerRoute = (int) config(
            'routing.transit.candidates_per_end',
            3
        );

        $nearestByRoute = [];

        foreach ($candidates as $candidate) {
            $offset = $this->distance(
                $point,
                $candidate['coordinate']
            );

            if ($offset > $maxDistance) {
                continue;
            }

            $routeId = $candidate['route_id'];

            $candidate['offset'] = $offset;

            $nearestByRoute[$routeId]['all'][] = $candidate;

            if ($candidate['is_intersection'] ?? false) {
                $nearestByRoute[$routeId]['intersections'][] =
                    $candidate;
            }

            if (
                $candidate['is_destination_projection'] ?? false
            ) {
                $current = $nearestByRoute[$routeId][
                    'destination_projection'
                ] ?? null;

                if (
                    $current === null ||
                    $offset < $current['offset']
                ) {
                    $nearestByRoute[$routeId][
                        'destination_projection'
                    ] = [
                        'measure' => $candidate['measure'],
                        'offset' => $offset,
                    ];
                }
            }
        }

        $selected = [];

        foreach ($nearestByRoute as $groups) {
            $items = $groups['all'];

            if (
                $preferIntersections &&
                !empty($groups['intersections'])
            ) {
                $items = $groups['intersections'];
                $destinationMeasure =
                    $groups['destination_projection']['measure'] ?? null;

                if ($destinationMeasure !== null) {
                    $forwardIntersections = array_values(array_filter(
                        $items,
                        fn (array $candidate) =>
                            $candidate['measure'] >=
                            $destinationMeasure - 1
                    ));

                    if ($forwardIntersections) {
                        $items = $forwardIntersections;
                    }
                }
            }

            usort(
                $items,
                fn (array $a, array $b) =>
                    $a['offset'] <=> $b['offset']
            );

            foreach (
                array_slice($items, 0, $limitPerRoute)
                as $item
            ) {
                $selected[] = $item;
            }
        }

        usort(
            $selected,
            fn (array $a, array $b) =>
                $a['offset'] <=> $b['offset']
        );

        return $selected;
    }

    /**
     * إضافة حواف الركوب بين نقاط الخط الواحد.
     */
    private function addRideEdges(
        array &$graph,
        array &$nodes,
        array $routes
    ): void {
        $minRide = (float) config(
            'routing.transit.min_ride_metres',
            100
        );

        $maxDetour = (float) config(
            'routing.transit.max_ride_detour_ratio',
            4
        );

        $defaultSpeed = (float) config(
            'routing.transit.default_bus_speed_kmh',
            18
        );

        $penalty = (float) config(
            'routing.transit.transfer_penalty_seconds',
            300
        );

        foreach ($routes as $routeId => $route) {
            $routeNodes = [];

            foreach ($nodes as $nodeId => $node) {
                if ($node['route_id'] === $routeId) {
                    $routeNodes[] = [
                        'id' => $nodeId,
                        'candidate' => $node,
                    ];
                }
            }

            if (count($routeNodes) < 2) {
                continue;
            }

            usort(
                $routeNodes,
                fn (array $a, array $b) =>
                    $a['candidate']['measure']
                    <=> $b['candidate']['measure']
            );

            $model = $route['model'];

            $circular = $this->distance(
                $route['coordinates'][0],
                $route['coordinates'][count($route['coordinates']) - 1]
            ) <= (float) config(
                'routing.transit.circular_gap_metres',
                150
            );

            $count = count($routeNodes);

            foreach ($routeNodes as $i => $board) {
                for ($j = $i + 1; $j < $count; $j++) {
                    $alight = $routeNodes[$j];

                    $ride = (
                        $alight['candidate']['measure'] -
                        $board['candidate']['measure']
                    );

                    $this->addRideEdgeIfValid(
                        $graph,
                        $route,
                        $board,
                        $alight,
                        $ride,
                        $minRide,
                        $maxDetour,
                        $defaultSpeed,
                        $penalty
                    );
                }

                /*
                 * السماح بالالتفاف في الخطوط الدائرية.
                 */
                if ($circular) {
                    for ($j = 0; $j < $i; $j++) {
                        $alight = $routeNodes[$j];

                        $ride = (
                            $route['distance'] -
                            $board['candidate']['measure'] +
                            $alight['candidate']['measure']
                        );

                        $this->addRideEdgeIfValid(
                            $graph,
                            $route,
                            $board,
                            $alight,
                            $ride,
                            $minRide,
                            $maxDetour,
                            $defaultSpeed,
                            $penalty
                        );
                    }
                }
            }
        }
    }

    /**
     * التحقق من مقطع الركوب وإضافته إلى الرسم البياني.
     */
    private function addRideEdgeIfValid(
        array &$graph,
        array $route,
        array $board,
        array $alight,
        float $ride,
        float $minRide,
        float $maxDetour,
        float $defaultSpeed,
        float $penalty
    ): void {
        if ($ride < $minRide) {
            return;
        }

        $boardCoordinate = $board['candidate']['coordinate'];
        $alightCoordinate = $alight['candidate']['coordinate'];

        $crowDistance = max(
            $this->distance(
                $boardCoordinate,
                $alightCoordinate
            ),
            1
        );

        if (($ride / $crowDistance) > $maxDetour) {
            return;
        }

        $model = $route['model'];

        if (
            $model->trip_time &&
            $model->distance &&
            (float) $model->distance > 0
        ) {
            $busSeconds = (
                (float) $model->trip_time * 60 *
                $ride / (float) $model->distance
            );
        } else {
            $busSeconds = $ride / max(
                $defaultSpeed / 3.6,
                0.1
            );
        }

        $this->addEdge(
            $graph,
            $board['id'],
            $alight['id'],
            [
    'type' => 'bus',
    'route' => $route,
    'boarding' => $boardCoordinate,
    'alighting' => $alightCoordinate,
    'boarding_index' => $board['candidate']['index'],
    'alighting_index' => $alight['candidate']['index'],
    'ride' => $ride,
    'duration' => $busSeconds,
    'bus_seconds' => $busSeconds,
],
            $busSeconds + $penalty
        );
    }

    /**
     * إنشاء انتقالات المشي بين خطوط مختلفة.
     */

private function addTransferEdges(
    array &$graph,
    array $nodes,
    array $routes
): void {
    $maxCrow = (float) config(
        'routing.transit.transfer_crow_metres',
        200
    );

    $maxPairs = (int) config(
        'routing.transit.max_transfer_pairs',
        24
    );

    $pairs = [];

    foreach ($nodes as $firstId => $first) {
        foreach ($nodes as $secondId => $second) {
            if (
                $firstId >= $secondId ||
                $first['route_id'] === $second['route_id'] ||
                $first['bus_id'] === $second['bus_id']
            ) {
                continue;
            }

            $distance = $this->distance(
                $first['coordinate'],
                $second['coordinate']
            );

            if ($distance > $maxCrow) {
                continue;
            }

            if ($first['route_id'] > $second['route_id']) {
    [$first, $second] = [$second, $first];
    [$firstId, $secondId] = [$secondId, $firstId];
}

$pairs[] = [
    'first_id' => $firstId,
    'second_id' => $secondId,
    'distance' => $distance,
    'first' => $first,
    'second' => $second,
];
        }
    }

    usort(
        $pairs,
        fn (array $a, array $b) =>
            $a['distance'] <=> $b['distance']
    );

    $groupedPairs = [];

    foreach ($pairs as $pair) {
        $firstRoute = $pair['first']['route_id'];
        $secondRoute = $pair['second']['route_id'];

        $routePair = min($firstRoute, $secondRoute)
            .':'
            .max($firstRoute, $secondRoute);

        $groupedPairs[$routePair][] = $pair;
    }

    $selectedPairs = [];

    foreach ($groupedPairs as $items) {
        $accepted = [];

        foreach ($items as $item) {
            $firstRouteId = $item['first']['route_id'];
            $secondRouteId = $item['second']['route_id'];

            $firstMeasure = $item['first']['measure'];
            $secondMeasure = $item['second']['measure'];

            $tooClose = false;

            foreach ($accepted as $previous) {
                $previousFirstMeasure =
                    $previous['first']['route_id'] === $firstRouteId
                        ? $previous['first']['measure']
                        : $previous['second']['measure'];

                $previousSecondMeasure =
                    $previous['first']['route_id'] === $secondRouteId
                        ? $previous['first']['measure']
                        : $previous['second']['measure'];

                if (
                    abs($firstMeasure - $previousFirstMeasure) < 200 ||
                    abs($secondMeasure - $previousSecondMeasure) < 200
                ) {
                    $tooClose = true;
                    break;
                }
            }

            if ($tooClose) {
                continue;
            }

            $accepted[] = $item;

            if (count($accepted) >= 4) {
                break;
            }
        }

        $selectedPairs = array_merge(
            $selectedPairs,
            $accepted
        );
    }

    usort(
        $selectedPairs,
        fn (array $a, array $b) =>
            $a['distance'] <=> $b['distance']
    );

    foreach (array_slice($selectedPairs, 0, $maxPairs) as $pair) {
        $first = $pair['first'];
        $second = $pair['second'];

        $this->addEdge(
            $graph,
            $pair['first_id'],
            $pair['second_id'],
            [
                'type' => 'pending_walk',
                'from' => $first['coordinate'],
                'to' => $second['coordinate'],
                'transfer' => true,
            ],
            0.0
        );

        $this->addEdge(
            $graph,
            $pair['second_id'],
            $pair['first_id'],
            [
                'type' => 'pending_walk',
                'from' => $second['coordinate'],
                'to' => $first['coordinate'],
                'transfer' => true,
            ],
            0.0
        );
    }
}


    /**
     * إضافة حافة موجهة إلى الرسم البياني.
     */
    private function addEdge(
        array &$graph,
        int $from,
        int $to,
        array $data,
        float $cost
    ): void {
        if (!is_finite($cost) || $cost < 0) {
            return;
        }

        $graph[$from][] = [
            'to' => $to,
            'cost' => $cost,
            'data' => $data,
        ];
    }

    /**
     * إيجاد المسار الأقل تكلفة باستخدام Dijkstra.
     *
     * الحالة تتضمن:
     * - العقدة الحالية.
     * - هل آخر مقطع كان ركوباً؟
     * - هل تم استخدام باص بالفعل؟
     */


private function shortestPath(
    array &$graph,
    int $source,
    int $target
): ?array {
    $queue = new \SplPriorityQueue();

    $queue->setExtractFlags(
        \SplPriorityQueue::EXTR_DATA
    );

    $initialKey = $this->stateKey(
        $source,
        false,
        false
    );

    $distances = [
        $initialKey => 0.0,
    ];

    $states = [
        $initialKey => [
            'node' => $source,
            'just_rode' => false,
            'has_bus' => false,
        ],
    ];

    $previous = [];

    $queue->insert(
        [
            'key' => $initialKey,
            'distance' => 0.0,
        ],
        0.0
    );

    $finalKey = null;

    /*
     * العقد التي عالجنا حواف المشي المؤجلة الخاصة بها.
     * نحتفظ بالنتيجة حتى لا نعيد حساب المشي لكل حالة Dijkstra.
     */
    $resolvedNodes = [];

    while (!$queue->isEmpty()) {
        $entry = $queue->extract();

        $key = $entry['key'];
        $queuedDistance = $entry['distance'];

        if (!isset($states[$key])) {
            continue;
        }

        if (
            $queuedDistance >
            $distances[$key] + 1e-9
        ) {
            continue;
        }

        $state = $states[$key];
        $nodeId = $state['node'];

        if (
            $nodeId === $target &&
            $state['has_bus']
        ) {
            $finalKey = $key;
            break;
        }

        /*
         * حل حواف المشي المؤجلة عند زيارة العقدة لأول مرة.
         */
        if (!isset($resolvedNodes[$nodeId])) {
            $resolvedNodes[$nodeId] = true;

            $edges = $graph[$nodeId] ?? [];
            $resolvedEdges = [];

            foreach ($edges as $edge) {
                if ($edge['data']['type'] !== 'pending_walk') {
                    $resolvedEdges[] = $edge;
                    continue;
                }

                $data = $edge['data'];

                $walking = $this->walk(
                    $data['from'],
                    $data['to']
                );

                if ($walking === null) {
                    continue;
                }

                if (($data['kind'] ?? null) === 'access') {
    if (!$this->validAccessWalk($walking, 'access')) {
        continue;
    }
} elseif (($data['kind'] ?? null) === 'egress') {
    if (!$this->validAccessWalk($walking, 'egress')) {
        continue;
    }
} else {
                    $maxWalk = (float) config(
                        'routing.transit.max_transfer_walk_metres',
                        600
                    );

                    $maxSnap = (float) config(
                        'routing.transit.max_boarding_snap_metres',
                        2
                    );

                    if (
                        $walking['distance_m'] > $maxWalk ||
                        $walking['start_snap_m'] > $maxSnap ||
                        $walking['end_snap_m'] > $maxSnap
                    ) {
                        continue;
                    }
                }

                $resolvedEdges[] = [
                    'to' => $edge['to'],
                    'cost' => (float) $walking['duration_s'],
                    'data' => [
                        'type' => 'walk',
                        'route' => null,
                        'walking' => $walking,
                        'from' => $data['from'],
                        'to' => $data['to'],
                        'transfer' => $data['transfer'] ?? false,
                    ],
                ];
            }

            $graph[$nodeId] = $resolvedEdges;
        }

        foreach ($graph[$nodeId] ?? [] as $edge) {
            $type = $edge['data']['type'];

            if (
                $type === 'bus' &&
                $state['just_rode']
            ) {
                continue;
            }

            $justRode = $type === 'bus';

            $hasBus = $state['has_bus'] ||
                $type === 'bus';

            $nextKey = $this->stateKey(
                $edge['to'],
                $justRode,
                $hasBus
            );

            $newDistance = $distances[$key] + $edge['cost'];

            if (
                isset($distances[$nextKey]) &&
                $newDistance >= $distances[$nextKey] - 1e-9
            ) {
                continue;
            }

            $distances[$nextKey] = $newDistance;

            $states[$nextKey] = [
                'node' => $edge['to'],
                'just_rode' => $justRode,
                'has_bus' => $hasBus,
            ];

            $previous[$nextKey] = [
                'previous' => $key,
                'edge' => $edge,
            ];

            $queue->insert(
                [
                    'key' => $nextKey,
                    'distance' => $newDistance,
                ],
                -$newDistance
            );
        }
    }

    if ($finalKey === null) {
        return null;
    }

    $path = [];
    $current = $finalKey;

    while (isset($previous[$current])) {
        $path[] = $previous[$current]['edge'];
        $current = $previous[$current]['previous'];
    }

    return array_reverse($path);
}



    private function stateKey(
        int $node,
        bool $justRode,
        bool $hasBus
    ): string {
        return $node.':'.(int) $justRode.':'.(int) $hasBus;
    }

    /**
     * استدعاء مسار المشي عبر شبكة قاعدة البيانات.
     */
    private function walk(array $start, array $end): ?array
    {
        try {
            $result = $this->databaseRoutingService->calculate(
                [
                    'lon' => $start[0],
                    'lat' => $start[1],
                ],
                [
                    'lon' => $end[0],
                    'lat' => $end[1],
                ],
                'walk'
            );

            $maxSnap = 100.0;

            if (
                (float) $result['start_snap_m'] > $maxSnap ||
                (float) $result['end_snap_m'] > $maxSnap
            ) {
                return null;
            }

            return $result;
        } catch (DatabaseRoutingError $exception) {
            if (in_array(
                $exception->errorCode,
                [
                    'no_nearby_edge',
                    'no_route',
                    'empty_route',
                ],
                true
            )) {
                return null;
            }

            throw $exception;
        }
    }

    /**
     * التحقق من صلاحية مقطع المشي للوصول أو المغادرة.
     */
    private function validAccessWalk(?array $walking, string $type): bool
{
    if ($walking === null) {
        return false;
    }

    $maxDistance = (float) config(
        'routing.transit.max_access_walk_metres',
        1800
    );

    if ($type === 'access') {
        $maxStartSnap = (float) config('routing.transit.max_user_snap_metres', 30);
        $maxEndSnap = (float) config('routing.transit.max_boarding_snap_metres', 2);
    } else {
        $maxStartSnap = (float) config('routing.transit.max_boarding_snap_metres', 2);
        $maxEndSnap = (float) config('routing.transit.max_user_snap_metres', 30);
    }

    return (
        (float) $walking['distance_m'] <= $maxDistance &&
        (float) $walking['start_snap_m'] <= $maxStartSnap &&
        (float) $walking['end_snap_m'] <= $maxEndSnap
    );
}


    /**
     * إنشاء النتيجة النهائية.
     */

private function buildResult(
    array $path,
    ?array $direct
): array {
    $legs = [];
    $steps = [];

    $walkingDistance = 0.0;
    $walkingDuration = 0.0;

    $busDistance = 0.0;
    $busDuration = 0.0;

    $totalCost = 0.0;
    $busCount = 0;

    $firstBus = null;
    $lastBus = null;

    foreach ($path as $edge) {
        $data = $edge['data'];
        if ($data['type'] === 'connector') {
    continue;
}
        if ($data['type'] === 'walk') {
            $walking = $data['walking'];
            $leg = $this->walkLeg($walking);

            $legs[] = $leg;

            $walkingDistance += (float) $walking['distance_m'];
            $walkingDuration += (float) $walking['duration_s'];

            $steps[] = [
                'instruction' => 'تابع المشي على المسار المحدد',
                'icon' => 'walk',
                'duration_mins' => round(
                    (float) $walking['duration_s'] / 60
                ),
            ];

            continue;
        }

        $route = $data['route'];
        $model = $route['model'];

        $boarding = $data['boarding'];
        $alighting = $data['alighting'];

        $boardingLabel = TransitRoutingService::describeLocation(
            $boarding[0],
            $boarding[1]
        );

        $alightingLabel = TransitRoutingService::describeLocation(
            $alighting[0],
            $alighting[1]
        );

        $busGeometry = $this->routeSegment(
            $route,
            $boarding,
            $alighting,
            (int) $data['boarding_index'],
            (int) $data['alighting_index']
        );

        $busSeconds = (float) $data['bus_seconds'];
        $ride = (float) $data['ride'];

        $legs[] = [
            'mode' => 'bus',
            'distance_m' => round($ride, 1),
            'duration_seconds' => round($busSeconds, 1),
            'geojson' => $this->feature(
                [
                    'type' => 'LineString',
                    'coordinates' => $busGeometry,
                ],
                'bus',
                $model->bus->color ?: self::BUS_COLOR
            ),
            'boarding' => $boarding,
            'alighting' => $alighting,
            'boarding_label' => $boardingLabel,
            'alighting_label' => $alightingLabel,
        ];

        $steps[] = [
    'instruction' => (
        $busCount === 0
            ? "اركب {$model->bus->name}"
            : "بدّل إلى {$model->bus->name}"
    )." من {$boardingLabel} باتجاه المسار المحدد، ثم انزل عند {$alightingLabel}",
    'icon' => 'bus',
    'duration_mins' => round($busSeconds / 60),
];

        $busDistance += $ride;
        $busDuration += $busSeconds;

        $totalCost += (float) $model->bus->new_price;

        $busCount++;

        if ($firstBus === null) {
            $firstBus = [
                'route' => $model,
                'boarding' => $boarding,
                'boarding_label' => $boardingLabel,
            ];
        }

        $lastBus = [
            'route' => $model,
            'alighting' => $alighting,
            'alighting_label' => $alightingLabel,
        ];
    }

    $transferPenalty = (float) config(
        'routing.transit.transfer_penalty_seconds',
        300
    );

    // مطابقة منطق Django: إضافة عقوبة التحويل لكل باص مستخدم.
    $durationOverhead = $busCount * $transferPenalty;

    $duration = $walkingDuration
        + $busDuration
        + $durationOverhead;

    $routeGeoJson = [
        'type' => 'FeatureCollection',
        'features' => array_values(array_map(
            fn (array $leg) => $leg['geojson'],
            $legs
        )),
    ];

    $result = [
        'recommended_mode' => 'transit',
        'summary' => $busCount === 1
            ? "باص / سرفيس {$firstBus['route']->bus->name}"
            : 'رحلة نقل عام مع تبديل',
        'cost' => $totalCost,
        'distance_m' => $walkingDistance + $busDistance,
        'duration_s' => $duration,
        'duration_estimated' => true,
        'walking_distance_m' => $walkingDistance,
        'walking_duration_s' => $walkingDuration,
        'bus_distance_m' => $busDistance,
        'bus_duration_s' => $busDuration,
        'transfers_count' => max(0, $busCount - 1),
        'boarding_safety_verified' => false,
        'waiting_time_minutes' => null,
        'steps' => $steps,
        'legs' => $legs,
        'route_geojson' => $routeGeoJson,
    ];

    if ($busCount === 1 && $firstBus !== null) {
        $result['line_name'] = $firstBus['route']->bus->name;
        $result['direction'] = $firstBus['route']->direction;
        $result['boarding'] = $firstBus['boarding'];
        $result['boarding_label'] = $firstBus['boarding_label'];
        $result['alighting'] = $lastBus['alighting'];
        $result['alighting_label'] = $lastBus['alighting_label'];
    }

    if ($direct !== null) {
        $directLeg = $this->walkLeg($direct);

        $result['alternatives'] = [
            [
                'mode' => 'walk',
                'summary' => 'المشي المباشر',
                'distance_m' => $direct['distance_m'],
                'duration_s' => $direct['duration_s'],
                'legs' => [$directLeg],
            ],
        ];
    }

    return $result;
}


    /**
     * استخراج مقطع الخط بين نقطتي الصعود والنزول.
     */
    private function routeSegment(
    array $route,
    array $boarding,
    array $alighting,
    int $boardIndex,
    int $alightIndex
): array {
    $coordinates = $route['coordinates'];
    $count = count($coordinates);

    if (
        $boardIndex < 0 ||
        $alightIndex < 0 ||
        $boardIndex >= $count ||
        $alightIndex >= $count
    ) {
        return [$boarding, $alighting];
    }

    if ($boardIndex <= $alightIndex) {
        $segment = array_slice(
            $coordinates,
            $boardIndex,
            $alightIndex - $boardIndex + 1
        );
    } else {
        $segment = array_merge(
            array_slice($coordinates, $boardIndex),
            array_slice($coordinates, 0, $alightIndex + 1)
        );
    }

    if (count($segment) < 2) {
    return [$boarding, $alighting];
}

$segment[0] = $boarding;
$segment[count($segment) - 1] = $alighting;

    return $segment;
}

    /**
     * تحويل نتيجة المشي إلى leg.
     */
    private function walkLeg(array $route): array
    {
        return [
            'mode' => 'walk',
            'distance_m' => round(
                (float) $route['distance_m'],
                1
            ),
            'duration_seconds' => round(
                (float) $route['duration_s'],
                1
            ),
            'geojson' => $this->feature(
                $route['geometry'],
                'walk',
                self::WALK_COLOR
            ),
        ];
    }

    /**
     * إنشاء GeoJSON Feature.
     */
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

    /**
     * نتيجة المشي فقط عند عدم وجود رحلة نقل مناسبة.
     */
    private function walkingFallback(?array $direct): array
    {
        if ($direct === null) {
            throw new DatabaseRoutingError(
                'no_route',
                'تعذر إيجاد مسار نقل عام أو مسار مشي بين النقطتين'
            );
        }

        $leg = $this->walkLeg($direct);

        return [
            'recommended_mode' => 'walk',
            'summary' => 'المشي هو الخيار الأنسب لهذه الرحلة',
            'distance_m' => $direct['distance_m'],
            'duration_s' => $direct['duration_s'],
            'walking_distance_m' => $direct['distance_m'],
            'walking_duration_s' => $direct['duration_s'],
            'bus_distance_m' => 0,
            'bus_duration_s' => 0,
            'cost' => 0,
            'transfers_count' => 0,
            'legs' => [$leg],
            'route_geojson' => [
    'type' => 'FeatureCollection',
    'features' => [$leg['geojson']],
],
            'steps' => [
                [
                    'instruction' => 'تابع المشي إلى وجهتك',
                    'icon' => 'walk',
                    'duration_mins' => round(
                        $direct['duration_s'] / 60
                    ),
                ],
            ],
        ];
    }

    /**
     * حساب المسافة الجغرافية بالمتر.
     */
    private function distance(array $a, array $b): float
    {
        $lon1 = deg2rad($a[0]);
        $lat1 = deg2rad($a[1]);

        $lon2 = deg2rad($b[0]);
        $lat2 = deg2rad($b[1]);

        $dLat = $lat2 - $lat1;
        $dLon = $lon2 - $lon1;

        $value =
            sin($dLat / 2) ** 2 +
            cos($lat1) *
            cos($lat2) *
            sin($dLon / 2) ** 2;

        return 2 * self::EARTH_RADIUS *
            asin(min(1, sqrt($value)));
    }

    /**
     * تسجيل التشخيص أثناء وضع debug فقط.
     */
    private function diagnostic(
        int|string|null $routeId,
        string $reason,
        array $details = []
    ): void {
        if (!config('app.debug')) {
            return;
        }

        Log::warning('database_transit_candidate', [
            'route_id' => $routeId,
            'reason' => $reason,
            'details' => $details,
        ]);
    }
}
