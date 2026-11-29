import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    resolveHeaderAvatarInitial,
    resolveHeaderProfileAriaLabel,
    isProfileRouteActive,
    isAdminRouteActive,
    isHeaderUserAdmin,
    buildHeaderSignInHref,
} from '../src/components/header/profileMenuUtils.ts';

describe('Header Profile Avatar Direct Link & Account Dropdown Removal', () => {
    it('resolves the uppercase initial for the signed-in avatar across name and email fallbacks', () => {
        assert.equal(
            resolveHeaderAvatarInitial({ fullName: 'Nafis Hasan', email: 'nafishasan794@gmail.com' }, null),
            'N'
        );
        assert.equal(
            resolveHeaderAvatarInitial({ email: 'customer@valleycentia.com' }, { display_name: ' Valley ' }),
            'V'
        );
        assert.equal(
            resolveHeaderAvatarInitial({ email: 'alice@example.com' }, null),
            'A'
        );
        assert.equal(
            resolveHeaderAvatarInitial(null, null),
            'U'
        );
    });

    it('builds accessible aria-label="My profile" without ever exposing an email address', () => {
        assert.equal(
            resolveHeaderProfileAriaLabel(
                { fullName: 'Nafis Hasan', displayName: 'Nafis', email: 'nafishasan794@gmail.com' },
                null
            ),
            'My profile'
        );

        assert.equal(
            resolveHeaderProfileAriaLabel(
                { displayName: 'nafishasan794@gmail.com', fullName: null, email: 'nafishasan794@gmail.com' },
                null
            ),
            'My profile'
        );
        assert.equal(
            resolveHeaderProfileAriaLabel({ email: 'nafishasan794@gmail.com' }, null),
            'My profile'
        );
    });

    it('computes aria-current="page" state for /profile, /account, and /admin routes accurately', () => {
        assert.equal(isProfileRouteActive('/profile'), true);
        assert.equal(isProfileRouteActive('/profile/settings'), true);
        assert.equal(isProfileRouteActive('/account'), true);
        assert.equal(isProfileRouteActive('/account/profile'), true);
        assert.equal(isProfileRouteActive('/account/orders'), true);
        assert.equal(isProfileRouteActive('/shop'), false);
        assert.equal(isProfileRouteActive('/'), false);

        assert.equal(isAdminRouteActive('/admin'), true);
        assert.equal(isAdminRouteActive('/admin/orders'), true);
        assert.equal(isAdminRouteActive('/profile'), false);
    });

    it('identifies admin accounts for the separate header Admin icon link', () => {
        assert.equal(isHeaderUserAdmin('admin', { role: 'customer' }, null), true);
        assert.equal(isHeaderUserAdmin('customer', { role: 'admin' }, null), true);
        assert.equal(isHeaderUserAdmin('customer', { role: 'customer' }, { role: 'admin' }), true);
        assert.equal(isHeaderUserAdmin('customer', { role: 'customer' }, { role: 'customer' }), false);
    });

    it('preserves validated same-origin callbackUrl on the logged-out sign-in icon and blocks open redirects', () => {
        assert.equal(buildHeaderSignInHref('/shop', '?type=shampoo'), '/auth?callbackUrl=%2Fshop%3Ftype%3Dshampoo');
        assert.equal(buildHeaderSignInHref('/product/rice-water', ''), '/auth?callbackUrl=%2Fproduct%2Frice-water');
        assert.equal(buildHeaderSignInHref('//evil.com/phishing', ''), '/auth?callbackUrl=%2F');
        assert.equal(
            buildHeaderSignInHref('/auth/sign-in', '?callbackUrl=https%3A%2F%2Fevil.com'),
            '/auth'
        );
    });

    it('verifies ProfileMenu.tsx renders direct Links with loading skeleton and contains zero dropdown popup markup', () => {
        const profileMenuTsx = fs.readFileSync(
            path.join(process.cwd(), 'src/components/header/ProfileMenu.tsx'),
            'utf8'
        );

        // Must render direct Link to /account (or /profile), separate Link to /admin for admins, and loading placeholder
        assert.ok(profileMenuTsx.includes('href="/account"') || profileMenuTsx.includes('href="/profile"'));
        assert.ok(profileMenuTsx.includes('href="/admin"'));
        assert.ok(profileMenuTsx.includes('href={signInHref}'));
        assert.ok(profileMenuTsx.includes('data-testid="header-profile-loading"'));
        assert.ok(profileMenuTsx.includes("aria-current={profileActive ? 'page' : undefined}"));

        // Must NOT contain any dropdown popup markup, email display, outside-click state, or popup aria attributes
        assert.equal(profileMenuTsx.includes('Signed in as'), false);
        assert.equal(profileMenuTsx.includes('user.email'), false);
        assert.equal(profileMenuTsx.includes('useClickOutside'), false);
        assert.equal(profileMenuTsx.includes('AnimatePresence'), false);
        assert.equal(profileMenuTsx.includes('aria-haspopup'), false);
        assert.equal(profileMenuTsx.includes('aria-expanded'), false);
        assert.equal(profileMenuTsx.includes('aria-controls'), false);
    });

    it('verifies Sign Out remains reachable and styled as a destructive action on customer account area and in MobileMenu.tsx', () => {
        const accountLayoutTsx = fs.existsSync(path.join(process.cwd(), 'src/app/account/AccountLayoutClient.tsx'))
            ? fs.readFileSync(path.join(process.cwd(), 'src/app/account/AccountLayoutClient.tsx'), 'utf8')
            : fs.readFileSync(path.join(process.cwd(), 'src/app/profile/page.tsx'), 'utf8');
        const mobileMenuTsx = fs.readFileSync(
            path.join(process.cwd(), 'src/components/header/MobileMenu.tsx'),
            'utf8'
        );

        // Account area has a single Sign Out button using handleSignOut and destructive #ef4444 styling
        const signOutMatches = accountLayoutTsx.match(/onClick=\{handleSignOut\}/g) || [];
        assert.equal(signOutMatches.length, 1, 'Expected exactly one Sign Out button on account area');
        assert.ok(accountLayoutTsx.includes('Sign Out') && accountLayoutTsx.includes('LogOut'));

        // MobileMenu has destructive #ef4444 Sign Out button in logged-in footer
        assert.ok(mobileMenuTsx.includes('aria-label="Sign out"'));
        assert.ok(mobileMenuTsx.includes("color: '#ef4444'"));
        assert.ok(mobileMenuTsx.includes('Sign Out'));
    });

    it('verifies mobile tap target (>= 44px), touch-action: manipulation, and hover-capable media query in globals.css', () => {
        const globalsCss = fs.readFileSync(
            path.join(process.cwd(), 'src/app/globals.css'),
            'utf8'
        );
        assert.ok(globalsCss.includes('touch-action: manipulation;'));
        assert.ok(globalsCss.includes('@media (hover: hover) and (pointer: fine)'));
        assert.ok(globalsCss.includes('min-width: 44px !important;'));
        assert.ok(globalsCss.includes('min-height: 44px !important;'));
        assert.ok(globalsCss.includes('.header-admin-trigger'));
    });
});

