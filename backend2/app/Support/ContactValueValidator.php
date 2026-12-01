<?php

namespace App\Support;

final class ContactValueValidator
{
    public static function errorMessage(string $type, string $value): ?string
    {
        $value = trim($value);

        switch ($type) {
            case 'short_number':
    return preg_match('/^\p{Nd}{1,5}$/u', $value)
        ? null
        : 'الرقم المختصر يجب أن يتكون من 1 إلى 5 أرقام.';
            case 'phone':
                return preg_match('/^[0-9]{7}$/D', $value)
                    ? null
                    : 'رقم الهاتف يجب أن يتكون من 7 أرقام فقط.';

            case 'mobile':
            case 'whatsapp':
                return preg_match('/^09[0-9]{8}$/D', $value)
                    ? null
                    : 'الرقم يجب أن يتكون من 10 أرقام ويبدأ بـ 09.';

            case 'email':
                return preg_match(
                    '/^[A-Za-z0-9._%+-]+@gmail\.com$/D',
                    $value
                )
                    ? null
                    : 'البريد الإلكتروني يجب أن يكون بالشكل example@gmail.com';

            case 'website':
                return self::validateHttpUrl($value)
                    ? null
                    : 'الرابط يجب أن يبدأ بـ http:// أو https:// ويكون صالحاً.';

            case 'facebook':
                return self::validateSocialUrl($value, 'facebook.com');

            case 'instagram':
                return self::validateSocialUrl($value, 'instagram.com');

            case 'telegram':
                return self::validateSocialUrl($value, 't.me');

            default:
                return 'نوع وسيلة التواصل غير معروف.';
        }
    }

    private static function validateHttpUrl(string $value): bool
    {
        if (
            ! str_starts_with($value, 'http://') &&
            ! str_starts_with($value, 'https://')
        ) {
            return false;
        }

        return filter_var($value, FILTER_VALIDATE_URL) !== false;
    }

    private static function validateSocialUrl(
        string $value,
        string $domain
    ): ?string {
        if (! self::validateHttpUrl($value)) {
            return 'الرابط يجب أن يبدأ بـ http:// أو https:// ويكون صالحاً.';
        }

        $host = strtolower(parse_url($value, PHP_URL_HOST) ?? '');

        if (
            $host !== $domain &&
            ! str_ends_with($host, '.'.$domain)
        ) {
            return "الرابط يجب أن يكون من {$domain}";
        }

        return null;
    }
}
