<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            AdminAreaSeeder::class,
            StreetSeeder::class,
            CategorySeeder::class,
            SubCategorySeeder::class,
            PermanentLandmarkSeeder::class,
            PlaceSeeder::class,
            AdditionalPlacesSeeder::class,
            PoiRichDetailsSeeder::class,
            // Routing network must be imported before transit lines.
            RoutingGraphSeeder::class,
            TransitLinesSeeder::class,
        ]);
    }
}
