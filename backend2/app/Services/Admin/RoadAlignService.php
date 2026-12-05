<?php

namespace App\Services\Admin;

use RuntimeException;
use SQLite3;
use Throwable;

class RoadAlignService
{
    private const TILE_ZOOM = 14;

    private const ROAD_CLASSES = [
        'motorway',
        'trunk',
        'primary',
        'secondary',
        'tertiary',
        'minor',
        'service',
    ];

    private const SKIP_SERVICE = [
        'parking_aisle',
        'driveway',
        'drive-through',
    ];

    /**
     * محاذاة خط موجود مسبقاً مع شبكة الطرق في MBTiles.
     *
     * @param array $original [[lon, lat], ...]
     * @return array{geometry: array, stats: array}
     */
    public function alignLine(
        array $original,
        float $maxDev = 35.0
    ): array {
        if (count($original) < 2) {
            throw new RuntimeException('المسار يحتاج نقطتين على الأقل.');
        }

        $original = $this->normalizeCoordinates($original);

        $lons = array_column($original, 0);
        $lats = array_column($original, 1);

        $bbox = [
            min($lons),
            min($lats),
            max($lons),
            max($lats),
        ];

        $mbtilesPath = config('services.mbtiles.path');

        if (! $mbtilesPath || ! is_file($mbtilesPath)) {
            throw new RuntimeException('ملف MBTiles غير موجود.');
        }

        $roads = $this->loadRoads($mbtilesPath, $bbox);

        if (empty($roads)) {
            throw new RuntimeException(
                'لم يتم العثور على طرق ضمن نطاق المسار في MBTiles.'
            );
        }

        return $this->runAlignment($original, $roads, $maxDev);
    }

    private function normalizeCoordinates(array $coordinates): array
    {
        $result = [];

        foreach ($coordinates as $point) {
            if (
                ! is_array($point) ||
                ! isset($point[0], $point[1]) ||
                ! is_numeric($point[0]) ||
                ! is_numeric($point[1])
            ) {
                throw new RuntimeException('إحداثيات المسار غير صحيحة.');
            }

            $lon = (float) $point[0];
            $lat = (float) $point[1];

            if (
                ! is_finite($lon) ||
                ! is_finite($lat) ||
                $lon < -180 ||
                $lon > 180 ||
                $lat < -90 ||
                $lat > 90
            ) {
                throw new RuntimeException('إحداثيات المسار خارج النطاق الصحيح.');
            }

            $result[] = [$lon, $lat];
        }

        return $result;
    }

    // ---------------------------------------------------------
    // قراءة MBTiles وطبقة transportation
    // ---------------------------------------------------------

    private function loadRoads(
        string $path,
        array $bbox,
        int $zoom = self::TILE_ZOOM,
        float $margin = 0.002
    ): array {
        [$west, $south, $east, $north] = $bbox;

        [$x0, $y0] = $this->tileIndex(
            $west - $margin,
            $north + $margin,
            $zoom
        );

        [$x1, $y1] = $this->tileIndex(
            $east + $margin,
            $south - $margin,
            $zoom
        );

        $db = new SQLite3($path, SQLITE3_OPEN_READONLY);
        $db->busyTimeout(5000);

        $statement = $db->prepare(
            'SELECT tile_data FROM tiles
             WHERE zoom_level = :zoom
             AND tile_column = :x
             AND tile_row = :y'
        );

        $roads = [];
        $n = 2 ** $zoom;

        try {
            for ($x = $x0; $x <= $x1; $x++) {
                for ($y = $y0; $y <= $y1; $y++) {
                    $statement->reset();
                    $statement->bindValue(':zoom', $zoom, SQLITE3_INTEGER);
                    $statement->bindValue(':x', $x, SQLITE3_INTEGER);
                    $statement->bindValue(
                        ':y',
                        $n - 1 - $y,
                        SQLITE3_INTEGER
                    );

                    $row = $statement->execute()?->fetchArray(SQLITE3_ASSOC);

                    if (! $row || $row['tile_data'] === null) {
                        continue;
                    }

                    $data = $row['tile_data'];

                    if (substr($data, 0, 2) === "\x1f\x8b") {
                        $data = gzdecode($data);

                        if ($data === false) {
                            throw new RuntimeException(
                                'تعذر فك ضغط بيانات إحدى الخرائط.'
                            );
                        }
                    }

                    $roads = array_merge(
                        $roads,
                        $this->decodeRoads($data, $zoom, $x, $y)
                    );
                }
            }
        } finally {
            $statement->close();
            $db->close();
        }

        return $roads;
    }

    private function tileIndex(float $lon, float $lat, int $zoom): array
    {
        $n = 2 ** $zoom;

        $x = (int) floor(($lon + 180.0) / 360.0 * $n);

        $latRad = deg2rad($lat);

        $y = (int) floor(
            (1 - asinh(tan($latRad)) / M_PI) / 2 * $n
        );

        return [
            max(0, min($n - 1, $x)),
            max(0, min($n - 1, $y)),
        ];
    }

    private function readVarint(string $buffer, int &$position): int
    {
        $result = 0;
        $shift = 0;
        $length = strlen($buffer);

        while ($position < $length) {
            $byte = ord($buffer[$position]);
            $position++;

            $result |= ($byte & 0x7F) << $shift;

            if (($byte & 0x80) === 0) {
                return $result;
            }

            $shift += 7;

            if ($shift > 63) {
                throw new RuntimeException('بيانات protobuf غير صالحة.');
            }
        }

        throw new RuntimeException('بيانات protobuf غير مكتملة.');
    }

    private function protobufFields(string $buffer): array
    {
        $fields = [];
        $position = 0;
        $length = strlen($buffer);

        while ($position < $length) {
            $key = $this->readVarint($buffer, $position);

            $field = $key >> 3;
            $wire = $key & 7;

            if ($wire === 0) {
                $value = $this->readVarint($buffer, $position);
            } elseif ($wire === 2) {
                $size = $this->readVarint($buffer, $position);

                if ($position + $size > $length) {
                    throw new RuntimeException(
                        'حقل protobuf يتجاوز حجم البيانات.'
                    );
                }

                $value = substr($buffer, $position, $size);
                $position += $size;
            } elseif ($wire === 1) {
                $value = substr($buffer, $position, 8);
                $position += 8;
            } elseif ($wire === 5) {
                $value = substr($buffer, $position, 4);
                $position += 4;
            } else {
                throw new RuntimeException(
                    'نوع حقل protobuf غير مدعوم.'
                );
            }

            $fields[] = [$field, $wire, $value];
        }

        return $fields;
    }

    private function packedValues(string $buffer): array
    {
        $values = [];
        $position = 0;
        $length = strlen($buffer);

        while ($position < $length) {
            $values[] = $this->readVarint($buffer, $position);
        }

        return $values;
    }

    private function valueString(string $buffer): ?string
    {
        foreach ($this->protobufFields($buffer) as [$field, $wire, $value]) {
            if ($field === 1 && $wire === 2) {
                return $value;
            }
        }

        return null;
    }

    private function tileToLonLat(
        float $px,
        float $py,
        int $extent,
        int $zoom,
        int $x,
        int $y
    ): array {
        $n = 2 ** $zoom;

        $lon = ($x + $px / $extent) / $n * 360.0 - 180.0;

        $lat = rad2deg(
            atan(
                sinh(
                    M_PI * (
                        1 - 2 * ($y + $py / $extent) / $n
                    )
                )
            )
        );

        return [$lon, $lat];
    }

    private function decodeRoads(
        string $data,
        int $zoom,
        int $x,
        int $y
    ): array {
        $roads = [];

        foreach ($this->protobufFields($data) as [$field, $wire, $layer]) {
            if ($field !== 3 || $wire !== 2) {
                continue;
            }

            $name = '';
            $extent = 4096;
            $keys = [];
            $values = [];
            $features = [];

            foreach ($this->protobufFields($layer) as [$f, $w, $v]) {
                if ($f === 1 && $w === 2) {
                    $name = $v;
                } elseif ($f === 2 && $w === 2) {
                    $features[] = $v;
                } elseif ($f === 3 && $w === 2) {
                    $keys[] = $v;
                } elseif ($f === 4 && $w === 2) {
                    $values[] = $v;
                } elseif ($f === 5 && $w === 0) {
                    $extent = $v;
                }
            }

            if ($name !== 'transportation') {
                continue;
            }

            $strings = array_map(
                fn ($value) => $this->valueString($value),
                $values
            );

            foreach ($features as $feature) {
                $geometryType = 0;
                $tags = [];
                $geometry = [];

                foreach (
                    $this->protobufFields($feature) as [$f, $w, $v]
                ) {
                    if ($f === 2) {
                        $tags = array_merge(
                            $tags,
                            $w === 2 ? $this->packedValues($v) : [$v]
                        );
                    } elseif ($f === 3) {
                        $geometryType = $v;
                    } elseif ($f === 4) {
                        $geometry = array_merge(
                            $geometry,
                            $w === 2 ? $this->packedValues($v) : [$v]
                        );
                    }
                }

                // LineString فقط
                if ($geometryType !== 2) {
                    continue;
                }

                $properties = [];

                for ($i = 0; $i + 1 < count($tags); $i += 2) {
                    if (
                        isset($keys[$tags[$i]]) &&
                        array_key_exists($tags[$i + 1], $strings)
                    ) {
                        $properties[$keys[$tags[$i]]] =
                            $strings[$tags[$i + 1]];
                    }
                }

                $class = $properties['class'] ?? null;
                $service = $properties['service'] ?? null;

                if (
                    ! in_array($class, self::ROAD_CLASSES, true) ||
                    in_array($service, self::SKIP_SERVICE, true)
                ) {
                    continue;
                }


$lines = [];
$currentLineIndex = null;
$cx = 0;
$cy = 0;
$i = 0;
$geometryCount = count($geometry);

while ($i < $geometryCount) {
    $command = $geometry[$i] & 7;
    $count = $geometry[$i] >> 3;
    $i++;

    if ($command !== 1 && $command !== 2) {
        throw new RuntimeException(
            'أمر Geometry غير مدعوم ضمن طبقة الطرق.'
        );
    }

    for ($j = 0; $j < $count; $j++) {
        if (! isset($geometry[$i + 1])) {
            throw new RuntimeException(
                'إحداثيات Geometry غير مكتملة.'
            );
        }

        $dx = ($geometry[$i] >> 1)
            ^ -($geometry[$i] & 1);

        $dy = ($geometry[$i + 1] >> 1)
            ^ -($geometry[$i + 1] & 1);

        $cx += $dx;
        $cy += $dy;
        $i += 2;

        $point = [$cx, $cy];

        if ($command === 1) {
            // كل MoveTo يبدأ جزءاً جديداً من الخط.
            $lines[] = [$point];
            $currentLineIndex = count($lines) - 1;
        } else {
            if ($currentLineIndex === null) {
                throw new RuntimeException(
                    'LineTo ظهر قبل MoveTo.'
                );
            }

            $lines[$currentLineIndex][] = $point;
        }
    }
}

                foreach ($lines as $line) {
                    if (count($line) < 2) {
                        continue;
                    }

                    $points = [];

                    foreach ($line as [$px, $py]) {
                        $points[] = $this->tileToLonLat(
                            $px,
                            $py,
                            $extent,
                            $zoom,
                            $x,
                            $y
                        );
                    }

                    $roads[] = [
                        'class' => $class,
                        'points' => $points,
                    ];
                }
            }
        }

        return $roads;
    }

    // ---------------------------------------------------------
    // بناء فهرس مقاطع الطرق
    // ---------------------------------------------------------

    private function buildRoadIndex(
        array $roads,
        float $kx,
        float $ky,
        float $cell = 60.0
    ): array {
        $segments = [];
        $grid = [];

        foreach ($roads as $roadId => $road) {
            $xy = [];

            foreach ($road['points'] as [$lon, $lat]) {
                $xy[] = [$lon * $kx, $lat * $ky];
            }

            for ($i = 0; $i < count($xy) - 1; $i++) {
                [$ax, $ay] = $xy[$i];
                [$bx, $by] = $xy[$i + 1];

                if ($ax === $bx && $ay === $by) {
                    continue;
                }

                $index = count($segments);

                $segments[] = [
                    $ax,
                    $ay,
                    $bx,
                    $by,
                    $roadId,
                    fmod(
                        rad2deg(atan2($bx - $ax, $by - $ay)) + 180.0,
                        180.0
                    ),
                ];

                $gx0 = (int) floor(min($ax, $bx) / $cell) - 1;
                $gx1 = (int) floor(max($ax, $bx) / $cell) + 1;
                $gy0 = (int) floor(min($ay, $by) / $cell) - 1;
                $gy1 = (int) floor(max($ay, $by) / $cell) + 1;

                for ($gx = $gx0; $gx <= $gx1; $gx++) {
                    for ($gy = $gy0; $gy <= $gy1; $gy++) {
                        $grid["{$gx}:{$gy}"][] = $index;
                    }
                }
            }
        }

        return compact('segments', 'grid', 'cell');
    }

    private function candidates(
        array $index,
        float $px,
        float $py,
        float $radius,
        int $limit = 6
    ): array {
        $cell = $index['cell'];
        $segments = $index['segments'];
        $grid = $index['grid'];

        $r = (int) floor($radius / $cell) + 1;

        $gx = (int) floor($px / $cell);
        $gy = (int) floor($py / $cell);

        $near = [];

        for ($ix = $gx - $r; $ix <= $gx + $r; $ix++) {
            for ($iy = $gy - $r; $iy <= $gy + $r; $iy++) {
                foreach ($grid["{$ix}:{$iy}"] ?? [] as $segmentId) {
                    $near[$segmentId] = true;
                }
            }
        }

        $best = [];

        foreach (array_keys($near) as $segmentId) {
            [$ax, $ay, $bx, $by, $roadId, $bearing] =
                $segments[$segmentId];

            $dx = $bx - $ax;
            $dy = $by - $ay;

            $t = (($px - $ax) * $dx + ($py - $ay) * $dy)
                / ($dx * $dx + $dy * $dy);

            $t = max(0.0, min(1.0, $t));

            $qx = $ax + $t * $dx;
            $qy = $ay + $t * $dy;

            $distance = hypot($px - $qx, $py - $qy);

            if (
                $distance <= $radius &&
                (
                    ! isset($best[$roadId]) ||
                    $distance < $best[$roadId][0]
                )
            ) {
                $best[$roadId] = [
                    $distance,
                    $qx,
                    $qy,
                    $roadId,
                    $bearing,
                ];
            }
        }

        $result = array_values($best);

        usort(
            $result,
            fn ($a, $b) => $a[0] <=> $b[0]
        );

        return array_slice($result, 0, $limit);
    }

    // ---------------------------------------------------------
    // خوارزمية المحاذاة
    // ---------------------------------------------------------

    private function bearingDiff(float $a, float $b): float
    {
        return abs(fmod($a - $b + 90.0 + 360.0, 180.0) - 90.0);
    }

    private function transitionCost(
        int $i,
        ?array $a,
        ?array $b,
        array $dense
    ): float {
        if ($a === null && $b === null) {
            return 0.0;
        }

        if ($a === null || $b === null) {
            return 1.0;
        }

        $stepOriginal = hypot(
            $dense[$i][0] - $dense[$i - 1][0],
            $dense[$i][1] - $dense[$i - 1][1]
        );

        $stepProjected = hypot(
            $b[1] - $a[1],
            $b[2] - $a[2]
        );

        return abs($stepProjected - $stepOriginal) / 6.0
            + ($a[3] === $b[3] ? 0.0 : 1.5);
    }

    private function simplify(array $points, float $tolerance): array
    {
        if (count($points) < 3) {
            return $points;
        }

        $count = count($points);

        $keep = array_fill(0, $count, false);
        $keep[0] = true;
        $keep[$count - 1] = true;

        $stack = [[0, $count - 1]];

        while (! empty($stack)) {
            [$a, $b] = array_pop($stack);

            [$ax, $ay] = $points[$a];
            [$bx, $by] = $points[$b];

            $dx = $bx - $ax;
            $dy = $by - $ay;

            $segmentSquared = $dx * $dx + $dy * $dy;

            $farthestIndex = -1;
            $farthestDistance = 0.0;

            for ($i = $a + 1; $i < $b; $i++) {
                [$px, $py] = $points[$i];

                if ($segmentSquared == 0.0) {
                    $distance = hypot($px - $ax, $py - $ay);
                } else {
                    $t = (
                        ($px - $ax) * $dx +
                        ($py - $ay) * $dy
                    ) / $segmentSquared;

                    $t = max(0.0, min(1.0, $t));

                    $distance = hypot(
                        $px - $ax - $t * $dx,
                        $py - $ay - $t * $dy
                    );
                }

                if ($distance > $farthestDistance) {
                    $farthestIndex = $i;
                    $farthestDistance = $distance;
                }
            }

            if ($farthestDistance > $tolerance) {
                $keep[$farthestIndex] = true;

                $stack[] = [$a, $farthestIndex];
                $stack[] = [$farthestIndex, $b];
            }
        }

        $result = [];

        foreach ($points as $i => $point) {
            if ($keep[$i]) {
                $result[] = $point;
            }
        }

        return $result;
    }

    private function runAlignment(
        array $original,
        array $roads,
        float $maxDev
    ): array {
        $lat0 = $original[0][1];

        $kx = cos(deg2rad($lat0)) * 111320.0;
        $ky = 110574.0;

        $index = $this->buildRoadIndex($roads, $kx, $ky);

        $xy = [];

        foreach ($original as [$lon, $lat]) {
            $xy[] = [$lon * $kx, $lat * $ky];
        }

        // تكثيف الخط كل 15 متر تقريباً
        $dense = [$xy[0]];
        $step = 15.0;

        for ($i = 0; $i < count($xy) - 1; $i++) {
            $a = $xy[$i];
            $b = $xy[$i + 1];

            $distance = hypot(
                $b[0] - $a[0],
                $b[1] - $a[1]
            );

            $n = max(1, (int) floor($distance / $step) + 1);

            for ($k = 1; $k <= $n; $k++) {
                $f = $k / $n;

                $dense[] = [
                    $a[0] + ($b[0] - $a[0]) * $f,
                    $a[1] + ($b[1] - $a[1]) * $f,
                ];
            }
        }

        $count = count($dense);

        // اتجاه الخط عند كل نقطة
        $headings = [];

        for ($i = 0; $i < $count; $i++) {
            $a = $dense[max(0, $i - 2)];
            $b = $dense[min($count - 1, $i + 2)];

            $headings[] = fmod(
                rad2deg(
                    atan2(
                        $b[0] - $a[0],
                        $b[1] - $a[1]
                    )
                ) + 180.0,
                180.0
            );
        }

        $noneCost = 0.5 * ($maxDev / 10.0) ** 2 + 1.0;

        $states = [];
        $emissions = [];

        for ($i = 0; $i < $count; $i++) {
            [$px, $py] = $dense[$i];

            $candidates = $this->candidates(
                $index,
                $px,
                $py,
                $maxDev
            );

            $states[$i] = array_merge($candidates, [null]);

            $costs = [];

            foreach ($candidates as $candidate) {
                $difference = $this->bearingDiff(
                    $candidate[4],
                    $headings[$i]
                );

                $costs[] =
                    0.5 * ($candidate[0] / 10.0) ** 2
                    + min(6.0, 0.5 * ($difference / 30.0) ** 2);
            }

            $costs[] = $noneCost;
            $emissions[$i] = $costs;
        }

        // Viterbi
        $score = $emissions[0];
        $back = [array_fill(0, count($states[0]), -1)];

        for ($i = 1; $i < $count; $i++) {
            $newScore = [];
            $pointers = [];

            foreach ($states[$i] as $j => $b) {
                $bestValue = null;
                $bestPrevious = 0;

                foreach ($states[$i - 1] as $k => $a) {
                    $value = $score[$k] + $this->transitionCost(
                        $i,
                        $a,
                        $b,
                        $dense
                    );

                    if ($bestValue === null || $value < $bestValue) {
                        $bestValue = $value;
                        $bestPrevious = $k;
                    }
                }

                $newScore[$j] = $bestValue + $emissions[$i][$j];
                $pointers[$j] = $bestPrevious;
            }

            $score = $newScore;
            $back[] = $pointers;
        }

        $bestIndex = array_search(min($score), $score, true);

        // استعادة المسار الأفضل
        $chosen = array_fill(0, $count, null);
        $j = $bestIndex;

        for ($i = $count - 1; $i >= 0; $i--) {
            $chosen[$i] = $states[$i][$j];

            if ($i > 0) {
                $j = $back[$i][$j];
            }
        }

        // حساب الإزاحات
        $offsets = [];
        $matchedIndices = [];

        foreach ($chosen as $i => $candidate) {
            if ($candidate === null) {
                $offsets[$i] = null;
                continue;
            }

            $offsets[$i] = [
                $candidate[1] - $dense[$i][0],
                $candidate[2] - $dense[$i][1],
            ];

            $matchedIndices[] = $i;
        }

        if (empty($matchedIndices)) {
            throw new RuntimeException(
                'ما في أي طريق ضمن المسافة المسموحة من الخط.'
            );
        }

        // استيفاء إزاحة النقاط غير المطابقة
        for ($i = 0; $i < $count; $i++) {
            if ($offsets[$i] !== null) {
                continue;
            }

            $previous = null;
            $next = null;

            foreach ($matchedIndices as $matched) {
                if ($matched < $i) {
                    $previous = $matched;
                } elseif ($matched > $i) {
                    $next = $matched;
                    break;
                }
            }

            if ($previous === null) {
                $offsets[$i] = $offsets[$next];
            } elseif ($next === null) {
                $offsets[$i] = $offsets[$previous];
            } else {
                $f = ($i - $previous) / ($next - $previous);

                $offsets[$i] = [
                    $offsets[$previous][0]
                        + ($offsets[$next][0] - $offsets[$previous][0]) * $f,

                    $offsets[$previous][1]
                        + ($offsets[$next][1] - $offsets[$previous][1]) * $f,
                ];
            }
        }

        // تطبيق الإزاحات
        $moved = [];
        $shifts = [];

        foreach ($dense as $i => [$x, $y]) {
            [$offsetX, $offsetY] = $offsets[$i];

            $moved[] = [
                $x + $offsetX,
                $y + $offsetY,
            ];

            $shifts[] = hypot($offsetX, $offsetY);
        }

        // تبسيط الخط
        $simplified = $this->simplify($moved, 1.5);

        $output = [];

        foreach ($simplified as [$x, $y]) {
            $output[] = [
                $x / $kx,
                $y / $ky,
            ];
        }

        return [
            'geometry' => [
                'type' => 'LineString',
                'coordinates' => $output,
            ],
            'stats' => [
                'matched_pct' => (int) round(
                    100.0 * count($matchedIndices) / $count
                ),
                'mean_shift_m' => round(
                    array_sum($shifts) / $count,
                    1
                ),
                'max_shift_m' => round(max($shifts), 1),
                'points_in' => count($original),
                'points_out' => count($output),
            ],
        ];
    }
}
