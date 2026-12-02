<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Services\Admin\MapAssetService;
use Illuminate\Http\Response;

class MapAssetController extends Controller
{
    public function __construct(
        private readonly MapAssetService $mapAssetService
    ) {}

    /**
     * GET /api/tiles/damascus/{z}/{x}/{y}
     */
    public function tile(int $z, int $x, int $y): Response
    {
        $tile = $this->mapAssetService->getDamascusTile($z, $x, $y);

        if ($tile === null) {
            abort(404);
        }

        return response($tile, 200, [
            'Content-Type' => 'application/x-protobuf',
            'Content-Encoding' => 'gzip',
            'Cache-Control' => 'public, max-age='.config('map_assets.cache_seconds'),
        ]);
    }

    /**
     * GET /api/fonts/{fontstack}/{font_range}.pbf
     */
    public function font(string $fontstack, string $font_range): Response
    {
        $font = $this->mapAssetService->getFont($fontstack, $font_range);

        if ($font === null) {
            abort(404);
        }

        return response($font, 200, [
            'Content-Type' => 'application/x-protobuf',
            'Cache-Control' => 'public, max-age='.config('map_assets.cache_seconds'),
        ]);
    }
}
