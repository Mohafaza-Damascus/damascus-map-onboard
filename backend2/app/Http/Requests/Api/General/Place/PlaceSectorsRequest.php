<?php

namespace App\Http\Requests\Api\General\Place;

use Illuminate\Foundation\Http\FormRequest;

class PlaceSectorsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            /** slug التصنيف الرئيسي @example healthcare */
            'category' => ['nullable', 'string'],
            /** slug التصنيف الفرعي (بدونو الرد فاضي) @example public-hospital */
            'subcategory' => ['nullable', 'string'],
        ];
    }

    // القيم بتوصل مقصوصة (TrimStrings)، والفاضي null: نفس request.GET.get(key, '').strip()
    public function categorySlug(): string
    {
        return (string) $this->query('category', '');
    }

    public function subcategorySlug(): string
    {
        return (string) $this->query('subcategory', '');
    }
}