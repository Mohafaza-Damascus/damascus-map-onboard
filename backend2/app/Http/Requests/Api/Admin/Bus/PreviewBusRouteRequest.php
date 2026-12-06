<?php

namespace App\Http\Requests\Api\Admin\Bus;

use Illuminate\Foundation\Http\FormRequest;

class PreviewBusRouteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'waypoints' => [
                'required',
                'array',
                'min:2',
            ],

            'waypoints.*' => [
                'required',
                'array',
            ],

            'waypoints.*.lon' => [
                'required',
                'numeric',
                'between:-180,180',
            ],

            'waypoints.*.lat' => [
                'required',
                'numeric',
                'between:-90,90',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'waypoints.required' => 'نقاط المسار مطلوبة.',
            'waypoints.array' => 'نقاط المسار يجب أن تكون مصفوفة.',
            'waypoints.min' => 'يجب تحديد نقطتين على الأقل.',
            'waypoints.*.lon.required' => 'خط الطول مطلوب لكل نقطة.',
            'waypoints.*.lon.numeric' => 'خط الطول يجب أن يكون رقماً.',
            'waypoints.*.lon.between' => 'خط الطول خارج النطاق الصحيح.',
            'waypoints.*.lat.required' => 'خط العرض مطلوب لكل نقطة.',
            'waypoints.*.lat.numeric' => 'خط العرض يجب أن يكون رقماً.',
            'waypoints.*.lat.between' => 'خط العرض خارج النطاق الصحيح.',
        ];
    }
}
