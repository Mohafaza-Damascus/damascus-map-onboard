<?php

namespace App\Http\Requests\Api\Admin\BusRoute;

use Illuminate\Foundation\Http\FormRequest;

class StoreBusRouteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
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
