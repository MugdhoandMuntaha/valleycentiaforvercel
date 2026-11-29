'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';

function ProfileRedirectContent() {
    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        const tab = searchParams.get('tab');
        let destination = '/account/profile';

        if (tab === 'orders') {
            destination = '/account/orders';
        } else if (tab === 'wishlist') {
            destination = '/account/wishlist';
        } else if (tab === 'addresses') {
            destination = '/account/addresses';
        } else if (tab === 'security') {
            destination = '/account/profile';
        }

        router.replace(destination);
    }, [router, searchParams]);

    return (
        <div style={{
            minHeight: '70vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#f8f8f5',
        }}>
            <Loader2 size={28} color="#f5c518" style={{ animation: 'spin 1s linear infinite' }} />
        </div>
    );
}

export default function ProfileRedirectPage() {
    return (
        <Suspense fallback={
            <div style={{
                minHeight: '70vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#f8f8f5',
            }}>
                <Loader2 size={28} color="#f5c518" style={{ animation: 'spin 1s linear infinite' }} />
            </div>
        }>
            <ProfileRedirectContent />
        </Suspense>
    );
}
