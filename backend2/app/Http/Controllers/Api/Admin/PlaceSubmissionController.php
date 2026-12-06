<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Response;
use App\Http\Requests\Api\Admin\PlaceSubmission\StorePlaceSubmissionRequest;
use App\Http\Requests\Api\Admin\PlaceSubmission\UpdatePlaceSubmissionRequest;
use App\Http\Resources\PlaceAdminResource;
use App\Services\Admin\PlaceSubmissionService;
use App\Http\Requests\Api\Admin\Place\IndexPlaceRequest;

class PlaceSubmissionController extends Controller
{
    public function __construct(
        private readonly PlaceSubmissionService $placeSubmissionService
    ) {
    }

    /**
     * بيانات نموذج اقتراح مكان.
     */
    public function metadata()
    {
        return Response::json(
            $this->placeSubmissionService->metadata()
        );
    }

    /**
     * قائمة الأماكن مع الفلاتر و Pagination.
     */
    public function index(IndexPlaceRequest $request)
{
    $places = $this->placeSubmissionService->index(
        $request->validated()
    );

    return Response::json([
        'count' => $places->total(),
        'next' => $places->nextPageUrl(),
        'previous' => $places->previousPageUrl(),
        'results' => PlaceAdminResource::collection($places)
            ->resolve($request),
    ]);
}

    /**
     * إرسال اقتراح مكان جديد.
     */
    public function store(StorePlaceSubmissionRequest $request)
    {
        $place = $this->placeSubmissionService->store(
            $request->validated()
        );

        return Response::json(
            (new PlaceAdminResource($place))->resolve($request),
            201
        );
    }

    /**
     * عرض تفاصيل مكان.
     */
    public function show(int $place)
    {
        $result = $this->placeSubmissionService->show($place);

        return Response::json(
            (new PlaceAdminResource($result))->resolve(request())
        );
    }

    /**
     * تعديل اقتراح مكان.
     */
    public function update(
        UpdatePlaceSubmissionRequest $request,
        int $place
    ) {
        $result = $this->placeSubmissionService->update(
            $place,
            $request->validated()
        );

        return Response::json(
            (new PlaceAdminResource($result))->resolve($request)
        );
    }
}
