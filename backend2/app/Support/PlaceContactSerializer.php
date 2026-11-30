<?php

namespace App\Support;

use App\Models\Place;

class PlaceContactSerializer
{
    public static function serialize(Place $place): array
    {
        $contact = [
            'phone' => '',
            'mobile' => '',
            'short_number' => '',
            'whatsapp' => '',
            'email' => '',
            'website' => '',
            'social_media' => [],
            'opening_hours' => $place->opening_hours ?? [],
        ];

        foreach ($place->communicationInfo as $item) {
            $type = $item->type;
            $value = $item->value;

            if ($type === 'phone') {
                $isShortNumber = preg_match('/^\p{N}+$/u', $value)
                    && mb_strlen($value) <= 5;

                $key = $isShortNumber ? 'short_number' : 'phone';

                if ($contact[$key] === '') {
                    $contact[$key] = $value;
                }

                continue;
            }

            if (
                in_array(
                    $type,
                    ['mobile', 'whatsapp', 'email', 'website'],
                    true
                )
            ) {
                if ($contact[$type] === '') {
                    $contact[$type] = $value;
                }

                continue;
            }

            if (! array_key_exists($type, $contact['social_media'])) {
                $contact['social_media'][$type] = $value;
            }
        }

        return $contact;
    }
}