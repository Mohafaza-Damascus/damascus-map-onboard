<?php

namespace App\Http\Requests\Api\Admin\BusRoute;

use Illuminate\Foundation\Http\FormRequest;

class UpdateBusRouteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Bus fields
            'name' => [
                'sometimes',
                'required',
                'string',
                'max:150',
            ],

            'color' => [
                'sometimes',
                'required',
                'string',
                'regex:/^#[0-9A-Fa-f]{6}$/',
            ],

            // Accept the old API key or the new one.
            // 'price' => [
            //     'sometimes',
            //     'prohibited_with:new_price',
            //     'required',
            //     'numeric',
            //     'min:0',
            //     'decimal:0,2',
            // ],

            // 'new_price' => [
            //     'sometimes',
            //     'required',
            //     'numeric',
            //     'min:0',
            //     'decimal:0,2',
            // ],
            'price' => [
    'sometimes',
    'required_without:new_price',
    'prohibits:new_price',
    'numeric',
    'min:0',
    'decimal:0,2',
],

'new_price' => [
    'sometimes',
    'required_without:price',
    'numeric',
    'min:0',
    'decimal:0,2',
],

            // old_price is managed internally by BusService.
            'old_price' => [
                'prohibited',
            ],

            // Route fields
            'start_point' => [
                'sometimes',
                'required',
                'string',
                'max:150',
            ],

            'end_point' => [
                'sometimes',
                'required',
                'string',
                'max:150',
            ],

            'waypoints' => [
                'sometimes',
                'required',
                'array',
                'min:2',
            ],

            'waypoints.*' => [
                'required',
                'array',
            ],

            // Direction cannot be changed on an existing route.
            'direction' => [
                'sometimes',
                'required',
                'in:ذهاب,إياب,outbound,inbound',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'اسم الباص مطلوب.',
            'name.max' => 'اسم الباص يجب ألا يتجاوز 150 حرفاً.',

            'color.regex' => 'لون الباص يجب أن يكون بصيغة #RRGGBB.',

            // 'price.prohibited_with' => 'أرسل price أو new_price وليس الاثنين معاً.',
            'price.numeric' => 'السعر يجب أن يكون رقماً صالحاً.',
            'new_price.numeric' => 'السعر يجب أن يكون رقماً صالحاً.',
            'price.min' => 'السعر يجب أن يكون صفراً أو أكبر.',
            'new_price.min' => 'السعر يجب أن يكون صفراً أو أكبر.',
            'price.decimal' => 'السعر يقبل منزلتين عشريتين كحد أقصى.',
            'new_price.decimal' => 'السعر يقبل منزلتين عشريتين كحد أقصى.',

            'start_point.required' => 'نقطة البداية لا يمكن أن تكون فارغة.',
            'start_point.max' => 'نقطة البداية يجب ألا تتجاوز 150 حرفاً.',

            'end_point.required' => 'نقطة النهاية لا يمكن أن تكون فارغة.',
            'end_point.max' => 'نقطة النهاية يجب ألا تتجاوز 150 حرفاً.',

            'waypoints.array' => 'نقاط المسار يجب أن تكون مصفوفة.',
            'waypoints.min' => 'يجب إرسال نقطتين على الأقل ضمن waypoints.',

            'direction.in' => 'الاتجاه يجب أن يكون ذهاب أو إياب.',
        ];
    }
}
