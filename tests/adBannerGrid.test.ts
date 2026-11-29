import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('2x2 Promotional Banner Grid — 15% Desktop Height Reduction', () => {
    const cssPath = path.join(process.cwd(), 'src/components/AdBannerGrid.module.css');
    const tsxPath = path.join(process.cwd(), 'src/components/AdBannerGrid.tsx');

    const cssContent = fs.readFileSync(cssPath, 'utf8');
    const tsxContent = fs.readFileSync(tsxPath, 'utf8');

    it('defines --promo-banner-ratio token on .card and binds aspect-ratio to it', () => {
        assert.ok(cssContent.includes('--promo-banner-ratio: 16 / 4.5;'));
        assert.ok(cssContent.includes('aspect-ratio: var(--promo-banner-ratio);'));
    });

    it('scales desktop ratio by 15% (16 / 3.825 = 4.183:1) at @media (min-width: 1024px)', () => {
        assert.ok(cssContent.includes('@media (min-width: 1024px)'));
        assert.ok(cssContent.includes('--promo-banner-ratio: 16 / 3.825;'));

        // Verify mathematical 15% height reduction:
        const oldHeightRatio = 4.5 / 16;
        const newHeightRatio = 3.825 / 16;
        const reduction = 1 - (newHeightRatio / oldHeightRatio);
        assert.ok(Math.abs(reduction - 0.15) < 0.0001, `Expected 15% reduction, got ${reduction * 100}%`);
    });

    it('preserves mobile and tablet aspect ratios exactly (<= 1023px)', () => {
        assert.ok(cssContent.includes('@media (max-width: 768px)'));
        assert.ok(cssContent.includes('--promo-banner-ratio: 16 / 3.7;'));

        assert.ok(cssContent.includes('@media (max-width: 480px)'));
        assert.ok(cssContent.includes('--promo-banner-ratio: 16 / 3.6;'));

        assert.ok(cssContent.includes('@media (min-width: 769px) and (max-width: 1023px)'));
        assert.ok(cssContent.includes('--promo-banner-ratio: 16 / 4.5;'));
    });

    it('maintains image object-fit: cover, object-position: center, and hover lift effect', () => {
        assert.ok(cssContent.includes('object-fit: cover;'));
        assert.ok(cssContent.includes('object-position: center;'));
        assert.ok(cssContent.includes('transform: translateY(-4px) scale(1.005);'));
        assert.ok(cssContent.includes('box-shadow: 0 12px 32px rgba(0, 0, 0, 0.12)'));
    });

    it('AdBannerGrid component supplies responsive sizes attribute for desktop and mobile', () => {
        assert.ok(tsxContent.includes('sizes="(max-width: 768px) 100vw, (max-width: 1540px) 50vw, 740px"'));
        assert.ok(tsxContent.includes('priority={ad.id <= 2}'));
    });
});

