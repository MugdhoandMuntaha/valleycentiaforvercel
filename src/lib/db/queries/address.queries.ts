"use server";

import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import Address from '@/lib/models/Address';
import { getVerifiedUserId } from '@/lib/serverSession';
import { sanitizeNoSql } from '@/lib/sanitize';
import type { UserAddress, AddressFormData } from './types';

function normalizeAddressFields(rawData: AddressFormData) {
    const data = sanitizeNoSql(rawData);
    const fullName = typeof data.full_name === 'string' ? data.full_name.trim() : '';
    const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
    const addressLine1 = typeof data.address_line_1 === 'string' ? data.address_line_1.trim() : '';
    const city = typeof data.city === 'string' ? data.city.trim() : '';

    return {
        label: (typeof data.label === 'string' && data.label.trim()) || 'Home',
        fullName,
        phone,
        email: typeof data.email === 'string' && data.email.trim() ? data.email.trim() : null,
        addressLine1,
        addressLine2: typeof data.address_line_2 === 'string' && data.address_line_2.trim() ? data.address_line_2.trim() : null,
        city,
        state: typeof data.state === 'string' && data.state.trim() ? data.state.trim() : null,
        postalCode: typeof data.postal_code === 'string' && data.postal_code.trim() ? data.postal_code.trim() : null,
        country: (typeof data.country === 'string' && data.country.trim()) || 'Bangladesh',
        landmark: typeof data.landmark === 'string' && data.landmark.trim() ? data.landmark.trim() : null,
        isDefault: Boolean(data.is_default),
    };
}

async function resolveAuthenticatedAddressUser(clientUserId?: string): Promise<string | null> {
    const sessionUserId = await getVerifiedUserId();
    if (!sessionUserId) return null;
    if (clientUserId && clientUserId !== sessionUserId) {
        return null;
    }
    return sessionUserId;
}

export async function getUserAddresses(userId?: string): Promise<UserAddress[]> {
    const sessionUserId = await resolveAuthenticatedAddressUser(userId);
    if (!sessionUserId) return [];

    await connectToDatabase();
    const addresses = await Address.find({ userId: sessionUserId })
        .sort({ isDefault: -1, createdAt: -1 })
        .lean();

    return addresses.map(a => ({
        id: String(a._id),
        user_id: String(a.userId),
        label: a.label,
        full_name: a.fullName,
        phone: a.phone,
        email: a.email || null,
        address_line_1: a.addressLine1,
        address_line_2: a.addressLine2,
        city: a.city,
        state: a.state,
        postal_code: a.postalCode,
        country: a.country,
        landmark: a.landmark,
        is_default: a.isDefault,
        created_at: a.createdAt.toISOString(),
        updated_at: a.updatedAt.toISOString(),
    }));
}

export async function createAddress(userId: string, data: AddressFormData): Promise<{ id: string | null; error: string | null }> {
    const sessionUserId = await resolveAuthenticatedAddressUser(userId);
    if (!sessionUserId) {
        return { id: null, error: 'Unauthorized: user session required' };
    }

    const fields = normalizeAddressFields(data);
    if (!fields.fullName || !fields.phone || !fields.addressLine1 || !fields.city) {
        return { id: null, error: 'Full name, phone, street address, and city are required.' };
    }

    await connectToDatabase();
    try {
        if (fields.isDefault) {
            await Address.updateMany({ userId: sessionUserId }, { isDefault: false });
        }

        const addr = await Address.create({
            userId: sessionUserId,
            ...fields,
        });

        return { id: String(addr._id), error: null };
    } catch (err) {
        console.error('Error creating address:', err);
        return { id: null, error: err instanceof Error ? err.message : 'Failed' };
    }
}

export async function updateAddress(id: string, userId: string, data: AddressFormData): Promise<{ error: string | null }> {
    const sessionUserId = await resolveAuthenticatedAddressUser(userId);
    if (!sessionUserId) {
        return { error: 'Unauthorized: user session required' };
    }
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return { error: 'Invalid address ID' };
    }

    const fields = normalizeAddressFields(data);
    if (!fields.fullName || !fields.phone || !fields.addressLine1 || !fields.city) {
        return { error: 'Full name, phone, street address, and city are required.' };
    }

    await connectToDatabase();
    try {
        if (fields.isDefault) {
            await Address.updateMany({ userId: sessionUserId }, { isDefault: false });
        }

        const updated = await Address.findOneAndUpdate(
            { _id: id, userId: sessionUserId },
            fields,
            { new: true }
        );

        if (!updated) {
            return { error: 'Address not found or unauthorized' };
        }

        return { error: null };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Failed' };
    }
}

export async function deleteAddress(id: string, userId?: string): Promise<{ error: string | null }> {
    const sessionUserId = await resolveAuthenticatedAddressUser(userId);
    if (!sessionUserId) {
        return { error: 'Unauthorized: user session required' };
    }
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return { error: 'Invalid address ID' };
    }

    await connectToDatabase();
    try {
        const deleted = await Address.findOneAndDelete({ _id: id, userId: sessionUserId });
        if (!deleted) {
            return { error: 'Address not found or unauthorized' };
        }
        return { error: null };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Failed' };
    }
}

export async function setDefaultAddress(userId: string, addressId: string): Promise<{ error: string | null }> {
    const sessionUserId = await resolveAuthenticatedAddressUser(userId);
    if (!sessionUserId) {
        return { error: 'Unauthorized: user session required' };
    }
    if (!addressId || !mongoose.Types.ObjectId.isValid(addressId)) {
        return { error: 'Invalid address ID' };
    }

    await connectToDatabase();
    try {
        const target = await Address.findOne({ _id: addressId, userId: sessionUserId }).select('_id').lean();
        if (!target) {
            return { error: 'Address not found or unauthorized' };
        }

        await Address.updateMany({ userId: sessionUserId }, { isDefault: false });
        await Address.findOneAndUpdate({ _id: addressId, userId: sessionUserId }, { isDefault: true });
        return { error: null };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Failed' };
    }
}
