'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { User, Shield } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import {
    resolveHeaderAvatarInitial,
    resolveHeaderProfileAriaLabel,
    isProfileRouteActive,
    isAdminRouteActive,
    isHeaderUserAdmin,
    buildHeaderSignInHref,
} from './profileMenuUtils';

const triggerBaseStyle: React.CSSProperties = {
    background: 'none',
    border: 'none',
    color: '#ffffff',
    cursor: 'pointer',
    padding: '8px',
    borderRadius: '6px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background-color 0.15s ease, color 0.15s ease',
    textDecoration: 'none',
    position: 'relative',
    touchAction: 'manipulation',
};

export default function ProfileMenu() {
    const pathname = usePathname() || '/';
    const { user, profile, role, loading } = useAuth();
    const [currentSearch, setCurrentSearch] = useState<string>('');

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const syncSearch = () => {
            setCurrentSearch(window.location.search || '');
        };
        syncSearch();
        window.addEventListener('popstate', syncSearch);
        return () => window.removeEventListener('popstate', syncSearch);
    }, [pathname]);

    if (loading) {
        return (
            <span
                className="header-profile-trigger header-profile-loading"
                aria-hidden="true"
                data-testid="header-profile-loading"
                style={{
                    ...triggerBaseStyle,
                    cursor: 'default',
                    pointerEvents: 'none',
                }}
            >
                <span
                    style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        background: 'rgba(255, 255, 255, 0.14)',
                        display: 'block',
                    }}
                />
            </span>
        );
    }

    if (!user) {
        const signInHref = buildHeaderSignInHref(pathname, currentSearch);
        const onAuthPage = pathname === '/auth' || pathname.startsWith('/auth/');
        return (
            <Link
                href={signInHref}
                className="header-profile-trigger"
                style={triggerBaseStyle}
                aria-label="Sign in"
                aria-current={onAuthPage ? 'page' : undefined}
                onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                        return;
                    }
                    if (onAuthPage) {
                        e.preventDefault();
                    }
                }}
            >
                <User size={20} />
            </Link>
        );
    }

    const initial = resolveHeaderAvatarInitial(user, profile);
    const ariaLabel = resolveHeaderProfileAriaLabel(user, profile);
    const profileActive = isProfileRouteActive(pathname);
    const adminActive = isAdminRouteActive(pathname);
    const isAdmin = isHeaderUserAdmin(role, user, profile);

    return (
        <>
            {isAdmin && (
                <Link
                    href="/admin"
                    className="header-profile-trigger header-admin-trigger"
                    style={triggerBaseStyle}
                    aria-label="Admin panel"
                    aria-current={adminActive ? 'page' : undefined}
                    onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                            return;
                        }
                        if (adminActive) {
                            e.preventDefault();
                        }
                    }}
                >
                    <Shield size={19} />
                </Link>
            )}
            <Link
                href="/account"
                className="header-profile-trigger"
                style={triggerBaseStyle}
                aria-label={ariaLabel}
                aria-current={profileActive ? 'page' : undefined}
                onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                        return;
                    }
                    if (profileActive) {
                        e.preventDefault();
                    }
                }}
            >
                <span
                    style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #f5c518, #e6b800)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#1a1a1a',
                        fontFamily: "'Inter', sans-serif",
                        flexShrink: 0,
                    }}
                >
                    {initial}
                </span>
            </Link>
        </>
    );
}
