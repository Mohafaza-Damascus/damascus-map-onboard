
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bus_routes', function (Blueprint $table) {
            $table->id();

            $table->foreignId('bus_id')
                ->constrained('buses')
                ->cascadeOnDelete();

            $table->unsignedInteger('version')->default(1);

            $table->json('lineString');

            $table->float('distance')->default(0);
            $table->unsignedInteger('trip_time')->default(0);

            $table->string('direction', 50);

            $table->string('start_point', 150)->default('');
            $table->string('end_point', 150)->default('');

            $table->boolean('is_active')->default(false);

            $table->timestamps();

            $table->unique(
                ['bus_id', 'direction', 'version'],
                'bus_route_unique_version'
            );
        });

        // Only one active route per bus and direction.
        DB::statement("
            CREATE UNIQUE INDEX bus_route_one_active_direction
            ON bus_routes (bus_id, direction)
            WHERE is_active = TRUE
        ");

        // Check constraints.
        DB::statement("
            ALTER TABLE bus_routes
            ADD CONSTRAINT bus_route_positive_version
            CHECK (version >= 1)
        ");

        DB::statement("
            ALTER TABLE bus_routes
            ADD CONSTRAINT bus_route_distance_nonnegative
            CHECK (distance >= 0)
        ");

        DB::statement("
            ALTER TABLE bus_routes
            ADD CONSTRAINT bus_route_valid_direction
            CHECK (direction IN ('outbound', 'inbound'))
        ");
    }

    public function down(): void
    {
        Schema::dropIfExists('bus_routes');
    }
};
