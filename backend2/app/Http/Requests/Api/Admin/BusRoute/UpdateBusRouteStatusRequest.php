<?php

namespace App\Http\Requests\Api\Admin\BusRoute;

use Illuminate\Foundation\Http\FormRequest;

class UpdateBusRouteStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'is_active' => [
                'required',
                'boolean',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'is_active.required' => 'حالة الإصدار مطلوبة.',
            'is_active.boolean' => 'حالة الإصدار يجب أن تكون true أو false.',
        ];
    }
}
