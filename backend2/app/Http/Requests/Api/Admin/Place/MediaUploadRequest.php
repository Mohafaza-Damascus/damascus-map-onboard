<?php

namespace App\Http\Requests\Api\Admin\Place;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class MediaUploadRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $value = $this->input('is_cover', false);

        if (is_string($value)) {
            $normalized = strtolower(trim($value));

            if (in_array($normalized, ['true', '1'], true)) {
                $value = true;
            } elseif (in_array($normalized, ['false', '0'], true)) {
                $value = false;
            }
        }

        $this->merge([
            'is_cover' => $value,
        ]);
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file'],
            'is_cover' => ['sometimes', 'boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $file = $this->file('file');

            if (! $file || ! $file->isValid()) {
                return;
            }

            $extension = strtolower(
                $file->getClientOriginalExtension()
            );

            $allowedExtensions = [
                'jpg',
                'jpeg',
                'png',
                'webp',
                'mp4',
            ];

            if (! in_array($extension, $allowedExtensions, true)) {
                $validator->errors()->add(
                    'file',
                    'الصيغ المقبولة: JPG وJPEG وPNG وWEBP وMP4.'
                );

                return;
            }

            $size = $file->getSize();

            if ($extension === 'mp4') {
                if ($size < 15 * 1024 * 1024 || $size > 35 * 1024 * 1024) {
                    $validator->errors()->add(
                        'file',
                        'حجم الفيديو يجب أن يكون بين 15 و35 ميغابايت.'
                    );
                }

                if ($this->boolean('is_cover')) {
                    $validator->errors()->add(
                        'is_cover',
                        'يمكن اختيار صورة فقط كغلاف.'
                    );
                }
            } elseif ($size > 5 * 1024 * 1024) {
                $validator->errors()->add(
                    'file',
                    'حجم الصورة يجب ألا يتجاوز 5 ميغابايت.'
                );
            }

            $signatures = [
                'jpg' => fn (string $data): bool =>
                    str_starts_with($data, "\xFF\xD8\xFF"),

                'jpeg' => fn (string $data): bool =>
                    str_starts_with($data, "\xFF\xD8\xFF"),

                'png' => fn (string $data): bool =>
                    str_starts_with($data, "\x89PNG\r\n\x1A\n"),

                'webp' => fn (string $data): bool =>
                    substr($data, 0, 4) === 'RIFF'
                    && substr($data, 8, 4) === 'WEBP',

                'mp4' => fn (string $data): bool =>
                    substr($data, 4, 4) === 'ftyp',
            ];

            $handle = fopen($file->getRealPath(), 'rb');

            if ($handle === false) {
                $validator->errors()->add(
                    'file',
                    'تعذر قراءة الملف المرفوع.'
                );

                return;
            }

            $signature = fread($handle, 12);
            fclose($handle);

            if (
                ! is_string($signature) ||
                ! $signatures[$extension]($signature)
            ) {
                $validator->errors()->add(
                    'file',
                    'محتوى الملف لا يطابق امتداده.'
                );
            }
        });
    }
}
