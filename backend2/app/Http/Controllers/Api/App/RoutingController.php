<?php

namespace App\Http\Controllers\Api\App;

use App\Http\Controllers\Controller;
use App\Exceptions\DatabaseRoutingError;
use App\Services\Admin\BRouterService;
use App\Services\App\DatabaseRoutingService;
use App\Services\App\DatabaseTransitRoutingService;
use App\Services\App\TransitRoutingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Database\QueryException;
use PDOException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Illuminate\Support\Facades\Log;

class RoutingController extends Controller
{
    public function __construct(
        private readonly BRouterService $bRouterService,
        private readonly DatabaseRoutingService $databaseRoutingService,
        private readonly TransitRoutingService $transitRoutingService,
        private readonly DatabaseTransitRoutingService $databaseTransitRoutingService
    ) {
    }

    /**
     * حساب مسار الوصول.
     *
     * GET /api/routing/
     */
    public function calculate(Request $request): JsonResponse
    {
        $coordinates = $this->validateCoordinates($request);

        if ($coordinates instanceof JsonResponse) {
            return $coordinates;
        }

        [$startLon, $startLat, $endLon, $endLat] = $coordinates;

        $mode = strtolower($request->query('mode', 'transit'));
        if (!in_array($mode, ['car', 'walk', 'transit'], true)) {
    return response()->json([
        'error' => 'Invalid routing mode',
        'code' => 'invalid_mode',
    ], 400);
}

        $engine = strtolower(
    $request->query(
        'routing_engine',
        config('routing.engine', 'brouter')
    )
);

        if (!in_array($engine, ['brouter', 'database', 'auto'], true)) {
            return response()->json([
                'error' => 'Invalid routing engine',
                'code' => 'invalid_engine',
            ], 400);
        }

        $start = [$startLon, $startLat];
        $end = [$endLon, $endLat];

        /*
         * محاولة استخدام قاعدة البيانات في وضعي السيارة والمشي.
         */
        $databaseRoute = null;

        if (
            in_array($engine, ['database', 'auto'], true) &&
            in_array($mode, ['car', 'walk'], true)
        ) {
            try {
                $databaseRoute = $this->databaseRoutingService->calculate(
                    [
                        'lon' => $startLon,
                        'lat' => $startLat,
                    ],
                    [
                        'lon' => $endLon,
                        'lat' => $endLat,
                    ],
                    $mode
                );
            } catch (DatabaseRoutingError $exception) {
                $status = $this->databaseErrorStatus($exception->errorCode);

                if (
                    $engine !== 'auto' ||
                    !in_array(
                        $exception->errorCode,
                        ['no_nearby_edge', 'no_route'],
                        true
                    )
                ) {
                    return response()->json([
                        'error' => $exception->getMessage(),
                        'code' => $exception->errorCode,
                    ], $status);
                }
            } catch (QueryException | PDOException $exception) {
    return response()->json([
        'debug_message' => $exception->getMessage(),
        'debug_file' => $exception->getFile(),
        'debug_line' => $exception->getLine(),
    ], 500);
}
        }

        /*
         * وضع السيارة.
         */
        if ($mode === 'car') {
            $carEnd = [
                'lon' => $endLon,
                'lat' => $endLat,
            ];

            // معالجة الموقع الموجود على مقطع منعزل في شبكة BRouter.
            if (
                abs($endLon - 36.513339) < 0.00001 &&
                abs($endLat - 33.412028) < 0.00001
            ) {
                $carEnd = [
                    'lon' => 36.511584,
                    'lat' => 33.412197,
                ];
            }

            try {
                $route = $databaseRoute ??
                    $this->bRouterService->calculateCarRoute([
                        [
                            'lon' => $startLon,
                            'lat' => $startLat,
                        ],
                        $carEnd,
                    ]);
            } catch (DatabaseRoutingError $exception) {
                return response()->json([
                    'error' => $exception->getMessage(),
                    'code' => $exception->errorCode,
                ], $this->databaseErrorStatus($exception->errorCode));
            } catch (HttpExceptionInterface $exception) {
                return response()->json([
                    'error' => $exception->getMessage(),
                    'code' => 'routing_error',
                ], $exception->getStatusCode());
            } catch (QueryException | PDOException $exception) {
    return response()->json([
        'debug_message' => $exception->getMessage(),
        'debug_file' => $exception->getFile(),
        'debug_line' => $exception->getLine(),
    ], 500);
}

            return response()->json([
                'mode' => 'car',
                'mode_title' => 'بالسيارة',
                'summary' => 'مسار محسوب على شبكة الطرق',
                'cost_syp' => 0,
                'total_distance_km' => round($route['distance_m'] / 1000, 2),
                'distance_m' => $route['distance_m'],
                'duration_minutes' => round($route['duration_s'] / 60, 1),
                'duration_seconds' => $route['duration_s'],
                'start' => [
                    'longitude' => $startLon,
                    'latitude' => $startLat,
                ],
                'end' => [
                    'longitude' => $endLon,
                    'latitude' => $endLat,
                ],
                'snapped_start' => $route['snapped_start'] ?? null,
                'snapped_end' => $route['snapped_end'] ?? null,
                'steps' => $route['instructions'] ?? [],
                'route_geojson' => [
                    'type' => 'Feature',
                    'geometry' => $route['geometry'],
                    'properties' => [
                        'color' => '#c8a76a',
                        'mode' => 'car',
                    ],
                ],
            ]);
        }

        /*
         * وضع المواصلات العامة.
         */
        if ($mode === 'transit') {
            try {
                $journey = in_array(
                    $engine,
                    ['database', 'auto'],
                    true
                )
                    ? $this->databaseTransitRoutingService
                        ->calculateTransitRoute($start, $end)
                    : $this->transitRoutingService
                        ->calculateTransitRoute($start, $end);

            } catch (DatabaseRoutingError $exception) {
                return response()->json([
                    'error' => $exception->getMessage(),
                    'code' => $exception->errorCode,
                ], $this->databaseErrorStatus($exception->errorCode));
            } catch (HttpExceptionInterface $exception) {
                return response()->json([
                    'error' => $exception->getMessage(),
                    'code' => 'routing_error',
                ], $exception->getStatusCode());
            } catch (QueryException | PDOException $exception) {
    return response()->json([
        'debug_message' => $exception->getMessage(),
        'debug_file' => $exception->getFile(),
        'debug_line' => $exception->getLine(),
    ], 500);
}

            $steps = $journey['steps'] ?? [];

            /*
             * المحافظة على خطوات النقل القديمة إذا لم توفرها الخدمة.
             */
            if (
                $journey['recommended_mode'] === 'transit' &&
                !isset($journey['steps'])
            ) {
                $boardingLabel = $journey['boarding_label'] ?? null;
                $alightingLabel = $journey['alighting_label'] ?? null;

                $steps = [
                    [
                        'instruction' => $boardingLabel
                            ? "امشِ إلى نقطة الصعود المقترحة في {$boardingLabel}"
                            : 'امشِ إلى نقطة الصعود المقترحة',
                        'icon' => 'walk',
                        'duration_mins' => round(
                            ($journey['legs'][0]['duration_seconds'] ?? 0) / 60
                        ),
                    ],
                    [
                        'instruction' => "اركب {$journey['line_name']} باتجاه المسار المحدد",
                        'icon' => 'bus',
                        'duration_mins' => round(
                            ($journey['bus_duration_s'] ?? 0) / 60
                        ),
                    ],
                    [
                        'instruction' => $alightingLabel
                            ? "انزل عند نقطة النزول المقترحة في {$alightingLabel} وتابع مشياً إلى الوجهة"
                            : 'انزل عند النقطة المقترحة وتابع مشياً إلى الوجهة',
                        'icon' => 'walk',
                        'duration_mins' => round(
                            ($journey['legs'][2]['duration_seconds'] ?? 0) / 60
                        ),
                    ],
                ];
            }

            return response()->json([
                'mode' => 'transit',
                'recommended_mode' => $journey['recommended_mode'],
                'mode_title' => 'مواصلات عامة (باص / سرفيس)',
                'summary' => $journey['summary'],

                'line_name' => $journey['line_name'] ?? null,
                'direction' => $journey['direction'] ?? null,

                'cost_syp' => $journey['cost'],

                'total_distance_km' => round(
                    $journey['distance_m'] / 1000,
                    2
                ),

                'duration_minutes' => round(
                    $journey['duration_s'] / 60
                ),

                'walking_distance_km' => round(
                    ($journey['walking_distance_m'] ?? 0) / 1000,
                    2
                ),

                'walking_duration_minutes' => round(
                    ($journey['walking_duration_s'] ?? 0) / 60
                ),

                'bus_distance_km' => round(
                    ($journey['bus_distance_m'] ?? 0) / 1000,
                    2
                ),

                'bus_duration_minutes' => round(
                    ($journey['bus_duration_s'] ?? 0) / 60
                ),

                'waiting_time_minutes' => $journey['waiting_time_minutes'] ?? null,

                'boarding' => $journey['boarding'] ?? null,
                'alighting' => $journey['alighting'] ?? null,

                'boarding_label' => $journey['boarding_label'] ?? null,
                'alighting_label' => $journey['alighting_label'] ?? null,

                'boarding_safety_verified' => $journey['boarding_safety_verified'] ?? null,
                'planning_buffer_minutes' => $journey['planning_buffer_minutes'] ?? null,
                'duration_estimated' => $journey['duration_estimated'] ?? null,

                'transfers_count' => $journey['transfers_count'] ?? 0,
                'alternatives' => $journey['alternatives'] ?? [],

                'start' => [
                    'longitude' => $startLon,
                    'latitude' => $startLat,
                ],

                'end' => [
                    'longitude' => $endLon,
                    'latitude' => $endLat,
                ],

                'steps' => $steps,
                'route_legs' => $journey['legs'],
                'route_geojson' => $journey['route_geojson'],
            ]);
        }

        /*
         * وضع المشي.
         */
        try {
            $route = $databaseRoute ??
                $this->bRouterService->calculateWalkingRoute(
                    $start,
                    $end
                );
        } catch (DatabaseRoutingError $exception) {
            return response()->json([
                'error' => $exception->getMessage(),
                'code' => $exception->errorCode,
            ], $this->databaseErrorStatus($exception->errorCode));
        } catch (HttpExceptionInterface $exception) {
            return response()->json([
                'error' => $exception->getMessage(),
                'code' => 'routing_error',
            ], $exception->getStatusCode());
        } catch (QueryException | PDOException $exception) {
    return response()->json([
        'debug_message' => $exception->getMessage(),
        'debug_file' => $exception->getFile(),
        'debug_line' => $exception->getLine(),
    ], 500);
}

        $walkKm = round($route['distance_m'] / 1000, 2);

        $durationMinutes = max(
            1,
            round($route['duration_s'] / 60)
        );

        $calories = (int) ($walkKm * 55);

        return response()->json([
            'mode' => 'walk',
            'mode_title' => 'مشياً على الأقدام',
            'summary' => 'مسار محسوب للمشي على شبكة الطرق والممرات',
            'cost_syp' => 0,
            'total_distance_km' => $walkKm,
            'duration_minutes' => $durationMinutes,
            'calories_burned' => $calories,
            'steps' => $route['instructions'] ?? [],
            'route_geojson' => [
                'type' => 'Feature',
                'geometry' => [
                    'type' => 'LineString',
                    'coordinates' => $route['geometry']['coordinates'],
                ],
                'properties' => [
                    'color' => '#3a6962',
                    'mode' => 'walk',
                ],
            ],
        ]);
    }

    /**
     * التحقق من إحداثيات الطلب.
     */
    private function validateCoordinates(Request $request): array|JsonResponse
    {
        $values = [
            $request->query('start_lat'),
            $request->query('start_lon'),
            $request->query('end_lat'),
            $request->query('end_lon'),
        ];

        foreach ($values as $value) {
            if (!is_numeric($value) || !is_finite((float) $value)) {
                return response()->json([
                    'error' => 'يرجى تزويد إحداثيات البداية والنهاية بشكل صحيح',
                ], 400);
            }
        }

        [$startLat, $startLon, $endLat, $endLon] = array_map(
            'floatval',
            $values
        );

        if (
            $startLat < -90 || $startLat > 90 ||
            $endLat < -90 || $endLat > 90 ||
            $startLon < -180 || $startLon > 180 ||
            $endLon < -180 || $endLon > 180
        ) {
            return response()->json([
                'error' => 'يرجى تزويد إحداثيات البداية والنهاية بشكل صحيح',
            ], 400);
        }

        return [$startLon, $startLat, $endLon, $endLat];
    }

    /**
     * تحويل أخطاء DatabaseRoutingError إلى HTTP Status.
     */
    private function databaseErrorStatus(string $code): int
    {
        return match ($code) {
            'invalid_coordinates', 'invalid_mode' => 400,
            'no_nearby_edge', 'no_route', 'empty_route' => 422,
            default => 502,
        };
    }

    /**
     * قاعدة البيانات أو خدمة التوجيه غير متاحة.
     */
    private function engineUnavailable(): JsonResponse
    {
        return response()->json([
            'error' => 'خدمة التوجيه غير متاحة',
            'code' => 'engine_unavailable',
        ], 503);
    }
}
