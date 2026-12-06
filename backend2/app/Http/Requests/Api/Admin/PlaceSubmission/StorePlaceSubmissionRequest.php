<?php

namespace App\Http\Requests\Api\Admin\PlaceSubmission;

use App\Support\ContactValueValidator;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StorePlaceSubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $contacts = $this->input('communication_info');

        if (! is_array($contacts)) {
            return;
        }

        foreach ($contacts as $index => $contact) {
            if (
                is_array($contact) &&
                isset($contact['value']) &&
                is_string($contact['value'])
            ) {
                $contacts[$index]['value'] = trim($contact['value']);
            }
        }

        $this->merge([
            'communication_info' => $contacts,
        ]);
    }

    /**
     * قواعد التحقق من اقتراح مكان جديد.
     *
     * لا نقبل is_verified و is_visible من التطبيق،
     * لأن PlaceSubmissionService يحدد قيمهما.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $bounds = config('damascus.bounds');

        return [
            'title_ar' => ['required', 'string', 'max:255'],
            'title_en' => ['sometimes', 'nullable', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string'],

            'sub_category_id' => [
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

            'sector' => [
                'sometimes',
                'string',
                'in:Public,private,joint',
            ],

            'latitude' => [
                'required',
                'numeric',
                'between:'.$bounds['latitude']['min'].','.$bounds['latitude']['max'],
            ],

            'longitude' => [
                'required',
                'numeric',
                'between:'.$bounds['longitude']['min'].','.$bounds['longitude']['max'],
            ],

            'location_text' => [
                'sometimes',
                'string',
                'max:255',
            ],

            'opening_hours' => [
                'sometimes',
                'array',
            ],

            'communication_info' => [
                'sometimes',
                'array',
            ],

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

            'media' => [
                'sometimes',
                'array',
            ],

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
    'nullable',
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

            // Validate media cover
            $media = $this->input('media', []);

            if (is_array($media)) {
                $coverCount = 0;

                foreach ($media as $index => $item) {
                    if (
                        ! is_array($item) ||
                        ! in_array(
                            $item['is_cover'] ?? false,
                            [true, 1, '1'],
                            true
                        )
                    ) {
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
            }

            // Validate communication info
            $contacts = $this->input('communication_info', []);

            if (is_array($contacts)) {
                foreach ($contacts as $index => $contact) {
                    if (
                        ! is_array($contact) ||
                        ! isset($contact['type'], $contact['value']) ||
                        ! is_string($contact['type']) ||
                        ! is_string($contact['value'])
                    ) {
                        continue;
                    }

                    $error = ContactValueValidator::errorMessage(
                        $contact['type'],
                        $contact['value']
                    );

                    if ($error !== null) {
                        $validator->errors()->add(
                            "communication_info.{$index}.value",
                            $error
                        );
                    }
                }
            }

            // Validate opening_hours JSON object
            if ($this->isJson()) {
                $payload = json_decode($this->getContent());

                if (
                    json_last_error() === JSON_ERROR_NONE &&
                    is_object($payload) &&
                    property_exists($payload, 'opening_hours') &&
                    ! ($payload->opening_hours instanceof \stdClass)
                ) {
                    $validator->errors()->add(
                        'opening_hours',
                        'يجب أن تكون ساعات العمل كائناً وليس قائمة.'
                    );
                }
            }
        });
    }
}
