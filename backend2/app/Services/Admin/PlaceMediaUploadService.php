<?php

namespace App\Services\Admin;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class PlaceMediaUploadService
{
    public function upload(
        UploadedFile $file,
        bool $isCover,
        string $baseUrl
    ): array {
        $extension = strtolower(
            $file->getClientOriginalExtension()
        );

        $filename = bin2hex(random_bytes(16)).'.'.$extension;

        $path = $file->storeAs(
            'place_media',
            $filename,
            'public'
        );

        if ($path === false) {
            throw new RuntimeException(
                'تعذر تخزين الملف المرفوع.'
            );
        }

        /** @var \Illuminate\Filesystem\FilesystemAdapter $disk */
        $disk = Storage::disk('public');
        $fileUrl = $disk->url($path);

        if (
            ! Str::startsWith($fileUrl, ['http://', 'https://'])
        ) {
            $fileUrl = rtrim($baseUrl, '/')
                .'/'
                .ltrim($fileUrl, '/');
        }
        $caption = pathinfo(
    $file->getClientOriginalName(),
    PATHINFO_FILENAME
);

        return [
            'file_url' => $fileUrl,
            'media_type' => $extension === 'mp4' ? 'video' : 'image',
            'caption' => $caption,
            'is_cover' => $isCover,
        ];
    }
}
