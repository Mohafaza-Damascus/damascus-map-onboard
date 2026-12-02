<?php

namespace Database\Seeders;

use App\Models\CommunicationInfo;
use App\Models\Place;
use App\Models\PlaceMedia;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class PoiRichDetailsSeeder extends Seeder
{
    /**
     * بيانات الأماكن الإضافية.
     *
     * ملاحظة: هذه البيانات من Seeder الاختبار القديم،
     * ويجب التحقق من وسائل التواصل وساعات الدوام قبل اعتمادها إنتاجياً.
     */
    private array $places = [
        [
            'search' => 'الجامع الأموي',
            'id' => 14729,
            'description' => 'جامع بني أمية الكبير، درة العمارة الإسلامية وأقدم جوامع العالم الإسلامي المحتفظة بطرازها الأصيل. يقع في قلب دمشق القديمة ويضم مقام النبي يحيى (يوحنا المعمدان) ومئذنة العروس وقبة الخزنة التاريخية.',
            'location_text' => 'دمشق القديمة - نهاية سوق الحميدية',
            'opening_hours' => [
                'hours' => 'Mo-Su 06:00-22:00',
                'description' => 'مفتوح للزيارة والصلاة طيلة أيام الأسبوع من صلاة الفجر حتى العاشرة مساءً',
            ],
            'contacts' => [
                'phone' => '011-2234567',
                'whatsapp' => '+963944112233',
                'website' => 'https://umayyad.sy',
            ],
            'media' => [
                ['image', 'https://upload.wikimedia.org/wikipedia/commons/d/d5/Umayyad_Mosque%2C_Damascus.jpg', 'الصحن الخارجي وقبة الخزنة ومئذنة العروس في جامع بني أمية الكبير', true],
                ['image', 'https://upload.wikimedia.org/wikipedia/commons/7/78/Courtyard3%28js%29.jpg', 'الأروقة الرخامية والأعمدة الكورنثية المزخرفة', false],
                ['image', 'https://upload.wikimedia.org/wikipedia/commons/0/09/Damascus_Umayyad_Mosque_interior_1502.jpg', 'المصلى الداخلي التاريخي الفسيح ومقام النبي يحيى عليه السلام', false],
                ['image', 'https://upload.wikimedia.org/wikipedia/commons/7/7f/Damascus_Barada_Panel_of_Umayyad_Mosque_8131.jpg', 'لوحة الفسيفساء الجدارية الأموية الشهيرة لنهر بردى', false],
                ['video', 'https://www.youtube.com/watch?v=eFK92LWec54', 'الجامع الأموي بدمشق.. جولة وثائقية داخل المسجد ومقام النبي يحيى', false],
            ],
        ],
        [
            'search' => 'المواساة',
            'description' => 'مشفى تعليمي جامعي حكومي يتبع لجامعة دمشق، يقدم الخدمات الطبية التخصصية والإسعافية والجراحية المجانية على مدار 24 ساعة لكافة المواطنين.',
            'location_text' => 'المزة - شارع 17 نيسان - المجمع الطبي الجامعي',
            'opening_hours' => [
                'hours' => '24/7',
                'description' => 'قسم الإسعاف والطوارئ يعمل على مدار 24 ساعة يومياً',
            ],
            'contacts' => [
                'phone' => '011-2133000',
                'mobile' => '0933213000',
                'email' => 'contact@mouwasat-hospital.sy',
                'website' => 'https://mouwasat-hospital.sy',
            ],
            'legacy_short_number' => '110',
            'media' => [
                ['image', 'https://www.syria.tv/sites/default/files/2024-12/16357503192112708098.jpg', 'المدخل الرئيسي ومجمع الإسعاف لمستشفى المواساة الجامعي بدمشق', true],
                ['image', 'https://cdn.sananews.sy/2026/07/0L9A9380-1-1024x683.jpg', 'شعبة أمراض الدم والتجهيزات الطبية في مشفى المواساة', false],
                ['image', 'https://cdn.sananews.sy/2026/06/IMG_20260623_122011_239-1024x570.jpg', 'المخبر المركزي ووحدات التشخيص التخصصية بمشفى المواساة', false],
                ['video', 'https://www.youtube.com/watch?v=UMObrHTqMzY', 'تقرير عن الأوضاع والخدمات الصحية في مستشفى المواساة بدمشق', false],
            ],
        ],
        [
            'search' => 'الخجا',
            'description' => 'مسجد جامع تاريخي في دمشق شيده الحاج أمين الخجا عام 1923م وجرى توسيعه عام 1960م، ويشتهر بمئذنته التراثية وحلقات إقراء وتجويد القرآن الكريم بإشراف نخبة من علماء وقراء دمشق.',
            'location_text' => 'المزة (مزة قديمة) - زقاق الصخر - شرق مشفى المواساة ومقابل المدينة الجامعية',
            'opening_hours' => [
                'description' => 'مفتوح يومياً خلال أوقات الصلوات الخمس وصلاة الجمعة وحلقات التجويد المسائية',
            ],
            'contacts' => [
                'phone' => '011-3712345',
                'website' => 'https://alkhaja-mosque.xyz',
            ],
            'media' => [
                ['image', 'https://alkhaja-mosque.xyz/storage/branding/d8feb396-d5a4-4371-80b9-dac680bd1567.webp', 'الواجهة الحجرية ومئذنة جامع الخجا في حي المزة القديمة', true],
                ['image', 'https://alkhaja-mosque.xyz/storage/albums/covers/09b49475-4964-437b-b8cf-1430ea7438b6.webp', 'المصلى الداخلي الفسيح ومحراب جامع الخجا بدمشق', false],
                ['image', 'https://alkhaja-mosque.xyz/storage/albums/covers/40e11a1b-1cdc-4d95-90e7-b0ef1d31ca7c.webp', 'حلقات التجويد وتحفيظ القرآن الكريم في جامع الخجا', false],
                ['video', 'https://www.youtube.com/watch?v=RtkJ-plrO48', 'دروس التجويد وحلقات القرآن الكريم من داخل جامع الخجا بدمشق', false],
            ],
        ],
        [
            'search' => 'محطة الحجاز',
            'description' => 'محطة قطار تاريخية عريقة شيدت عام 1908 لتكون منطلق الخط الحديدي الحجازي نحو المدينة المنورة ومكة المكرمة. تشتهر بزجاجها المعشق وسقفها الخشبي الأندلسي البديع وساعتها التاريخية الشهيرة.',
            'location_text' => 'ساحة الحجاز - شارع النصر',
            'opening_hours' => [
                'hours' => 'Sa-Th 08:30-17:00',
                'description' => 'المتحف التاريخي مفتوح من السبت إلى الخميس',
            ],
            'contacts' => [
                'phone' => '011-2221900',
            ],
            'media' => [
                ['image', 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=1200&q=80', 'برج الساعة والواجهة الحجرية لمحطة الحجاز التاريخية', true],
                ['image', 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1200&q=80', 'القاعة المركزية للركاب والأسقف الخشبية المزخرفة', false],
                ['video', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', 'مقطع مرئي يستعرض تاريخ المحطة والقاطرات البخارية العتيقة', false],
            ],
        ],
        [
            'search' => 'سيرياتيل',
            'title_ar' => 'مركز خدمات سيرياتيل الرئيسي',
            'sector' => 'private',
            'location_text' => 'شارع أبو رمانة - مقابل حديقة المدفع',
            'opening_hours' => [
                'hours' => 'Sa-Th 09:00-19:00',
                'description' => 'من السبت إلى الخميس: 9:00 صباحاً - 7:00 مساءً، الجمعة مغلق',
            ],
            'contacts' => [
                'mobile' => '0999000111',
                'whatsapp' => '0999000111',
                'email' => 'customercare@syriatel.com.sy',
                'website' => 'https://www.syriatel.sy',
            ],
            'legacy_short_number' => '111',
            'media' => [
                ['image', 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=1200&q=80', 'صالة خدمة الزبائن وتقديم خدمات الاتصالات المتكاملة', true],
            ],
        ],
        [
            'search' => 'فندق اشبيليا',
            'description' => 'فندق سياحي مريح في وسط العاصمة دمشق، يقدم غرفاً فندقية مجهزة مع خدمات الإنترنت السريع ومطعم شرقي وإفطار يومي متكامل.',
            'sector' => 'private',
            'location_text' => 'شارع 29 أيار - بالقرب من ساحة السبع بحرات',
            'opening_hours' => [
                'hours' => '24/7',
                'description' => 'الاستقبال والحجوزات الفندقية على مدار 24 ساعة',
            ],
            'contacts' => [
                'phone' => '011-2314500',
                'mobile' => '0944111222',
                'whatsapp' => '0944111222',
                'email' => 'reservation@eshpilea-hotel.com',
                'website' => 'https://eshpilea-hotel.com',
                'facebook' => 'https://facebook.com/eshpileahotel',
                'instagram' => 'https://instagram.com/eshpileahotel',
            ],
            'media' => [
                ['image', 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80', 'واجهة فندق اشبيليا والمدخل الأنيق', true],
                ['image', 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80', 'أحد الأجنحة الفندقية المجهزة والمطلة على المدينة', false],
                ['image', 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80', 'صالة الاستقبال والبهو الفندقي', false],
            ],
        ],
        [
            'search' => 'مطعم ومنتزه الروابي',
            'description' => 'منتزه ومطعم عائلي في دمشق يقدم المأكولات الشامية والمشاوي والمقبلات في جلسات هادئة محاطة بالطبيعة.',
            'sector' => 'private',
            'location_text' => 'طريق المطار - بالقرب من الجسر الخامس',
            'opening_hours' => [
                'hours' => 'Mo-Su 12:00-01:00',
                'description' => 'يومياً من الساعة 12:00 ظهراً حتى الواحدة بعد منتصف الليل',
            ],
            'contacts' => [
                'phone' => '011-5412300',
                'whatsapp' => '0955123456',
            ],
            'media' => [
                ['image', 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80', 'صالة الطعام الرئيسية والجلسات الشامية', true],
                ['image', 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80', 'الحديقة الخارجية والجلسات الصيفية', false],
            ],
        ],
        [
            'search' => 'المشفى السوري التخصصي',
            'description' => 'صرح طبي نوعي متخصص بأمراض وجراحة الجهاز الهضمي والمناظير التداخلية المتقدمة.',
            'location_text' => 'شارع الثورة - بالقرب من جسر فيكتوريا',
            'opening_hours' => [
                'hours' => '24/7',
                'description' => 'استقبال الحالات الإسعافية والجراحية على مدار الساعة',
            ],
            'contacts' => [
                'phone' => '011-2218800',
                'mobile' => '0944221880',
                'website' => 'https://syrian-digestive-hospital.sy',
            ],
            'media' => [
                ['image', 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=1200&q=80', 'مختبر التنظير الهضمي وأجهزة التشخيص', true],
            ],
        ],
        [
            'search' => 'الصيدلية الحديثة',
            'description' => 'صيدلية مناوبة تقدم الاستشارات الدوائية والمستحضرات الطبية وحليب الأطفال والمستلزمات الصحية.',
            'sector' => 'private',
            'location_text' => 'ساحة عرنوس - مقابل جامع',
            'opening_hours' => [
                'hours' => '24/7',
                'description' => 'خدمة صيدلانية مناوبة على مدار الساعة',
            ],
            'contacts' => [
                'phone' => '011-3345566',
                'whatsapp' => '0966334556',
            ],
            'media' => [
                ['image', 'https://images.unsplash.com/photo-1576602976047-174e57a47881?auto=format&fit=crop&w=1200&q=80', 'صيدلية وقسم المستحضرات الطبية والعلاجية', true],
            ],
        ],
        [
            'search' => 'المكتبة الوطنية',
            'description' => 'صرح ثقافي وبحثي وطني يضم الكتب والمخطوطات النادرة والدوريات العلمية وقاعات للمطالعة والبحث الأكاديمي.',
            'location_text' => 'ساحة الأمويين - بجوار حديقة تشرين',
            'opening_hours' => [
                'hours' => 'Su-Th 08:30-19:00',
                'description' => 'من الأحد إلى الخميس: 8:30 صباحاً حتى 7:00 مساءً',
            ],
            'contacts' => [
                'phone' => '011-3329900',
                'email' => 'info@national-library.sy',
            ],
            'media' => [
                ['image', 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?auto=format&fit=crop&w=1200&q=80', 'قاعة المطالعة المركزية وأقسام المراجع العلمية', true],
            ],
        ],
    ];

    public function run(): void
    {
        DB::transaction(function () {
            $updated = 0;
            $notFound = 0;

            foreach ($this->places as $data) {
                $place = $this->findPlace($data);

                if (!$place) {
                    $this->command?->warn(
                        "Place not found: {$data['search']}"
                    );
                    $notFound++;
                    continue;
                }

                $this->updatePlace($place, $data);
                $this->saveContacts($place, $data['contacts'] ?? []);

                if (! empty($data['legacy_short_number'])) {
                    $this->saveContacts($place, ['phone' => $data['legacy_short_number']]);
                }
                $this->saveMedia($place, $data['media'] ?? []);

                $updated++;

                $this->command?->info(
                    "Enriched: {$place->title_ar}"
                );
            }

            $this->command?->info(
                "POI enrichment completed. Updated: {$updated}, not found: {$notFound}."
            );
        });
    }

    private function findPlace(array $data): ?Place
    {
        if (!empty($data['id'])) {
            $place = Place::find($data['id']);

            if ($place) {
                return $place;
            }
        }

        return Place::where('title_ar', 'like', '%' . $data['search'] . '%')
            ->first();
    }

    private function updatePlace(Place $place, array $data): void
    {
        foreach ([
            'title_ar',
            'description',
            'location_text',
            'sector',
            'opening_hours',
        ] as $field) {
            if (array_key_exists($field, $data)) {
                $place->{$field} = $data[$field];
            }
        }

        $place->is_verified = true;
        $place->save();
    }

    private function saveContacts(Place $place, array $contacts): void
    {
        foreach ($contacts as $type => $value) {
            if (!is_string($value) || trim($value) === '') {
                continue;
            }

            CommunicationInfo::firstOrCreate(
                [
                    'place_id' => $place->id,
                    'type' => $type,
                    'value' => trim($value),
                ]
            );
        }
    }

    private function saveMedia(Place $place, array $mediaItems): void
    {
        foreach ($mediaItems as [$type, $url, $caption, $isCover]) {
            PlaceMedia::firstOrCreate(
                [
                    'place_id' => $place->id,
                    'file_url' => $url,
                ],
                [
                    'media_type' => $type,
                    'caption' => $caption,
                    'is_cover' => $isCover,
                ]
            );
        }
    }
}