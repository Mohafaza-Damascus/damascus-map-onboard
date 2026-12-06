<?php

namespace App\Services\App;

use App\Models\Bus;
use App\Models\BusRoute;

class TransitService
{
    /**
     * قائمة خطوط النقل العام واتجاهاتها.
     */
    public function lines(): array
    {
        $buses = Bus::query()
            ->where('is_active', true)
            ->with([
                'routes' => function ($query) {
                    $query
                        ->where('is_active', true)
                        ->orderByRaw("
                            CASE WHEN direction = 'outbound'
                            THEN 0 ELSE 1 END
                        ")
                        ->orderBy('id');
                },
            ])
            ->get();

        $results = [];

        foreach ($buses as $bus) {
            $activeRoutes = $bus->routes;

            if ($activeRoutes->isEmpty()) {
                continue;
            }

            // أول مسار بعد ترتيب الذهاب ثم الإياب.
            $route = $activeRoutes->first();

            $coordinates = $route->lineString['coordinates'] ?? [];

            if (empty($coordinates)) {
                continue;
            }

            $start = [
                'name' => $route->start_point,
                'coordinates' => $coordinates[0],
            ];

            $end = [
                'name' => $route->end_point,
                'coordinates' => $coordinates[count($coordinates) - 1],
            ];

            $routes = [];

            foreach ($activeRoutes as $activeRoute) {
                $routeCoordinates =
                    $activeRoute->lineString['coordinates'] ?? [];

                if (empty($routeCoordinates)) {
                    continue;
                }

                $routeStart = [
                    'name' => $activeRoute->start_point,
                    'coordinates' => $routeCoordinates[0],
                ];

                $routeEnd = [
                    'name' => $activeRoute->end_point,
                    'coordinates' => $routeCoordinates[
                        count($routeCoordinates) - 1
                    ],
                ];

                $routes[] = [
                    'route_id' => $activeRoute->id,
                    'direction' => $activeRoute->direction,
                    'direction_name' => $this->directionName(
                        $activeRoute->direction
                    ),
                    'geometry' => $activeRoute->lineString,

                    'start_terminal' => $routeStart,
                    'destination_terminal' => $routeEnd,

                    'stops' => [
                        [
                            'id' => 1,
                            'name' => $activeRoute->start_point,
                            'coordinates' => $routeCoordinates[0],
                            'is_start' => true,
                        ],
                        [
                            'id' => 2,
                            'name' => $activeRoute->end_point,
                            'coordinates' => $routeCoordinates[
                                count($routeCoordinates) - 1
                            ],
                            'is_destination' => true,
                        ],
                    ],

                    'cost' => (float) $bus->new_price,
                    'length_km' => (float) $activeRoute->distance / 1000,
                    'trip_time_mins' => $activeRoute->trip_time,
                ];
            }

            $results[] = [
                'id' => $bus->id,
                'name' => $bus->name,
                'name_en' => '',
                'code' => (string) $bus->id,

                'color' => $bus->color,
                'group_id' => (string) $bus->id,
                'group_title' => $bus->name,

                'corridor' => '',
                'corridor_slug' => '',

                'direction' => $route->direction,
                'direction_name' => $this->directionName(
                    $route->direction
                ),

                'start_terminal' => $start,
                'destination_terminal' => $end,

                'stops' => [
                    array_merge($start, [
                        'id' => 1,
                        'is_start' => true,
                    ]),
                    array_merge($end, [
                        'id' => 2,
                        'is_destination' => true,
                    ]),
                ],

                'stops_count' => 2,
                'cost' => (float) $bus->new_price,
                'length_km' => (float) $route->distance / 1000,
                'trip_time_mins' => $route->trip_time,
                'geometry' => $route->lineString,
                'routes' => $routes,
            ];
        }

        return [
            'count' => count($results),
            'results' => $results,
        ];
    }

    /**
     * جميع المسارات النشطة بصيغة GeoJSON FeatureCollection.
     */
    public function allRoutesGeoJson(): array
    {
        $routes = BusRoute::query()
            ->where('is_active', true)
            ->whereHas('bus', function ($query) {
                $query->where('is_active', true);
            })
            ->with('bus')
            ->get();

        $features = [];

        foreach ($routes as $route) {
            $bus = $route->bus;

            $features[] = [
                'type' => 'Feature',
                'id' => $route->id,

                'properties' => [
                    'route_id' => $route->id,
                    'line_id' => $bus->id,
                    'line_name' => $bus->name,
                    'line_code' => (string) $bus->id,
                    'direction' => $route->direction,
                    'color' => $bus->color ?: '#064239',
                    'cost' => (float) $bus->new_price,
                    'length_km' => (float) $route->distance / 1000,
                    'trip_time_mins' => $route->trip_time,
                ],

                'geometry' => $route->lineString,
            ];
        }

        return [
            'type' => 'FeatureCollection',
            'count' => count($features),
            'features' => $features,
        ];
    }

    /**
     * GeoJSON لمسار محدد.
     *
     * لا نشترط أن يكون المسار أو الباص نشطاً،
     * مطابقاً لسلوك Django.
     */
    public function routeGeoJson(int $routeId): array
    {
        $route = BusRoute::query()
            ->with('bus')
            ->findOrFail($routeId);

        $bus = $route->bus;

        return [
            'type' => 'Feature',
            'id' => $route->id,

            'properties' => [
                'route_id' => $route->id,
                'line_id' => $bus->id,
                'line_name' => $bus->name,
                'direction' => $route->direction,
                'color' => $bus->color,
                'cost' => (float) $bus->new_price,
                'length_km' => (float) $route->distance / 1000,
                'trip_time_mins' => $route->trip_time,
            ],

            'geometry' => $route->lineString,
        ];
    }

    /**
     * تحويل الاتجاه إلى اسمه العربي.
     */
    private function directionName(string $direction): string
    {
        return $direction === 'outbound' ? 'ذهاب' : 'إياب';
    }
}
