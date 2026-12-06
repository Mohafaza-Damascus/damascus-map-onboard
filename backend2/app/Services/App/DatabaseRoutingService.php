<?php

namespace App\Services\App;

use App\Exceptions\DatabaseRoutingError;
use App\Support\RoutingCache;
use Illuminate\Support\Facades\DB;

class DatabaseRoutingService
{
    /**
     * حساب مسار مشي أو سيارة باستخدام شبكة PostgreSQL.
     */
    public function calculate(
        array $start,
        array $end,
        string $mode
    ): array {
        if (! in_array($mode, ['car', 'walk'], true)) {
            throw new DatabaseRoutingError(
                'invalid_mode',
                'نوع التوجيه يجب أن يكون car أو walk'
            );
        }

        $start = $this->validatePoint($start);
        $end = $this->validatePoint($end);

        return RoutingCache::remember(
            [
                'road',
                $mode,
                $start,
                $end,
                $this->snapMetres($mode),
            ],
            fn () => $this->calculateUncached($start, $end, $mode)
        );
    }

    /**
     * التحقق من الإحداثيات.
     */
    private function validatePoint(array $point): array
    {
        try {
            $lon = filter_var(
                $point['lon'] ?? null,
                FILTER_VALIDATE_FLOAT
            );

            $lat = filter_var(
                $point['lat'] ?? null,
                FILTER_VALIDATE_FLOAT
            );

            if ($lon === false || $lat === false) {
                throw new \InvalidArgumentException();
            }

            $lon = (float) $lon;
            $lat = (float) $lat;

            if (
                ! is_finite($lon) ||
                ! is_finite($lat) ||
                $lon < -180 ||
                $lon > 180 ||
                $lat < -90 ||
                $lat > 90
            ) {
                throw new \InvalidArgumentException();
            }

            return [
                'lon' => $lon,
                'lat' => $lat,
            ];
        } catch (\Throwable $exception) {
            throw new DatabaseRoutingError(
                'invalid_coordinates',
                'إحداثيات البداية أو النهاية غير صالحة'
            );
        }
    }

    /**
     * حد الالتقاط حسب نوع التوجيه.
     */
    private function snapMetres(string $mode): float
    {
        return (float) config(
            $mode === 'car'
                ? 'routing.car_max_snap_metres'
                : 'routing.walk_max_snap_metres'
        );
    }

    /**
     * إيجاد أقرب حافة قابلة للتوجيه وإسقاط النقطة عليها.
     */
    private function nearestEdge(
        array $point,
        string $mode
    ): ?object {
        $snapMetres = $this->snapMetres($mode);

        $rows = DB::select(
            <<<'SQL'
                SELECT
                    e.id,
                    f.fraction,
                    ST_X(
                        ST_LineInterpolatePoint(e.geom, f.fraction)
                    ) AS snapped_lon,
                    ST_Y(
                        ST_LineInterpolatePoint(e.geom, f.fraction)
                    ) AS snapped_lat,
                    ST_Distance(
                        p.geom::geography,
                        ST_LineInterpolatePoint(
                            e.geom,
                            f.fraction
                        )::geography
                    ) AS snap_m
                FROM routing_edges e
                CROSS JOIN (
                    SELECT ST_SetSRID(
                        ST_MakePoint(?, ?),
                        4326
                    ) AS geom
                ) p
                CROSS JOIN LATERAL (
                    SELECT ST_LineLocatePoint(
                        e.geom,
                        p.geom
                    ) AS fraction
                ) f
                WHERE e.edge_type = ?
                  AND (e.cost >= 0 OR e.reverse_cost >= 0)
                  AND ST_DWithin(
                      e.geom::geography,
                      p.geom::geography,
                      ?
                  )
                ORDER BY snap_m, e.id
                LIMIT 1
            SQL,
            [
                $point['lon'],
                $point['lat'],
                $mode,
                $snapMetres,
            ]
        );

        $edge = $rows[0] ?? null;

        if (
            ! $edge ||
            (float) $edge->snap_m > $snapMetres
        ) {
            return null;
        }

        return $edge;
    }

    /**
     * تنفيذ التوجيه الأساسي.
     */
    private function calculateUncached(
        array $start,
        array $end,
        string $mode
    ): array {
        $origin = $this->nearestEdge($start, $mode);
        $destination = $this->nearestEdge($end, $mode);

        if (! $origin || ! $destination) {
            throw new DatabaseRoutingError(
                'no_nearby_edge',
                'تعذر العثور على طريق قريب من نقطة البداية أو النهاية'
            );
        }

        if (
            $mode === 'car' &&
            (int) $origin->id === (int) $destination->id &&
            abs(
                (float) $origin->fraction -
                (float) $destination->fraction
            ) <= 1e-10
        ) {
            throw new DatabaseRoutingError(
                'empty_route',
                'نقطتا البداية والنهاية متطابقتان على الطريق'
            );
        }

        $rows = $mode === 'car'
            ? $this->carPieces($origin, $destination)
            : $this->walkingPieces($origin, $destination);

        return $this->assembleRoute(
            $origin,
            $destination,
            $rows,
            $mode
        );
    }

    /**
     * استخراج أجزاء مسار المشي باستخدام pgRouting.
     */
    private function walkingPieces(
        object $origin,
        object $destination
    ): array {
        $edgeSql = <<<'SQL'
            SELECT
                id,
                source,
                target,
                CASE WHEN cost >= 0 THEN length_m ELSE -1 END AS cost,
                CASE WHEN reverse_cost >= 0 THEN length_m ELSE -1 END AS reverse_cost
            FROM routing_edges
            WHERE edge_type = 'walk'
        SQL;

        $pointsSql = <<<'SQL'
            SELECT pid, edge_id, fraction, side
            FROM (
                VALUES
                    (1::bigint, %s::bigint, %s::float8, 'b'::char),
                    (2::bigint, %s::bigint, %s::float8, 'b'::char)
            ) AS points(pid, edge_id, fraction, side)
        SQL;

        $rows = DB::select(
            <<<'SQL'
                WITH path AS (
                    SELECT
                        p.node,
                        LEAD(p.node) OVER (
                            ORDER BY p.path_seq
                        ) AS next_node,
                        p.edge,
                        p.path_seq
                    FROM pgr_withPoints(
                        ?,
                        format(
                            ?,
                            ?::bigint,
                            ?::float8,
                            ?::bigint,
                            ?::float8
                        ),
                        -1::bigint,
                        -2::bigint,
                        directed => true,
                        details => true
                    ) AS p
                ),
                fractions AS (
                    SELECT
                        p.path_seq,
                        p.node,
                        p.next_node,
                        e.geom,
                        e.length_m,
                        e.cost AS forward_s,
                        e.reverse_cost AS reverse_s,
                        CASE
                            WHEN p.node = -1 THEN ?::float8
                            WHEN p.node = -2 THEN ?::float8
                            WHEN p.node = e.source THEN 0.0
                            WHEN p.node = e.target THEN 1.0
                        END AS first_f,
                        CASE
                            WHEN p.next_node = -1 THEN ?::float8
                            WHEN p.next_node = -2 THEN ?::float8
                            WHEN p.next_node = e.source THEN 0.0
                            WHEN p.next_node = e.target THEN 1.0
                        END AS last_f
                    FROM path p
                    JOIN routing_edges e ON e.id = p.edge
                ),
                pieces AS (
                    SELECT
                        path_seq,
                        node,
                        next_node,
                        length_m,
                        forward_s,
                        reverse_s,
                        first_f,
                        last_f,
                        CASE
                            WHEN first_f <= last_f
                            THEN ST_LineSubstring(
                                geom,
                                first_f,
                                last_f
                            )
                            ELSE ST_Reverse(
                                ST_LineSubstring(
                                    geom,
                                    last_f,
                                    first_f
                                )
                            )
                        END AS geom
                    FROM fractions
                ),
                measured AS (
                    SELECT
                        *,
                        ST_Length(geom::geography) AS metres
                    FROM pieces
                )
                SELECT
                    node,
                    next_node,
                    CASE
                        WHEN metres = 0 THEN 0
                        WHEN length_m > 0
                         AND (
                            CASE
                                WHEN first_f <= last_f
                                THEN forward_s
                                ELSE reverse_s
                            END
                         ) >= 0
                        THEN metres / length_m *
                            (
                                CASE
                                    WHEN first_f <= last_f
                                    THEN forward_s
                                    ELSE reverse_s
                                END
                            )
                    END AS cost,
                    first_f,
                    last_f,
                    metres,
                    ST_AsGeoJSON(geom) AS geometry
                FROM measured
                ORDER BY path_seq
            SQL,
            [
                $edgeSql,
                $pointsSql,
                $origin->id,
                $origin->fraction,
                $destination->id,
                $destination->fraction,
                $origin->fraction,
                $destination->fraction,
                $origin->fraction,
                $destination->fraction,
            ]
        );

        if (! $rows) {
            throw new DatabaseRoutingError(
                'no_route',
                'لا يوجد اتصال بين نقطتي البداية والنهاية'
            );
        }

        return $rows;
    }

    /**
     * تجميع أجزاء المسار وإنتاج النتيجة المشتركة للمشي والسيارة.
     */
    private function assembleRoute(
        object $origin,
        object $destination,
        array $rows,
        string $mode
    ): array {
        if (! $rows) {
            throw new DatabaseRoutingError(
                'no_route',
                'لا يوجد اتصال بين نقطتي البداية والنهاية'
            );
        }

        $coordinates = [];
        $distance = 0.0;
        $duration = 0.0;

        foreach ($rows as $row) {
            $first = $row->first_f ?? null;
            $last = $row->last_f ?? null;
            $nextNode = $row->next_node ?? null;
            $cost = $row->cost ?? null;
            $metres = $row->metres ?? null;

            if (
                $first === null ||
                $last === null ||
                $nextNode === null
            ) {
                throw new DatabaseRoutingError(
                    'invalid_graph',
                    'تعذر تحديد طرف جزء من المسار'
                );
            }

            if (
                $cost === null ||
                ! is_finite((float) $cost) ||
                $metres === null ||
                ! is_finite((float) $metres) ||
                (float) $metres < 0
            ) {
                throw new DatabaseRoutingError(
                    'invalid_graph',
                    'تكلفة أو طول جزء من المسار غير صالح'
                );
            }

            if ((float) $first === (float) $last) {
                if (abs((float) $cost) > 1e-8) {
                    throw new DatabaseRoutingError(
                        'invalid_graph',
                        'تكلفة غير صفرية لجزء بلا طول'
                    );
                }

                continue;
            }

            try {
                $part = json_decode(
                    $row->geometry,
                    true,
                    512,
                    JSON_THROW_ON_ERROR
                );
            } catch (\JsonException $exception) {
                throw new DatabaseRoutingError(
                    'invalid_graph',
                    'هندسة جزء من المسار غير صالحة'
                );
            }

            if (
                ! is_array($part) ||
                ($part['type'] ?? null) !== 'LineString' ||
                ! isset($part['coordinates']) ||
                ! is_array($part['coordinates'])
            ) {
                throw new DatabaseRoutingError(
                    'invalid_graph',
                    'هندسة جزء من المسار غير صالحة'
                );
            }

            $segment = $part['coordinates'];

            if (count($segment) < 2) {
                continue;
            }

            if ($coordinates) {
                $previous = $coordinates[count($coordinates) - 1];
                $firstCoordinate = $segment[0];

                if (
                    abs($previous[0] - $firstCoordinate[0]) > 1e-7 ||
                    abs($previous[1] - $firstCoordinate[1]) > 1e-7
                ) {
                    throw new DatabaseRoutingError(
                        'invalid_graph',
                        'أجزاء المسار غير متصلة'
                    );
                }

                array_push(
                    $coordinates,
                    ...array_slice($segment, 1)
                );
            } else {
                $coordinates = $segment;
            }

            $distance += (float) $metres;
            $duration += (float) $cost;
        }

        if (count($coordinates) < 2) {
            throw new DatabaseRoutingError(
                'empty_route',
                'لا يوجد جزء قابل للاجتياز بين النقطتين'
            );
        }

        $firstCoordinate = $coordinates[0];
        $lastCoordinate = $coordinates[count($coordinates) - 1];

        if (
            abs($firstCoordinate[0] - (float) $origin->snapped_lon) > 1e-7 ||
            abs($firstCoordinate[1] - (float) $origin->snapped_lat) > 1e-7 ||
            abs($lastCoordinate[0] - (float) $destination->snapped_lon) > 1e-7 ||
            abs($lastCoordinate[1] - (float) $destination->snapped_lat) > 1e-7
        ) {
            throw new DatabaseRoutingError(
                'invalid_graph',
                'طرفا المسار لا يطابقان نقطتي الإسقاط'
            );
        }

        $geometry = [
            'type' => 'LineString',
            'coordinates' => $coordinates,
        ];

        return [
            'mode' => $mode,
            'geometry' => $geometry,

            'route_geojson' => [
                'type' => 'Feature',
                'geometry' => $geometry,
                'properties' => [
                    'mode' => $mode,
                    'distance_m' => $distance,
                    'duration_s' => $duration,
                ],
            ],

            'distance_m' => $distance,
            'duration_s' => $duration,

            'snapped_start' => [
                (float) $origin->snapped_lon,
                (float) $origin->snapped_lat,
            ],

            'snapped_end' => [
                (float) $destination->snapped_lon,
                (float) $destination->snapped_lat,
            ],

            'start_snap_m' => (float) $origin->snap_m,
            'end_snap_m' => (float) $destination->snap_m,

            'instructions' => [],
        ];
    }

    /**
     * تنفيذ مسار السيارات عبر directed car states.
     *
     * الحواف الافتراضية موجودة ضمن الاستعلام فقط ولا تحفظ في قاعدة البيانات.
     */
    private function carPieces(
        object $origin,
        object $destination
    ): array {
        $edgeRows = DB::select(
            <<<'SQL'
                SELECT id, source, target, cost, reverse_cost
                FROM routing_edges
                WHERE id IN (?, ?)
                  AND edge_type = 'car'
            SQL,
            [$origin->id, $destination->id]
        );

        $edges = [];

        foreach ($edgeRows as $edge) {
            $edges[(int) $edge->id] = $edge;
        }

        if (count($edges) !== count(array_unique([
            (int) $origin->id,
            (int) $destination->id,
        ]))) {
            throw new DatabaseRoutingError(
                'invalid_graph',
                'حافة السيارة غير موجودة'
            );
        }

        $endpoint = function (object $point) use ($edges): ?int {
            $edge = $edges[(int) $point->id];

            if ((float) $point->fraction <= 1e-10) {
                return (int) $edge->source;
            }

            if ((float) $point->fraction >= 1 - 1e-10) {
                return (int) $edge->target;
            }

            return null;
        };

        $startNode = $endpoint($origin);
        $endNode = $endpoint($destination);

        if ($startNode !== null && $startNode === $endNode) {
            throw new DatabaseRoutingError(
                'empty_route',
                'نقطتا البداية والنهاية عند العقدة نفسها'
            );
        }

        $transitionBounds = DB::selectOne(
            'SELECT MIN(id) AS first_id, MAX(id) AS last_id
             FROM routing_car_transitions'
        );

        $firstId = $transitionBounds->first_id;
        $lastId = $transitionBounds->last_id;

        if ($firstId === null || (int) $firstId <= 0) {
            throw new DatabaseRoutingError(
                'invalid_graph',
                'انتقالات السيارة غير متاحة'
            );
        }

        $virtual = [];

        $add = function (
            int $source,
            int $target,
            int $edgeId,
            string $direction,
            float $firstFraction,
            float $lastFraction,
            float $fullCost
        ) use (&$virtual, $lastId): void {
            $fraction = abs($lastFraction - $firstFraction);

            if ($fraction <= 1e-10 || $fullCost < 0) {
                return;
            }

            if (! is_finite($fullCost)) {
                throw new DatabaseRoutingError(
                    'invalid_graph',
                    'تكلفة حافة غير صالحة'
                );
            }

            $virtual[] = [
                'id' => (int) $lastId + count($virtual) + 1,
                'source' => $source,
                'target' => $target,
                'cost' => $fraction === 1.0 ? $fullCost : null,
                'full_cost' => $fullCost,
                'length_m' => null,
                'reverse_cost' => -1.0,
                'edge_id' => $edgeId,
                'direction' => $direction,
                'first_f' => $firstFraction,
                'last_f' => $lastFraction,
            ];
        };

        /*
         * حواف البداية الافتراضية.
         */
        if ($startNode === null) {
            $states = DB::select(
                <<<'SQL'
                    SELECT
                        s.id,
                        s.edge_id,
                        s.direction,
                        e.cost,
                        e.reverse_cost
                    FROM routing_car_states s
                    JOIN routing_edges e ON e.id = s.edge_id
                    WHERE s.is_initial
                      AND s.edge_id = ?
                SQL,
                [$origin->id]
            );
        } else {
            $states = DB::select(
                <<<'SQL'
                    SELECT
                        s.id,
                        s.edge_id,
                        s.direction,
                        e.cost,
                        e.reverse_cost
                    FROM routing_car_states s
                    JOIN routing_edges e ON e.id = s.edge_id
                    WHERE s.is_initial
                      AND s.source_node = ?
                SQL,
                [$startNode]
            );
        }

        foreach ($states as $state) {
            $direction = $state->direction;

            $first = $startNode === null
                ? (float) $origin->fraction
                : ($direction === 'forward' ? 0.0 : 1.0);

            $last = $direction === 'forward' ? 1.0 : 0.0;

            $cost = $direction === 'forward'
                ? (float) $state->cost
                : (float) $state->reverse_cost;

            $this->addCarVirtualArc(
                $add,
                -1,
                (int) $state->id,
                (int) $state->edge_id,
                $direction,
                $first,
                $last,
                $cost
            );
        }

        /*
         * حواف النهاية الافتراضية.
         */
        if ($endNode === null) {
            $transitions = DB::select(
                <<<'SQL'
                    SELECT
                        t.source,
                        t.edge_id,
                        t.direction,
                        e.cost,
                        e.reverse_cost
                    FROM routing_car_transitions t
                    JOIN routing_edges e ON e.id = t.edge_id
                    WHERE t.edge_id = ?
                SQL,
                [$destination->id]
            );

            foreach ($transitions as $transition) {
                $direction = $transition->direction;

                $first = $direction === 'forward' ? 0.0 : 1.0;

                $cost = $direction === 'forward'
                    ? (float) $transition->cost
                    : (float) $transition->reverse_cost;

                $this->addCarVirtualArc(
                    $add,
                    (int) $transition->source,
                    -2,
                    (int) $destination->id,
                    $direction,
                    $first,
                    (float) $destination->fraction,
                    $cost
                );
            }
        } else {
            $states = DB::select(
                'SELECT id FROM routing_car_states WHERE target_node = ?',
                [$endNode]
            );

            foreach ($states as $state) {
                $virtual[] = [
                    'id' => (int) $lastId + count($virtual) + 1,
                    'source' => (int) $state->id,
                    'target' => -2,
                    'cost' => 0.0,
                    'reverse_cost' => -1.0,
                    'edge_id' => null,
                    'direction' => null,
                    'first_f' => null,
                    'last_f' => null,
                ];
            }
        }

        /*
         * معالجة حالة وجود البداية والنهاية على الحافة نفسها،
         * أو اتصال البداية بعقدة حافة النهاية.
         */
        if ($endNode === null) {
            $edge = $edges[(int) $destination->id];

            if ((int) $origin->id === (int) $destination->id) {
                if (
                    (float) $destination->fraction >
                    (float) $origin->fraction + 1e-10
                ) {
                    $add(
                        -1,
                        -2,
                        (int) $edge->id,
                        'forward',
                        (float) $origin->fraction,
                        (float) $destination->fraction,
                        (float) $edge->cost
                    );
                } elseif (
                    (float) $origin->fraction >
                    (float) $destination->fraction + 1e-10
                ) {
                    $add(
                        -1,
                        -2,
                        (int) $edge->id,
                        'reverse',
                        (float) $origin->fraction,
                        (float) $destination->fraction,
                        (float) $edge->reverse_cost
                    );
                }
            } elseif ($startNode !== null) {
                if ($startNode === (int) $edge->source) {
                    $add(
                        -1,
                        -2,
                        (int) $edge->id,
                        'forward',
                        0.0,
                        (float) $destination->fraction,
                        (float) $edge->cost
                    );
                }

                if ($startNode === (int) $edge->target) {
                    $add(
                        -1,
                        -2,
                        (int) $edge->id,
                        'reverse',
                        1.0,
                        (float) $destination->fraction,
                        (float) $edge->reverse_cost
                    );
                }
            }
        }

        /*
         * حساب أطوال الحواف الافتراضية الجزئية.
         */
        $partials = array_values(array_filter(
            $virtual,
            fn (array $arc) => $arc['cost'] === null
        ));

        if ($partials) {
            $json = json_encode($partials, JSON_THROW_ON_ERROR);

            $lengthRows = DB::select(
                <<<'SQL'
                    SELECT
                        v.id,
                        e.length_m,
                        ST_Length(
                            ST_LineSubstring(
                                e.geom,
                                LEAST(v.first_f, v.last_f),
                                GREATEST(v.first_f, v.last_f)
                            )::geography
                        ) AS part_m
                    FROM jsonb_to_recordset(?::jsonb)
                        AS v(
                            id bigint,
                            edge_id bigint,
                            first_f float8,
                            last_f float8
                        )
                    JOIN routing_edges e ON e.id = v.edge_id
                SQL,
                [$json]
            );

            $lengths = [];

            foreach ($lengthRows as $row) {
                $lengths[(int) $row->id] = [
                    'full_m' => $row->length_m,
                    'part_m' => $row->part_m,
                ];
            }

            if (count($lengths) !== count($partials)) {
                throw new DatabaseRoutingError(
                    'invalid_graph',
                    'طول حافة جزئية مفقود'
                );
            }

            foreach ($virtual as &$arc) {
                if ($arc['cost'] !== null) {
                    continue;
                }

                $length = $lengths[$arc['id']] ?? null;

                $fullMetres = $length['full_m'] ?? null;
                $partMetres = $length['part_m'] ?? null;

                if (
                    $fullMetres === null ||
                    $partMetres === null ||
                    ! is_finite((float) $fullMetres) ||
                    (float) $fullMetres <= 0 ||
                    ! is_finite((float) $partMetres)
                ) {
                    throw new DatabaseRoutingError(
                        'invalid_graph',
                        'طول حافة غير صالح'
                    );
                }

                if ((float) $partMetres > 0) {
                    $arc['cost'] = $arc['full_cost']
                        * (float) $partMetres
                        / (float) $fullMetres;

                    $arc['length_m'] = (float) $partMetres;
                }
            }

            unset($arc);

            $virtual = array_values(array_filter(
                $virtual,
                fn (array $arc) => $arc['cost'] !== null
            ));
        }

        if (! $virtual) {
            throw new DatabaseRoutingError(
                'no_route',
                'لا يوجد مسار مسموح بين النقطتين'
            );
        }

        /*
         * تشغيل pgRouting على الانتقالات الأصلية والحواف الافتراضية.
         */
        $virtualJson = json_encode($virtual, JSON_THROW_ON_ERROR);

        $path = DB::select(
            <<<'SQL'
                SELECT path_seq, node, edge, cost
                FROM pgr_dijkstra(
                    format(
                        'SELECT id, source, target, cost,
                                -1::float8 AS reverse_cost
                         FROM routing_car_transitions
                         UNION ALL
                         SELECT id, source, target, cost, reverse_cost
                         FROM jsonb_to_recordset(%L::jsonb)
                         AS v(
                             id bigint,
                             source bigint,
                             target bigint,
                             cost float8,
                             reverse_cost float8
                         )',
                        ?
                    ),
                    -1::bigint,
                    -2::bigint,
                    directed => true
                )
                WHERE edge <> -1
                ORDER BY path_seq
            SQL,
            [$virtualJson]
        );

        if (! $path) {
            throw new DatabaseRoutingError(
                'no_route',
                'لا يوجد مسار مسموح بين النقطتين'
            );
        }

        $byId = [];

        foreach ($virtual as $arc) {
            $byId[(int) $arc['id']] = $arc;
        }

        $transitionIds = [];

        foreach ($path as $item) {
            $edgeId = (int) $item->edge;

            if (! isset($byId[$edgeId])) {
                $transitionIds[] = $edgeId;
            }
        }

        $transitions = [];

        if ($transitionIds) {
            $ids = '{' . implode(',', array_unique($transitionIds)) . '}';

            $transitionRows = DB::select(
                'SELECT id, edge_id, direction, cost
                 FROM routing_car_transitions
                 WHERE id = ANY(?::bigint[])',
                [$ids]
            );

            foreach ($transitionRows as $row) {
                $transitions[(int) $row->id] = $row;
            }
        }

        /*
         * تحويل مسار pgRouting إلى أجزاء هندسية.
         */
        $pieces = [];

        foreach ($path as $item) {
            $pathEdge = (int) $item->edge;
            $pathCost = (float) $item->cost;

            if (isset($byId[$pathEdge])) {
                $arc = $byId[$pathEdge];

                $edgeId = $arc['edge_id'];
                $first = $arc['first_f'];
                $last = $arc['last_f'];
                $expected = (float) $arc['cost'];
                $partMetres = $arc['length_m'];
            } else {
                $transition = $transitions[$pathEdge] ?? null;

                if (! $transition) {
                    throw new DatabaseRoutingError(
                        'invalid_graph',
                        'انتقال سيارة غير معروف'
                    );
                }

                $edgeId = (int) $transition->edge_id;
                $direction = $transition->direction;
                $expected = (float) $transition->cost;

                $first = $direction === 'forward' ? 0.0 : 1.0;
                $last = $direction === 'forward' ? 1.0 : 0.0;

                $partMetres = null;
            }

            if (abs($pathCost - $expected) > 1e-6) {
                throw new DatabaseRoutingError(
                    'invalid_graph',
                    'تكلفة انتقال غير متطابقة'
                );
            }

            if ($edgeId !== null) {
                $pieces[] = [
                    'ord' => count($pieces),
                    'edge_id' => $edgeId,
                    'first_f' => $first,
                    'last_f' => $last,
                    'cost' => $pathCost,
                    'length_m' => $partMetres,
                ];
            }
        }

        if (! $pieces) {
            throw new DatabaseRoutingError(
                'empty_route',
                'لا يوجد جزء قابل للاجتياز بين النقطتين'
            );
        }

        $piecesJson = json_encode($pieces, JSON_THROW_ON_ERROR);

        $rows = DB::select(
            <<<'SQL'
                SELECT
                    p.ord,
                    p.cost,
                    p.first_f,
                    p.last_f,
                    COALESCE(
                        p.length_m,
                        ST_Length(g.geom::geography)
                    ) AS length_m,
                    ST_AsGeoJSON(g.geom) AS geometry
                FROM jsonb_to_recordset(?::jsonb)
                    AS p(
                        ord integer,
                        edge_id bigint,
                        first_f float8,
                        last_f float8,
                        cost float8,
                        length_m float8
                    )
                JOIN routing_edges e ON e.id = p.edge_id
                CROSS JOIN LATERAL (
                    SELECT
                        CASE
                            WHEN p.first_f < p.last_f
                            THEN ST_LineSubstring(
                                e.geom,
                                p.first_f,
                                p.last_f
                            )
                            ELSE ST_Reverse(
                                ST_LineSubstring(
                                    e.geom,
                                    p.last_f,
                                    p.first_f
                                )
                            )
                        END AS geom
                ) g
                ORDER BY p.ord
            SQL,
            [$piecesJson]
        );

        if (count($rows) !== count($pieces)) {
            throw new DatabaseRoutingError(
                'invalid_graph',
                'هندسة حافة مفقودة'
            );
        }

        return array_map(
            fn (object $row) => (object) [
                'node' => null,
                'next_node' => 0,
                'cost' => (float) $row->cost,
                'first_f' => (float) $row->first_f,
                'last_f' => (float) $row->last_f,
                'metres' => (float) $row->length_m,
                'geometry' => $row->geometry,
            ],
            $rows
        );
    }

    /**
     * إضافة حافة افتراضية عبر الدالة المشتركة.
     */
    private function addCarVirtualArc(
        callable $add,
        int $source,
        int $target,
        int $edgeId,
        string $direction,
        float $first,
        float $last,
        float $cost
    ): void {
        $add(
            $source,
            $target,
            $edgeId,
            $direction,
            $first,
            $last,
            $cost
        );
    }
}
