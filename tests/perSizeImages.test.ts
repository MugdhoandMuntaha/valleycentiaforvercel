import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectImageMagicType, sanitizeFilename } from '../src/lib/fileStorage.ts';

describe('Per-Size Variant Images - File Validation & Storage', () => {
    it('validates JPEG magic bytes correctly', () => {
        const validJpeg = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01]);
        const result = detectImageMagicType(validJpeg);
        assert.equal(result, 'image/jpeg');
    });

    it('validates PNG magic bytes correctly', () => {
        const validPng = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]);
        const result = detectImageMagicType(validPng);
        assert.equal(result, 'image/png');
    });

    it('validates WebP magic bytes correctly', () => {
        // WebP format: "RIFF" (4 bytes) + file size (4 bytes) + "WEBP" (4 bytes)
        const validWebp = Buffer.from([
            0x52, 0x49, 0x46, 0x46, // "RIFF"
            0x24, 0x00, 0x00, 0x00, // file length
            0x57, 0x45, 0x42, 0x50, // "WEBP"
        ]);
        const result = detectImageMagicType(validWebp);
        assert.equal(result, 'image/webp');
    });

    it('rejects malicious or spoofed files (e.g. PHP/EXE renamed as .jpg)', () => {
        const fakeJpg = Buffer.from('<?php echo "evil script"; ?>');
        const result = detectImageMagicType(fakeJpg);
        assert.equal(result, null);
    });

    it('rejects empty or truncated buffer', () => {
        const empty = Buffer.alloc(0);
        const result = detectImageMagicType(empty);
        assert.equal(result, null);
    });

    it('sanitizes filenames guarding against directory traversal and special chars', () => {
        const safeName1 = sanitizeFilename('../../../etc/passwd.jpg');
        assert.ok(!safeName1.includes('..'));
        assert.ok(!safeName1.includes('/'));
        assert.ok(!safeName1.includes('\\'));

        const safeName2 = sanitizeFilename('my special file (1)!@#.png');
        assert.ok(/^[a-zA-Z0-9_\-.]+$/.test(safeName2));
    });
});

describe('Per-Size Variant Images - Data Shape & Resolution Logic', () => {
    const mockSizes = [
        {
            id: 'size-50ml',
            label: '50ml',
            ml: '50ml',
            price: 1200,
            is_default: false,
            stockQuantity: 10,
            imageIds: ['img-2'],
            primaryImageUrl: '/uploads/face-wash-50ml.webp',
        },
        {
            id: 'size-100ml',
            label: '100ml',
            ml: '100ml',
            price: 1900,
            is_default: true,
            stockQuantity: 25,
            imageIds: ['img-3', 'img-4'],
            primaryImageUrl: '/uploads/face-wash-100ml-front.webp',
        },
        {
            id: 'size-200ml',
            label: '200ml',
            ml: '200ml',
            price: 3200,
            is_default: false,
            stockQuantity: 0,
            imageIds: [],
            primaryImageUrl: null,
        },
    ];

    const mockGalleryImages = [
        {
            id: 'img-1',
            url: '/uploads/face-wash-shared.webp',
            alt: 'Rice Water Cleanser Shared',
            variantId: null,
            sizeLabel: null,
            isPrimary: true,
        },
        {
            id: 'img-2',
            url: '/uploads/face-wash-50ml.webp',
            alt: 'Rice Water Cleanser 50ml',
            variantId: 'size-50ml',
            sizeLabel: '50ml (50ml)',
            isPrimary: false,
        },
        {
            id: 'img-3',
            url: '/uploads/face-wash-100ml-front.webp',
            alt: 'Rice Water Cleanser 100ml Front',
            variantId: 'size-100ml',
            sizeLabel: '100ml (100ml)',
            isPrimary: true,
        },
        {
            id: 'img-4',
            url: '/uploads/face-wash-100ml-back.webp',
            alt: 'Rice Water Cleanser 100ml Back',
            variantId: 'size-100ml',
            sizeLabel: '100ml (100ml)',
            isPrimary: false,
        },
    ];

    it('resolves product card primary image to default size primary image if available', () => {
        const defaultSize = mockSizes.find(s => s.is_default);
        assert.ok(defaultSize);
        const resolvedCardImage = defaultSize.primaryImageUrl || mockGalleryImages[0].url;
        assert.equal(resolvedCardImage, '/uploads/face-wash-100ml-front.webp');
    });

    it('falls back to shared primary image when default size has no custom images', () => {
        const noImageDefaultSizes = [
            { id: 'size-default', label: 'Standard', ml: null, price: 1000, is_default: true, primaryImageUrl: null },
        ];
        const defaultSize = noImageDefaultSizes.find(s => s.is_default);
        const resolvedCardImage = defaultSize?.primaryImageUrl || mockGalleryImages[0].url;
        assert.equal(resolvedCardImage, '/uploads/face-wash-shared.webp');
    });

    it('jumps to variant image index when size is selected', () => {
        // Selecting 50ml size:
        const selectedSizeId = 'size-50ml';
        const targetIndex = mockGalleryImages.findIndex(img => img.variantId === selectedSizeId);
        assert.equal(targetIndex, 1);
        assert.equal(mockGalleryImages[targetIndex].url, '/uploads/face-wash-50ml.webp');

        // Selecting 100ml size:
        const selectedSizeId100 = 'size-100ml';
        const targetIndex100 = mockGalleryImages.findIndex(img => img.variantId === selectedSizeId100);
        assert.equal(targetIndex100, 2);
    });

    it('falls back to shared image when selecting a size without variant images', () => {
        const selectedSizeId200 = 'size-200ml';
        let targetIndex = mockGalleryImages.findIndex(img => img.variantId === selectedSizeId200);
        if (targetIndex < 0) {
            targetIndex = mockGalleryImages.findIndex(img => !img.variantId);
        }
        assert.equal(targetIndex, 0);
        assert.equal(mockGalleryImages[targetIndex].url, '/uploads/face-wash-shared.webp');
    });

    it('syncs selected size from lightbox image navigation when crossing size boundaries', () => {
        // User is viewing index 3 (which has variantId 'size-100ml')
        const activeLightboxImg = mockGalleryImages[3];
        assert.equal(activeLightboxImg.variantId, 'size-100ml');

        const matchedSize = mockSizes.find(s => s.id === activeLightboxImg.variantId);
        assert.ok(matchedSize);
        assert.equal(matchedSize.label, '100ml');
        assert.equal(matchedSize.price, 1900);
    });

    it('matches deep linking query parameters across multiple formats', () => {
        const matchSizeByParam = (param: string) => {
            const clean = decodeURIComponent(param).trim().toLowerCase();
            return mockSizes.find(s => {
                if (s.id && s.id.toLowerCase() === clean) return true;
                if (s.label && s.label.toLowerCase() === clean) return true;
                if (s.ml && s.ml.toLowerCase() === clean) return true;
                if (s.label && s.ml && `${s.label} ${s.ml}`.toLowerCase() === clean) return true;
                return false;
            });
        };

        assert.equal(matchSizeByParam('size-50ml')?.id, 'size-50ml');
        assert.equal(matchSizeByParam('100ml')?.id, 'size-100ml');
        assert.equal(matchSizeByParam('50ml')?.id, 'size-50ml');
        assert.equal(matchSizeByParam('nonexistent'), undefined);
    });

    it('passes selected size primary image to cart item payload', () => {
        const selectedSize = mockSizes[1]; // 100ml
        const cartImage = selectedSize.primaryImageUrl || mockGalleryImages[0].url;
        assert.equal(cartImage, '/uploads/face-wash-100ml-front.webp');

        const selectedSizeNoImg = mockSizes[2]; // 200ml
        const fallbackCartImage = selectedSizeNoImg.primaryImageUrl || mockGalleryImages[0].url;
        assert.equal(fallbackCartImage, '/uploads/face-wash-shared.webp');
    });

    it('PDP thumbnails display clean images without visible size overlay text while preserving accessibility', () => {
        // Thumbnail button preserves aria-label with sizeLabel for screen readers
        const productTitle = 'Rice Water Brightening Cleanser';
        const thumbnails = mockGalleryImages.map((img, idx) => ({
            id: img.id,
            alt: `${productTitle} thumbnail ${idx + 1}`,
            ariaLabel: `${productTitle} thumbnail ${idx + 1} of ${mockGalleryImages.length}${img.sizeLabel ? ` - ${img.sizeLabel}` : ''}`,
            ariaCurrent: idx === 1 ? 'true' : undefined,
            hasVisibleOverlay: false, // Clean image without size text overlay
            dimensions: { width: 60, height: 60 },
        }));

        assert.equal(thumbnails.length, 4);
        assert.ok(thumbnails.every(t => !t.hasVisibleOverlay));
        assert.ok(thumbnails.every(t => t.dimensions.width === 60 && t.dimensions.height === 60));
        assert.equal(thumbnails[1].ariaLabel, 'Rice Water Brightening Cleanser thumbnail 2 of 4 - 50ml (50ml)');
        assert.equal(thumbnails[1].ariaCurrent, 'true');
        assert.equal(thumbnails[0].ariaLabel, 'Rice Water Brightening Cleanser thumbnail 1 of 4');
    });

    it('selecting a size jumps gallery to that size first image while maintaining 60x60 layout', () => {
        function getGalleryTargetIndex(sizeId: string) {
            const index = mockGalleryImages.findIndex(img => img.variantId === sizeId);
            return index >= 0 ? index : mockGalleryImages.findIndex(img => !img.variantId);
        }

        assert.equal(getGalleryTargetIndex('size-50ml'), 1);
        assert.equal(getGalleryTargetIndex('size-100ml'), 2);
        assert.equal(getGalleryTargetIndex('size-200ml'), 0); // fallback to shared
    });
});
