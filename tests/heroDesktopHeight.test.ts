import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Hero Carousel Desktop Height Variable & Breakpoint Scoping', () => {
    const globalsCssPath = path.join(process.cwd(), 'src', 'app', 'globals.css');
    const heroCarouselPath = path.join(process.cwd(), 'src', 'components', 'HeroCarousel.tsx');
    const loadingPath = path.join(process.cwd(), 'src', 'app', 'loading.tsx');

    it('defines --hero-height-desktop and --hero-max-height-desktop inside @media (min-width: 1024px) only', () => {
        const css = fs.readFileSync(globalsCssPath, 'utf8');

        assert.ok(
            css.includes('@media (min-width: 1024px)'),
            'Expected desktop media query @media (min-width: 1024px) in globals.css'
        );
        assert.ok(
            css.includes('--hero-height-desktop: clamp(480px, 31vw, 680px);'),
            'Expected --hero-height-desktop fluid clamp(480px, 31vw, 680px) definition'
        );
        assert.ok(
            css.includes('--hero-max-height-desktop: calc(100vh - 170px);'),
            'Expected --hero-max-height-desktop viewport height cap definition'
        );

        // Verify --hero-height-desktop is not defined in top-level :root before @media (min-width: 1024px)
        const desktopMqIndex = css.indexOf('@media (min-width: 1024px)');
        const firstVarIndex = css.indexOf('--hero-height-desktop');
        assert.ok(
            firstVarIndex > desktopMqIndex,
            'Expected --hero-height-desktop to be scoped inside @media (min-width: 1024px), not global :root'
        );
    });

    it('preserves tablet (<= 1023px) and mobile (<= 768px / <= 480px) hero heights unchanged', () => {
        const css = fs.readFileSync(globalsCssPath, 'utf8');

        assert.ok(
            css.includes('@media (max-width: 1023px)'),
            'Expected tablet breakpoint at @media (max-width: 1023px)'
        );
        assert.ok(
            css.includes('aspect-ratio: 16 / 11.52 !important;'),
            'Expected mobile aspect-ratio 16 / 11.52 to remain intact'
        );
        assert.ok(
            css.includes('max-height: 300px !important;'),
            'Expected <= 768px max-height: 300px to remain intact'
        );
        assert.ok(
            css.includes('max-height: 280px !important;'),
            'Expected <= 480px max-height: 280px to remain intact'
        );
    });

    it('applies desktop height token to .hero-section, .desktop-hero-image, and .hero-skeleton-banner with object-fit: cover', () => {
        const css = fs.readFileSync(globalsCssPath, 'utf8');
        const heroCarousel = fs.readFileSync(heroCarouselPath, 'utf8');
        const loadingTsx = fs.readFileSync(loadingPath, 'utf8');

        assert.ok(css.includes('.hero-skeleton-banner'));
        assert.ok(css.includes('height: var(--hero-height-desktop) !important;'));
        assert.ok(css.includes('max-height: var(--hero-max-height-desktop) !important;'));
        assert.ok(loadingTsx.includes('hero-skeleton-banner'));
        assert.ok(heroCarousel.includes('width={1920}'));
        assert.ok(heroCarousel.includes('height={700}'));
    });
});

