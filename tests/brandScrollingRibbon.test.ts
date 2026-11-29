import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Brand Scrolling Ribbon — 12.5% Proportional Downscale (× 0.875)', () => {
    const globalsCss = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
    const ribbonTsx = fs.readFileSync(path.join(process.cwd(), 'src/components/BrandScrollingRibbon.tsx'), 'utf8');

    it('defines desktop --marquee-* tokens scaled by 0.875 (-12.5%) in :root', () => {
        // 80px * 0.875 = 70px
        assert.ok(globalsCss.includes('--marquee-height: 70px;'));
        // 6px * 0.875 = 5.25px
        assert.ok(globalsCss.includes('--marquee-padding-y: 5.25px;'));
        // 68px * 0.875 = 59.5px
        assert.ok(globalsCss.includes('--marquee-item-height: 59.5px;'));
        // 320px * 0.875 = 280px
        assert.ok(globalsCss.includes('--marquee-item-max-width: 280px;'));
        // 28px * 0.875 = 24.5px
        assert.ok(globalsCss.includes('--marquee-gap: 24.5px;'));
        // 42px * 0.875 = 36.75px
        assert.ok(globalsCss.includes('--marquee-fade-width: 36.75px;'));
        // 13.5px * 0.875 = 11.8125px
        assert.ok(globalsCss.includes('--marquee-fallback-font-size: 11.8125px;'));
        // 6px * 0.875 = 5.25px
        assert.ok(globalsCss.includes('--marquee-radius: 5.25px;'));
    });

    it('defines mobile (<= 768px) --marquee-* tokens scaled by 0.875 (-12.5%)', () => {
        // 8px * 0.875 = 7px
        assert.ok(globalsCss.includes('--marquee-padding-y: 7px;'));
        // 64px * 0.875 = 56px
        assert.ok(globalsCss.includes('--marquee-item-height: 56px;'));
        // 260px * 0.875 = 227.5px
        assert.ok(globalsCss.includes('--marquee-item-max-width: 227.5px;'));
        // 16px * 0.875 = 14px
        assert.ok(globalsCss.includes('--marquee-gap: 14px;'));
        // 18px * 0.875 = 15.75px
        assert.ok(globalsCss.includes('--marquee-fade-width: 15.75px;'));
        // 13px * 0.875 = 11.375px
        assert.ok(globalsCss.includes('--marquee-fallback-font-size: 11.375px;'));
        // 12px * 0.875 = 10.5px
        assert.ok(globalsCss.includes('--marquee-fallback-padding-x: 10.5px;'));
    });

    it('binds container, badges, images, gaps, and edge fades to --marquee-* variables while preserving aspect ratios and theme', () => {
        assert.ok(globalsCss.includes('height: var(--marquee-height);'));
        assert.ok(globalsCss.includes('padding: var(--marquee-padding-y) 0;'));
        assert.ok(globalsCss.includes('height: var(--marquee-item-height);'));
        assert.ok(globalsCss.includes('max-width: var(--marquee-item-max-width);'));
        assert.ok(globalsCss.includes('gap: var(--marquee-gap);'));
        assert.ok(globalsCss.includes('padding-right: var(--marquee-gap);'));
        assert.ok(globalsCss.includes('width: var(--marquee-fade-width);'));
        assert.ok(globalsCss.includes('font-size: var(--marquee-fallback-font-size);'));
        assert.ok(globalsCss.includes('object-fit: contain;'));
        assert.ok(globalsCss.includes('--marquee-bg: #f9f9f6;'));
        assert.ok(globalsCss.includes('--marquee-text: #000000;'));
        assert.ok(globalsCss.includes('--marquee-fade-edge: #f9f9f6;'));
        assert.ok(globalsCss.includes('--marquee-fade-transparent: rgba(249, 249, 246, 0);'));
        assert.ok(globalsCss.includes('padding-top: 64px !important;'));
        assert.ok(globalsCss.includes('padding-top: 52px !important;'));
    });

    it('dynamically measures group width and proportionally preserves loop position on resize or image decode', () => {
        assert.ok(ribbonTsx.includes('ResizeObserver'));
        assert.ok(ribbonTsx.includes('measureGroupWidth'));
        assert.ok(ribbonTsx.includes('onImageLoad={measureGroupWidth}'));
        assert.ok(ribbonTsx.includes('const progressInGroup = ((posRef.current - prevGw) % prevGw + prevGw) % prevGw;'));
    });
});

