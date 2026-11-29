import React from 'react';
import type { Metadata } from 'next';
import { getProductBySlug } from '@/lib/db/queries';

interface Props {
    children: React.ReactNode;
    params: Promise<{ slug: string }>;
}

function resolvePriceValidUntil(updatedAt?: string | Date | null): string {
    const parsed = updatedAt ? new Date(updatedAt) : null;
    const baseYear = parsed && !Number.isNaN(parsed.getTime()) ? parsed.getUTCFullYear() : 2026;
    return `${baseYear + 1}-12-31`;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://valleycentia.com').replace(/\/+$/, '');

    const product = await getProductBySlug(slug);
    if (!product) {
        return {
            title: 'Product Not Found | Valleycentia',
            description: 'The requested product could not be found.',
        };
    }

    const title = `${product.name} | Valleycentia`;
    const description = product.subtitle || product.short_description || `Shop ${product.name} at Valleycentia. Guaranteed authentic beauty, skincare, and hair care products in Bangladesh.`;
    const canonicalUrl = `${baseUrl}/product/${slug}`;

    const defaultSize = product.sizes?.find(s => s.is_default) || product.sizes?.[0];
    const rawImg = defaultSize?.primaryImageUrl || product.images?.find(i => i.isPrimary)?.url || product.images?.[0]?.url || `${baseUrl}/logo69.png`;
    const primaryImg = rawImg.startsWith('http://') || rawImg.startsWith('https://')
        ? rawImg
        : `${baseUrl}/${rawImg.replace(/^\/+/, '')}`;

    const price = product.coupon_price || product.base_price;

    return {
        title,
        description,
        alternates: {
            canonical: canonicalUrl,
        },
        openGraph: {
            title,
            description,
            url: canonicalUrl,
            siteName: 'Valleycentia',
            images: [
                {
                    url: primaryImg,
                    width: 1200,
                    height: 630,
                    alt: product.name,
                },
            ],
            type: 'website',
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [primaryImg],
        },
        other: {
            'product:price:amount': String(price),
            'product:price:currency': 'BDT',
            'og:price:amount': String(price),
            'og:price:currency': 'BDT',
        },
    };
}

export default async function ProductLayout({ children, params }: Props) {
    const { slug } = await params;
    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || 'https://valleycentia.com').replace(/\/+$/, '');
    const product = await getProductBySlug(slug);

    if (!product) {
        return <>{children}</>;
    }

    const defaultSize = product.sizes?.find(s => s.is_default) || product.sizes?.[0];
    const rawImg = defaultSize?.primaryImageUrl || product.images?.find(i => i.isPrimary)?.url || product.images?.[0]?.url || `${baseUrl}/logo69.png`;
    const primaryImg = rawImg.startsWith('http://') || rawImg.startsWith('https://')
        ? rawImg
        : `${baseUrl}/${rawImg.replace(/^\/+/, '')}`;

    const productUrl = `${baseUrl}/product/${slug}`;

    // Schema.org Product structured data
    const productJsonLd: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        image: product.images?.map(i => {
            const u = i.url;
            return u.startsWith('http://') || u.startsWith('https://') ? u : `${baseUrl}/${u.replace(/^\/+/, '')}`;
        }) || [primaryImg],
        description: product.short_description || product.description || product.name,
        sku: product.slug,
        brand: {
            '@type': 'Brand',
            name: product.brand_name || 'Valleycentia',
        },
        offers: {
            '@type': 'Offer',
            url: productUrl,
            priceCurrency: 'BDT',
            price: product.coupon_price || product.base_price,
            priceValidUntil: resolvePriceValidUntil((product as { updated_at?: string | Date | null }).updated_at),
            itemCondition: 'https://schema.org/NewCondition',
            availability: product.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        },
    };

    if (product.review_count > 0) {
        productJsonLd.aggregateRating = {
            '@type': 'AggregateRating',
            ratingValue: product.rating_avg,
            reviewCount: product.review_count,
        };
    }

    // Schema.org BreadcrumbList structured data
    const breadcrumbJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: baseUrl,
            },
            {
                '@type': 'ListItem',
                position: 2,
                name: 'Shop',
                item: `${baseUrl}/shop`,
            },
            ...(product.category_name ? [
                {
                    '@type': 'ListItem',
                    position: 3,
                    name: product.category_name,
                    item: `${baseUrl}/shop?category=${encodeURIComponent(product.category_name)}`,
                },
            ] : []),
            {
                '@type': 'ListItem',
                position: product.category_name ? 4 : 3,
                name: product.name,
                item: productUrl,
            },
        ],
    };

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd).replace(/</g, '\\u003c') }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, '\\u003c') }}
            />
            {children}
        </>
    );
}
