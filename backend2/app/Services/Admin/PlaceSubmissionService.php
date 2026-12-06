<?php

namespace App\Services\Admin;

use App\Models\Place;
use App\Services\Admin\PlaceService;

class PlaceSubmissionService
{
    public function __construct(
        private readonly PlaceService $placeService
    ) {
    }

    /**
     * بيانات نموذج اقتراح مكان جديد.
     */
    public function metadata(): array
    {
        $metadata = $this->placeService->metadata();

        // Django يعيد القطاعات كقائمة قيم، وليس أزواج value/label.
        $metadata['sectors'] = [
            'Public',
            'private',
            'joint',
        ];

        $metadata['auto_publish'] = (bool) config(
            'places.submission_auto_publish',
            true
        );

        return $metadata;
    }

    /**
     * عرض الأماكن مع الفلاتر و Pagination.
     */
    public function index(array $params)
    {
        return $this->placeService->index($params);
    }

    /**
     * إنشاء مكان مقترح.
     */
    public function store(array $data): Place
    {
        // لا نسمح للعميل بتحديد حالة التحقق أو النشر.
        $data['is_verified'] = false;

        $data['is_visible'] = (bool) config(
            'places.submission_auto_publish',
            true
        );

        return $this->placeService->store($data);
    }

    /**
     * عرض تفاصيل مكان.
     */
    public function show(int $placeId): Place
    {
        return $this->placeService->show($placeId);
    }

    /**
     * تعديل مكان مقترح.
     */
    public function update(int $placeId, array $data): Place
    {
        // كل تعديل عبر Submission يعيد المكان إلى حالة غير موثّق.
        $data['is_verified'] = false;

        return $this->placeService->update($placeId, $data);
    }
}
