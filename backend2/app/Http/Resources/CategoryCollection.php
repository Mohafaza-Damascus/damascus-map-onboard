<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\ResourceCollection;

/**
 * الغلاف {"results": [...]} الخاص بـ GET /api/categories.
 */
class CategoryCollection extends ResourceCollection
{
    public static $wrap = null;

    public $collects = CategoryResource::class;

    public function toArray(Request $request): array
    {
        return [
            'results' => $this->collection,
        ];
    }
}
