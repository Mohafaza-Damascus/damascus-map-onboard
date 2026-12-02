<?php

namespace App\Http\Controllers\Api\App;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Admin\Place\MediaUploadRequest;
use App\Services\Admin\PlaceMediaUploadService;
use Illuminate\Http\JsonResponse;

class PlaceSubmissionMediaUploadController extends Controller
{
    public function __construct(
        private readonly PlaceMediaUploadService $mediaUploadService
    ) {}

    public function __invoke(MediaUploadRequest $request): JsonResponse
    {        
        $result = $this->mediaUploadService->upload(
            $request->file('file'),
            $request->boolean('is_cover'),
            $request->getSchemeAndHttpHost()
        );

        return response()->json($result, 201);
    }
}
