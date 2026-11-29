import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { serializeAddressInitialData } from '../src/components/account/addressUtils.ts';

describe('Checkout Delivery Details Persistence Across Re-renders', () => {
    it('serializeAddressInitialData produces identical snapshots for distinct references with equal values', () => {
        const base = {
            label: 'Home',
            full_name: 'Nafis Hasan',
            phone: '01727785002',
            email: '',
            address_line_1: 'House 10, Road 5',
            address_line_2: '',
            city: 'Dhaka',
            state: 'Dhaka',
            postal_code: '',
            country: 'Bangladesh',
            landmark: '',
            is_default: false,
        };

        const clonedWithUndefineds = {
            ...base,
            email: undefined,
            address_line_2: null,
            postal_code: undefined,
            landmark: null,
        };

        assert.equal(
            serializeAddressInitialData(base),
            serializeAddressInitialData(clonedWithUndefineds),
            'Identical field values across new object references must produce the same snapshot'
        );

        const changedCity = { ...base, city: 'Chattogram' };
        assert.notEqual(
            serializeAddressInitialData(base),
            serializeAddressInitialData(changedCity),
            'Changing any field value must produce a distinct snapshot'
        );

        assert.equal(serializeAddressInitialData(undefined), '');
    });

    it('AddressForm compares value snapshots instead of object references and emits onChange for all checkout fields', () => {
        const formPath = path.join(process.cwd(), 'src/components/account/AddressForm.tsx');
        const formContent = fs.readFileSync(formPath, 'utf8');

        assert.ok(
            formContent.includes('serializeAddressInitialData(initialData)'),
            'AddressForm must compute a value snapshot of initialData'
        );
        assert.ok(
            formContent.includes('if (initialSnapshot !== prevInitialSnapshot)'),
            'AddressForm must re-seed only when the value snapshot changes'
        );
        assert.ok(
            !formContent.includes('if (initialData !== prevInitialData)'),
            'AddressForm must not compare initialData by object reference'
        );

        for (const field of ['full_name', 'phone', 'email', 'state', 'city', 'address_line_1']) {
            assert.ok(
                formContent.includes(`onChange?.({ ${field}:`),
                `AddressForm must emit onChange for ${field}`
            );
        }
    });

    it('CheckoutPage passes stable seedAddrData and onChange to AddressForm so toggling I agree preserves typed details', () => {
        const checkoutPath = path.join(process.cwd(), 'src/app/checkout/page.tsx');
        const checkoutContent = fs.readFileSync(checkoutPath, 'utf8');

        assert.ok(
            checkoutContent.includes('initialData={seedAddrData}'),
            'CheckoutPage must pass seedAddrData to AddressForm instead of an inline object literal'
        );
        assert.ok(
            checkoutContent.includes('onChange={handleAddressFieldChange}'),
            'CheckoutPage must sync field edits from AddressForm via handleAddressFieldChange'
        );
        assert.ok(
            checkoutContent.includes('isValidBdPhone(addr.phone)') && checkoutContent.includes('normalizeBdPhone(addr.phone)'),
            'CheckoutPage handlePay must validate and normalize typed phone directly'
        );
    });
});
