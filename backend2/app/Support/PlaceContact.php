<?php

namespace App\Support;

use stdClass;

/**
 * يحوّل صفوف communication_info لصيغة الـ API العامة (نسخة من contacts.serialize_contact بـ Django).
 */
final class PlaceContact
{
    private const KEYS = ['phone', 'phones', 'mobile', 'short_number', 'whatsapp', 'email', 'website', 'fax'];

    /**
     * @param  iterable<object{type: string, value: string}>  $rows  بترتيب ثابت (id)
     * @param  object|array<string, mixed>  $openingHours
     * @return array<string, mixed>
     */
    public static function build(iterable $rows, object|array $openingHours): array
    {
        $contact = array_fill_keys(self::KEYS, '');
        $contact['phones'] = [];
        $social = [];

        foreach ($rows as $row) {
            $key = $row->type;

            // رقم هاتف قصير (حتى 5 خانات) = رقم مختصر
            if ($key === 'phone' && preg_match('/^\p{Nd}+$/u', $row->value) === 1 && mb_strlen($row->value) <= 5) {
                $key = 'short_number';
            }

            if ($key === 'phone') {
                $contact['phones'][] = $row->value;
            }

            if (array_key_exists($key, $contact)) {
                // أول قيمة بتفوز
                if ($contact[$key] === '') {
                    $contact[$key] = $row->value;
                }
            } else {
                $social[$key] ??= $row->value;
            }
        }

        // (object) حتى يرجع {} مو [] لما يكون فاضي (مثل Django)
        $contact['social_media'] = (object) $social;
        $contact['opening_hours'] = $openingHours === [] ? new stdClass : $openingHours;

        return $contact;
    }
}