'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User, Package, Heart, MapPin, CreditCard, Award, ChevronRight } from 'lucide-react';
import { useWishlist } from '@/lib/WishlistContext';
import { useAuth } from '@/lib/AuthContext';
import { getUserOrderCount } from '@/lib/db/queries';

export default function AccountRootPage() {
    const router = useRouter();
    const { user } = useAuth();
    const { wishlistCount } = useWishlist();
    const [orderCount, setOrderCount] = useState<number>(0);
    const [isMobile, setIsMobile] = useState<boolean | null>(null);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const check = () => {
            const mobile = window.innerWidth < 768;
            setIsMobile(mobile);
            // On desktop (>= 768px), redirect immediately to /account/profile using replace
            if (!mobile) {
                router.replace('/account/profile');
            }
        };
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, [router]);

    useEffect(() => {
        if (user?.id) {
            getUserOrderCount(user.id).then(setOrderCount).catch(() => setOrderCount(0));
        }
    }, [user?.id]);

    // If still detecting or desktop (redirecting), return empty placeholder
    if (isMobile === false || isMobile === null) {
        return null;
    }

    const sections = [
        {
            href: '/account/profile',
            title: 'Profile & Security',
            desc: 'Personal details, email, and password settings',
            icon: User,
        },
        {
            href: '/account/orders',
            title: 'Orders & Tracking',
            desc: 'View recent orders, shipment status, and item details',
            icon: Package,
            badge: orderCount > 0 ? `${orderCount} order${orderCount > 1 ? 's' : ''}` : undefined,
        },
        {
            href: '/account/rewards',
            title: 'Rewards & Tiers',
            desc: 'Track your loyalty points, tier status, and privileges',
            icon: Award,
        },
        {
            href: '/account/wishlist',
            title: 'My Wishlist',
            desc: 'Items you have saved for later',
            icon: Heart,
            badge: wishlistCount > 0 ? `${wishlistCount} item${wishlistCount > 1 ? 's' : ''}` : undefined,
        },
        {
            href: '/account/addresses',
            title: 'Saved Addresses',
            desc: 'Manage your home and work delivery addresses',
            icon: MapPin,
        },
        {
            href: '/account/payments',
            title: 'Digital Payments',
            desc: 'Gateway transaction records and payment history',
            icon: CreditCard,
        },
    ];

    return (
        <section aria-labelledby="account-menu-title" style={{ padding: '4px 0' }}>
            <h1 id="account-menu-title" style={{ fontSize: 18, fontWeight: 700, color: '#1a1a1a', marginBottom: 16 }}>
                Account Sections
            </h1>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {sections.map((item) => {
                    const Icon = item.icon;
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: '#ffffff',
                                border: '1px solid #f0f0f0',
                                borderRadius: 14,
                                padding: '16px 18px',
                                textDecoration: 'none',
                                boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                                transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0, flex: 1 }}>
                                <div style={{
                                    width: 42,
                                    height: 42,
                                    borderRadius: 10,
                                    background: 'rgba(245,197,24,0.12)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}>
                                    <Icon size={20} color="#1a1a1a" />
                                </div>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                                        <span style={{ fontSize: 15, fontWeight: 700, color: '#1a1a1a' }}>
                                            {item.title}
                                        </span>
                                        {item.badge && (
                                            <span style={{
                                                fontSize: 10,
                                                fontWeight: 700,
                                                background: '#f5c518',
                                                color: '#1a1a1a',
                                                padding: '2px 8px',
                                                borderRadius: 12,
                                            }}>
                                                {item.badge}
                                            </span>
                                        )}
                                    </div>
                                    <p style={{ fontSize: 12, color: '#888', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {item.desc}
                                    </p>
                                </div>
                            </div>
                            <ChevronRight size={18} color="#999" style={{ marginLeft: 12, flexShrink: 0 }} />
                        </Link>
                    );
                })}
            </div>
        </section>
    );
}

