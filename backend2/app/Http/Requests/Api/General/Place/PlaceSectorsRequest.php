<?php

namespace App\Http\Requests\Api\General\Place;

use Illuminate\Foundation\Http\FormRequest;

class PlaceSectorsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'subcategory' => ['sometimes', 'nullable', 'string'],
            'category' => ['sometimes', 'nullable', 'string'],
        ];
    }
}
