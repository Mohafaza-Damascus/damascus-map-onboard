<?php

namespace Database\Seeders;

use App\Models\Bus;
use App\Models\BusRoute;
use App\Services\Admin\RoadAlignService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class TransitLinesSeeder extends Seeder
{
    private const DATA_FILE = 'database/seeders/data/transit_lines.js';

    private const COLOR = '#3a6962';
    private const PRICE = '50';
    private const TRIP_MINUTES = 40;
    private const START_POINT = 'سومرية';
    private const END_POINT = 'العباسيين';
    private const ALIGN_MAX_DEVIATION = 35.0;

    public function run(): void
    {
        $path = base_path(self::DATA_FILE);

        if (! is_file($path)) {
            throw new RuntimeException(
                "Transit lines data file not found: {$path}"
            );
        }

        $features = $this->loadFeatures($path);
        $groups = $this->groupFeatures($features);

        $aligner = app(RoadAlignService::class);

        $created = 0;
        $skipped = 0;

        DB::transaction(function () use (
            $groups,
            $aligner,
            &$created,
            &$skipped
        ): void {
            foreach ($groups as $group) {
                $bus = Bus::query()
                    ->where('name', $group['name'])
                    ->lockForUpdate()
                    ->first();

                if (! $bus) {
                    $bus = Bus::create([
                        'name' => $group['name'],
                        'color' => self::COLOR,
                        'old_price' => null,
                        'new_price' => self::PRICE,
                        'is_active' => true,
                    ]);
                } elseif (! $bus->is_active) {
                    throw new RuntimeException(
                        "The bus '{$group['name']}' exists but is inactive."
                    );
                }

                foreach ($group['directions'] as $direction => $feature) {
                    $alreadyExists = BusRoute::query()
                        ->where('bus_id', $bus->id)
                        ->where('direction', $direction)
                        ->where('is_active', true)
                        ->exists();

                    if ($alreadyExists) {
                        $skipped++;
                        continue;
                    }

                    $geometry = $this->normalizeGeometry(
                        $feature['geometry'] ?? null,
                        $group['name'],
                        $direction
                    );

                    // Align the imported geometry with roads from MBTiles.
                    $aligned = $aligner->alignLine(
                        $geometry['coordinates'],
                        self::ALIGN_MAX_DEVIATION
                    );

                    $alignedGeometry = $aligned['geometry'];

                    $this->command?->line(sprintf(
    '%s | %s | matched: %d%% | mean shift: %.1fm | max shift: %.1fm',
    $group['name'],
    $direction,
    $aligned['stats']['matched_pct'],
    $aligned['stats']['mean_shift_m'],
    $aligned['stats']['max_shift_m']
));

                    $distance = $this->calculateLength(
                        $alignedGeometry['coordinates']
                    );

                    $startPoint = self::START_POINT;
                    $endPoint = self::END_POINT;

                    if ($direction === 'inbound') {
                        [$startPoint, $endPoint] = [
                            $endPoint,
                            $startPoint,
                        ];
                    }

                    $version = ((int) BusRoute::query()
                        ->where('bus_id', $bus->id)
                        ->where('direction', $direction)
                        ->max('version')) + 1;

                    BusRoute::create([
                        'bus_id' => $bus->id,
                        'version' => $version,
                        'lineString' => $alignedGeometry,
                        'distance' => $distance,
                        'trip_time' => self::TRIP_MINUTES,
                        'direction' => $direction,
                        'start_point' => $startPoint,
                        'end_point' => $endPoint,
                        'is_active' => true,
                    ]);

                    $created++;
                }
            }
        });

        $this->command?->info("Transit lines import completed.");
        $this->command?->info("Created routes: {$created}");
        $this->command?->info("Skipped existing routes: {$skipped}");
    }

    private function loadFeatures(string $path): array
    {
        $content = file_get_contents($path);

        if ($content === false) {
            throw new RuntimeException('Unable to read transit lines file.');
        }

        $firstBrace = strpos($content, '{');
        $lastBrace = strrpos($content, '}');

        if ($firstBrace === false || $lastBrace === false || $lastBrace < $firstBrace) {
            throw new RuntimeException('Invalid transit lines file format.');
        }

        $json = substr(
            $content,
            $firstBrace,
            $lastBrace - $firstBrace + 1
        );

        try {
            $data = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new RuntimeException(
                'Unable to decode transit lines JSON: ' . $e->getMessage(),
                previous: $e
            );
        }

        if (
            ! is_array($data)
            || ($data['type'] ?? null) !== 'FeatureCollection'
            || ! is_array($data['features'] ?? null)
        ) {
            throw new RuntimeException('Invalid GeoJSON FeatureCollection.');
        }

        return $data['features'];
    }

    private function groupFeatures(array $features): array
    {
        $groups = [];

        foreach ($features as $index => $feature) {
            $properties = $feature['properties'] ?? [];

            $name = trim((string) ($properties['اسم_الخط'] ?? ''));

            if ($name === '') {
                throw new RuntimeException(
                    "Feature {$index} has no line name."
                );
            }

            $rawDirection = trim(
                (string) ($properties['اتجاه_الخط'] ?? '')
            );

            $direction = match ($rawDirection) {
                'ذهاب' => 'outbound',
                'إياب' => 'inbound',
                default => throw new RuntimeException(
                    "Unknown direction '{$rawDirection}' for line '{$name}'."
                ),
            };

            if (isset($groups[$name]['directions'][$direction])) {
                throw new RuntimeException(
                    "Duplicate direction '{$rawDirection}' for line '{$name}'."
                );
            }

            $groups[$name]['name'] = $name;
            $groups[$name]['directions'][$direction] = $feature;
        }

        return $groups;
    }

    private function normalizeGeometry(
        mixed $geometry,
        string $lineName,
        string $direction
    ): array {
        if (! is_array($geometry)) {
            throw new RuntimeException(
                "Missing geometry for '{$lineName}' ({$direction})."
            );
        }

        $type = $geometry['type'] ?? null;
        $coordinates = $geometry['coordinates'] ?? null;

        if ($type === 'MultiLineString') {
            if (! is_array($coordinates) || count($coordinates) !== 1) {
                throw new RuntimeException(
                    "Line '{$lineName}' ({$direction}) has multiple line parts. Merge them in QGIS first."
                );
            }

            $coordinates = $coordinates[0];
        } elseif ($type !== 'LineString') {
            throw new RuntimeException(
                "Unsupported geometry type for '{$lineName}' ({$direction})."
            );
        }

        if (! is_array($coordinates) || count($coordinates) < 2) {
            throw new RuntimeException(
                "Line '{$lineName}' ({$direction}) must contain at least two points."
            );
        }

        $normalized = [];

        foreach ($coordinates as $point) {
            if (! is_array($point) || count($point) < 2) {
                throw new RuntimeException(
                    "Invalid coordinate in '{$lineName}' ({$direction})."
                );
            }

            $lon = $point[0];
            $lat = $point[1];

            if (
                ! is_numeric($lon)
                || ! is_numeric($lat)
                || ! is_finite((float) $lon)
                || ! is_finite((float) $lat)
            ) {
                throw new RuntimeException(
                    "Non-numeric coordinate in '{$lineName}' ({$direction})."
                );
            }

            $lon = (float) $lon;
            $lat = (float) $lat;

            if ($lon < -180 || $lon > 180 || $lat < -90 || $lat > 90) {
                throw new RuntimeException(
                    "Coordinate out of range in '{$lineName}' ({$direction})."
                );
            }

            // Keep longitude and latitude only; discard altitude if present.
            $normalized[] = [$lon, $lat];
        }

        return [
            'type' => 'LineString',
            'coordinates' => $normalized,
        ];
    }

    private function calculateLength(array $coordinates): float
    {
        $distance = 0.0;

        for ($i = 1, $count = count($coordinates); $i < $count; $i++) {
            $distance += $this->haversineDistance(
                $coordinates[$i - 1],
                $coordinates[$i]
            );
        }

        return $distance;
    }

    private function haversineDistance(array $a, array $b): float
    {
        $earthRadius = 6371000.0;

        $lat1 = deg2rad($a[1]);
        $lat2 = deg2rad($b[1]);

        $deltaLat = deg2rad($b[1] - $a[1]);
        $deltaLon = deg2rad($b[0] - $a[0]);

        $h = sin($deltaLat / 2) ** 2
            + cos($lat1) * cos($lat2)
            * sin($deltaLon / 2) ** 2;

        return 2 * $earthRadius * asin(
            min(1.0, sqrt($h))
        );
    }
}
