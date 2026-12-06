<?php

namespace App\Services\Admin;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpKernel\Exception\HttpException;

class BRouterService
{
    public function calculateCarRoute(array $waypoints): array
    {
        if (count($waypoints) < 2) {
            throw new HttpException(
                422,
                'يجب تحديد نقطتي بداية ونهاية على الأقل.'
            );
        }

        $points = [];

        foreach ($waypoints as $point) {
            if (! is_array($point)
                || ! isset($point['lon'], $point['lat'])
                || ! is_numeric($point['lon'])
                || ! is_numeric($point['lat'])) {
                throw new HttpException(
                    422,
                    'كل نقطة يجب أن تحتوي على lon وlat صالحين.'
                );
            }

            $lon = (float) $point['lon'];
            $lat = (float) $point['lat'];

            if (
                ! is_finite($lon)
                || ! is_finite($lat)
                || $lon < -180
                || $lon > 180
                || $lat < -90
                || $lat > 90
            ) {
                throw new HttpException(
                    422,
                    'إحداثيات إحدى النقاط غير صالحة.'
                );
            }

            $points[] = "{$lon},{$lat}";
        }

        $baseUrl = rtrim(
            config('services.brouter.url'),
            '/'
        );

        try {
            $response = Http::acceptJson()
                ->timeout(config('services.brouter.timeout', 30))
                ->get("{$baseUrl}/brouter", [
                    'lonlats' => implode('|', $points),
                    'profile' => 'car-eco',
                    'alternativeidx' => 0,
                    'format' => 'geojson',
                ]);
        }  catch (ConnectionException $exception) {
    $message = strtolower($exception->getMessage());

    $isTimeout = str_contains($message, 'timed out')
        || str_contains($message, 'timeout');

    throw new HttpException(
        $isTimeout ? 504 : 503,
        $isTimeout
            ? 'انتهت مهلة الاتصال بخدمة التوجيه.'
            : 'خدمة التوجيه غير متاحة.',
        $exception
    );
}

        if (in_array($response->status(), [400, 404], true)) {
            throw new HttpException(
                422,
                'لم يُعثر على مسار قابل للقيادة.'
            );
        }

        if (! $response->successful()) {
            throw new HttpException(
                502,
                'تعذّر حساب المسار بواسطة BRouter.'
            );
        }

        $payload = $response->json();

        if (
            ! is_array($payload)
            || empty($payload['features'])
            || ! isset($payload['features'][0])
        ) {
            throw new HttpException(
                422,
                'لم يُعثر على مسار صالح.'
            );
        }

        $feature = $payload['features'][0];

        $geometry = $feature['geometry'] ?? null;
        $coordinates = $geometry['coordinates'] ?? null;
        $properties = $feature['properties'] ?? [];

        $distance = $properties['track-length'] ?? null;
        $duration = $properties['total-time'] ?? null;

        if (
            ($geometry['type'] ?? null) !== 'LineString'
            || ! is_array($coordinates)
            || count($coordinates) < 2
            || ! is_numeric($distance)
            || ! is_numeric($duration)
        ) {
            throw new HttpException(
                502,
                'استجابة محرك التوجيه غير صالحة.'
            );
        }

        $cleanCoordinates = [];

        foreach ($coordinates as $coordinate) {
            if (
                ! is_array($coordinate)
                || count($coordinate) < 2
                || ! is_numeric($coordinate[0])
                || ! is_numeric($coordinate[1])
                || ! is_finite((float) $coordinate[0])
                || ! is_finite((float) $coordinate[1])
            ) {
                throw new HttpException(
                    502,
                    'إحداثيات المسار الناتجة غير صالحة.'
                );
            }

            $cleanCoordinates[] = [
                (float) $coordinate[0],
                (float) $coordinate[1],
            ];
        }

        $distance = (float) $distance;
        $duration = (float) $duration;

        if (
            ! is_finite($distance)
            || ! is_finite($duration)
            || $distance < 0
            || $duration < 0
        ) {
            throw new HttpException(
                502,
                'بيانات المسافة أو الزمن الناتجة غير صالحة.'
            );
        }

        return [
            'geometry' => [
                'type' => 'LineString',
                'coordinates' => $cleanCoordinates,
            ],
            'distance_m' => $distance,
            'duration_s' => $duration,
            'instructions' => [],
        ];
    }

public function calculateWalkingRoute(array $start, array $end): array
{
    $points = [];

foreach ([$start, $end] as $point) {
    if (! is_array($point)) {
        throw new HttpException(
            422,
            'إحداثيات البداية أو النهاية غير صالحة.'
        );
    }

    $lonValue = $point['lon'] ?? $point[0] ?? null;
    $latValue = $point['lat'] ?? $point[1] ?? null;

    if (! is_numeric($lonValue) || ! is_numeric($latValue)) {
        throw new HttpException(
            422,
            'إحداثيات البداية أو النهاية غير صالحة.'
        );
    }

    $lon = (float) $lonValue;
    $lat = (float) $latValue;

        if (
            ! is_finite($lon) ||
            ! is_finite($lat) ||
            $lon < -180 ||
            $lon > 180 ||
            $lat < -90 ||
            $lat > 90
        ) {
            throw new HttpException(
                422,
                'إحداثيات البداية أو النهاية غير صالحة.'
            );
        }

        $points[] = "{$lon},{$lat}";
    }

    $baseUrl = rtrim(
        config('services.brouter.url'),
        '/'
    );

    try {
        $response = Http::acceptJson()
            ->timeout(config('services.brouter.timeout', 30))
            ->get("{$baseUrl}/brouter", [
                'lonlats' => implode('|', $points),
                'profile' => config('routing.walk_profile', 'shortest'),
                'alternativeidx' => 0,
                'format' => 'geojson',
            ]);
    } catch (ConnectionException $exception) {
        $message = strtolower($exception->getMessage());

        $isTimeout = str_contains($message, 'timed out')
            || str_contains($message, 'timeout');

        throw new HttpException(
            $isTimeout ? 504 : 503,
            $isTimeout
                ? 'انتهت مهلة الاتصال بخدمة التوجيه.'
                : 'خدمة التوجيه غير متاحة.',
            $exception
        );
    }

    if (in_array($response->status(), [400, 404], true)) {
        throw new HttpException(
            422,
            'لم يُعثر على مسار مشي صالح.'
        );
    }

    if (! $response->successful()) {
        throw new HttpException(
            502,
            'تعذّر حساب مسار المشي بواسطة BRouter.'
        );
    }

    $payload = $response->json();

    if (
        ! is_array($payload) ||
        empty($payload['features']) ||
        ! isset($payload['features'][0])
    ) {
        throw new HttpException(
            422,
            'لم يُعثر على مسار مشي صالح.'
        );
    }

    $feature = $payload['features'][0];

    $geometry = $feature['geometry'] ?? null;
    $coordinates = $geometry['coordinates'] ?? null;
    $properties = $feature['properties'] ?? [];

    $distance = $properties['track-length'] ?? null;
    $duration = $properties['total-time'] ?? null;

    if (
        ($geometry['type'] ?? null) !== 'LineString' ||
        ! is_array($coordinates) ||
        count($coordinates) < 2 ||
        ! is_numeric($distance) ||
        ! is_numeric($duration)
    ) {
        throw new HttpException(
            502,
            'استجابة محرك التوجيه غير صالحة.'
        );
    }

    $cleanCoordinates = [];

    foreach ($coordinates as $coordinate) {
        if (
            ! is_array($coordinate) ||
            count($coordinate) < 2 ||
            ! is_numeric($coordinate[0]) ||
            ! is_numeric($coordinate[1]) ||
            ! is_finite((float) $coordinate[0]) ||
            ! is_finite((float) $coordinate[1])
        ) {
            throw new HttpException(
                502,
                'إحداثيات مسار المشي الناتجة غير صالحة.'
            );
        }

        $cleanCoordinates[] = [
            (float) $coordinate[0],
            (float) $coordinate[1],
        ];
    }

    $distance = (float) $distance;
    $duration = (float) $duration;

    if (
        ! is_finite($distance) ||
        ! is_finite($duration) ||
        $distance < 0 ||
        $duration < 0
    ) {
        throw new HttpException(
            502,
            'بيانات المسافة أو الزمن الناتجة غير صالحة.'
        );
    }

    return [
        'geometry' => [
            'type' => 'LineString',
            'coordinates' => $cleanCoordinates,
        ],
        'distance_m' => $distance,
        'duration_s' => $duration,
        'instructions' => [],
    ];
}

}
