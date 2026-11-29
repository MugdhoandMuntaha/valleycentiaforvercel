'use client';

import React, { useState, useRef } from 'react';
import { Share2 } from 'lucide-react';
import ShareSheet from './ShareSheet';
import {
    triggerNativeShare,
    getCanonicalProductUrl,
    getShareText,
    isMobileDevice,
    type ShareProductData,
} from '@/lib/shareUtils';

interface ShareButtonProps {
    product: ShareProductData;
    className?: string;
    style?: React.CSSProperties;
}

export default function ShareButton({ product, className = '', style = {} }: ShareButtonProps) {
    const [isSheetOpen, setIsSheetOpen] = useState(false);
    const [isSharing, setIsSharing] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);

    const handleClose = () => {
        setIsSheetOpen(false);
    };

    const handleShareClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();

        buttonRef.current?.focus();

        if (isSharing) return;

        const shareUrl = getCanonicalProductUrl(product.slug, product.baseUrl);
        const shareText = getShareText(product.title, product.price);

        // Mobile (and any browser that supports it): invoke native share sheet
        if (isMobileDevice() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            setIsSharing(true);
            const result = await triggerNativeShare({
                title: product.title,
                text: shareText,
                url: shareUrl,
            });
            setIsSharing(false);

            // If user explicitly cancelled via OS share dialog, do nothing
            if (result === 'cancelled') {
                return;
            }

            // If unsupported, fall back to our accessible custom share sheet
            if (result === 'unsupported') {
                setIsSheetOpen(true);
            }
            return;
        }

        // Desktop or unsupported browsers: open share sheet/popover
        setIsSheetOpen(true);
    };

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={handleShareClick}
                disabled={isSharing}
                aria-label="Share this product"
                title="Share this product"
                className={`pdp-share-button ${className}`.trim()}
                style={{
                    width: '44px',
                    height: '44px',
                    minWidth: '44px',
                    minHeight: '44px',
                    borderRadius: '50%',
                    border: '2px solid #e0e0e0',
                    background: '#ffffff',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s ease',
                    boxSizing: 'border-box',
                    padding: 0,
                    userSelect: 'none',
                    WebkitTapHighlightColor: 'transparent',
                    ...style,
                }}
                onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#1a1a1a';
                    e.currentTarget.style.transform = 'scale(1.04)';
                }}
                onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#e0e0e0';
                    e.currentTarget.style.transform = 'scale(1)';
                }}
                onMouseDown={(e) => {
                    e.currentTarget.style.transform = 'scale(0.96)';
                }}
                onMouseUp={(e) => {
                    e.currentTarget.style.transform = 'scale(1.04)';
                }}
            >
                <Share2 size={18} color="#444" strokeWidth={2} />
            </button>

            <ShareSheet
                isOpen={isSheetOpen}
                onClose={handleClose}
                product={product}
            />
        </>
    );
}
