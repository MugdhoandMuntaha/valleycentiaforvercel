import connectToDatabase from '@/lib/mongodb';
import User from '@/lib/models/User';
import { normalizePhoneNumber } from '@/lib/phone';

interface ClerkEmailAddress {
    id: string;
    email_address: string;
    verification?: { status?: string };
}

interface ClerkPhoneNumber {
    id: string;
    phone_number: string;
    verification?: { status?: string };
}

export interface ClerkApiUser {
    id: string;
    first_name?: string | null;
    last_name?: string | null;
    username?: string | null;
    image_url?: string | null;
    primary_email_address_id?: string | null;
    primary_phone_number_id?: string | null;
    email_addresses?: ClerkEmailAddress[];
    phone_numbers?: ClerkPhoneNumber[];
    public_metadata?: Record<string, unknown> | null;
    created_at?: number | null;
    last_sign_in_at?: number | null;
}

export interface ClerkUserSyncResult {
    ok: boolean;
    totalClerkUsers: number;
    upserted: number;
    skipped?: boolean;
    error?: string;
}

export function extractClerkUserFields(raw: ClerkApiUser) {
    const primaryEmailObj =
        raw.email_addresses?.find(e => e.id === raw.primary_email_address_id) ||
        raw.email_addresses?.[0];
    const email = primaryEmailObj?.email_address?.trim().toLowerCase() || undefined;
    const isEmailVerified = primaryEmailObj?.verification?.status === 'verified';

    const primaryPhoneObj =
        raw.phone_numbers?.find(p => p.id === raw.primary_phone_number_id) ||
        raw.phone_numbers?.[0];
    const rawPhone = primaryPhoneObj?.phone_number?.trim() || undefined;
    const phone = rawPhone ? normalizePhoneNumber(rawPhone) || rawPhone : undefined;
    const isPhoneVerified = primaryPhoneObj?.verification?.status === 'verified';

    const fullName = [raw.first_name, raw.last_name].filter(Boolean).join(' ').trim() || undefined;
    const displayName =
        raw.first_name?.trim() ||
        raw.username?.trim() ||
        (email ? email.split('@')[0] : undefined);

    const metaRole = typeof raw.public_metadata?.role === 'string'
        ? raw.public_metadata.role.trim().toLowerCase()
        : '';
    const role: 'admin' | 'customer' =
        metaRole === 'admin' || metaRole === 'superadmin' ? 'admin' : 'customer';

    const createdAt = typeof raw.created_at === 'number' && raw.created_at > 0
        ? new Date(raw.created_at)
        : new Date();
    const lastLoginAt = typeof raw.last_sign_in_at === 'number' && raw.last_sign_in_at > 0
        ? new Date(raw.last_sign_in_at)
        : null;

    return {
        clerkId: raw.id,
        email,
        fullName,
        displayName,
        avatarUrl: raw.image_url?.trim() || undefined,
        phone,
        role,
        isEmailVerified,
        isPhoneVerified,
        createdAt,
        lastLoginAt,
    };
}

export async function syncAllClerkUsersFromApi(): Promise<ClerkUserSyncResult> {
    const secretKey = process.env.CLERK_SECRET_KEY?.trim();
    if (!secretKey) {
        return { ok: false, totalClerkUsers: 0, upserted: 0, skipped: true, error: 'CLERK_SECRET_KEY not configured' };
    }

    const clerkUsers: ClerkApiUser[] = [];
    const pageSize = 100;
    for (let offset = 0; offset < 1000; offset += pageSize) {
        const res = await fetch(`https://api.clerk.com/v1/users?limit=${pageSize}&offset=${offset}`, {
            headers: { Authorization: `Bearer ${secretKey}` },
            cache: 'no-store',
        });
        if (!res.ok) {
            const errText = await res.text().catch(() => res.statusText);
            return {
                ok: false,
                totalClerkUsers: clerkUsers.length,
                upserted: 0,
                error: `Clerk API ${res.status}: ${errText}`,
            };
        }
        const batch = (await res.json()) as ClerkApiUser[];
        if (!Array.isArray(batch) || batch.length === 0) break;
        clerkUsers.push(...batch);
        if (batch.length < pageSize) break;
    }

    await connectToDatabase();

    let upserted = 0;
    for (const raw of clerkUsers) {
        if (!raw?.id) continue;
        const fields = extractClerkUserFields(raw);
        const matchQuery: Record<string, unknown> = fields.email
            ? {
                  $or: [
                      { clerkId: fields.clerkId },
                      {
                          email: fields.email,
                          $or: [
                              { clerkId: null },
                              { clerkId: { $exists: false } },
                              { clerkId: fields.clerkId },
                          ],
                      },
                  ],
              }
            : { clerkId: fields.clerkId };

        const existing = await User.findOne(matchQuery)
            .select('fullName displayName avatarUrl phone lastLoginAt role')
            .lean();

        const setFields: Record<string, unknown> = {
            clerkId: fields.clerkId,
            provider: 'clerk',
        };
        if (fields.email) setFields.email = fields.email;
        if (fields.role === 'admin' && existing?.role !== 'admin') setFields.role = 'admin';
        if (fields.fullName && !existing?.fullName) setFields.fullName = fields.fullName;
        if (fields.displayName && !existing?.displayName) setFields.displayName = fields.displayName;
        if (fields.avatarUrl && !existing?.avatarUrl) setFields.avatarUrl = fields.avatarUrl;
        if (fields.phone && !existing?.phone) setFields.phone = fields.phone;
        if (
            fields.lastLoginAt &&
            (!existing?.lastLoginAt || new Date(existing.lastLoginAt).getTime() < fields.lastLoginAt.getTime())
        ) {
            setFields.lastLoginAt = fields.lastLoginAt;
        }

        await User.findOneAndUpdate(
            matchQuery,
            {
                $set: setFields,
                $setOnInsert: {
                    role: fields.role,
                    status: 'active',
                    isEmailVerified: fields.isEmailVerified,
                    isPhoneVerified: fields.isPhoneVerified,
                    statusHistory: [{
                        status: 'active',
                        note: 'Synced from Clerk directory',
                        changedBy: 'system',
                        createdAt: fields.createdAt,
                    }],
                    isAnonymized: false,
                    permissions: [],
                    createdAt: fields.createdAt,
                },
            },
            { upsert: true, new: true }
        );
        upserted += 1;
    }

    return { ok: true, totalClerkUsers: clerkUsers.length, upserted };
}
