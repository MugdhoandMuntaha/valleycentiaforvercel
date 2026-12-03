import { redirect } from 'next/navigation';

export default function AdminRedirectPage() {
    const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || (
        process.env.NODE_ENV === 'development'
            ? 'http://localhost:3001/admin'
            : 'https://admin-valleycentia.vercel.app/admin'
    );
    redirect(adminUrl);
}
