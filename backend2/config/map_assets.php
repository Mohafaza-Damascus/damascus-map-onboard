
<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Map assets paths
    |--------------------------------------------------------------------------
    |
    | Laravel backend2 is expected to be alongside brouter and frontend.
    |
    */

    'mbtiles_path' => env(
        'MAP_MBTILES_PATH',
        dirname(base_path()).DIRECTORY_SEPARATOR.'brouter'.DIRECTORY_SEPARATOR.'damascus_2026.mbtiles'
    ),

    'fonts_path' => env(
        'MAP_FONTS_PATH',
        dirname(base_path()).DIRECTORY_SEPARATOR.'frontend'.DIRECTORY_SEPARATOR.'public'.DIRECTORY_SEPARATOR.'fonts'
    ),

    'fontstack' => 'Klokantech Noto Sans Regular',

    'cache_seconds' => 86400,
];
