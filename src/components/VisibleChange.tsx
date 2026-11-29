'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Plus, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { useCart } from '@/lib/CartContext';
import ClampedText from '@/components/common/ClampedText';

export interface TransformationCard {
    id: number | string;
    productId?: string;
    slug: string;
    beforeImage: string;
    afterImage: string;
    beforeLabel?: string;
    afterLabel?: string;
    productThumb: string;
    productName: string;
    rating: number;
    reviewCount: string;
    price: number;
    originalPrice: number;
    discountPercent: number;
    inStock?: boolean;
    stockQuantity?: number;
}

interface VisibleChangeProps {
    items?: TransformationCard[];
}

export default function VisibleChange({ items }: VisibleChangeProps) {
    const transformations = useMemo(() => (items && items.length > 0 ? items : []), [items]);
    const { addToCart } = useCart();
    const scrollRef = useRef<HTMLDivElement>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(() => (transformations && transformations.length > 2));

    const checkScroll = () => {
        if (!scrollRef.current) return;
        const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
        setCanScrollLeft(scrollLeft > 10);
        // Scrolled at right end (20px buffer accounts for subpixel rendering and padding)
        setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 20);
    };

    useEffect(() => {
        checkScroll();
        const timer = setTimeout(checkScroll, 150);

        window.addEventListener('resize', checkScroll);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('resize', checkScroll);
        };
    }, [transformations]);

    const scroll = (direction: 'left' | 'right') => {
        if (!scrollRef.current) return;
        const scrollAmount = scrollRef.current.clientWidth * 0.8;
        scrollRef.current.scrollBy({
            left: direction === 'left' ? -scrollAmount : scrollAmount,
            behavior: 'smooth',
        });
        setTimeout(checkScroll, 100);
        setTimeout(checkScroll, 350);
        setTimeout(checkScroll, 600);
    };

    if (transformations.length === 0) return null;

    return (
        <section
            className="homepage-section"
            style={{
                background: '#ffffff',
                padding: '32px 0 36px',
                position: 'relative',
            }}
        >
            {/* Header */}
            <div
                className="section-header-row"
                style={{
                    maxWidth: '1540px',
                    margin: '0 auto',
                    padding: '0 80px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '28px',
                }}
            >
                <div className="section-title-wrap">
                    <h2
                        style={{
                            fontFamily: "'Outfit', sans-serif",
                            fontSize: '24.5px',
                            fontWeight: 700,
                            color: '#1a1a1a',
                            textTransform: 'uppercase',
                            letterSpacing: '0.06em',
                            margin: 0,
                            lineHeight: 1.25,
                        }}
                    >
                        Visible Change. Real Stories
                    </h2>
                </div>
            </div>

            {/* Scrollable Cards Row */}
            <div style={{ position: 'relative', maxWidth: '1540px', margin: '0 auto' }}>
                {/* Left Arrow */}
                {transformations && transformations.length > 2 && (
                    <button
                        onClick={() => scroll('left')}
                        className={`carousel-arrow carousel-arrow-left ${!canScrollLeft ? 'is-end' : ''}`}
                        aria-label="Scroll left"
                        style={{
                            position: 'absolute',
                            left: '24px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            width: '44px',
                            height: '44px',
                            borderRadius: '50%',
                            background: '#1a1a1a',
                            border: '1px solid #333',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                            cursor: canScrollLeft ? 'pointer' : 'default',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 5,
                            opacity: canScrollLeft ? 1 : 0,
                            pointerEvents: canScrollLeft ? 'auto' : 'none',
                            transition: 'opacity 0.28s ease, transform 0.28s ease, box-shadow 0.2s ease',
                        }}
                        onMouseEnter={(e) => {
                            if (canScrollLeft) e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.25)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
                        }}
                    >
                        <ChevronLeft size={22} color="#ffffff" />
                    </button>
                )}

                {/* Right Arrow */}
                {transformations && transformations.length > 2 && (
                    <button
                        onClick={() => scroll('right')}
                        className={`carousel-arrow carousel-arrow-right ${!canScrollRight ? 'is-end' : ''}`}
                        aria-label="Scroll right"
                        style={{
                            position: 'absolute',
                            right: '24px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            width: '44px',
                            height: '44px',
                            borderRadius: '50%',
                            background: '#1a1a1a',
                            border: '1px solid #333',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                            cursor: canScrollRight ? 'pointer' : 'default',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 5,
                            opacity: canScrollRight ? 1 : 0,
                            pointerEvents: canScrollRight ? 'auto' : 'none',
                            transition: 'opacity 0.28s ease, transform 0.28s ease, box-shadow 0.2s ease',
                        }}
                        onMouseEnter={(e) => {
                            if (canScrollRight) e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.25)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
                        }}
                    >
                        <ChevronRight size={22} color="#ffffff" />
                    </button>
                )}

                {/* Cards Container */}
                <div className="carousel-cards-container" style={{ padding: '0 80px', overflow: 'hidden' }}>
                    <div
                        ref={scrollRef}
                        onScroll={checkScroll}
                        style={{
                            display: 'flex',
                            gap: '20px',
                            overflowX: 'auto',
                            WebkitOverflowScrolling: 'touch',
                            padding: '8px 0',
                            scrollbarWidth: 'none',
                            msOverflowStyle: 'none',
                        }}
                        className="hide-scrollbar vc-scroll-track"
                    >
                        {transformations.map((item) => (
                            <Link
                                key={item.id}
                                href={`/product/${item.slug}`}
                                className="vc-card"
                                style={{
                                    minWidth: 'calc((100% - 80px) / 4.17)',
                                    maxWidth: 'calc((100% - 80px) / 4.17)',
                                    background: '#ffffff',
                                    borderRadius: '14px',
                                    overflow: 'hidden',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    transition: 'box-shadow 0.2s ease',
                                    cursor: 'pointer',
                                    textDecoration: 'none',
                                    color: 'inherit',
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.boxShadow = '0 4px 20px rgba(0,0,0,0.1)';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.boxShadow = 'none';
                                }}
                            >
                                {/* Before / After Image Area */}
                                <div
                                    className="vc-image-area"
                                    style={{
                                        position: 'relative',
                                        width: '100%',
                                        height: '160px',
                                        display: 'flex',
                                    }}
                                >
                                    {/* Before */}
                                    <div style={{ position: 'relative', width: '50%', height: '100%' }}>
                                        <Image
                                            src={item.beforeImage}
                                            alt={item.beforeLabel || 'Day 1'}
                                            fill
                                            sizes="15vw"
                                            style={{ objectFit: 'cover' }}
                                        />
                                        <span
                                            style={{
                                                position: 'absolute',
                                                top: '8px',
                                                left: '8px',
                                                background: 'rgba(0,0,0,0.55)',
                                                color: '#ffffff',
                                                fontFamily: "'Inter', sans-serif",
                                                fontSize: '10px',
                                                fontWeight: 600,
                                                padding: '3px 8px',
                                                borderRadius: '10px',
                                                zIndex: 2,
                                            }}
                                        >
                                            {item.beforeLabel || 'Day 1'}
                                        </span>
                                    </div>
                                    {/* After */}
                                    <div style={{ position: 'relative', width: '50%', height: '100%' }}>
                                        <Image
                                            src={item.afterImage}
                                            alt={item.afterLabel || 'Day 30'}
                                            fill
                                            sizes="15vw"
                                            style={{ objectFit: 'cover' }}
                                        />
                                        <span
                                            style={{
                                                position: 'absolute',
                                                top: '8px',
                                                right: '8px',
                                                background: 'rgba(0,0,0,0.55)',
                                                color: '#ffffff',
                                                fontFamily: "'Inter', sans-serif",
                                                fontSize: '10px',
                                                fontWeight: 600,
                                                padding: '3px 8px',
                                                borderRadius: '10px',
                                                zIndex: 2,
                                            }}
                                        >
                                            {item.afterLabel || 'Day 30'}
                                        </span>
                                    </div>
                                </div>

                                {/* Bottom Info Row */}
                                <div
                                    className="vc-info"
                                    style={{
                                        padding: '12px 14px 14px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                    }}
                                >
                                    {/* Product Thumbnail */}
                                    <div
                                        className="vc-thumb"
                                        style={{
                                            width: '38px',
                                            height: '38px',
                                            borderRadius: '50%',
                                            overflow: 'hidden',
                                            border: '2px solid #f0f0f0',
                                            flexShrink: 0,
                                            position: 'relative',
                                        }}
                                    >
                                        <Image
                                            src={item.productThumb}
                                            alt={item.productName}
                                            fill
                                            sizes="38px"
                                            style={{ objectFit: 'cover' }}
                                        />
                                    </div>

                                    {/* Product Details */}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <ClampedText
                                            as="p"
                                            lines={1}
                                            title={item.productName}
                                            className="vc-product-name"
                                            style={{
                                                fontFamily: "'Inter', sans-serif",
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                color: '#1a1a1a',
                                                marginBottom: '3px',
                                            }}
                                        >
                                            {item.productName}
                                        </ClampedText>
                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                marginBottom: '3px',
                                            }}
                                        >
                                            <span
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '2px',
                                                    fontFamily: "'Inter', sans-serif",
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    color: '#ffb700',
                                                }}
                                            >
                                                <Star size={10} fill="#ffb700" stroke="#ffb700" />
                                                {item.rating}
                                            </span>
                                            <span
                                                style={{
                                                    fontFamily: "'Inter', sans-serif",
                                                    fontSize: '10px',
                                                    color: '#999',
                                                }}
                                            >
                                                | {item.reviewCount} Reviews
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                                            <span
                                                className="vc-price"
                                                style={{
                                                    fontFamily: "'Inter', sans-serif",
                                                    fontSize: '16px',
                                                    fontWeight: 700,
                                                    color: '#1a1a1a',
                                                    lineHeight: 1,
                                                }}
                                            >
                                                ৳{item.price}
                                            </span>
                                            {item.originalPrice > 0 && (
                                                <span
                                                    style={{
                                                        fontFamily: "'Inter', sans-serif",
                                                        fontSize: '12px',
                                                        color: '#bbb',
                                                        textDecoration: 'line-through',
                                                        lineHeight: 1,
                                                    }}
                                                >
                                                    ৳{item.originalPrice}
                                                </span>
                                            )}
                                            {item.discountPercent > 0 && (
                                                <span
                                                    style={{
                                                        fontFamily: "'Inter', sans-serif",
                                                        fontSize: '10px',
                                                        fontWeight: 700,
                                                        color: '#2e7d32',
                                                    }}
                                                >
                                                    {Math.ceil(item.discountPercent)}% OFF
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Shopping Bag Icon */}
                                    <button
                                        className="vc-cart-btn"
                                        disabled={item.inStock === false || (item.stockQuantity !== undefined && item.stockQuantity <= 0)}
                                        aria-label={item.inStock === false || (item.stockQuantity !== undefined && item.stockQuantity <= 0) ? `${item.productName} is out of stock` : `Add ${item.productName} to cart`}
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            if (item.inStock === false || (item.stockQuantity !== undefined && item.stockQuantity <= 0)) return;
                                            addToCart({
                                                id: String(item.productId || item.id),
                                                slug: item.slug,
                                                name: item.productName,
                                                image: item.productThumb,
                                                price: item.price,
                                                originalPrice: item.originalPrice,
                                                stockQuantity: item.stockQuantity,
                                            });
                                        }}
                                        style={{
                                            width: '36px',
                                            height: '36px',
                                            borderRadius: '50%',
                                            border: '1px solid #e0e0e0',
                                            background: '#ffffff',
                                            cursor: (item.inStock === false || (item.stockQuantity !== undefined && item.stockQuantity <= 0)) ? 'not-allowed' : 'pointer',
                                            opacity: (item.inStock === false || (item.stockQuantity !== undefined && item.stockQuantity <= 0)) ? 0.45 : 1,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                            transition: 'all 0.2s ease',
                                        }}
                                        onMouseEnter={(e) => {
                                            if (item.inStock === false || (item.stockQuantity !== undefined && item.stockQuantity <= 0)) return;
                                            e.currentTarget.style.background = '#f5c518';
                                            e.currentTarget.style.borderColor = '#f5c518';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = '#ffffff';
                                            e.currentTarget.style.borderColor = '#e0e0e0';
                                        }}
                                    >
                                        <Plus size={16} color="#333" />
                                    </button>
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}
