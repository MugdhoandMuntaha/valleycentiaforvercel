import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server.js';

import { POST as revalidatePost } from '../src/app/api/revalidate/route.ts';
import { isHeaderUserAdmin } from '../src/components/header/profileMenuUtils.ts';

const ROOT = process.cwd();
const readFile = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Cross-App Connections: Revalidation & Cache Propagation', () => {
    const SECRET = 'cross-app-test-secret-32-chars-ok';

    beforeEach(() => {
        process.env.REVALIDATE_SECRET = SECRET;
    });

    it('uses immediate { expire: 0 } tag invalidation and auto-maps tags to ISR paths/routes', async () => {
        const routeSrc = readFile('src/app/api/revalidate/route.ts');
        assert.match(routeSrc, /expire:\s*0/);
        assert.match(routeSrc, /'\/api\/promo-banners'/);
        assert.match(routeSrc, /'\/api\/navigation'/);
        assert.match(routeSrc, /`\/product\/\$\{slug\}`/);

        const req = new NextRequest('http://localhost:3000/api/revalidate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-revalidate-secret': SECRET,
            },
            body: JSON.stringify({
                tags: ['promo-banners', 'navigation', 'product:rice-water', 'site-settings'],
            }),
        });

        const res = await revalidatePost(req);
        assert.equal(res.status, 200);
        const json = await res.json();
        assert.equal(json.success, true);
        assert.deepEqual(json.revalidatedTags, [
            'promo-banners',
            'navigation',
            'product:rice-water',
            'site-settings',
        ]);
    });

    it('propagates product/brand/coupon tags cleanly across homepage, product caches, Admin, and OMS', () => {
        const homepageQueries = readFile('src/lib/db/queries/homepage.queries.ts');
        const productQueries = readFile('src/lib/db/queries/product.queries.ts');
        const helpers = readFile('src/lib/db/queries/helpers.ts');
        const jobQueue = readFile('src/lib/queue/jobQueue.ts');
        const orderService = readFile('src/lib/services/order.service.ts');
        const omsInternal = readFile('oms-panel/src/lib/db/omsInternal.ts');
        const omsQueries = readFile('oms-panel/src/lib/db/omsQueries.ts');
        const adminQueries = readFile('admin-panel/src/lib/db/adminQueries.ts');

        assert.match(homepageQueries, /tags:\s*\['sections',\s*'products',\s*'coupons',\s*'brands'\]/);
        assert.match(homepageQueries, /tags:\s*\['visible-changes',\s*'products'\]/);
        assert.match(productQueries, /tags:\s*\['products',\s*'brands',\s*'coupons'\]/);
        assert.match(helpers, /expire:\s*0/);
        assert.match(jobQueue, /revalidateTagFn\('products',\s*\{\s*expire:\s*0\s*\}\)/);
        assert.match(orderService, /jobQueue\.enqueue\('INVENTORY_SYNC'/);
        assert.match(omsInternal, /notifyStorefront\(\['orders',\s*'products',\s*'sections'\]\)/);
        assert.match(omsQueries, /notifyStorefront\(\['orders',\s*'products',\s*'sections'\]\)/);
        assert.match(omsQueries, /StockMovement\.create\(/);
        assert.match(adminQueries, /existingProduct\.slug !== cleanSlug/);
    });
});

describe('Cross-App Connections: Auth Isolation, RBAC & Cross-App Navigation', () => {
    it('isolates NextAuth cookie names between Admin Panel and OMS Panel', () => {
        const adminAuth = readFile('admin-panel/src/lib/auth.ts');
        const omsAuth = readFile('oms-panel/src/lib/auth.ts');

        assert.match(adminAuth, /vc-admin\.session-token/);
        assert.match(adminAuth, /vc-admin\.csrf-token/);
        assert.match(omsAuth, /vc-oms\.session-token/);
        assert.match(omsAuth, /vc-oms\.csrf-token/);
    });

    it('enforces admin-only login and disables public registration on OMS Panel', () => {
        const omsAuth = readFile('oms-panel/src/lib/auth.ts');
        const omsRegister = readFile('oms-panel/src/app/api/auth/register/route.ts');
        const omsAuthPage = readFile('oms-panel/src/app/auth/page.tsx');
        const omsContext = readFile('oms-panel/src/lib/AuthContext.tsx');
        const storefrontServerSession = readFile('src/lib/serverSession.ts');

        assert.match(omsAuth, /isUserAdmin/);
        assert.doesNotMatch(omsAuth, /await User\.create\(/);
        assert.match(omsRegister, /status:\s*403/);
        assert.doesNotMatch(omsAuthPage, /mode === 'signup'/);
        assert.match(omsContext, /'superadmin'/);
        assert.match(omsContext, /'suspended'/);
        assert.match(storefrontServerSession, /status === 'suspended'/);
    });

    it('wires bidirectional navigation links across Storefront, Admin Panel, and OMS Panel', () => {
        const adminLayout = readFile('admin-panel/src/app/admin/layout.tsx');
        const omsLayout = readFile('oms-panel/src/app/admin/layout.tsx');
        const nextConfig = readFile('next.config.ts');
        const omsRedirectPage = readFile('src/app/oms/page.tsx');

        assert.match(adminLayout, /NEXT_PUBLIC_OMS_URL \|\| 'http:\/\/localhost:3002\/admin'/);
        assert.match(omsLayout, /NEXT_PUBLIC_ADMIN_URL \|\| 'http:\/\/localhost:3001\/admin'/);
        assert.match(omsLayout, /OMS Panel/);
        assert.match(omsLayout, /overflowY:\s*'auto'/);
        assert.match(nextConfig, /source:\s*'\/oms'/);
        assert.match(omsRedirectPage, /NEXT_PUBLIC_OMS_URL \|\| 'http:\/\/localhost:3002\/admin'/);

        assert.equal(isHeaderUserAdmin('superadmin', null, null), true);
        assert.equal(isHeaderUserAdmin('customer', { role: 'superadmin' }, null), true);
        assert.equal(isHeaderUserAdmin('suspended', null, null), false);
    });
});

describe('Cross-App Connections: Tracking, Rewards, Checkout Guard & Shared Config', () => {
    it('provides storefront /track page and properly encodes tracking query params from OMS', () => {
        const trackPage = readFile('src/app/track/page.tsx');
        const notifService = readFile('oms-panel/src/lib/notifications/service.ts');
        const retryCron = readFile('oms-panel/src/app/api/cron/notifications-retry/route.ts');

        assert.match(trackPage, /getOrderByOrderNumber/);
        assert.match(notifService, /encodeURIComponent\(order\.orderNumber\)/);
        assert.match(retryCron, /encodeURIComponent\(order\.orderNumber\)/);
    });

    it('aligns OMS pointsPer100BDT fallback to 1 point per 100 BDT', () => {
        const omsInternal = readFile('oms-panel/src/lib/db/omsInternal.ts');
        assert.match(omsInternal, /return 1;\s*\n\}/);
        assert.doesNotMatch(omsInternal, /return 5;/);
    });

    it('enforces Admin suspensions & OMS BlockedEntity rules in Storefront checkout and profile updates', () => {
        const guardCheck = readFile('src/lib/orderGuardCheck.ts');
        const orderService = readFile('src/lib/services/order.service.ts');
        const codRoute = readFile('src/app/api/payment/cod/route.ts');
        const initRoute = readFile('src/app/api/payment/init/route.ts');
        const profileRoute = readFile('src/app/api/auth/profile/route.ts');
        const orderQueries = readFile('src/lib/db/queries/order.queries.ts');

        assert.match(guardCheck, /blockedentities/);
        assert.match(guardCheck, /status:\s*'suspended'/);
        assert.match(orderService, /evaluateCheckoutGuard/);
        assert.match(orderService, /fraudMeta:/);
        assert.match(codRoute, /403/);
        assert.match(initRoute, /403/);
        assert.match(profileRoute, /Account is suspended/);
        assert.match(orderQueries, /resolveUserOrderIdentifiers/);
    });

    it('exposes shared settings keys, reads max_cart_quantity dynamically, and supports free_shipping coupons', () => {
        const settingsQueries = readFile('src/lib/db/queries/settings.queries.ts');
        assert.match(settingsQueries, /'max_cart_quantity'/);
        assert.match(settingsQueries, /'contact_email'/);
        assert.match(settingsQueries, /'careers_email'/);
        assert.match(settingsQueries, /'topbar_announcement'/);
        assert.doesNotMatch(settingsQueries, /'order_guard_config'/);

        const cartRoute = readFile('src/app/api/cart/route.ts');
        const adminQueries = readFile('admin-panel/src/lib/db/adminQueries.ts');
        const couponsPage = readFile('admin-panel/src/app/admin/coupons/page.tsx');
        const fileStorage = readFile('src/lib/fileStorage.ts');

        assert.match(cartRoute, /max_cart_quantity/);
        assert.match(adminQueries, /'free_shipping'/);
        assert.match(adminQueries, /key:\s*'max_cart_quantity'/);
        assert.match(couponsPage, /value="free_shipping"/);
        assert.match(fileStorage, /path\.resolve\((?:\/\*\s*turbopackIgnore:\s*true\s*\*\/\s*)?dir,\s*filename\)/);
    });
});
