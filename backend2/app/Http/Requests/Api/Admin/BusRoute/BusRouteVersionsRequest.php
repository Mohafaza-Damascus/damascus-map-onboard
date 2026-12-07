<?php

namespace App\Http\Requests\Api\Admin\BusRoute;

use Illuminate\Foundation\Http\FormRequest;

class BusRouteVersionsRequest extends FormRequest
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
                'in:outbound,inbound,ذهاب,إياب',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'direction.required' => 'يجب تحديد اتجاه المسار.',
            'direction.in' => 'الاتجاه يجب أن يكون ذهاب أو إياب.',
        ];
    }
}
