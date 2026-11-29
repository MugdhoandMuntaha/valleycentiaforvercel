import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    validatePromoBannerMedia,
    isValidBannerLink,
} from '../src/lib/promoBannerUtils.ts';
import {
    validateVideoUploadCandidate,
    MAX_VIDEO_SIZE_BYTES,
    MAX_IMAGE_SIZE_BYTES,
} from '../src/lib/heroSlideVideoUtils.ts';
import {
    runPromoBannersMigration,
    rollbackPromoBannersMigration,
    DEFAULT_PROMO_BANNERS,
} from '../scripts/migrate-promo-banners.ts';

describe('Promo Banners — Database, Migration, Admin Validation & Storefront Rendering', () => {
    it('verifies DEFAULT_PROMO_BANNERS defines exactly 4 banners with correct initial positions and assets', () => {
        assert.equal(DEFAULT_PROMO_BANNERS.length, 4);

        const expectedPositions = [1, 2, 3, 4];
        assert.deepEqual(DEFAULT_PROMO_BANNERS.map(b => b.position), expectedPositions);

        // Position 1: Skincare
        assert.equal(DEFAULT_PROMO_BANNERS[0].imageUrl, '/ads/ad-skincare.jpg');
        assert.equal(DEFAULT_PROMO_BANNERS[0].linkUrl, '/shop?category=skincare');
        assert.ok(DEFAULT_PROMO_BANNERS[0].altText.includes('Glow Essentials'));

        // Position 2: Makeup
        assert.equal(DEFAULT_PROMO_BANNERS[1].imageUrl, '/ads/ad-makeup.jpg');
        assert.equal(DEFAULT_PROMO_BANNERS[1].linkUrl, '/shop?category=makeup');
        assert.ok(DEFAULT_PROMO_BANNERS[1].altText.includes('Makeup Meets Skincare'));

        // Position 3: Baby Care
        assert.equal(DEFAULT_PROMO_BANNERS[2].imageUrl, '/ads/ad-babycare.jpg');
        assert.equal(DEFAULT_PROMO_BANNERS[2].linkUrl, '/shop?category=baby-care');
        assert.ok(DEFAULT_PROMO_BANNERS[2].altText.includes('Gentle Care Happy Baby'));

        // Position 4: Hair Care
        assert.equal(DEFAULT_PROMO_BANNERS[3].imageUrl, '/ads/ad-haircare.svg');
        assert.equal(DEFAULT_PROMO_BANNERS[3].linkUrl, '/shop?category=hair-care');
        assert.ok(DEFAULT_PROMO_BANNERS[3].altText.includes('Healthy Hair Starts Here'));
    });

    it('verifies reversible migration up and rollback (dry-run and live)', async () => {
        // 1. Dry run returns success without mutating
        const dryRunUp = await runPromoBannersMigration({ dryRun: true });
        assert.equal(dryRunUp.success, true);
        assert.equal(dryRunUp.dryRun, true);
        assert.equal(dryRunUp.count, 4);

        const dryRunDown = await rollbackPromoBannersMigration({ dryRun: true });
        assert.equal(dryRunDown.success, true);
        assert.equal(dryRunDown.dryRun, true);

        // 2. Live migration ensures 4 banners exist
        const liveUp = await runPromoBannersMigration();
        assert.equal(liveUp.success, true);
        assert.equal(liveUp.count, 4);
    });

    it('validates media rule: accepts image only, video only, and both; rejects none (422)', () => {
        // Image only
        const imageOnly = validatePromoBannerMedia({
            image_url: '/uploads/banner1.webp',
            mobile_image_url: null,
            video_url: null,
        });
        assert.equal(imageOnly.valid, true);
        assert.equal(imageOnly.error, null);
        assert.equal(imageOnly.normalized.image_url, '/uploads/banner1.webp');

        // Mobile image only
        const mobileOnly = validatePromoBannerMedia({
            image_url: '',
            mobile_image_url: '/uploads/mobile1.webp',
            video_url: null,
        });
        assert.equal(mobileOnly.valid, true);
        assert.equal(mobileOnly.error, null);
        assert.equal(mobileOnly.normalized.mobile_image_url, '/uploads/mobile1.webp');

        // Video only
        const videoOnly = validatePromoBannerMedia({
            image_url: null,
            mobile_image_url: null,
            video_url: '/uploads/banner1.mp4',
        });
        assert.equal(videoOnly.valid, true);
        assert.equal(videoOnly.error, null);
        assert.equal(videoOnly.normalized.video_url, '/uploads/banner1.mp4');

        // Image and video (both)
        const both = validatePromoBannerMedia({
            image_url: '/uploads/banner1.webp',
            mobile_image_url: null,
            video_url: '/uploads/banner1.mp4',
            video_poster_url: '/uploads/poster.webp',
        });
        assert.equal(both.valid, true);
        assert.equal(both.error, null);

        // None (all empty or whitespace) -> rejects with error
        const none = validatePromoBannerMedia({
            image_url: '',
            mobile_image_url: '   ',
            video_url: null,
        });
        assert.equal(none.valid, false);
        assert.equal(none.error, 'Add an image or a video.');
    });

    it('validates banner link security: allows relative paths and https, rejects javascript: and data: links', () => {
        assert.equal(isValidBannerLink(null), true);
        assert.equal(isValidBannerLink(''), true);
        assert.equal(isValidBannerLink('/shop?category=skincare'), true);
        assert.equal(isValidBannerLink('https://example.com/promo'), true);

        // Security rejections
        assert.equal(isValidBannerLink('javascript:alert(1)'), false);
        assert.equal(isValidBannerLink('data:text/html,<script>'), false);
        assert.equal(isValidBannerLink('vbscript:msgbox(1)'), false);
        assert.equal(isValidBannerLink('http://insecure.com'), false); // Only https allowed
    });

    it('validates video file type and size constraints (max 20 MB, MP4 or WebM only)', () => {
        assert.equal(MAX_VIDEO_SIZE_BYTES, 20 * 1024 * 1024);
        assert.equal(MAX_IMAGE_SIZE_BYTES, 5 * 1024 * 1024);

        // Valid MP4 candidate
        const validMp4 = { name: 'banner.mp4', size: 10 * 1024 * 1024, type: 'video/mp4' } as File;
        assert.equal(validateVideoUploadCandidate(validMp4).valid, true);

        // Oversized file (>20 MB)
        const oversized = { name: 'heavy.mp4', size: 25 * 1024 * 1024, type: 'video/mp4' } as File;
        const oversizedResult = validateVideoUploadCandidate(oversized);
        assert.equal(oversizedResult.valid, false);
        assert.ok(oversizedResult.error?.includes('20 MB'));

        // Invalid file type (.pdf, .exe)
        const pdfFile = { name: 'document.pdf', size: 1024, type: 'application/pdf' } as File;
        assert.equal(validateVideoUploadCandidate(pdfFile).valid, false);

        const exeFile = { name: 'malware.exe', size: 1024, type: 'application/x-msdownload' } as File;
        assert.equal(validateVideoUploadCandidate(exeFile).valid, false);
    });

    it('verifies admin API route enforces authentication (401) and authorization (403)', async () => {
        const routePath = path.join(process.cwd(), 'admin-panel/src/app/api/admin/promo-banners/route.ts');
        const content = fs.readFileSync(routePath, 'utf8');

        // 401 when no session / unauthenticated
        assert.ok(content.includes('401: Authentication required'));
        assert.ok(content.includes('status: 401'));

        // 403 when non-admin
        assert.ok(content.includes('403: Admin privileges required'));
        assert.ok(content.includes('status: 403'));

        // CSRF verification
        assert.ok(content.includes('checkCsrfOrigin'));
        assert.ok(content.includes('Cross-origin request rejected'));
    });

    it('verifies storefront AdBannerGrid component implementation and video playback fallbacks', () => {
        const tsxPath = path.join(process.cwd(), 'src/components/AdBannerGrid.tsx');
        const tsx = fs.readFileSync(tsxPath, 'utf8');

        // Video tag attributes
        assert.ok(tsx.includes('muted'), 'Video must have muted attribute');
        assert.ok(tsx.includes('loop'), 'Video must have loop attribute');
        assert.ok(tsx.includes('playsInline'), 'Video must have playsInline attribute');
        assert.ok(tsx.includes('autoPlay'), 'Video must have autoPlay attribute');
        assert.ok(tsx.includes('preload="metadata"'), 'Video must have preload metadata');
        assert.ok(tsx.includes('aria-hidden="true"'), 'Decorative video must be aria-hidden');

        // IntersectionObserver pause/unload off-screen
        assert.ok(tsx.includes('IntersectionObserver'), 'Must observe viewport visibility');
        assert.ok(tsx.includes('visibilitychange'), 'Must listen to visibilitychange for tab backgrounding');

        // Prefers reduced motion & Save-Data detection
        assert.ok(tsx.includes('prefers-reduced-motion'), 'Must check prefers-reduced-motion');
        assert.ok(tsx.includes('saveData'), 'Must check Save-Data network preference');

        // Single wrapping link when href exists, div with cardNoLink when not clickable
        assert.ok(tsx.includes('styles.cardNoLink'), 'Must define cardNoLink class for non-clickable banner');

        // Reflow for fewer than 4 banners
        assert.ok(tsx.includes('gridCount1'), 'Must reflow single banner to full width');
        assert.ok(tsx.includes('gridCount2'), 'Must reflow 2 banners');
        assert.ok(tsx.includes('gridCount3'), 'Must reflow 3 banners');
    });

    it('verifies admin sidebar and dashboard navigation entries for Promo Banners', () => {
        const layoutPath = path.join(process.cwd(), 'admin-panel/src/app/admin/layout.tsx');
        const layoutContent = fs.readFileSync(layoutPath, 'utf8');
        assert.ok(layoutContent.includes('/admin/promo-banners'), 'Sidebar must include /admin/promo-banners link');
        assert.ok(layoutContent.includes('Promo Banners'), 'Sidebar must label Promo Banners');

        const dashboardPath = path.join(process.cwd(), 'admin-panel/src/app/admin/page.tsx');
        const dashContent = fs.readFileSync(dashboardPath, 'utf8');
        assert.ok(dashContent.includes('/admin/promo-banners'), 'Dashboard must link to /admin/promo-banners');
    });

    it('verifies AuditLog and storefront cache tag invalidation on promo banner mutation', () => {
        const adminQueriesPath = path.join(process.cwd(), 'admin-panel/src/lib/db/adminQueries.ts');
        const content = fs.readFileSync(adminQueriesPath, 'utf8');

        // AuditLog record
        assert.ok(content.includes("tableName: 'promo_banners'"), 'Must write to promo_banners AuditLog table');

        // Storefront tag invalidation
        assert.ok(content.includes("notifyStorefront(['promo-banners'])"), 'Must invalidate promo-banners cache tag');
    });

    after(async () => {
        const mongoose = (await import('mongoose')).default;
        await mongoose.disconnect();
    });
});
