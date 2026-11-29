'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X,
    Copy,
    Check,
    MessageCircle,
    Facebook,
    Twitter,
    Send,
    Linkedin,
    Instagram,
    Mail,
    MessageSquare,
    ExternalLink,
} from 'lucide-react';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useOverlayHistory } from '@/hooks/useOverlayHistory';
import {
    getShareChannels,
    copyToClipboard,
    getCanonicalProductUrl,
    type ShareProductData,
    type ShareChannel,
} from '@/lib/shareUtils';

interface ShareSheetProps {
    isOpen: boolean;
    onClose: () => void;
    product: ShareProductData;
}

export default function ShareSheet({ isOpen, onClose, product }: ShareSheetProps) {
    const [mounted, setMounted] = useState(false);
    const [copied, setCopied] = useState(false);
    const [instagramToast, setInstagramToast] = useState(false);
    const dialogRef = useRef<HTMLDivElement>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);
    const previousFocusRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    useBodyScrollLock(isOpen);
    useOverlayHistory({
        overlayId: `share-product-${product.slug}`,
        isOpen,
        onClose,
    });

    // Save triggering element and restore focus on close
    useEffect(() => {
        if (!isOpen) return;

        previousFocusRef.current = document.activeElement as HTMLElement | null;
        const timer = requestAnimationFrame(() => {
            closeBtnRef.current?.focus({ preventScroll: true });
        });

        return () => {
            cancelAnimationFrame(timer);
            if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
                previousFocusRef.current.focus({ preventScroll: true });
            }
        };
    }, [isOpen]);

    // Reset copied states when modal opens/closes
    useEffect(() => {
        if (!isOpen) {
            setCopied(false);
            setInstagramToast(false);
        }
    }, [isOpen]);

    // Keyboard focus trap & Escape handling
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
                return;
            }

            if (e.key === 'Tab' && dialogRef.current) {
                const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
                    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
                );
                if (focusable.length === 0) return;

                const firstEl = focusable[0];
                const lastEl = focusable[focusable.length - 1];

                if (e.shiftKey && document.activeElement === firstEl) {
                    e.preventDefault();
                    lastEl.focus();
                } else if (!e.shiftKey && document.activeElement === lastEl) {
                    e.preventDefault();
                    firstEl.focus();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!mounted || !isOpen) return null;

    const canonicalUrl = getCanonicalProductUrl(product.slug, product.baseUrl);
    const channels = getShareChannels(product);

    const handleCopy = async () => {
        const success = await copyToClipboard(canonicalUrl);
        if (success) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const handleChannelClick = async (channel: ShareChannel) => {
        if (channel.isCopy) {
            await handleCopy();
            return;
        }

        if (channel.isInstagram) {
            await copyToClipboard(canonicalUrl);
            setInstagramToast(true);
            setTimeout(() => {
                window.open('https://www.instagram.com', '_blank', 'noopener,noreferrer');
            }, 600);
            return;
        }

        if (channel.url) {
            // Check if mobile SMS or Email mailto
            if (channel.id === 'email' || channel.id === 'sms') {
                window.location.assign(channel.url);
                return;
            }

            // Open social popups cleanly
            const width = 600;
            const height = 540;
            const left = Math.max(0, (window.innerWidth - width) / 2 + window.screenX);
            const top = Math.max(0, (window.innerHeight - height) / 2 + window.screenY);
            window.open(
                channel.url,
                `share_${channel.id}`,
                `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,scrollbars=yes,resizable=yes`
            );
        }
    };

    const renderChannelIcon = (id: string, color: string) => {
        switch (id) {
            case 'copy':
                return copied ? <Check size={20} color="#16a34a" /> : <Copy size={20} color={color} />;
            case 'whatsapp':
                return <MessageCircle size={20} color={color} />;
            case 'facebook':
                return <Facebook size={20} color={color} />;
            case 'x':
                return <Twitter size={20} color={color} />;
            case 'telegram':
                return <Send size={20} color={color} />;
            case 'instagram':
                return <Instagram size={20} color={color} />;
            case 'linkedin':
                return <Linkedin size={20} color={color} />;
            case 'pinterest':
                return (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill={color}>
                        <path d="M12 0C5.373 0 0 5.373 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738.098.119.112.224.083.345-.09.375-.291 1.199-.332 1.365-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z"/>
                    </svg>
                );
            case 'reddit':
                return (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill={color}>
                        <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/>
                    </svg>
                );
            case 'email':
                return <Mail size={20} color={color} />;
            case 'sms':
                return <MessageSquare size={20} color={color} />;
            default:
                return <ExternalLink size={20} color={color} />;
        }
    };

    return createPortal(
        <AnimatePresence>
            <div
                style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 9999,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {/* Backdrop */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={onClose}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0, 0, 0, 0.65)',
                        backdropFilter: 'blur(3px)',
                    }}
                    aria-hidden="true"
                />

                {/* Dialog Content: Bottom sheet on mobile, centered modal on desktop */}
                <motion.div
                    ref={dialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Share ${product.title}`}
                    initial={{ y: 80, opacity: 0, scale: 0.98 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    exit={{ y: 80, opacity: 0, scale: 0.98 }}
                    transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                    style={{
                        position: 'relative',
                        zIndex: 10000,
                        width: '100%',
                        maxWidth: '480px',
                        background: '#ffffff',
                        borderRadius: '20px',
                        padding: '24px',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        maxHeight: '90vh',
                        display: 'flex',
                        flexDirection: 'column',
                        margin: '16px',
                        outline: 'none',
                    }}
                >
                    {/* Header */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                        <h3
                            style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: '20px',
                                fontWeight: 700,
                                color: '#1a1a1a',
                                margin: 0,
                            }}
                        >
                            Share Product
                        </h3>
                        <button
                            ref={closeBtnRef}
                            onClick={onClose}
                            aria-label="Close share sheet"
                            style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '50%',
                                border: 'none',
                                background: '#f5f5f5',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#666',
                                transition: 'background-color 0.2s',
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.background = '#e5e5e5'}
                            onMouseLeave={(e) => e.currentTarget.style.background = '#f5f5f5'}
                        >
                            <X size={18} />
                        </button>
                    </div>

                    {/* Product Preview Card */}
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '14px',
                            padding: '12px',
                            background: '#f9fafb',
                            borderRadius: '12px',
                            border: '1px solid #f0f0f0',
                            marginBottom: '20px',
                        }}
                    >
                        {product.imageUrl && (
                            <div
                                style={{
                                    position: 'relative',
                                    width: '56px',
                                    height: '56px',
                                    borderRadius: '8px',
                                    overflow: 'hidden',
                                    flexShrink: 0,
                                    background: '#ffffff',
                                    border: '1px solid #e5e7eb',
                                }}
                            >
                                <Image
                                    src={product.imageUrl}
                                    alt={product.title}
                                    fill
                                    sizes="56px"
                                    style={{ objectFit: 'contain' }}
                                />
                            </div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                                style={{
                                    fontFamily: "'Inter', sans-serif",
                                    fontSize: '14px',
                                    fontWeight: 600,
                                    color: '#1a1a1a',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    marginBottom: '4px',
                                }}
                            >
                                {product.title}
                            </div>
                            <div style={{ fontSize: '13px', fontWeight: 700, color: '#2e7d32' }}>
                                ৳{product.price}
                            </div>
                        </div>
                    </div>

                    {/* Instagram Copy Toast Notice */}
                    {instagramToast && (
                        <div
                            style={{
                                background: '#fdf2f8',
                                border: '1px solid #fbcfe8',
                                color: '#9d174d',
                                padding: '10px 14px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                fontWeight: 500,
                                marginBottom: '16px',
                                lineHeight: 1.4,
                            }}
                        >
                            ✓ <strong>Link copied!</strong> Paste it in your Instagram Story, bio, or DM. Opening Instagram…
                        </div>
                    )}

                    {/* Channels Grid */}
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4, 1fr)',
                            gap: '14px 10px',
                            marginBottom: '20px',
                            overflowY: 'auto',
                            maxHeight: '45vh',
                            padding: '2px',
                        }}
                    >
                        {channels.map((ch) => (
                            <button
                                key={ch.id}
                                onClick={() => handleChannelClick(ch)}
                                aria-label={`Share via ${ch.name}`}
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '6px',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    padding: '8px 4px',
                                    borderRadius: '10px',
                                    transition: 'transform 0.15s ease, background-color 0.15s ease',
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.backgroundColor = '#f9fafb';
                                    e.currentTarget.style.transform = 'translateY(-2px)';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.backgroundColor = 'transparent';
                                    e.currentTarget.style.transform = 'translateY(0)';
                                }}
                            >
                                <div
                                    style={{
                                        width: '46px',
                                        height: '46px',
                                        borderRadius: '50%',
                                        background: ch.bgColor,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                                        flexShrink: 0,
                                    }}
                                >
                                    {renderChannelIcon(ch.id, ch.iconColor)}
                                </div>
                                <span
                                    style={{
                                        fontSize: '11px',
                                        fontWeight: 500,
                                        color: '#4b5563',
                                        textAlign: 'center',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        maxWidth: '72px',
                                    }}
                                >
                                    {ch.id === 'copy' && copied ? 'Copied!' : ch.name}
                                </span>
                            </button>
                        ))}
                    </div>

                    {/* Canonical URL Copy Bar */}
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            background: '#f3f4f6',
                            borderRadius: '10px',
                            padding: '4px 6px 4px 14px',
                            border: '1px solid #e5e7eb',
                        }}
                    >
                        <input
                            type="text"
                            readOnly
                            value={canonicalUrl}
                            style={{
                                flex: 1,
                                background: 'transparent',
                                border: 'none',
                                outline: 'none',
                                fontSize: '13px',
                                color: '#4b5563',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                            aria-label="Product share link"
                        />
                        <button
                            onClick={handleCopy}
                            style={{
                                padding: '8px 16px',
                                borderRadius: '8px',
                                border: 'none',
                                background: copied ? '#16a34a' : '#1a1a1a',
                                color: '#ffffff',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                transition: 'all 0.2s ease',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                flexShrink: 0,
                            }}
                        >
                            {copied ? (
                                <>
                                    <Check size={14} />
                                    <span>Copied!</span>
                                </>
                            ) : (
                                <>
                                    <Copy size={14} />
                                    <span>Copy</span>
                                </>
                            )}
                        </button>
                    </div>

                    {/* Accessibility live announcement */}
                    <div
                        aria-live="polite"
                        aria-atomic="true"
                        style={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}
                    >
                        {copied ? 'Product link copied to clipboard' : ''}
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>,
        document.body
    );
}
