import { NextRequest, NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import connectToDatabase from '@/lib/mongodb';
import User from '@/lib/models/User';
import { normalizePhoneNumber } from '@/lib/phone';
import { validateCsrfOrigin } from '@/lib/csrf';

export async function POST(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
        }

        let body: {
            email?: string;
            fullName?: string;
            displayName?: string;
            avatarUrl?: string;
            phone?: string;
        } = {};

        try {
            body = await req.json();
        } catch {
            // body is optional if user data comes from currentUser()
        }

        // Always prioritize verified Clerk identity over untrusted client request body
        let clerkEmail: string | undefined;
        let clerkFullName: string | undefined;
        let clerkDisplayName: string | undefined;
        let clerkAvatarUrl: string | undefined;
        let clerkPhone: string | undefined;
        let isClerkAdmin = false;

        try {
            const clerkUser = await currentUser();
            if (clerkUser) {
                clerkEmail =
                    clerkUser.primaryEmailAddress?.emailAddress ||
                    clerkUser.emailAddresses?.[0]?.emailAddress;
                clerkFullName =
                    clerkUser.fullName ||
                    `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim() ||
                    undefined;
                clerkDisplayName =
                    clerkUser.firstName ||
                    clerkUser.username ||
                    (clerkEmail ? clerkEmail.split('@')[0] : undefined);
                clerkAvatarUrl = clerkUser.imageUrl;
                clerkPhone = clerkUser.primaryPhoneNumber?.phoneNumber;
                const metaRole = clerkUser.publicMetadata?.role;
                isClerkAdmin = metaRole === 'admin' || metaRole === 'superadmin';
            }
        } catch (clerkErr) {
            console.warn('Could not fetch Clerk currentUser:', clerkErr);
        }

        const trustedEmail = clerkEmail ? clerkEmail.trim().toLowerCase() : undefined;
        const email = trustedEmail || (typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : undefined);
        const fullName = clerkFullName || body.fullName;
        const displayName = clerkDisplayName || body.displayName;
        const avatarUrl = clerkAvatarUrl || body.avatarUrl;
        const phone = clerkPhone || body.phone;

        await connectToDatabase();

        const normalizedPhone = phone ? normalizePhoneNumber(phone) || phone : undefined;

        // Match strictly by clerkId first; only link an unowned legacy email record using VERIFIED clerkEmail
        const matchQuery: Record<string, unknown> = trustedEmail
            ? {
                  $or: [
                      { clerkId: userId },
                      {
                          email: trustedEmail,
                          $or: [
                              { clerkId: null },
                              { clerkId: { $exists: false } },
                              { clerkId: userId },
                          ],
                      },
                  ],
              }
            : { clerkId: userId };

        const existingUser = await User.findOne(matchQuery)
            .select('fullName displayName avatarUrl phone')
            .lean();

        const updateData: Record<string, unknown> = {
            clerkId: userId,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
        };

        if (isClerkAdmin) {
            updateData.role = 'admin';
        }
        if (trustedEmail) {
            updateData.email = trustedEmail;
        }
        // Seed missing profile fields without overwriting custom edits saved via PATCH /api/auth/profile
        if (fullName && !existingUser?.fullName) updateData.fullName = fullName;
        if (displayName && !existingUser?.displayName) updateData.displayName = displayName;
        if (avatarUrl && !existingUser?.avatarUrl) updateData.avatarUrl = avatarUrl;
        if (normalizedPhone && !existingUser?.phone) updateData.phone = normalizedPhone;

        const user = await User.findOneAndUpdate(
            matchQuery,
            {
                $set: updateData,
                $setOnInsert: {
                    ...(!trustedEmail && email ? { email } : {}),
                    ...(!isClerkAdmin ? { role: 'customer' } : {}),
                    status: 'active',
                    isEmailVerified: Boolean(clerkEmail),
                    isPhoneVerified: Boolean(clerkPhone),
                    statusHistory: [{
                        status: 'active',
                        note: 'Automatic account sync on login/registration',
                        changedBy: 'system',
                        createdAt: new Date(),
                    }],
                    isAnonymized: false,
                    permissions: [],
                    createdAt: new Date(),
                },
            },
            { upsert: true, new: true }
        );

        return NextResponse.json({
            success: true,
            user: {
                id: String(user._id),
                clerkId: user.clerkId,
                email: user.email,
                fullName: user.fullName,
                phone: user.phone,
                role: user.role,
                status: user.status,
            },
        });
    } catch (err: unknown) {
        console.error('Clerk user sync error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
