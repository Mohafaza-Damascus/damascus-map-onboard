<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * معامل فلترة غير صالح بالأماكن. بيرجّع 400 و {"<المعامل>": "<الرسالة>"}
 * بنفس شكل ValidationError بـ Django REST Framework (الاسم والرسالة نص مو مصفوفة).
 */
class InvalidPlaceFilterException extends Exception
{
    public function __construct(public readonly string $field, string $message)
    {
        parent::__construct($message);
    }

    public function render(): JsonResponse
    {
        return response()->json([$this->field => $this->getMessage()], 400);
    }
}