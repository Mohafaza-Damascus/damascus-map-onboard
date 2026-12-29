<?php

use App\Support\ContactValueValidator;
use App\Support\PlaceContact;

it('returns every phone while keeping the legacy phone field and fax separate', function () {
    $contacts = PlaceContact::build([
        (object) ['type' => 'phone', 'value' => '0111234567'],
        (object) ['type' => 'phone', 'value' => '0117654321'],
        (object) ['type' => 'fax', 'value' => '3326796'],
    ], []);

    expect($contacts['phone'])->toBe('0111234567')
        ->and($contacts['phones'])->toBe(['0111234567', '0117654321'])
        ->and($contacts['fax'])->toBe('3326796')
        ->and((array) $contacts['social_media'])->toBe([]);
});

it('accepts a seven-digit fax number', function () {
    expect(ContactValueValidator::errorMessage('fax', '3326796'))->toBeNull()
        ->and(ContactValueValidator::errorMessage('fax', 'fax-number'))
        ->not->toBeNull();
});
