<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use RuntimeException;
use Symfony\Component\Process\Process;

class RoutingGraphSeeder extends Seeder
{
    private const EXPECTED_COUNTS = [
        'routing_nodes' => 87772,
        'routing_edges' => 116106,
        'routing_boarding_points' => 0,
        'routing_turn_restrictions' => 76,
        'routing_car_states' => 53518,
        'routing_car_transitions' => 140999,
    ];

    private const DATA_FILES = [
        'routing_nodes',
        'routing_edges',
        'routing_boarding_points',
        'routing_turn_restrictions',
        'routing_car_states',
        'routing_car_transitions',
    ];

    public function run(): void
    {
        $this->info('Checking routing graph data...');

        $this->ensurePostgresConnection();
        $this->ensureTargetTablesEmptyOrComplete();

        if ($this->isAlreadyImported()) {
            $this->info('Routing graph is already imported. Skipping.');

            return;
        }

        $sourceDirectory = database_path('seeders/data/routing');

        if (!File::isDirectory($sourceDirectory)) {
            throw new RuntimeException(
                "Routing data directory not found: {$sourceDirectory}"
            );
        }

        $tempDirectory = sys_get_temp_dir()
            . DIRECTORY_SEPARATOR
            . 'damasguide-routing-'
            . bin2hex(random_bytes(6));

        File::ensureDirectoryExists($tempDirectory);

        try {
            $files = $this->decompressFiles(
                $sourceDirectory,
                $tempDirectory
            );

            $sqlFile = $this->createImportSql(
                $tempDirectory,
                $files
            );

            $this->executeImport($sqlFile);

            $this->info('Routing graph imported successfully.');
        } finally {
            File::deleteDirectory($tempDirectory);
        }
    }

    private function ensurePostgresConnection(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            throw new RuntimeException(
                'RoutingGraphSeeder requires PostgreSQL.'
            );
        }
    }

    private function ensureTargetTablesEmptyOrComplete(): void
    {
        $counts = [];

        foreach (self::EXPECTED_COUNTS as $table => $expected) {
            $counts[$table] = DB::table($table)->count();
        }

        $allEmpty = collect($counts)->every(
            fn (int $count) => $count === 0
        );

        if ($allEmpty) {
            return;
        }

        $allComplete = true;

        foreach (self::EXPECTED_COUNTS as $table => $expected) {
            if ($counts[$table] !== $expected) {
                $allComplete = false;
                break;
            }
        }

        if ($allComplete) {
            return;
        }

        throw new RuntimeException(
            'Routing graph tables contain partial or unexpected data. '
            . 'Import cancelled to prevent mixing datasets.'
        );
    }

    private function isAlreadyImported(): bool
    {
        foreach (self::EXPECTED_COUNTS as $table => $expected) {
            if (DB::table($table)->count() !== $expected) {
                return false;
            }
        }

        return true;
    }

    private function decompressFiles(
        string $sourceDirectory,
        string $tempDirectory
    ): array {
        $files = [];

        foreach (self::DATA_FILES as $name) {
            $source = $sourceDirectory
                . DIRECTORY_SEPARATOR
                . $name
                . '.copy.gz';

            if (!File::exists($source)) {
                throw new RuntimeException(
                    "Missing routing data file: {$source}"
                );
            }

            $destination = $tempDirectory
                . DIRECTORY_SEPARATOR
                . $name
                . '.copy';

            $input = gzopen($source, 'rb');

            if ($input === false) {
                throw new RuntimeException(
                    "Unable to open compressed file: {$source}"
                );
            }

            $output = fopen($destination, 'wb');

            if ($output === false) {
                gzclose($input);

                throw new RuntimeException(
                    "Unable to create temporary file: {$destination}"
                );
            }

            try {
                $copied = stream_copy_to_stream($input, $output);

                if ($copied === false) {
                    throw new RuntimeException(
                        "Failed to decompress file: {$source}"
                    );
                }
            } finally {
                fclose($output);
                gzclose($input);
            }

            $files[$name] = $destination;
        }

        return $files;
    }

    private function createImportSql(
        string $tempDirectory,
        array $files
    ): string {
        $copyCommands = [];

        foreach ($files as $table => $path) {
            $path = str_replace('\\', '/', $path);
            $path = str_replace("'", "''", $path);

            $copyCommands[] =
                "\\copy stage_{$table} FROM '{$path}' WITH (FORMAT binary)";
        }

        $copyCommands = implode("\n", $copyCommands);

        $sql = <<<'SQL'
\set ON_ERROR_STOP on
\encoding UTF8

BEGIN;

CREATE TEMP TABLE stage_routing_nodes (
    id BIGINT,
    node_type VARCHAR(16),
    geom geometry(Point,4326)
);

CREATE TEMP TABLE stage_routing_edges (
    id BIGINT,
    source BIGINT,
    target BIGINT,
    edge_type VARCHAR(16),
    bus_route_id BIGINT,
    length_m DOUBLE PRECISION,
    cost DOUBLE PRECISION,
    reverse_cost DOUBLE PRECISION,
    geom geometry(LineString,4326),
    attributes JSONB
);

CREATE TEMP TABLE stage_routing_boarding_points (
    id BIGINT,
    bus_route_id BIGINT,
    bus_node_id BIGINT,
    sequence_index INTEGER,
    distance_along_route_m DOUBLE PRECISION,
    geom geometry(Point,4326),
    is_active BOOLEAN
);

CREATE TEMP TABLE stage_routing_turn_restrictions (
    id BIGINT,
    osm_relation_id BIGINT,
    restriction_type VARCHAR(32),
    mode VARCHAR(8),
    sequence_index INTEGER,
    directed_path JSONB
);

CREATE TEMP TABLE stage_routing_car_states (
    id BIGINT,
    edge_id BIGINT,
    direction VARCHAR(7),
    context_id INTEGER,
    source_node BIGINT,
    target_node BIGINT,
    is_initial BOOLEAN
);

CREATE TEMP TABLE stage_routing_car_transitions (
    id BIGINT,
    source BIGINT,
    target BIGINT,
    edge_id BIGINT,
    direction VARCHAR(7),
    cost DOUBLE PRECISION
);

__COPY_COMMANDS__

DO $$
BEGIN
    IF (SELECT COUNT(*) FROM stage_routing_nodes) <> 87772
       OR (SELECT COUNT(*) FROM stage_routing_edges) <> 116106
       OR (SELECT COUNT(*) FROM stage_routing_boarding_points) <> 0
       OR (SELECT COUNT(*) FROM stage_routing_turn_restrictions) <> 76
       OR (SELECT COUNT(*) FROM stage_routing_car_states) <> 53518
       OR (SELECT COUNT(*) FROM stage_routing_car_transitions) <> 140999
    THEN
        RAISE EXCEPTION 'Routing source row counts do not match expected values';
    END IF;

    IF EXISTS (SELECT 1 FROM routing_nodes)
       OR EXISTS (SELECT 1 FROM routing_edges)
       OR EXISTS (SELECT 1 FROM routing_boarding_points)
       OR EXISTS (SELECT 1 FROM routing_turn_restrictions)
       OR EXISTS (SELECT 1 FROM routing_car_states)
       OR EXISTS (SELECT 1 FROM routing_car_transitions)
    THEN
        RAISE EXCEPTION 'Target routing tables are not empty';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM stage_routing_edges e
        WHERE NOT EXISTS (
            SELECT 1 FROM stage_routing_nodes n WHERE n.id = e.source
        )
        OR NOT EXISTS (
            SELECT 1 FROM stage_routing_nodes n WHERE n.id = e.target
        )
    ) THEN
        RAISE EXCEPTION 'Routing edges reference missing nodes';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM stage_routing_car_states s
        WHERE NOT EXISTS (
            SELECT 1 FROM stage_routing_edges e WHERE e.id = s.edge_id
        )
        OR NOT EXISTS (
            SELECT 1 FROM stage_routing_nodes n WHERE n.id = s.source_node
        )
        OR NOT EXISTS (
            SELECT 1 FROM stage_routing_nodes n WHERE n.id = s.target_node
        )
    ) THEN
        RAISE EXCEPTION 'Car states reference missing routing data';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM stage_routing_car_transitions t
        WHERE NOT EXISTS (
            SELECT 1 FROM stage_routing_car_states s WHERE s.id = t.source
        )
        OR NOT EXISTS (
            SELECT 1 FROM stage_routing_car_states s WHERE s.id = t.target
        )
        OR NOT EXISTS (
            SELECT 1 FROM stage_routing_edges e WHERE e.id = t.edge_id
        )
    ) THEN
        RAISE EXCEPTION 'Car transitions reference missing routing data';
    END IF;
END
$$;

INSERT INTO routing_nodes (id, node_type, geom)
SELECT id, node_type, geom
FROM stage_routing_nodes
ORDER BY id;

INSERT INTO routing_edges (
    id, source, target, edge_type, bus_route_id,
    length_m, cost, reverse_cost, geom, attributes
)
SELECT
    id, source, target, edge_type, bus_route_id,
    length_m, cost, reverse_cost, geom, attributes
FROM stage_routing_edges
ORDER BY id;

INSERT INTO routing_boarding_points (
    id, bus_route_id, bus_node_id, sequence_index,
    distance_along_route_m, geom, is_active
)
SELECT
    id, bus_route_id, bus_node_id, sequence_index,
    distance_along_route_m, geom, is_active
FROM stage_routing_boarding_points
ORDER BY id;

INSERT INTO routing_turn_restrictions (
    id, osm_relation_id, restriction_type, mode,
    sequence_index, directed_path
)
OVERRIDING SYSTEM VALUE
SELECT
    id, osm_relation_id, restriction_type, mode,
    sequence_index, directed_path
FROM stage_routing_turn_restrictions
ORDER BY id;

INSERT INTO routing_car_states (
    id, edge_id, direction, context_id,
    source_node, target_node, is_initial
)
SELECT
    id, edge_id, direction, context_id,
    source_node, target_node, is_initial
FROM stage_routing_car_states
ORDER BY id;

INSERT INTO routing_car_transitions (
    id, source, target, edge_id, direction, cost
)
SELECT
    id, source, target, edge_id, direction, cost
FROM stage_routing_car_transitions
ORDER BY id;

SELECT setval(
    pg_get_serial_sequence('routing_nodes', 'id'),
    (SELECT MAX(id) FROM routing_nodes),
    true
);

SELECT setval(
    pg_get_serial_sequence('routing_edges', 'id'),
    (SELECT MAX(id) FROM routing_edges),
    true
);

SELECT setval(
    pg_get_serial_sequence('routing_boarding_points', 'id'),
    COALESCE((SELECT MAX(id) FROM routing_boarding_points), 1),
    EXISTS (SELECT 1 FROM routing_boarding_points)
);

SELECT setval(
    pg_get_serial_sequence('routing_turn_restrictions', 'id'),
    (SELECT MAX(id) FROM routing_turn_restrictions),
    true
);

COMMIT;

SELECT 'routing_nodes' AS table_name, COUNT(*) AS rows_count FROM routing_nodes
UNION ALL SELECT 'routing_edges', COUNT(*) FROM routing_edges
UNION ALL SELECT 'routing_boarding_points', COUNT(*) FROM routing_boarding_points
UNION ALL SELECT 'routing_turn_restrictions', COUNT(*) FROM routing_turn_restrictions
UNION ALL SELECT 'routing_car_states', COUNT(*) FROM routing_car_states
UNION ALL SELECT 'routing_car_transitions', COUNT(*) FROM routing_car_transitions
ORDER BY table_name;
SQL;

        $sql = str_replace(
            '__COPY_COMMANDS__',
            $copyCommands,
            $sql
        );

        $sqlFile = $tempDirectory
            . DIRECTORY_SEPARATOR
            . 'import-routing.sql';

        if (file_put_contents($sqlFile, $sql) === false) {
            throw new RuntimeException(
                'Unable to create routing import SQL file.'
            );
        }

        return $sqlFile;
    }

    private function executeImport(string $sqlFile): void
    {
        // $connection = config('database.connections.pgsql');
        $connection = DB::connection()->getConfig();

        if (!$connection) {
            throw new RuntimeException(
                'PostgreSQL connection configuration not found.'
            );
        }

        $psqlPath = $connection['psql_path'] ?? 'psql';

if ($psqlPath !== 'psql' && ! is_file($psqlPath)) {
    throw new RuntimeException(
        "PostgreSQL client not found at: {$psqlPath}"
    );
}

$command = [
    $psqlPath,
            '-X',
            '-v',
            'ON_ERROR_STOP=1',
            '-w',
            '-f',
            $sqlFile,
        ];

        if (!empty($connection['host'])) {
            $command[] = '-h';
            $command[] = (string) $connection['host'];
        }

        if (!empty($connection['port'])) {
            $command[] = '-p';
            $command[] = (string) $connection['port'];
        }

        if (!empty($connection['username'])) {
            $command[] = '-U';
            $command[] = (string) $connection['username'];
        }

        if (!empty($connection['database'])) {
            $command[] = '-d';
            $command[] = (string) $connection['database'];
        }

        $process = new Process(
            $command,
            base_path(),
            [
                'PGPASSWORD' => (string) ($connection['password'] ?? ''),
                'PGCLIENTENCODING' => 'UTF8',
            ]
        );

        $process->setTimeout(null);
        $process->run();

        if (!$process->isSuccessful()) {
            throw new RuntimeException(
                "Routing graph import failed:\n"
                . $process->getErrorOutput()
                . "\n"
                . $process->getOutput()
            );
        }

        $this->command?->getOutput()->writeln(
    $process->getOutput()
);
    }

    private function info(string $message): void
    {
        $this->command?->info($message);
    }
}
