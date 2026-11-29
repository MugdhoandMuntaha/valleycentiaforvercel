import React from 'react';
import type { Metadata } from 'next';
import AccountLayoutClient from './AccountLayoutClient';

export const metadata: Metadata = {
    title: 'My Account | Valleycentia',
    description: 'Manage your profile, view orders, saved addresses, wishlist, and payment transactions.',
    robots: {
        index: false,
        follow: false,
    },
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
    return <AccountLayoutClient>{children}</AccountLayoutClient>;
}

