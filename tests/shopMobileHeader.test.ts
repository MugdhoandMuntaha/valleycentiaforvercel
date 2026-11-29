import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Shop Page Mobile Header Redesign', () => {
    const shopPagePath = path.join(process.cwd(), 'src', 'app', 'shop', 'page.tsx');
    const globalsCssPath = path.join(process.cwd(), 'src', 'app', 'globals.css');
    const skeletonsPath = path.join(process.cwd(), 'src', 'components', 'Skeletons.tsx');

    const shopPageSrc = fs.readFileSync(shopPagePath, 'utf8').replace(/\r\n/g, '\n');
    const globalsCssSrc = fs.readFileSync(globalsCssPath, 'utf8').replace(/\r\n/g, '\n');
    const skeletonsSrc = fs.readFileSync(skeletonsPath, 'utf8').replace(/\r\n/g, '\n');

    describe('1. Semantic Markup & Accessibility in shop/page.tsx', () => {
        it('preserves exactly one h1 tag for SEO and document outline', () => {
            const h1Matches = shopPageSrc.match(/<h1[\s\S]*?<\/h1>/g);
            assert.ok(h1Matches, 'Should contain at least one <h1>');
            assert.equal(h1Matches.length, 1, 'Should contain exactly one <h1> on the entire page');
        });

        it('assigns shop-header-title class to the h1 heading', () => {
            assert.ok(
                shopPageSrc.includes('className="shop-header-title"'),
                'The <h1> element must have the class "shop-header-title"'
            );
        });

        it('assigns shop-header-subtitle class to the subtitle paragraph', () => {
            assert.ok(
                shopPageSrc.includes('className="shop-header-subtitle"'),
                'The subtitle paragraph must have the class "shop-header-subtitle"'
            );
        });

        it('provides accessible Back to Home link with aria-label and href="/"', () => {
            assert.ok(
                shopPageSrc.includes('className="shop-back-home"'),
                'The Back to Home link must have the class "shop-back-home"'
            );
            assert.ok(
                shopPageSrc.includes('aria-label="Back to Home"'),
                'The Back to Home link must have aria-label="Back to Home"'
            );
            assert.ok(
                shopPageSrc.includes('href="/"'),
                'The Back to Home link must point to root "/"'
            );
        });

        it('does not have hardcoded inline mouse hover handlers that force white text on mobile', () => {
            // Previously onMouseEnter set e.currentTarget.style.color = '#fff'
            assert.ok(
                !shopPageSrc.includes("e.currentTarget.style.color = '#fff'"),
                'Inline mouse event handlers overriding colors must be removed in favor of CSS'
            );
        });

        it('assigns shop-filter-pill and aria-current="page" to active filter pills', () => {
            assert.ok(
                shopPageSrc.includes('className="shop-filter-pill"'),
                'Filter links must have the class "shop-filter-pill"'
            );
            assert.ok(
                shopPageSrc.includes("aria-current={!hasActiveFilter ? 'page' : undefined}"),
                'All Products pill must expose aria-current="page" when active'
            );
            assert.ok(
                shopPageSrc.includes("aria-current={pill.active ? 'page' : undefined}"),
                'Category pills must expose aria-current="page" when active'
            );
            assert.ok(
                shopPageSrc.includes("aria-current={f.active ? 'page' : undefined}"),
                'Quick filter pills must expose aria-current="page" when active'
            );
        });

        it('renders active filter badge with shop-active-filter-badge and aria-hidden on icon', () => {
            assert.ok(
                shopPageSrc.includes('className="shop-active-filter-badge"'),
                'Active filter badge must have class "shop-active-filter-badge"'
            );
            assert.ok(
                shopPageSrc.includes('<Filter size={14} aria-hidden="true" />'),
                'Funnel icon must have aria-hidden="true"'
            );
        });
    });

    describe('2. Responsive CSS Styling in globals.css', () => {
        it('defines desktop styles for .shop-back-home and .shop-active-filter-badge', () => {
            assert.ok(
                globalsCssSrc.includes('.shop-back-home {'),
                'globals.css must define .shop-back-home class'
            );
            assert.ok(
                globalsCssSrc.includes('.shop-back-home:hover'),
                'globals.css must define hover state for .shop-back-home'
            );
            assert.ok(
                globalsCssSrc.includes('.shop-active-filter-badge {'),
                'globals.css must define base .shop-active-filter-badge class'
            );
            assert.ok(
                globalsCssSrc.includes('.shop-filters-row {'),
                'globals.css must define base .shop-filters-row class'
            );
        });

        it('strips dark background and adjusts top padding on mobile (<= 768px)', () => {
            const mobileBlock = globalsCssSrc.slice(globalsCssSrc.indexOf('@media (max-width: 768px)'));
            assert.ok(mobileBlock.includes('.shop-header {'), 'Must have mobile .shop-header rule');
            assert.ok(
                mobileBlock.includes('background: none !important;'),
                '.shop-header on mobile must have background: none !important;'
            );
            assert.ok(
                mobileBlock.includes('padding: 12px 0 0 !important;'),
                '.shop-header on mobile must have tight 12px top padding'
            );
        });

        it('visually hides active filter indicator on mobile with sr-only styles while keeping for screen readers', () => {
            const shopMobileIndex = globalsCssSrc.indexOf('.shop-header {\n    background: none');
            assert.ok(shopMobileIndex !== -1, 'Must find shop mobile media block');
            const mobileBlock = globalsCssSrc.slice(shopMobileIndex);
            
            assert.ok(
                mobileBlock.includes('.shop-active-filter-badge {'),
                'Shop mobile block must target .shop-active-filter-badge'
            );
            const badgeIndex = mobileBlock.indexOf('.shop-active-filter-badge {');
            const badgeBlock = mobileBlock.slice(badgeIndex, badgeIndex + 250);
            assert.ok(
                badgeBlock.includes('position: absolute !important;') &&
                badgeBlock.includes('clip: rect(0, 0, 0, 0) !important;') &&
                badgeBlock.includes('width: 1px !important;'),
                'Must visually hide .shop-active-filter-badge using sr-only clip properties'
            );
            assert.ok(!badgeBlock.includes('display: none'), 'Must NOT use display: none on filter badge');
        });

        it('configures smooth horizontal scrolling on mobile pills row', () => {
            const shopMobileIndex = globalsCssSrc.indexOf('.shop-header {\n    background: none');
            assert.ok(shopMobileIndex !== -1, 'Must find shop mobile media block');
            const mobileBlock = globalsCssSrc.slice(shopMobileIndex);

            assert.ok(
                mobileBlock.includes('.shop-filters-row {'),
                'Mobile block must target .shop-filters-row'
            );
            const rowBlock = mobileBlock.slice(mobileBlock.indexOf('.shop-filters-row {'), mobileBlock.indexOf('.shop-filters-row {') + 300);
            assert.ok(
                rowBlock.includes('overflow-x: auto !important;'),
                'Must have overflow-x: auto on mobile pills row'
            );
            assert.ok(
                rowBlock.includes('flex-wrap: nowrap !important;'),
                'Must prevent line breaks with flex-wrap: nowrap on mobile pills row'
            );
            assert.ok(
                mobileBlock.includes('.shop-filter-pill {\n    flex-shrink: 0 !important;\n    white-space: nowrap !important;\n  }'),
                'Filter pills must not shrink or break words'
            );
        });

        it('styles Back to Home button for mobile accessibility (min 44px tap target, dark text, focus outline)', () => {
            const mobileBlock = globalsCssSrc.slice(globalsCssSrc.indexOf('@media (max-width: 768px)'));
            assert.ok(
                mobileBlock.includes('color: #1a1a1a !important;'),
                '.shop-back-home on mobile must be dark (#1a1a1a)'
            );
            assert.ok(
                mobileBlock.includes('min-height: 44px;'),
                '.shop-back-home on mobile must meet WCAG 44px minimum tap height'
            );
            assert.ok(
                mobileBlock.includes('display: inline-flex;') && mobileBlock.includes('align-items: center;'),
                '.shop-back-home on mobile must be inline-flex centered'
            );
            assert.ok(
                mobileBlock.includes('.shop-back-home:focus-visible'),
                '.shop-back-home must define a clear :focus-visible ring'
            );
        });

        it('keeps h1 and subtitle in DOM using standard sr-only styles without display:none', () => {
            const mobileBlock = globalsCssSrc.slice(globalsCssSrc.indexOf('@media (max-width: 768px)'));
            
            // Must contain sr-only properties for .shop-header-title and .shop-header-subtitle
            assert.ok(
                mobileBlock.includes('.shop-header-title,') && mobileBlock.includes('.shop-header-subtitle {'),
                'Mobile block must target .shop-header-title and .shop-header-subtitle'
            );
            assert.ok(
                mobileBlock.includes('position: absolute !important;'),
                'Must use position: absolute for sr-only'
            );
            assert.ok(
                mobileBlock.includes('clip: rect(0, 0, 0, 0) !important;'),
                'Must use clip: rect for sr-only'
            );
            assert.ok(
                mobileBlock.includes('width: 1px !important;') && mobileBlock.includes('height: 1px !important;'),
                'Must collapse to 1px for sr-only'
            );
            // Verify NO display: none is applied to the title class
            const titleBlock = mobileBlock.slice(
                mobileBlock.indexOf('.shop-header-title,'),
                mobileBlock.indexOf('.shop-header-title,') + 300
            );
            assert.ok(!titleBlock.includes('display: none'), 'Must NOT use display: none on h1 title');
        });

        it('tightens filter container spacing to 12px for smooth visual rhythm', () => {
            const mobileBlock = globalsCssSrc.slice(globalsCssSrc.indexOf('@media (max-width: 768px)'));
            assert.ok(
                mobileBlock.includes('.shop-filters-container {\n    padding-top: 12px !important;'),
                '.shop-filters-container must have padding-top: 12px !important'
            );
        });
    });

    describe('3. Loading Skeleton Parity in Skeletons.tsx', () => {
        it('removes dark banner background on mobile in ShopGridSkeleton', () => {
            assert.ok(
                skeletonsSrc.includes('.sk-shop-banner'),
                'Skeletons.tsx must use .sk-shop-banner class'
            );
            assert.ok(
                skeletonsSrc.includes('.sk-shop-banner {\n            background: none !important;\n            padding: 12px 0 0 !important;'),
                'Skeleton responsive styles must remove banner background and tighten padding on mobile'
            );
        });

        it('hides dark shimmer title and subtitle on mobile to prevent dark flash', () => {
            assert.ok(
                skeletonsSrc.includes('.sk-shop-title') && skeletonsSrc.includes('.sk-shop-sub'),
                'Skeletons.tsx must tag shimmer title and subtitle'
            );
            assert.ok(
                skeletonsSrc.includes('.sk-shop-title,\n        .sk-shop-sub {\n            display: none !important;'),
                'Skeleton title and subtitle shimmers must be hidden on mobile'
            );
        });
    });
});
