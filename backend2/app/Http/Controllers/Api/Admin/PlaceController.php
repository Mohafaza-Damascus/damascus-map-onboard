<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Admin\Place\IndexPlaceRequest;
use App\Http\Requests\Api\Admin\Place\MapPlacRequest;
use App\Http\Requests\Api\Admin\Place\StorePlaceRequest;
use App\Http\Requests\Api\Admin\Place\UpdatePlaceRequest;
use App\Http\Resources\PlaceAdminResource;
use App\Services\Admin\PlaceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlaceController extends Controller
{
    public function __construct(
        private readonly PlaceService $placeService
    ) {}

    /**
     * List places with filters and pagination.
     */
    public function index(IndexPlaceRequest $request): JsonResponse
    {
        $places = $this->placeService->index(
            $request->validated()
        );

        $currentPage = $places->currentPage();

        return response()->json([
            'count' => $places->total(),

            'next' => $currentPage < $places->lastPage()
                ? $request->fullUrlWithQuery([
                    'page' => $currentPage + 1,
                ])
                : null,

            'previous' => $currentPage > 1
                ? $request->fullUrlWithQuery([
                    'page' => $currentPage - 1,
                ])
                : null,

            'results' => PlaceAdminResource::collection(
                $places->items()
            )->resolve($request),
        ]);
    }

    /**
     * Create a new place.
     */
    public function store(StorePlaceRequest $request): JsonResponse
    {
        $place = $this->placeService->store(
            $request->validated()
        );

        return response()->json(
            new PlaceAdminResource($place),
            201
        );
    }

    /**
     * Show a single place.
     */
    public function show(int $place): JsonResponse
    {
        $place = $this->placeService->show($place);

        return response()->json(
            new PlaceAdminResource($place)
        );
    }

    /**
     * Update an existing place.
     */
    public function update(
        UpdatePlaceRequest $request,
        int $place
    ): JsonResponse {
        $place = $this->placeService->update(
            $place,
            $request->validated()
        );

        return response()->json(
            new PlaceAdminResource($place)
        );
    }

    /**
     * Delete a place.
     */
    public function destroy(int $place): JsonResponse
    {
        $this->placeService->destroy($place);

        return response()->json(null, 204);
    }

    /**
     * Return metadata required by the admin places interface.
     */
    public function metadata(): JsonResponse
    {
        return response()->json(
            $this->placeService->metadata()
        );
    }

    /**
     * Return places as GeoJSON for the admin map.
     */
    public function map(MapPlacRequest $request): JsonResponse
    {
        return response()->json(
            $this->placeService->map(
                $request->validated()
            )
        );
    }
}
