import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import User from '@/lib/models/User';
import { isUserAdmin } from '@/lib/authUtils';

export interface VerifiedSessionUser {
    userId: string;
    email?: string;
    role?: string;
}

/**
 * Server-only helper to resolve the authenticated Clerk session user.
 * NEVER expose inside a "use server" module directly; import from server-side code only.
 */
export async function getVerifiedSessionUser(): Promise<VerifiedSessionUser | null> {
    try {
        const { auth, currentUser } = await import('@clerk/nextjs/server');
        const session = await auth();
        if (!session?.userId) {
            return null;
        }

        let email: string | undefined;
        let role: string | undefined;
        try {
            const clerkUser = await currentUser();
            email =
                clerkUser?.primaryEmailAddress?.emailAddress ||
                clerkUser?.emailAddresses?.[0]?.emailAddress ||
                undefined;
            role = (clerkUser?.publicMetadata?.role as string) || undefined;
        } catch {
            // Optional Clerk user lookup failure still preserves verified userId
        }

        return {
            userId: session.userId,
            email,
            role,
        };
    } catch {
        return null;
    }
}

export async function getVerifiedUserId(): Promise<string | null> {
    const session = await getVerifiedSessionUser();
    return session?.userId || null;
}

/**
 * Verifies that the current request belongs to an authenticated admin or superadmin.
 * Throws descriptive errors for unauthorized (401) or forbidden (403) callers.
 */
export async function requireAdminSession(): Promise<VerifiedSessionUser> {
    const session = await getVerifiedSessionUser();
    if (!session?.userId) {
        throw new Error('401: Authentication required');
    }

    if (isUserAdmin({ userId: session.userId, email: session.email, role: session.role })) {
        return session;
    }

    await connectToDatabase();
    const queryOr: Record<string, unknown>[] = [{ clerkId: session.userId }];
    if (session.email) {
        queryOr.push({ email: session.email });
    }
    if (mongoose.Types.ObjectId.isValid(session.userId)) {
        queryOr.push({ _id: session.userId });
    }

    const dbUser = await User.findOne({ $or: queryOr }).select('role status email').lean();
    if (dbUser?.status === 'suspended' || (dbUser?.role || '').toLowerCase() === 'suspended') {
        throw new Error('403: Forbidden: Account suspended');
    }
    if (
        dbUser &&
        isUserAdmin({
            userId: session.userId,
            email: dbUser.email || session.email,
            role: dbUser.role,
        })
    ) {
        return { ...session, role: dbUser.role };
    }

    throw new Error('403: Forbidden: Admin privileges required');
}
