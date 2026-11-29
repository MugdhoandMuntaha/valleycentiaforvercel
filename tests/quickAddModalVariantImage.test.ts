import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    getVariantPrimaryImage,
    formatSizeLabel,
    calculateVariantPricing,
    resolveDisplayImage,
    getVariantAltText,
    VARIANT_IMAGE_PLACEHOLDER,
} from '../src/lib/variantUtils.ts';
import { toProductCard } from '../src/lib/db/queries/helpers.ts';

const readSrc = (...p: string[]) => fs.readFileSync(path.join(process.cwd(), ...p), 'utf8').replace(/\r\n/g, '\n');

describe('Quick Add Modal & Variant Image Resolution Specifications', () => {
    const mockProduct = {
        id: 'prod-rice-water',
        image: '/uploads/shared-tube.png',
        primary_image_url: '/uploads/shared-tube.png',
        title: 'The face shop Rice water',
        images: [
            { url: '/uploads/shared-tube.png', isPrimary: true, variantId: null },
            { url: '/uploads/nafis-50ml.jpg', isPrimary: false, variantId: 'size-50ml' },
            { url: '/uploads/generator-100ml.jpg', isPrimary: false, variantId: 'size-100ml' },
        ],
    };

    const size50 = {
        id: 'size-50ml',
        label: '50 ml',
        ml: '50 ml',
        price: 150,
        is_default: true,
        stockQuantity: 100,
        primaryImageUrl: '/uploads/nafis-50ml.jpg',
    };

    const size100 = {
        id: 'size-100ml',
        label: '100 ml',
        ml: '100 ml',
        price: 300,
        is_default: false,
        stockQuantity: 90,
        primaryImageUrl: '/uploads/generator-100ml.jpg',
    };

    const sizeNoImg = {
        id: 'size-200ml',
        label: '200 ml',
        ml: '200 ml',
        price: 550,
        is_default: false,
        stockQuantity: 10,
        primaryImageUrl: null,
    };

    describe('1. Image Resolution Hierarchy (getVariantPrimaryImage)', () => {
        it('resolves size primaryImageUrl when explicitly available', () => {
            const img50 = getVariantPrimaryImage(mockProduct, size50);
            assert.equal(img50, '/uploads/nafis-50ml.jpg');

            const img100 = getVariantPrimaryImage(mockProduct, size100);
            assert.equal(img100, '/uploads/generator-100ml.jpg');
        });

        it('falls back to matching variantId in product.images when size.primaryImageUrl is missing', () => {
            const sizeWithoutExplicitUrl = { id: 'size-50ml', label: '50 ml' };
            const resolved = getVariantPrimaryImage(mockProduct, sizeWithoutExplicitUrl);
            assert.equal(resolved, '/uploads/nafis-50ml.jpg');
        });

        it('falls back to shared primary product image when variant has no images', () => {
            const resolved = getVariantPrimaryImage(mockProduct, sizeNoImg);
            assert.equal(resolved, '/uploads/shared-tube.png');
        });

        it('falls back to product.image or placeholder when product has no images array', () => {
            const bareProduct = { title: 'Bare Product', image: '/uploads/fallback.jpg' };
            assert.equal(getVariantPrimaryImage(bareProduct, size50), '/uploads/nafis-50ml.jpg');
            assert.equal(getVariantPrimaryImage(bareProduct, sizeNoImg), '/uploads/fallback.jpg');
            assert.equal(getVariantPrimaryImage(null, null), '/no-image.svg');
        });

        it('guarantees deterministic result during rapid variant switching', () => {
            // Rapid sequence of selections
            const selections = [size50, size100, size50, sizeNoImg, size100];
            const finalSelection = selections[selections.length - 1];
            const resolved = getVariantPrimaryImage(mockProduct, finalSelection);
            assert.equal(resolved, '/uploads/generator-100ml.jpg');
        });
    });

    describe('2. Size Label Deduplication (formatSizeLabel)', () => {
        it('suppresses duplicate ml text when label matches ml', () => {
            const { primary, secondary } = formatSizeLabel('50 ml', '50 ml');
            assert.equal(primary, '50 ml');
            assert.equal(secondary, null);
        });

        it('suppresses duplicate ml text when label contains ml', () => {
            const { primary, secondary } = formatSizeLabel('100 ml Tube', '100 ml');
            assert.equal(primary, '100 ml Tube');
            assert.equal(secondary, null);
        });

        it('shows distinct secondary badge when label carries distinct marketing name', () => {
            const { primary, secondary } = formatSizeLabel('Travel Size', '50 ml');
            assert.equal(primary, 'Travel Size');
            assert.equal(secondary, '(50 ml)');
        });

        it('handles null or missing labels gracefully', () => {
            const res1 = formatSizeLabel(null, '50 ml');
            assert.equal(res1.primary, '50 ml');
            assert.equal(res1.secondary, null);

            const res2 = formatSizeLabel(null, null);
            assert.equal(res2.primary, 'Default');
            assert.equal(res2.secondary, null);
        });
    });

    describe('3. Size-Aware Pricing & Discount Alignment (calculateVariantPricing)', () => {
        it('calculates consistent strike price and discount for 50 ml variant', () => {
            // ৳150 with 20% discount => 150 / 0.8 = 187.5 => 188
            const pricing = calculateVariantPricing(150, 20);
            assert.equal(pricing.price, 150);
            assert.equal(pricing.strikePrice, 188);
            assert.equal(pricing.discountPercent, 20);
        });

        it('calculates consistent strike price and discount for 100 ml variant', () => {
            // ৳300 with 20% discount => 300 / 0.8 = 375
            const pricing = calculateVariantPricing(300, 20);
            assert.equal(pricing.price, 300);
            assert.equal(pricing.strikePrice, 375);
            assert.equal(pricing.discountPercent, 20);
        });

        it('handles products without discount cleanly', () => {
            const pricing = calculateVariantPricing(500, 0, null);
            assert.equal(pricing.price, 500);
            assert.equal(pricing.strikePrice, null);
            assert.equal(pricing.discountPercent, 0);
        });
    });

    describe('4. Card Serializer Integration (toProductCard)', () => {
        it('populates sizes with primaryImageUrl from product images matching variantId', () => {
            const rawDoc = {
                _id: '6aca8a02965bab158d130a30',
                slug: 'the-face-shop-rice-water',
                name: 'The face shop Rice water',
                subtitle: 'Brightening Face wash',
                basePrice: 800,
                discountPercent: 20,
                inStock: true,
                stockQuantity: 190,
                images: [
                    { _id: 'img-1', url: '/uploads/shared-tube.png', isPrimary: true, variantId: null },
                    { _id: 'img-2', url: '/uploads/nafis-50ml.jpg', isPrimary: false, variantId: '6ae8b52822873acf2f7e1f5b' },
                    { _id: 'img-3', url: '/uploads/generator-100ml.jpg', isPrimary: false, variantId: '6ae8b52822873acf2f7e1f5c' },
                ],
                sizes: [
                    { _id: '6ae8b52822873acf2f7e1f5b', label: '', mlValue: '50 ml', price: 150, isDefault: true, isActive: true, stockQuantity: 100 },
                    { _id: '6ae8b52822873acf2f7e1f5c', label: '', mlValue: '100 ml', price: 300, isDefault: false, isActive: true, stockQuantity: 90 },
                ],
            };

            const card = toProductCard(rawDoc);
            assert.ok(card.sizes);
            assert.equal(card.sizes.length, 2);

            const card50 = card.sizes.find(s => s.id === '6ae8b52822873acf2f7e1f5b');
            assert.ok(card50);
            assert.equal(card50.primaryImageUrl, '/uploads/nafis-50ml.jpg');

            const card100 = card.sizes.find(s => s.id === '6ae8b52822873acf2f7e1f5c');
            assert.ok(card100);
            assert.equal(card100.primaryImageUrl, '/uploads/generator-100ml.jpg');
        });
    });

    describe('5. Cart Line Payload Specification', () => {
        it('assigns variant primary image to cart line item upon adding to cart', () => {
            const buildCartItem = (product: any, size: any) => ({
                id: product.id,
                slug: product.slug,
                name: product.title,
                image: getVariantPrimaryImage(product, size),
                price: size ? size.price : product.price,
                size: size?.label,
            });

            const cartItem50 = buildCartItem(mockProduct, size50);
            assert.equal(cartItem50.image, '/uploads/nafis-50ml.jpg');
            assert.equal(cartItem50.price, 150);

            const cartItem100 = buildCartItem(mockProduct, size100);
            assert.equal(cartItem100.image, '/uploads/generator-100ml.jpg');
            assert.equal(cartItem100.price, 300);
        });

        it('ProductCard adds the selected size with that size\'s image, keyed by product + size', () => {
            const card = readSrc('src', 'components', 'ProductCard.tsx');
            assert.ok(card.includes('image: variantImage'), 'cart line must use the variant image');
            assert.ok(card.includes('getVariantPrimaryImage(item, selectedSize)'));
            assert.ok(card.includes('size: normalizeSize(selectedSize?.label)'), 'cart line must carry the selected size');
        });
    });

    describe('6. Failed loads, rapid switching & alt text', () => {
        it('shows the placeholder when the target image failed to load', () => {
            const failed = new Set(['/uploads/generator-100ml.jpg']);
            assert.equal(resolveDisplayImage('/uploads/generator-100ml.jpg', failed), VARIANT_IMAGE_PLACEHOLDER);
            assert.equal(resolveDisplayImage(null, new Set()), VARIANT_IMAGE_PLACEHOLDER);
        });

        it('a failure from an earlier selection never overrides the last selected size', () => {
            // User clicks 50 ml -> 100 ml quickly; the 50 ml image errors late.
            const failed = new Set(['/uploads/nafis-50ml.jpg']);
            const lastTarget = getVariantPrimaryImage(mockProduct, size100);
            assert.equal(resolveDisplayImage(lastTarget, failed), '/uploads/generator-100ml.jpg');
        });

        it('alt text names the selected size and updates with it', () => {
            assert.equal(getVariantAltText('The face shop Rice water', size50), 'The face shop Rice water, 50 ml');
            assert.equal(getVariantAltText('The face shop Rice water', size100), 'The face shop Rice water, 100 ml');
            assert.equal(getVariantAltText('The face shop Rice water', null), 'The face shop Rice water');
        });
    });

    describe('7. Modal component wiring', () => {
        const modal = readSrc('src', 'components', 'product', 'SizeSelectionModal.tsx');

        it('derives the image from the selected size every render (no stale state copy => no first-frame flash)', () => {
            assert.ok(modal.includes('getVariantPrimaryImage(product, selectedSize)'));
            assert.ok(modal.includes('resolveDisplayImage(targetImageUrl, failedUrls)'));
            assert.ok(!/useState\(targetImageUrl\)/.test(modal), 'must not copy the image URL into state');
            assert.ok(modal.includes('key={displaySrc}'), 'image element must be keyed by URL');
            assert.ok(modal.includes('alt={altText}'));
        });

        it('only preloads size images while the popup is open', () => {
            assert.ok(modal.includes('const preloadKey = isOpen && product?.sizes'));
        });

        it('fades the swap and disables the fade under prefers-reduced-motion', () => {
            assert.ok(modal.includes('@media (prefers-reduced-motion: reduce)'));
            assert.ok(modal.includes('.size-modal-image { animation: none; }'));
        });

        it('keeps a fixed 120x120 image box', () => {
            assert.ok(modal.includes("width: '120px',\n                                height: '120px',\n                                aspectRatio: '1 / 1',"));
        });

        it('changing size never touches browser history', () => {
            assert.ok(!modal.includes('pushState'), 'modal must not push history');
            assert.ok(!modal.includes('router.push'), 'modal must not navigate');
            const hook = readSrc('src', 'hooks', 'useOverlayHistory.ts');
            // The overlay entry is pushed only when open state / id changes, never on re-render with a new size.
            assert.ok(hook.includes('}, [isOpen, overlayId, enabled, restoreFocus]);'));
        });

        it('disables confirm with a clear label for out-of-stock sizes and dedupes size labels', () => {
            assert.ok(modal.includes('disabled={isOutOfStock}'));
            assert.ok(modal.includes("'This size is out of stock'"));
            assert.ok(modal.includes('formatSizeLabel(sz.label, sz.ml)'));
        });
    });

    describe('8. Data shape reaches every entry point', () => {
        it('shop listing forwards sizes (with primaryImageUrl) to the card', () => {
            assert.ok(readSrc('src', 'app', 'shop', 'page.tsx').includes('sizes: p.sizes || null,'));
        });

        it('"People also like" keeps real size ids and primary images', () => {
            const pdp = readSrc('src', 'app', 'product', '[slug]', 'page.tsx');
            assert.ok(pdp.includes('id: sz.id || `${p.id}-${sz.label}-${idx}`'));
            assert.ok(pdp.includes('primaryImageUrl: sz.primaryImageUrl || null,'));
        });

        it('PDP uses the same shared pricing helper as the popup', () => {
            const pdp = readSrc('src', 'app', 'product', '[slug]', 'page.tsx');
            assert.ok(pdp.includes('calculateVariantPricing(currentSize.price, product.discountPercent, product.originalPrice)'));
        });
    });
});

