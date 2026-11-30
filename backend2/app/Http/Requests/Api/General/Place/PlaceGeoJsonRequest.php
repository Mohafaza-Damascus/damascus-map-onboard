<?php

namespace App\Http\Requests\Api\General\Place;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class PlaceGeoJsonRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * تجهيز قيم Query Parameters قبل التحقق منها.
     */
    protected function prepareForValidation(): void
    {
        $rawLimit = $this->query('limit', '1500');

        $limit = is_scalar($rawLimit)
            ? filter_var($rawLimit, FILTER_VALIDATE_INT)
            : false;

        // مطابقة سلوك Django: القيمة غير الصالحة تعود إلى 1500.
        if ($limit === false) {
            $limit = 1500;
        }

        // مطابقة السلوك القديم: تفعيل المعالم الدائمة عند إرسال 1 فقط.
        $rawIncludePermanent = $this->query('include_permanent', '0');

        $includePermanent = is_scalar($rawIncludePermanent)
            && (string) $rawIncludePermanent === '1';

        $this->merge([
            'limit' => max(1, min($limit, 5000)),
            'include_permanent' => $includePermanent,
        ]);
    }

    /**
     * قواعد التحقق من معاملات GeoJSON.
     */
    public function rules(): array
    {
        return [
            'categories' => [
                'sometimes',
                'nullable',
                'string',
            ],

            'subcategories' => [
                'sometimes',
                'nullable',
                'string',
            ],

            'include_permanent' => [
                'required',
                'boolean',
            ],

            'limit' => [
                'required',
                'integer',
                'between:1,5000',
            ],

            'category_id' => [
                'sometimes',
                'nullable',
                'integer',
            ],

            'subcategory_id' => [
                'sometimes',
                'nullable',
                'integer',
            ],

            'admin_area_id' => [
                'sometimes',
                'nullable',
                'integer',
            ],

            'is_verified' => [
                'sometimes',
                'nullable',
                'in:true,false',
            ],

            'search' => [
                'sometimes',
                'nullable',
                'string',
            ],

            'bbox' => [
                'sometimes',
                'nullable',
                'string',
            ],
        ];
    }

    /**
     * التحقق الإضافي من إحداثيات حدود الخريطة.
     *
     * الصيغة المطلوبة:
     * west,south,east,north
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $bbox = $this->query('bbox');

            if ($bbox === null || $bbox === '') {
                return;
            }

            // قاعدة string ستتعامل مع النوع غير الصحيح.
            // نتجنب تمرير قيمة غير نصية إلى explode.
            if (! is_string($bbox)) {
                return;
            }

            $coordinates = array_map(
                'trim',
                explode(',', $bbox)
            );

            if (
                count($coordinates) !== 4
                || count(array_filter($coordinates, 'is_numeric')) !== 4
            ) {
                $validator->errors()->add(
                    'bbox',
                    'حدود غير صالحة'
                );

                return;
            }

            [$west, $south, $east, $north] = array_map(
                'floatval',
                $coordinates
            );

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
                $validator->errors()->add(
                    'bbox',
                    'حدود غير صالحة'
                );
            }
        });
    }
}
