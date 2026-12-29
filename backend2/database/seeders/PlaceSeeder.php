<?php

namespace Database\Seeders;

use App\Models\AdminArea;
use App\Models\CommunicationInfo;
use App\Models\Place;
use App\Models\SubCategory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use RuntimeException;

class PlaceSeeder extends Seeder
{
    private string $dataPath;

    private array $subcategories = [];

    private array $adminAreas = [];

    private array $stats = [
        'created' => 0,
        'updated' => 0,
        'skipped_missing_coordinates' => 0,
        'skipped_invalid_coordinates' => 0,
        'skipped_unmapped' => 0,
        'skipped_outside_bounds' => 0,
    ];

    public function run(): void
    {
        $this->dataPath = database_path('seeders/data/places');

        if (! File::isDirectory($this->dataPath)) {
            throw new RuntimeException(
                "Places data directory not found: {$this->dataPath}"
            );
        }

        DB::transaction(function (): void {
            $this->importAtms();
            $this->importBanks();
            $this->importFinanceMinistryEntities();
            $this->importChurches();
            $this->importMosques();
            $this->importReligiousCenters();
            $this->importColleges();
            $this->importSchools();

            $this->importCitizenServiceCenters();
            $this->importDamascusServiceDepartments();
            $this->importEducationDirectorate();
            $this->importPoliceStations();
            $this->importPostalCenters();
            $this->importCommunicationsCenters();

            $this->importCulturalDirectorate();
            $this->importFormAddedPlaces();
            $this->importHealthFacilities();
            $this->importIndustryFacilities();
            $this->importPublicFacilities();
            $this->importSocialAffairsInstitutes();
            $this->importRubbleDumpSites();
        });

        $this->command->info('Places import completed.');

        foreach ($this->stats as $key => $value) {
            $this->command->info("{$key}: {$value}");
        }
    }

    /*
    |--------------------------------------------------------------------------
    | Data loading
    |--------------------------------------------------------------------------
    */

    private function readRows(string $filename): array
    {
        $path = $this->dataPath . DIRECTORY_SEPARATOR . $filename;

        if (! File::exists($path)) {
            throw new RuntimeException("Data file not found: {$path}");
        }

        $data = json_decode(
            File::get($path),
            true,
            512,
            JSON_THROW_ON_ERROR
        );

        if (isset($data['facilities']) && is_array($data['facilities'])) {
            return $data['facilities'];
        }

        if (! is_array($data) || ! array_is_list($data)) {
            throw new RuntimeException(
                "Invalid JSON structure in {$filename}"
            );
        }

        return $data;
    }

    private function pair(mixed $coordinates): array
    {
        if (! is_array($coordinates) || count($coordinates) < 2) {
            return [null, null];
        }

        return [$coordinates[0], $coordinates[1]];
    }

        private function row(
        string $title,
        mixed $latitude,
        mixed $longitude,
        ?string $category,
        ?string $subcategory,
        array $attributes = [],
        ?string $legacyTitle = null,
        bool $skipOutsideBounds = false
    ): array {
        return [
            'title' => $title,
            'latitude' => $latitude,
            'longitude' => $longitude,
            'category' => $category,
            'subcategory' => $subcategory,
            'attributes' => $attributes,
            'legacy_title' => $legacyTitle,
            'skip_outside_bounds' => $skipOutsideBounds,
        ];
    }

    private function validCoordinates(
        mixed $latitude,
        mixed $longitude,
        string $title,
        bool $skipOutside = false
    ): ?array {
        if (
            $latitude === null ||
            $longitude === null ||
            $latitude === '' ||
            $longitude === ''
        ) {
            $this->stats['skipped_missing_coordinates']++;
            return null;
        }

        if (
            ! is_numeric($latitude) ||
            ! is_numeric($longitude) ||
            ! is_finite((float) $latitude) ||
            ! is_finite((float) $longitude)
        ) {
            $this->stats['skipped_invalid_coordinates']++;
            return null;
        }

        $latitude = (float) $latitude;
        $longitude = (float) $longitude;

        $bounds = config('damascus.bounds');

        $valid =
            $latitude >= $bounds['latitude']['min'] &&
            $latitude <= $bounds['latitude']['max'] &&
            $longitude >= $bounds['longitude']['min'] &&
            $longitude <= $bounds['longitude']['max'];

        if (! $valid) {
            // الصحة: Django بيتخطى (outside += 1)، وباقي الـ seeders بترمي خطأ
            if ($skipOutside) {
                $this->stats['skipped_outside_bounds']++;
                return null;
            }

            throw new RuntimeException(
                "Coordinates outside Damascus bounds: {$title} ({$latitude}, {$longitude})"
            );
        }

        return [$latitude, $longitude];
    }

    private function subcategoryId(
        string $categorySlug,
        string $subcategorySlug
    ): int {
        $key = "{$categorySlug}/{$subcategorySlug}";

        if (isset($this->subcategories[$key])) {
            return $this->subcategories[$key];
        }

        $subcategory = SubCategory::query()
            ->where('slug', $subcategorySlug)
            ->whereHas(
                'category',
                fn ($query) => $query->where('slug', $categorySlug)
            )
            ->first();

        if (! $subcategory) {
            throw new RuntimeException(
                "Subcategory not found: {$key}. Categories must be seeded first."
            );
        }

        return $this->subcategories[$key] = $subcategory->id;
    }

    private function adminAreaId(?string $name): ?int
    {
        if (! $name) {
            return null;
        }

        if (array_key_exists($name, $this->adminAreas)) {
            return $this->adminAreas[$name];
        }

        return $this->adminAreas[$name] = AdminArea::query()
            ->where('name_ar', $name)
            ->value('id');
    }

    /*
    |--------------------------------------------------------------------------
    | Generic importer
    |--------------------------------------------------------------------------
    */

    private function importRows(string $filename, callable $mapper): void
    {
        foreach ($this->readRows($filename) as $entry) {
            $row = $mapper($entry);

            if ($row === null) {
                continue;
            }

                        $coordinates = $this->validCoordinates(
                $row['latitude'],
                $row['longitude'],
                $row['title'],
                $row['skip_outside_bounds']
            );

            if ($coordinates === null) {
                continue;
            }

            [$latitude, $longitude] = $coordinates;

            $category = $row['category'];
            $subcategory = $row['subcategory'];

            if (($category === null) !== ($subcategory === null)) {
                throw new RuntimeException(
                    "Incomplete category mapping for: {$row['title']}"
                );
            }

            $subcategoryId = $category !== null
                ? $this->subcategoryId($category, $subcategory)
                : null;

            $legacyTitle = $row['legacy_title'];

            $place = null;

            if ($legacyTitle && $subcategoryId) {
                $place = Place::query()
                    ->where('sub_category_id', $subcategoryId)
                    ->where('title_ar', $legacyTitle)
                    ->first();
            }

            if (! $place) {
                $place = Place::firstOrNew([
                    'title_ar' => $row['title'],
                ]);
            }

            $isNew = ! $place->exists;

            $attributes = $row['attributes'];
            $contacts = $attributes['_contacts'] ?? [];

            unset($attributes['_contacts']);

            $place->title_ar = $row['title'];
            $place->sub_category_id = $subcategoryId;
            $place->latitude = $latitude;
            $place->longitude = $longitude;

            $place->fill($attributes);
            $place->save();

            $this->saveContacts($place, $contacts);

            $this->stats[$isNew ? 'created' : 'updated']++;
        }
    }

    /*
    |--------------------------------------------------------------------------
    | Communication information
    |--------------------------------------------------------------------------
    */

    private function saveContacts(Place $place, array $contacts): void
    {
        foreach ($contacts as $type => $value) {
            if (is_array($value)) {
                foreach ($value as $item) {
                    $this->saveContact($place, $type, $item);
                }

                continue;
            }

            $this->saveContact($place, $type, $value);
        }
    }

    private function saveContact(
        Place $place,
        string $type,
        mixed $value
    ): void {
        if (! is_string($value) || $value === '') {
            return;
        }

        // Django's save_contact_values stores short_number as phone.
        if ($type === 'short_number') {
            $type = 'phone';
        }

        CommunicationInfo::firstOrCreate([
            'place_id' => $place->id,
            'type' => $type,
            'value' => $value,
        ]);
    }

    private function joinParts(array $parts, string $separator = "\n"): string
    {
        return implode(
            $separator,
            array_values(array_filter(
                $parts,
                fn ($part) => is_string($part) && trim($part) !== ''
            ))
        );
    }

    /*
    |--------------------------------------------------------------------------
    | Basic places
    |--------------------------------------------------------------------------
    */

    private function importAtms(): void
    {
        $this->importRows('atms.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'economy',
                'atm',
                [
                    'sector' => $entry['sector'] ?? '',
                    'is_visible' => true,
                    'is_verified' => false,
                ]
            );
        });
    }

    private function importBanks(): void
    {
        $this->importRows('banks.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'economy',
                'banks',
                [
                    'sector' => $entry['sector'] ?? 'private',
                    'is_visible' => true,
                    'is_verified' => false,
                ]
            );
        });
    }

    private function importFinanceMinistryEntities(): void
    {
        $this->importRows('finance_ministry_entities.json', function ($entry) {
            return $this->row(
                $entry['name'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                $entry['category'] ?? null,
                $entry['subcategory'] ?? null,
                [
                    'location_text' => $entry['address'] ?? '',
                    'description' => $entry['services'] ?? '',
                    'sector' => 'Public',
                    'is_visible' => true,
                    'is_verified' => true,
                    '_contacts' => [
                        'phone' => $entry['phone'] ?? '',
                        'mobile' => $entry['mobile'] ?? '',
                        'fax' => $entry['fax'] ?? '',
                        'email' => $entry['email'] ?? '',
                        'website' => $entry['website'] ?? '',
                    ],
                ]
            );
        });
    }

    private function importChurches(): void
    {
        $this->importRows('churches.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'religious',
                'churches',
                [
                    'sector' => 'Public',
                    'is_visible' => true,
                    'is_verified' => false,
                ]
            );
        });
    }

    private function importMosques(): void
    {
        $this->importRows('mosques.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'religious',
                'mosques',
                [
                    'title_en' => $entry['name_en'] ?? '',
                    'sector' => 'Public',
                    'is_visible' => true,
                    'is_verified' => false,
                ]
            );
        });
    }

    private function importReligiousCenters(): void
    {
        $this->importRows('religious_centers.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'religious',
                'religious-centers',
                [
                    'sector' => 'Public',
                    'is_visible' => true,
                    'is_verified' => false,
                ]
            );
        });
    }

    private function importColleges(): void
    {
        $this->importRows('colleges.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'education',
                'colleges',
                [
                    'sector' => '',
                    'is_visible' => true,
                    'is_verified' => false,
                ]
            );
        });
    }

    private function importSchools(): void
    {
        $this->importRows('schools.json', function ($entry) {
            $stage = $entry['stage'] ?? '';

            if (! in_array($stage, [
                'أساسي',
                'إعدادي',
                'ثانوي',
                'إعدادي وثانوي',
            ], true)) {
                throw new RuntimeException(
                    "Unknown school stage: {$entry['name']}"
                );
            }

            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'education',
                'schools',
                [
                    'description' => "المرحلة الدراسية: {$stage}",
                    'sector' => $entry['sector'] ?? '',
                    'is_visible' => true,
                    'is_verified' => false,
                ]
            );
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Damascus Governorate and government
    |--------------------------------------------------------------------------
    */

    private function importCitizenServiceCenters(): void
    {
        $this->importRows('citizen_service_centers.json', function ($entry) {
            $address = $entry['address'] ?? '';

            if (! empty($entry['plus_code'])) {
                $address = $this->joinParts([
                    $address,
                    $entry['plus_code'],
                ], ' - ');
            }

            return $this->row(
                "مركز خدمة المواطن - {$entry['name']}",
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                'damascus-governorate',
                'citizen-service-centers',
                [
                    'location_text' => $address,
                    'description' => $entry['services'] ?? '',
                    'sector' => '',
                    'is_verified' => true,
                    'is_visible' => true,
                ]
            );
        });
    }

    private function importDamascusServiceDepartments(): void
    {
        $this->importRows('damascus_service_departments.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            $address = $this->joinParts([
                $entry['address'] ?? '',
                $entry['plus_code'] ?? '',
            ], ' - ');

            return $this->row(
                "دائرة خدمات {$entry['name']}",
                $lat,
                $lon,
                'damascus-governorate',
                'municipality-buildings',
                [
                    'location_text' => $address,
                    'sector' => $entry['sector'] ?? '',
                    'is_verified' => true,
                    'is_visible' => true,
                    '_contacts' => [
                        'mobile' => $entry['mobile'] ?? '',
                    ],
                ]
            );
        });
    }

    private function importEducationDirectorate(): void
    {
        $this->importRows('education_directorate.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'government',
                'central-directorates',
                [
                    'description' => $this->joinParts([
                        $entry['services'] ?? '',
                        ! empty($entry['map_url'])
                            ? "رابط الموقع: {$entry['map_url']}"
                            : '',
                    ]),
                    'sector' => '',
                    'is_verified' => true,
                    'is_visible' => true,
                    '_contacts' => [
                        'phone' => $entry['contact'] ?? '',
                    ],
                ]
            );
        });
    }

    private function importPoliceStations(): void
    {
        $this->importRows('police_stations_new1.json', function ($entry) {
            return $this->row(
                $entry['name'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                'government',
                'police-stations',
                [
                    'sector' => '',
                    // 'is_visible' => true,
                    // 'is_verified' => false,
                ]
            );
        });
    }

    private function importPostalCenters(): void
    {
        $this->importRows('postal_centers_new1.json', function ($entry) {
            return $this->row(
                $entry['name'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                'communications',
                'post-offices',
                [
                    'sector' => '',
                ],
                $entry['legacy_name'] ?? null
            );
        });
    }

    private function importCommunicationsCenters(): void
    {
        $this->importRows(
            'communications_service_centers_new1.json',
            function ($entry) {
                return $this->row(
                    $entry['name'],
                    $entry['latitude'] ?? null,
                    $entry['longitude'] ?? null,
                    'communications',
                    'mobile-service-centers',
                    [
                        'sector' => '',
                    ],
                    $entry['legacy_name'] ?? null
                );
            }
        );
    }
    private function readSource(string $filename): string
    {
        $data = json_decode(
            File::get($this->dataPath . DIRECTORY_SEPARATOR . $filename),
            true,
            512,
            JSON_THROW_ON_ERROR
        );

        return (string) ($data['source'] ?? '');
    }
    /*
    |--------------------------------------------------------------------------
    | Cultural directorate
    |--------------------------------------------------------------------------
    */

        private function importCulturalDirectorate(): void
    {
        $source = $this->readSource('cultural_directorate.json');

        $this->importRows('cultural_directorate.json', function ($entry) use ($source) {
            $subcategory = match ($entry['subcategory']) {
                'directorate' => [
                    'damascus-governorate',
                    'governorate-directorates',
                ],
                'cultural-center' => [
                    'culture',
                    'cultural-centers',
                ],
                'training-institute', 'applied-arts' => [
                    'culture',
                    'institues',
                ],
                'music-institute' => [
                    'culture',
                    'music-institute',
                ],
                default => null,
            };

            // لا نستورد أي تصنيف ثقافي غير معروف.
            if ($subcategory === null) {
                $this->stats['skipped_unmapped']++;
                return null;
            }

                        $description = $this->joinParts([
                $entry['services'] ?? '',
                $entry['notes'] ?? '',
                "المصدر: {$source} — الصفحة {$entry['page']}.",
            ]);

            return $this->row(
                $entry['title'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                $subcategory[0],
                $subcategory[1],
                [
                    'location_text' => $entry['address'] ?? '',
                    'description' => $description,
                    'opening_hours' => ! empty($entry['hours'])
                        ? ['hours' => $entry['hours']]
                        : [],
                    'sector' => '',
                    'is_visible' => true,
                    'is_verified' => true,
                    '_contacts' => [
                        'phone' => $entry['phones'] ?? '',
                        'email' => $entry['email'] ?? '',
                    ],
                ]
            );
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Form-added places
    |--------------------------------------------------------------------------
    */

    private function importFormAddedPlaces(): void
    {
        $this->importRows('form_added_places.json', function ($entry) {
            $adminAreaId = $this->adminAreaId(
                $entry['admin_area_name'] ?? null
            );

            return $this->row(
                $entry['title_ar'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                $entry['category'] ?? null,
                $entry['subcategory'] ?? null,
                [
                    'title_en' => $entry['title_en'] ?? '',
                    'description' => $entry['description'] ?? '',
                    'admin_area_id' => $adminAreaId,
                    'sector' => $entry['sector'] ?? '',
                    'location_text' => $entry['location_text'] ?? '',
                    'opening_hours' => $entry['opening_hours'] ?? [],
                    'is_visible' => $entry['is_visible'] ?? true,
                    'is_verified' => $entry['is_verified'] ?? false,
                ]
            );
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Health facilities
    |--------------------------------------------------------------------------
    */

    private function importHealthFacilities(): void
    {
        $this->importRows('health_facilities_2026.json', function ($entry) {
            $type = $entry['type'];
            $ownership = $entry['ownership'] ?? '';

            $subcategory = match ($type) {
                'مستشفى' => 'hospitals',
                'بنك دم' => 'blood-banks',
                'مركز' => match ($ownership) {
                    'حكومي' => 'public-health-centers',
                    'خاص' => 'private-health-centers',
                    default => 'health-centers',
                },
                default => throw new RuntimeException(
                    "Unknown health facility type at row {$entry['source_row']}"
                ),
            };

            $sector = match ($ownership) {
                'حكومي' => 'Public',
                'خاص' => 'private',
                default => '',
            };

            if ($type === 'مركز' || $type === 'بنك دم') {
                $sector = '';
            }

            $description = $entry['ministry'] ?? '';

            if (str_starts_with($ownership, 'منظمة')) {
                $description = $this->joinParts([
                    $description,
                    "الملكية: {$ownership}",
                ]);
            }

                        return $this->row(
                $entry['name'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                'healthcare',
                $subcategory,
                [
                    'description' => $description,
                    'opening_hours' => ! empty($entry['operational_status'])
                        ? ['hours' => $entry['operational_status']]
                        : [],
                    'sector' => $sector,
                    '_contacts' => [
                        'phone' => $entry['phone'] ?? '',
                    ],
                ],
                null,
                true
            );
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Industry facilities
    |--------------------------------------------------------------------------
    */

    private function importIndustryFacilities(): void
    {
        $this->importRows('industry_facilities.json', function ($entry) {
            [$lat, $lon] = $this->pair($entry['coordinates'] ?? null);

            $contact = $entry['contact'] ?? '';

            $openingHours = '';

            if (str_contains($contact, 'أوقات الدوام:')) {
                $openingHours = trim(
                    explode('أوقات الدوام:', $contact, 2)[1]
                );
            }

            preg_match(
                '/(?:الهواتف?|الهاتف):\s*([\d]+)/u',
                $contact,
                $phoneMatch
            );

            preg_match(
                '/[\w.+-]+@[\w.-]+/u',
                $contact,
                $emailMatch
            );

            preg_match(
                '/الموقع:\s*([^\s\x{e002}]+)/u',
                $contact,
                $websiteMatch
            );

            return $this->row(
                $entry['name'],
                $lat,
                $lon,
                'government',
                'central-directorates',
                [
                    'location_text' => $entry['address'] ?? '',
                    'description' => $this->joinParts([
                        $entry['activity'] ?? '',
                        $entry['services'] ?? '',
                        $contact,
                    ]),
                    'opening_hours' => $openingHours !== ''
                        ? ['hours' => $openingHours]
                        : [],
                    'sector' => '',
                    'is_verified' => true,
                    'is_visible' => true,
                    '_contacts' => [
                        'phone' => $phoneMatch[1] ?? '',
                        'email' => $emailMatch[0] ?? '',
                        'website' => $websiteMatch[1] ?? '',
                    ],
                ]
            );
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Public facilities
    |--------------------------------------------------------------------------
    */

    private function importPublicFacilities(): void
    {
        $this->importRows('public_facilities_new1.json', function ($entry) {
            $category = $entry['category'] ?? 'public-facilities';

            return $this->row(
                $entry['name'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                $category,
                $entry['subcategory'],
                [
                    'sector' => '',
                ]
            );
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Social affairs institutes
    |--------------------------------------------------------------------------
    */

    private function importSocialAffairsInstitutes(): void
    {
        $this->importRows('social_affairs_institutes.json', function ($entry) {
            $details = [
                'طبيعة النشاط: ' . implode('؛ ', $entry['activity'] ?? []),
                'الخدمات: ' . implode('؛ ', $entry['services'] ?? []),
            ];

            return $this->row(
                $entry['name'],
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                'education',
                'institutes',
                [
                    'description' => $this->joinParts($details),
                    'opening_hours' => ! empty($entry['hours'])
                        ? ['hours' => implode('؛ ', $entry['hours'])]
                        : [],
                    'sector' => '',
                    'is_verified' => true,
                    'is_visible' => true,
                    '_contacts' => [
                        'phone' => implode(' / ', $entry['phones'] ?? []),
                        'email' => $entry['email'] ?? '',
                    ],
                ]
            );
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Rubble dump sites
    |--------------------------------------------------------------------------
    */

    private function importRubbleDumpSites(): void
    {
        $this->importRows('rubble_dump_sites.json', function ($entry) {
            return $this->row(
                "مكب أنقاض - {$entry['name']}",
                $entry['latitude'] ?? null,
                $entry['longitude'] ?? null,
                'public-facilities',
                'rubble-dumps',
                [
                    'location_text' => $entry['name'],
                    'description' => 'موقع مقترح لتخصيصه مكباً للأنقاض والردم وفق كتاب محافظة دمشق لعام 2026.',
                    'sector' => '',
                    'is_verified' => true,
                    'is_visible' => true,
                ]
            );
        });
    }
}
