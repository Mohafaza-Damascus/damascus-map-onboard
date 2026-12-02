<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('buses', function (Blueprint $table) {
            $table->id();

            $table->string('name', 150);
            $table->string('color', 20)->default('#3a6962');

            $table->decimal('old_price', 10, 2)->nullable();
            $table->decimal('new_price', 10, 2);

            $table->boolean('is_active')->default(true);

            $table->timestamps();

        });
        DB::statement("
    ALTER TABLE buses
    ADD CONSTRAINT bus_old_price_nonnegative
    CHECK (old_price IS NULL OR old_price >= 0)
");

DB::statement("
    ALTER TABLE buses
    ADD CONSTRAINT bus_new_price_nonnegative
    CHECK (new_price >= 0)
");
    }

    public function down(): void
    {
        Schema::dropIfExists('buses');
    }
};
