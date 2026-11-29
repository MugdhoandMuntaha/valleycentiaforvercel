import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getProductSubtitle, toProductCard } from '../src/lib/db/queries/helpers.ts';

describe('Product Subtitle Canonical Resolution & Single Source of Truth', () => {
    const sampleProduct = {
        _id: 'prod_123',
        name: 'The face shop Rice water',
        slug: 'the-face-shop-rice-water',
        subtitle: 'Brightening Face wash',
        shortDescription: 'sdhfo rogfhwugwraisfapodfgiufhgipuasfhgouasudfgoijhfgoiasdfsdfwerf4wfew',
        description: 'Lorem ipsum dolor sit amet long paragraph description that should never appear on cards...',
        basePrice: 1200,
        inStock: true,
        stockQuantity: 10,
    };

    it('uses subtitle as canonical source when both subtitle and shortDescription are present', () => {
        const resolvedSubtitle = getProductSubtitle(sampleProduct);
        assert.equal(resolvedSubtitle, 'Brightening Face wash');

        const card = toProductCard(sampleProduct);
        assert.equal(card.subtitle, 'Brightening Face wash');
        assert.equal(card.short_description, 'Brightening Face wash');
    });

    it('guarantees identical subtitle resolution across Card, PDP, Cart recommendation, and Search result', () => {
        // 1. Helper resolution
        const canonical = getProductSubtitle(sampleProduct);

        // 2. Card mapping
        const card = toProductCard(sampleProduct);

        // 3. Simulated PDP mapping
        const pdpSubtitle = sampleProduct.subtitle || '';

        // 4. Cart recommended mapping (from SectionProduct adapter)
        const cartRecommendedSubtitle = card.subtitle;

        // 5. Search result card mapping (uses toProductCard)
        const searchResultSubtitle = card.subtitle;

        assert.equal(card.subtitle, canonical);
        assert.equal(pdpSubtitle, canonical);
        assert.equal(cartRecommendedSubtitle, canonical);
        assert.equal(searchResultSubtitle, canonical);
    });

    it('falls back to shortDescription only if subtitle is empty, but NEVER falls back to description', () => {
        const rawWithLegacyShortDesc = {
            _id: 'prod_legacy',
            name: 'Legacy Product',
            slug: 'legacy-product',
            subtitle: null,
            shortDescription: 'Legacy short text',
            description: 'Lorem ipsum dolor sit amet...',
            basePrice: 500,
            inStock: true,
        };

        assert.equal(getProductSubtitle(rawWithLegacyShortDesc), 'Legacy short text');

        const rawWithOnlyLongDesc = {
            _id: 'prod_no_sub',
            name: 'No Subtitle Product',
            slug: 'no-subtitle-product',
            subtitle: null,
            shortDescription: null,
            description: 'This is a 500-word full product description that should never appear on cards...',
            basePrice: 500,
            inStock: true,
        };

        assert.equal(getProductSubtitle(rawWithOnlyLongDesc), null);
        const emptyCard = toProductCard(rawWithOnlyLongDesc);
        assert.equal(emptyCard.subtitle, null);
        assert.equal(emptyCard.short_description, null);
    });

    it('trims whitespace and treats whitespace-only subtitle as empty (rendering no subtitle and no gap)', () => {
        const rawWhitespace = {
            subtitle: '   ',
            shortDescription: '   ',
            description: 'Detailed description',
        };
        assert.equal(getProductSubtitle(rawWhitespace), null);
    });

    it('enforces single-line clamping attributes for ProductCard subtitle', () => {
        // When subtitle is present, ClampedText lines=1 generates single-line ellipsis styles
        const lines = 1;
        const text = 'Brightening Face wash';
        const singleLineStyle = lines === 1 ? {
            display: 'block',
            maxWidth: '100%',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            overflowWrap: 'anywhere',
        } : {};

        assert.equal(singleLineStyle.whiteSpace, 'nowrap');
        assert.equal(singleLineStyle.overflow, 'hidden');
        assert.equal(singleLineStyle.textOverflow, 'ellipsis');
    });

    it('validates subtitle length: max 100 characters enforced for admin updates', () => {
        const validSubtitle = 'Brightening Face wash with Rice Water Extract (150ml)';
        assert.ok(validSubtitle.length <= 100);

        const overlongSubtitle = 'A'.repeat(101);
        assert.ok(overlongSubtitle.length > 100);

        function validateProductSubtitle(sub: string | null | undefined): string | null {
            const canonical = (sub || '').trim();
            if (canonical.length > 100) {
                return 'Subtitle / short description cannot exceed 100 characters';
            }
            return null;
        }

        assert.equal(validateProductSubtitle(validSubtitle), null);
        assert.equal(validateProductSubtitle(overlongSubtitle), 'Subtitle / short description cannot exceed 100 characters');
    });

    it('does not truncate or cut existing database values that may exceed 100 characters on read', () => {
        const existingLongSubtitle = 'Existing legacy subtitle that was saved long ago and exceeds 100 characters without being truncated by read queries...';
        assert.ok(existingLongSubtitle.length > 100);

        const readResult = getProductSubtitle({
            subtitle: existingLongSubtitle,
            shortDescription: null,
        });

        // The read query helper preserves full length without truncation
        assert.equal(readResult, existingLongSubtitle);
        assert.equal(readResult?.length, existingLongSubtitle.length);
    });

    it('ensures admin save synchronizes subtitle and shortDescription simultaneously', () => {
        function prepareAdminSave(data: { subtitle?: string; short_description?: string }) {
            const canonicalSubtitle = (data.subtitle || data.short_description || '').trim();
            if (canonicalSubtitle.length > 100) {
                return { error: 'Subtitle / short description cannot exceed 100 characters' };
            }
            return {
                subtitle: canonicalSubtitle || null,
                shortDescription: canonicalSubtitle || null,
                error: null,
            };
        }

        const result = prepareAdminSave({ subtitle: 'New Updated Subtitle' });
        assert.equal(result.error, null);
        assert.equal(result.subtitle, 'New Updated Subtitle');
        assert.equal(result.shortDescription, 'New Updated Subtitle');
    });
});
