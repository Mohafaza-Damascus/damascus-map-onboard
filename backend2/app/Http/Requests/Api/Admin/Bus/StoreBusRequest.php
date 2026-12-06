<?php

namespace App\Http\Requests\Api\Admin\Bus;

use Illuminate\Foundation\Http\FormRequest;

class StoreBusRequest extends FormRequest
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
                'required',
                'string',
                'max:150',
            ],

            'color' => [
                'sometimes',
                'string',
                'regex:/^#[0-9A-Fa-f]{6}$/',
            ],

            // Support both old API key and new key.
            // 'price' => [
            //     'required_without:new_price',
            //     'prohibited_with:new_price',
            //     'numeric',
            //     'min:0',
            //     'decimal:0,2',
            // ],

            // 'new_price' => [
            //     'required_without:price',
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
            // First route fields
            'direction' => [
                'required',
                'in:ذهاب,إياب,outbound,inbound',
            ],

            'start_point' => [
                'required',
                'string',
                'max:150',
            ],

            'end_point' => [
                'required',
                'string',
                'max:150',
            ],

            'waypoints' => [
                'required',
                'array',
                'min:2',
            ],

            'waypoints.*' => [
                'required',
                'array',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'اسم الباص مطلوب.',
            'name.max' => 'اسم الباص يجب ألا يتجاوز 150 حرفاً.',

            'color.regex' => 'لون الباص يجب أن يكون بصيغة #RRGGBB.',

            'price.required_without' => 'سعر الباص مطلوب.',
            // 'new_price.required_without' => 'سعر الباص مطلوب.',
            // 'price.prohibited_with' => 'أرسل price أو new_price وليس الاثنين معاً.',
            'price.numeric' => 'السعر يجب أن يكون رقماً صالحاً.',
            'new_price.numeric' => 'السعر يجب أن يكون رقماً صالحاً.',
            'price.min' => 'السعر يجب أن يكون صفراً أو أكبر.',
            'new_price.min' => 'السعر يجب أن يكون صفراً أو أكبر.',
            'price.decimal' => 'السعر يقبل منزلتين عشريتين كحد أقصى.',
            'new_price.decimal' => 'السعر يقبل منزلتين عشريتين كحد أقصى.',

            'direction.required' => 'اتجاه المسار مطلوب.',
            'direction.in' => 'الاتجاه يجب أن يكون ذهاب أو إياب.',

            'start_point.required' => 'نقطة البداية مطلوبة.',
            'start_point.max' => 'نقطة البداية يجب ألا تتجاوز 150 حرفاً.',

            'end_point.required' => 'نقطة النهاية مطلوبة.',
            'end_point.max' => 'نقطة النهاية يجب ألا تتجاوز 150 حرفاً.',

            'waypoints.required' => 'نقاط المسار مطلوبة.',
            'waypoints.array' => 'نقاط المسار يجب أن تكون مصفوفة.',
            'waypoints.min' => 'يجب إرسال نقطتين على الأقل ضمن waypoints.',
            'waypoints.*.array' => 'كل نقطة مسار يجب أن تكون مصفوفة.',
        ];
    }
}
