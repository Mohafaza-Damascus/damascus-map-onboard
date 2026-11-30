<?php

namespace App\Http\Controllers\Api\General;

use App\Http\Controllers\Controller;
use App\Http\Resources\CategoryCollection;
use App\Services\General\CategoryService;
use Dedoc\Scramble\Attributes\Group;

#[Group('Categories', description: 'تصنيفات الأماكن والمنشآت')]
class CategoryController extends Controller
{
    public function __construct(
        private readonly CategoryService $service
    ) {}

    /**
     * قائمة التصنيفات الرئيسية والفرعية.
     *
     * مطابقة لـ views.list_categories في Django.
     */
    public function index(): CategoryCollection
    {
        return new CategoryCollection(
            $this->service->list()
        );
    }
}
