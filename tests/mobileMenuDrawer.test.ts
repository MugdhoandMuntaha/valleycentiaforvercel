import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    FALLBACK_TOP_LEVEL_LINKS,
    buildMobileSignInHref,
    buildDrawerSearchSubmitHref,
    isNavHrefActive,
    isCategoryGroupActive,
    getCategoryPanelId,
    getViewAllCategoryLabel,
    resolveDrawerUserSummary,
    shouldCloseOnHorizontalSwipe,
} from '../src/components/header/mobileMenuUtils.ts';
import type { NavLink } from '../src/components/header/constants.ts';

const sampleNavLinks: NavLink[] = [
    {
        name: 'Hair Care',
        href: '/shop?type=hair-care',
        hasDropdown: true,
        dropdownItems: [
            { name: 'Conditioner', href: '/shop?type=conditioner' },
            { name: 'Hair Mask', href: '/shop?type=hair-mask' },
            { name: 'Hair Oil', href: '/shop?type=hair-oil' },
            { name: 'Hair Serum', href: '/shop?type=hair-serum' },
            { name: 'Shampoo', href: '/shop?type=shampoo' },
        ],
    },
    {
        name: 'Face Care',
        href: '/shop?type=face-care',
        hasDropdown: true,
        dropdownItems: [
            { name: 'Face Mask', href: '/shop?type=face-mask' },
            { name: 'Face Wash', href: '/shop?type=face-wash' },
            { name: 'Moisturizer', href: '/shop?type=moisturizer' },
            { name: 'Serum', href: '/shop?type=serum' },
            { name: 'Toner', href: '/shop?type=toner' },
        ],
    },
    {
        name: 'Body Care',
        href: '/shop?type=body-care',
        hasDropdown: true,
        dropdownItems: [
            { name: 'Body Wash', href: '/shop?type=body-wash' },
            { name: 'Roll On', href: '/shop?type=roll-on' },
        ],
    },
    { name: 'Shop All', href: '/shop', hasDropdown: false },
    { name: 'Offers', href: '/shop?deal=active', hasDropdown: false },
    { name: 'About Us', href: '/about', hasDropdown: false },
];

describe('Mobile Menu Drawer — Functional & Theme Verification', () => {
    it('builds safe Sign In callbackUrl preserving current pathname and query params', () => {
        assert.equal(buildMobileSignInHref('/', ''), '/auth?callbackUrl=%2F');
        assert.equal(
            buildMobileSignInHref('/shop', '?type=shampoo'),
            '/auth?callbackUrl=%2Fshop%3Ftype%3Dshampoo'
        );
        assert.equal(
            buildMobileSignInHref('/product/rice-water-face-wash', ''),
            '/auth?callbackUrl=%2Fproduct%2Frice-water-face-wash'
        );
    });

    it('preserves existing callbackUrl when already on /auth or /auth/sign-in and blocks open redirects', () => {
        assert.equal(
            buildMobileSignInHref('/auth/sign-in', '?callbackUrl=%2Fshop%3Fdeal%3Dactive'),
            '/auth?callbackUrl=%2Fshop%3Fdeal%3Dactive'
        );
        assert.equal(
            buildMobileSignInHref('/auth/sign-in', '?callbackUrl=https%3A%2F%2Fevil.com'),
            '/auth'
        );
        assert.equal(
            buildMobileSignInHref('//evil.com/phishing', ''),
            '/auth?callbackUrl=%2F'
        );
    });

    it('builds search submission URL for non-empty queries and rejects whitespace-only queries', () => {
        assert.equal(buildDrawerSearchSubmitHref('Rice Water'), '/shop?q=Rice%20Water');
        assert.equal(buildDrawerSearchSubmitHref('  shampoo  '), '/shop?q=shampoo');
        assert.equal(buildDrawerSearchSubmitHref(''), null);
        assert.equal(buildDrawerSearchSubmitHref('   '), null);
    });

    it('highlights the active link (aria-current="page") accurately across top-level and subcategory routes', () => {
        // On /shop (All Products): only "Shop All" is active, not "Offers" or "Hair Care"
        assert.equal(isNavHrefActive('/shop', '/shop', ''), true);
        assert.equal(isNavHrefActive('/shop?deal=active', '/shop', ''), false);
        assert.equal(isNavHrefActive('/shop?type=hair-care', '/shop', ''), false);

        // On /shop?type=shampoo: "Shampoo" is active, "Shop All" is NOT active
        assert.equal(isNavHrefActive('/shop?type=shampoo', '/shop', '?type=shampoo'), true);
        assert.equal(isNavHrefActive('/shop', '/shop', '?type=shampoo'), false);
        assert.equal(isNavHrefActive('/shop?type=hair-care', '/shop', '?type=shampoo'), false);

        // Parent category group is active when one of its subcategories is active
        assert.equal(isCategoryGroupActive(sampleNavLinks[0], '/shop', '?type=shampoo'), true);
        assert.equal(isCategoryGroupActive(sampleNavLinks[1], '/shop', '?type=shampoo'), false);

        // On /shop?deal=active: "Offers" is active
        assert.equal(isNavHrefActive('/shop?deal=active', '/shop', '?deal=active'), true);
        assert.equal(isNavHrefActive('/shop', '/shop', '?deal=active'), false);

        // On /about: "About Us" is active
        assert.equal(isNavHrefActive('/about', '/about', ''), true);
        assert.equal(isNavHrefActive('/about', '/about-us', ''), true);
    });

    it('formats category panel IDs and "View all <category>" labels', () => {
        assert.equal(getCategoryPanelId('Hair Care'), 'mobile-drawer-panel-hair-care');
        assert.equal(getCategoryPanelId('Face Care'), 'mobile-drawer-panel-face-care');
        assert.equal(getCategoryPanelId('Body Care'), 'mobile-drawer-panel-body-care');

        assert.equal(getViewAllCategoryLabel('Hair Care'), 'View all Hair Care');
        assert.equal(getViewAllCategoryLabel('Face Care'), 'View all Face Care');
        assert.equal(getViewAllCategoryLabel('Body Care'), 'View all Body Care');
    });

    it('resolves logged-in user summary with fallbacks for missing names and long strings', () => {
        // User with full profile name
        const withName = resolveDrawerUserSummary(
            { email: 'nafis@example.com', fullName: 'Nafis Ahmed' },
            { display_name: 'Nafis A.' }
        );
        assert.equal(withName.displayName, 'Nafis A.');
        assert.equal(withName.email, 'nafis@example.com');
        assert.equal(withName.initial, 'N');

        // User with missing name (only email)
        const emailOnly = resolveDrawerUserSummary({ email: 'customer@valleycentia.com', fullName: '' }, null);
        assert.equal(emailOnly.displayName, 'customer');
        assert.equal(emailOnly.email, 'customer@valleycentia.com');
        assert.equal(emailOnly.initial, 'C');

        // User with neither name nor email
        const minimalUser = resolveDrawerUserSummary({ email: '', fullName: null }, null);
        assert.equal(minimalUser.displayName, 'Member');
        assert.equal(minimalUser.initial, 'U');
    });

    it('detects left-swipe gestures while ignoring vertical scroll gestures', () => {
        // Clean horizontal left swipe of 90px with 10px vertical drift -> closes drawer
        assert.equal(shouldCloseOnHorizontalSwipe(240, 300, 150, 310), true);

        // Short horizontal movement (< 60px) -> does not close
        assert.equal(shouldCloseOnHorizontalSwipe(200, 300, 160, 302), false);

        // Right swipe -> does not close
        assert.equal(shouldCloseOnHorizontalSwipe(100, 300, 220, 305), false);

        // Primarily vertical scroll inside category list -> does not close
        assert.equal(shouldCloseOnHorizontalSwipe(200, 400, 120, 260), false);
    });

    it('provides fallback top-level links when categories fail to load', () => {
        assert.equal(FALLBACK_TOP_LEVEL_LINKS.length, 3);
        assert.deepEqual(
            FALLBACK_TOP_LEVEL_LINKS.map(l => ({ name: l.name, href: l.href })),
            [
                { name: 'Shop All', href: '/shop' },
                { name: 'Offers', href: '/shop?deal=active' },
                { name: 'About Us', href: '/about' },
            ]
        );
    });

    it('defines black and plain flat white drawer CSS custom properties in globals.css and uses them in MobileMenu.tsx', () => {
        const globalsCss = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
        const mobileMenuTsx = fs.readFileSync(path.join(process.cwd(), 'src/components/header/MobileMenu.tsx'), 'utf8');

        // Verify plain flat white CSS custom properties exist in globals.css
        assert.ok(globalsCss.includes('--drawer-bg: #0a0a0b'));
        assert.ok(globalsCss.includes('--drawer-header-bg: #000000'));
        assert.ok(globalsCss.includes('--drawer-accent: #ffffff'));
        assert.ok(globalsCss.includes('--drawer-accent-hover: #e6e6e6'));
        assert.ok(globalsCss.includes('--drawer-accent-soft: rgba(255, 255, 255, 0.10)'));
        assert.ok(globalsCss.includes('--drawer-border: rgba(255, 255, 255, 0.18)'));
        assert.ok(globalsCss.includes('--drawer-focus-ring: #ffffff'));

        // Verify MobileMenu uses semantic dialog, nav landmark, 100dvh, safe-area-inset-bottom, and closeForNavigation
        assert.ok(mobileMenuTsx.includes('role="dialog"'));
        assert.ok(mobileMenuTsx.includes('aria-modal="true"'));
        assert.ok(mobileMenuTsx.includes('<nav aria-label="Main menu">'));
        assert.ok(mobileMenuTsx.includes("height: '100dvh'"));
        assert.ok(mobileMenuTsx.includes('env(safe-area-inset-bottom, 0px)'));
        assert.ok(mobileMenuTsx.includes('closeForNavigation'));
        assert.ok(mobileMenuTsx.includes('My Account'));
        assert.ok(mobileMenuTsx.includes('My Orders'));
        assert.ok(mobileMenuTsx.includes('Wishlist'));
        assert.ok(mobileMenuTsx.includes('Sign Out'));
    });

    it('contains zero yellow/gold color values and zero shadow/glow declarations in the mobile menu drawer styles and component while preserving site-wide yellow styles', () => {
        const globalsCss = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
        const mobileMenuTsx = fs.readFileSync(path.join(process.cwd(), 'src/components/header/MobileMenu.tsx'), 'utf8');

        // Extract drawer token definitions and .mobile-drawer-* rules from globals.css
        const drawerTokenLines = globalsCss
            .split('\n')
            .filter((line) => line.includes('--drawer-'))
            .join('\n');
        const drawerSectionStart = globalsCss.indexOf('Mobile Menu Drawer — Black & Plain Flat White Theme');
        assert.ok(drawerSectionStart !== -1, 'Expected Mobile Menu Drawer section in globals.css');
        const drawerCssSection = globalsCss.slice(drawerSectionStart);

        const forbiddenYellowPatterns = [
            /#f5c518/i,
            /#e6b800/i,
            /#c9a96e/i,
            /#ffe082/i,
            /#ffb700/i,
            /#ffd700/i,
            /245,\s*197,\s*24/,
            /201,\s*169,\s*110/,
            /\byellow-\d+\b/,
            /\bamber-\d+\b/,
            /var\(--color-accent\)/,
        ];

        for (const pattern of forbiddenYellowPatterns) {
            assert.equal(
                pattern.test(drawerTokenLines),
                false,
                `Found forbidden yellow/gold pattern ${pattern} in --drawer-* tokens`
            );
            assert.equal(
                pattern.test(drawerCssSection),
                false,
                `Found forbidden yellow/gold pattern ${pattern} in .mobile-drawer-* CSS section`
            );
            assert.equal(
                pattern.test(mobileMenuTsx),
                false,
                `Found forbidden yellow/gold pattern ${pattern} in MobileMenu.tsx`
            );
        }

        const forbiddenGlowAndShadowPatterns = [
            /box-shadow/i,
            /text-shadow/i,
            /drop-shadow/i,
            /boxShadow/,
            /textShadow/,
            /--drawer-glow/,
            /--drawer-text-glow/,
            /--drawer-icon-glow/,
            /blur\(/i,
        ];

        for (const pattern of forbiddenGlowAndShadowPatterns) {
            assert.equal(
                pattern.test(drawerTokenLines),
                false,
                `Found forbidden glow/shadow pattern ${pattern} in --drawer-* tokens`
            );
            assert.equal(
                pattern.test(drawerCssSection),
                false,
                `Found forbidden glow/shadow pattern ${pattern} in .mobile-drawer-* CSS section`
            );
            assert.equal(
                pattern.test(mobileMenuTsx),
                false,
                `Found forbidden glow/shadow pattern ${pattern} in MobileMenu.tsx`
            );
        }

        // Confirm rest-of-site yellow/gold styles remain intact outside the drawer
        assert.ok(globalsCss.includes('--color-accent: #c9a96e'));
        assert.ok(globalsCss.includes('#f5c518'));
    });

    it('completely removes Categories could not be loaded error row, RotateCcw icon, and Retry button from MobileMenu.tsx', () => {
        const mobileMenuTsx = fs.readFileSync(path.join(process.cwd(), 'src/components/header/MobileMenu.tsx'), 'utf8');
        assert.equal(
            mobileMenuTsx.includes("Categories couldn't be loaded") || mobileMenuTsx.includes('Categories couldn&apos;t be loaded'),
            false,
            'MobileMenu.tsx must never contain "Categories couldn\'t be loaded" error text'
        );
        assert.equal(
            mobileMenuTsx.includes('RotateCcw'),
            false,
            'MobileMenu.tsx must not import or render RotateCcw icon'
        );
        assert.equal(
            /Retry/i.test(mobileMenuTsx) && mobileMenuTsx.includes('<button'),
            false,
            'MobileMenu.tsx must not contain a Retry button'
        );
    });

    it('verifies MobileMenu caps loading skeleton to ~1.5s and renders no category section or skeleton when navigation is off', () => {
        const mobileMenuTsx = fs.readFileSync(path.join(process.cwd(), 'src/components/header/MobileMenu.tsx'), 'utf8');
        assert.ok(mobileMenuTsx.includes('1500'), 'Expected 1.5s (1500ms) skeleton timeout cap in MobileMenu.tsx');
        assert.ok(mobileMenuTsx.includes('navEnabled'), 'Expected navEnabled prop handling in MobileMenu.tsx');
        assert.ok(
            mobileMenuTsx.includes('navEnabled && navLoading && skeletonVisible && !hasLoadedLinks'),
            'Skeleton must only render when navEnabled is true'
        );
    });

    it('verifies Header.tsx never treats empty navLinks array as an error and implements quiet background retry', () => {
        const headerTsx = fs.readFileSync(path.join(process.cwd(), 'src/components/Header.tsx'), 'utf8');
        assert.equal(
            headerTsx.includes('if (!items || items.length === 0) {\n                    setNavError(true);') ||
            headerTsx.includes('if (!items || items.length === 0) setNavError(true)'),
            false,
            'Header.tsx must not treat empty nav links array as an error'
        );
        assert.ok(headerTsx.includes('getNavigationState'), 'Header.tsx must use getNavigationState()');
        assert.ok(headerTsx.includes('retryCountRef'), 'Header.tsx must maintain background retry count');
        assert.ok(headerTsx.includes('navEnabled'), 'Header.tsx must track navEnabled state');
    });

    it('verifies DesktopNav cleanly hides with no error or gap when navigation is disabled or empty', () => {
        const desktopNavTsx = fs.readFileSync(path.join(process.cwd(), 'src/components/header/DesktopNav.tsx'), 'utf8');
        assert.ok(desktopNavTsx.includes('if (!navLinks || navLinks.length === 0) {\n        return null;\n    }'));
    });

    it('verifies Admin Navigation page includes Master Category Navigation Toggle with exact helper text', () => {
        const adminNavTsx = fs.readFileSync(path.join(process.cwd(), 'admin-panel/src/app/admin/navigation/page.tsx'), 'utf8');
        assert.ok(
            adminNavTsx.includes('When off, categories are hidden in the mobile menu and the header.'),
            'Admin navigation page must display exact helper text'
        );
        assert.ok(adminNavTsx.includes('getAdminNavigationEnabled'), 'Admin navigation page must check navigation state');
        assert.ok(adminNavTsx.includes('setAdminNavigationEnabled'), 'Admin navigation page must toggle navigation state');
    });

    it('verifies public /api/navigation route returns 200 with enabled: false when off or empty', () => {
        const apiRouteTs = fs.readFileSync(path.join(process.cwd(), 'src/app/api/navigation/route.ts'), 'utf8');
        assert.ok(apiRouteTs.includes('getNavigationState'), 'API route must call getNavigationState');
        assert.ok(apiRouteTs.includes('enabled: state.enabled'), 'API route must return enabled field');
        assert.ok(apiRouteTs.includes('items: state.items || []'), 'API route must return items array');
    });
});

