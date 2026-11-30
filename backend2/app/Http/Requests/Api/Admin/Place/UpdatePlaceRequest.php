<?php

namespace App\Http\Requests\Api\Admin\Place;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdatePlaceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $bounds = config('damascus.bounds');

        return [
            'title_ar' => ['sometimes', 'required', 'string', 'max:255'],
            'title_en' => ['sometimes', 'string', 'max:255'],
            'description' => ['sometimes', 'string'],

            'sub_category_id' => [
                'sometimes',
                'required',
                'integer',
                'exists:subcategories,id',
            ],

            'admin_area_id' => [
                'sometimes',
                'nullable',
                'integer',
                'exists:admin_areas,id',
            ],

            'sector' => ['sometimes', 'string', 'max:20'],

            'latitude' => [
                'sometimes',
                'required',
                'numeric',
                'between:'.$bounds['latitude']['min'].','.$bounds['latitude']['max'],
            ],

            'longitude' => [
                'sometimes',
                'required',
                'numeric',
                'between:'.$bounds['longitude']['min'].','.$bounds['longitude']['max'],
            ],

            'location_text' => ['sometimes', 'string', 'max:255'],
            'opening_hours' => ['sometimes', 'array'],

            'is_verified' => ['sometimes', 'boolean'],
            'is_visible' => ['sometimes', 'boolean'],

            'communication_info' => ['sometimes', 'array'],
            'communication_info.*.type' => [
                'required',
                'string',
                'max:50',
            ],
            'communication_info.*.value' => [
                'required',
                'string',
                'max:200',
            ],

            'media' => ['sometimes', 'array'],
            'media.*.file_url' => [
                'required',
                'url',
                'max:500',
            ],
            'media.*.media_type' => [
                'sometimes',
                'string',
                'max:20',
            ],
            'media.*.caption' => [
                'sometimes',
                'string',
                'max:255',
            ],
            'media.*.is_cover' => [
                'sometimes',
                'boolean',
            ],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $media = $this->input('media', []);

            if (! is_array($media)) {
                return;
            }

            $coverCount = 0;

            foreach ($media as $index => $item) {
                if (! is_array($item) || ! ($item['is_cover'] ?? false)) {
                    continue;
                }

                $coverCount++;

                if (($item['media_type'] ?? 'image') !== 'image') {
                    $validator->errors()->add(
                        "media.{$index}.is_cover",
                        'يمكن اختيار صورة فقط كغلاف.'
                    );
                }
            }

            if ($coverCount > 1) {
                $validator->errors()->add(
                    'media',
                    'يمكن اختيار صورة واحدة فقط كغلاف.'
                );
            }
        });
    }
}