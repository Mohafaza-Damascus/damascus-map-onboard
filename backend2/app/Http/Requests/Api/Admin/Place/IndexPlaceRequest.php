<?php

namespace App\Http\Requests\Api\Admin\Place;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class IndexPlaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'page' => ['sometimes', 'integer', 'min:1'],
            'page_size' => ['sometimes', 'integer', 'min:1', 'max:100'],

            'category_id' => ['sometimes', 'integer', 'min:1'],
            'subcategory_id' => ['sometimes', 'integer', 'min:1'],
            'admin_area_id' => ['sometimes', 'integer', 'min:1'],

            'is_visible' => ['sometimes', 'in:true,false'],
            'is_verified' => ['sometimes', 'in:true,false'],

            'search' => ['sometimes', 'nullable', 'string'],
            'bbox' => ['sometimes', 'nullable', 'string'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $this->validateBbox($validator);
        });
    }

    private function validateBbox(Validator $validator): void
    {
        $bbox = $this->query('bbox');

        if ($bbox === null || $bbox === '') {
            return;
        }

        if (! is_string($bbox)) {
            $validator->errors()->add('bbox', 'حدود غير صالحة');
            return;
        }

        $coordinates = array_map('trim', explode(',', $bbox));

        if (
            count($coordinates) !== 4
            || count(array_filter($coordinates, 'is_numeric')) !== 4
        ) {
            $validator->errors()->add('bbox', 'حدود غير صالحة');
            return;
        }

        [$west, $south, $east, $north] = array_map('floatval', $coordinates);

        $valid =
            is_finite($west)
            && is_finite($south)
            && is_finite($east)
            && is_finite($north)
            && $west >= -180
            && $east <= 180
            && $south >= -90
            && $north <= 90
            && $west <= $east
            && $south <= $north;

        if (! $valid) {
            $validator->errors()->add('bbox', 'حدود غير صالحة');
        }
    }
}