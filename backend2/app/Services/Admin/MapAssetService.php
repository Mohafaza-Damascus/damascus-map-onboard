<?php

namespace App\Services\Admin;

use PDO;
use PDOException;

class MapAssetService
{
    /**
     * Read a vector tile from the MBTiles database.
     */
    public function getDamascusTile(int $z, int $x, int $y): ?string
    {
        $path = config('map_assets.mbtiles_path');

        if (! is_file($path)) {
            return null;
        }

        // Convert XYZ tile coordinates to TMS coordinates.
        $tmsY = (2 ** $z) - 1 - $y;

        try {
            $sqlitePath = str_replace('\\', '/', $path);

            $pdo = new PDO(
                'sqlite:file:'.$sqlitePath.'?mode=ro',
                null,
                null,
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_TIMEOUT => 5,
                ]
            );

            $statement = $pdo->prepare(
                'SELECT tile_data
                 FROM tiles
                 WHERE zoom_level = :z
                   AND tile_column = :x
                   AND tile_row = :y'
            );

            $statement->execute([
                'z' => $z,
                'x' => $x,
                'y' => $tmsY,
            ]);

            $tile = $statement->fetchColumn();

            return $tile === false ? null : $tile;
        } catch (PDOException) {
            return null;
        }
    }

    /**
     * Read a font PBF file.
     */
    public function getFont(string $fontstack, string $fontRange): ?string
    {
        if ($fontstack !== config('map_assets.fontstack')) {
            return null;
        }

        $fontPath = config('map_assets.fonts_path')
            .DIRECTORY_SEPARATOR
            .$fontstack
            .DIRECTORY_SEPARATOR
            .$fontRange.'.pbf';

        if (! is_file($fontPath)) {
            return null;
        }

        $content = file_get_contents($fontPath);

        return $content === false ? null : $content;
    }
}
