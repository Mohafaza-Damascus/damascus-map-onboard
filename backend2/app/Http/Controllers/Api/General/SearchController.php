<?php

namespace App\Http\Controllers\Api\General;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\General\SearchRequest;
use App\Services\General\SearchService;
use Illuminate\Http\JsonResponse;

class SearchController extends Controller
{
    public function __construct(
        private readonly SearchService $searchService
    ) {}

    public function index(SearchRequest $request): JsonResponse
    {
        return response()->json(
            $this->searchService->search(
                $request->validated('q', ''),
                $request->validated('category', '')
            )
        );
    }
}