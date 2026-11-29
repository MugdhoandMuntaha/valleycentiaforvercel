import { NextRequest, NextResponse } from 'next/server';
import { auth, clerkClient } from '@clerk/nextjs/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import User from '@/lib/models/User';
import { validateCsrfOrigin } from '@/lib/csrf';

export async function PATCH(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        await connectToDatabase();
        const userOr: Record<string, unknown>[] = [{ clerkId: userId }];
        if (mongoose.Types.ObjectId.isValid(userId)) {
            userOr.push({ _id: userId });
        }
        const existingAccount = await User.findOne({ $or: userOr }).select('status').lean();
        if (existingAccount?.status === 'suspended') {
            return NextResponse.json({ error: 'Account is suspended' }, { status: 403 });
        }

        let updates: Record<string, unknown>;
        try {
            const parsed = await req.json();
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 });
            }
            updates = parsed as Record<string, unknown>;
        } catch {
            return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
        }

        if (updates.avatar_url !== undefined && updates.avatar_url !== null && updates.avatar_url !== '') {
            if (typeof updates.avatar_url !== 'string') {
                return NextResponse.json({ error: 'Invalid avatar URL' }, { status: 400 });
            }
            const trimmedAvatar = updates.avatar_url.trim();
            const isValidAvatar =
                trimmedAvatar.startsWith('/uploads/') ||
                /^https?:\/\//i.test(trimmedAvatar);
            if (!isValidAvatar) {
                return NextResponse.json({ error: 'Avatar URL must use http(s) or /uploads/' }, { status: 400 });
            }
            updates.avatar_url = trimmedAvatar;
        }

        // Handle real Clerk password update when password field is submitted
        if (updates.password !== undefined) {
            if (typeof updates.password !== 'string' || updates.password.length < 8) {
                return NextResponse.json(
                    { error: 'Password must be at least 8 characters' },
                    { status: 400 }
                );
            }

            try {
                const client = await clerkClient();
                await client.users.updateUser(userId, {
                    password: updates.password,
                });
            } catch (clerkErr: unknown) {
                const errObj = clerkErr as {
                    errors?: Array<{ longMessage?: string; message?: string }>;
                    message?: string;
                };
                const msg =
                    errObj?.errors?.[0]?.longMessage ||
                    errObj?.errors?.[0]?.message ||
                    errObj?.message ||
                    'Failed to update password';
                return NextResponse.json({ error: msg }, { status: 400 });
            }
        }

        const hasProfileUpdates =
            updates.full_name !== undefined ||
            updates.display_name !== undefined ||
            updates.phone !== undefined ||
            updates.avatar_url !== undefined ||
            updates.date_of_birth !== undefined ||
            updates.gender !== undefined;

        if (hasProfileUpdates) {
            await connectToDatabase();

            // Find or create user by Clerk userId
            let user = await User.findOne({ clerkId: userId });
            if (!user) {
                user = await User.findById(userId).catch(() => null);
                if (!user) {
                    user = await User.create({
                        clerkId: userId,
                        role: 'customer',
                    });
                }
            }

            const asNullableString = (val: unknown): string | null =>
                typeof val === 'string' ? val.trim() || null : null;

            if (updates.full_name !== undefined) user.fullName = asNullableString(updates.full_name);
            if (updates.display_name !== undefined) user.displayName = asNullableString(updates.display_name);
            if (updates.phone !== undefined) user.phone = asNullableString(updates.phone);
            if (updates.avatar_url !== undefined) user.avatarUrl = asNullableString(updates.avatar_url);
            if (updates.date_of_birth !== undefined) {
                if (updates.date_of_birth === null || updates.date_of_birth === '') {
                    user.dateOfBirth = null;
                } else if (typeof updates.date_of_birth === 'string' || updates.date_of_birth instanceof Date) {
                    const parsedDate = new Date(updates.date_of_birth);
                    user.dateOfBirth = Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
                }
            }
            if (updates.gender !== undefined) user.gender = asNullableString(updates.gender);

            await user.save();
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Profile update error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function GET() {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        await connectToDatabase();
        let user = await User.findOne({ clerkId: userId }).lean();
        if (!user) {
            user = await User.findById(userId).lean().catch(() => null);
        }

        if (!user) {
            return NextResponse.json({
                profile: {
                    full_name: null,
                    display_name: null,
                    phone: null,
                    avatar_url: null,
                    date_of_birth: null,
                    gender: null,
                    role: 'customer',
                },
            });
        }

        return NextResponse.json({
            profile: {
                full_name: user.fullName,
                display_name: user.displayName,
                phone: user.phone,
                avatar_url: user.avatarUrl,
                date_of_birth: user.dateOfBirth,
                gender: user.gender,
                role: user.role,
            },
        });
    } catch (err) {
        console.error('Profile fetch error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
