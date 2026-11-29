'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    Sparkles,
    X,
    Send,
    Trash2,
    ShoppingBag,
    Loader2,
    ExternalLink,
    Package,
    Bot,
} from 'lucide-react';
import { useCart } from '@/lib/CartContext';
import { useAuth } from '@/lib/AuthContext';
import { useToast } from '@/lib/ToastContext';
import { useOverlayHistory } from '@/hooks/useOverlayHistory';
import SafeChatMarkdown from './SafeChatMarkdown';
import type {
    ChatActionLink,
    ChatApiResponse,
    ChatOrderCard,
    ChatProductCard,
} from '@/lib/ai/chatbotTypes';
import styles from './AIChatbot.module.css';

interface UiChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    products?: ChatProductCard[];
    order?: ChatOrderCard | null;
    actions?: ChatActionLink[];
    suggestions?: string[];
}

const CHAT_STORAGE_KEY = 'valleycentia-ai-chat:v1';

let messageSeq = 0;
function nextMessageId(prefix: string): string {
    messageSeq += 1;
    return `${prefix}-${Date.now()}-${messageSeq}`;
}

function readStoredMessages(): UiChatMessage[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = window.sessionStorage.getItem(CHAT_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .filter(
                (item): item is UiChatMessage =>
                    Boolean(item) &&
                    typeof item === 'object' &&
                    (item.role === 'user' || item.role === 'assistant') &&
                    typeof item.content === 'string' &&
                    typeof item.id === 'string'
            )
            .slice(-24);
    } catch {
        return [];
    }
}

function persistMessages(messages: UiChatMessage[]): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-24)));
    } catch {
        // Ignore quota / privacy mode storage failures
    }
}

export default function AIChatbot() {
    const pathname = usePathname() || '/';
    const { items: cartItems, totalItems: cartCount, totalPrice: cartSubtotal, addToCart } = useCart();
    const { user } = useAuth();
    const { showToast } = useToast();

    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<UiChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

    const launcherRef = useRef<HTMLButtonElement | null>(null);
    const inputRef = useRef<HTMLTextAreaElement | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const isSendingRef = useRef(false);
    const requestEpochRef = useRef(0);
    const hasLoadedStorageRef = useRef(false);
    const messagesRef = useRef<UiChatMessage[]>([]);

    useEffect(() => {
        messagesRef.current = messages;
        if (hasLoadedStorageRef.current) {
            persistMessages(messages);
        }
    }, [messages]);

    // Hydrate session chat history cleanly outside synchronous effect body
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            hasLoadedStorageRef.current = true;
            const restored = readStoredMessages();
            if (restored.length > 0) {
                setMessages(restored);
            }
        });
        return () => cancelAnimationFrame(frame);
    }, []);

    // Cleanup any pending fetch when unmounting
    useEffect(() => {
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, []);

    const closePanel = useCallback(() => {
        setIsOpen(false);
    }, []);

    const { closeForNavigation } = useOverlayHistory({
        overlayId: 'ai-chatbot-panel',
        isOpen,
        onClose: closePanel,
        triggerRef: launcherRef,
    });

    const isOpenRef = useRef(isOpen);
    const prevPathnameRef = useRef(pathname);
    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    useEffect(() => {
        if (prevPathnameRef.current !== pathname) {
            prevPathnameRef.current = pathname;
            if (isOpenRef.current) {
                closeForNavigation();
            }
        }
    }, [pathname, closeForNavigation]);

    // Focus input when opened & scroll to latest message
    useEffect(() => {
        if (!isOpen) return;
        const t = setTimeout(() => {
            inputRef.current?.focus();
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 40);
        return () => clearTimeout(t);
    }, [isOpen, messages.length, loading]);

    // Escape closes panel
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                setIsOpen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen]);

    const currentProductSlug = pathname.startsWith('/product/')
        ? pathname.slice('/product/'.length).split('/')[0] || null
        : null;

    const shouldRaiseLauncher =
        pathname.startsWith('/product/') || pathname.startsWith('/checkout') || pathname.startsWith('/cart');

    const defaultPrompts = currentProductSlug
        ? [
            'What are the key ingredients in this product?',
            'How do I use this in a daily routine?',
            'Are there any active coupon codes?',
            'Calculate 20% off ৳1,500',
        ]
        : [
            'Build an AM/PM oily & acne skin routine',
            'Show hair fall products under ৳1,500',
            'Are there any active promo codes?',
            'How much is delivery & free shipping?',
        ];

    const sendMessage = useCallback(async (rawText: string) => {
        const trimmed = rawText.trim().slice(0, 1000);
        if (!trimmed || isSendingRef.current) return;

        isSendingRef.current = true;
        setError(null);
        setLastFailedPrompt(null);
        setInput('');

        const userMsg: UiChatMessage = {
            id: nextMessageId('u'),
            role: 'user',
            content: trimmed,
        };

        const priorHistory = messagesRef.current.slice(-10).map(m => ({
            role: m.role,
            content: m.content,
        }));

        setMessages(prev => [...prev, userMsg]);
        setLoading(true);

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const requestEpoch = ++requestEpochRef.current;

        try {
            const res = await fetch('/api/ai-chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: trimmed,
                    history: priorHistory,
                    pageContext: {
                        pathname,
                        productSlug: currentProductSlug,
                        cartCount,
                        cartSubtotal,
                        cartItemNames: cartItems.slice(0, 6).map(i => i.name),
                    },
                }),
                signal: controller.signal,
            });

            let data: Partial<ChatApiResponse> & { error?: string } = {};
            try {
                data = (await res.json()) as Partial<ChatApiResponse> & { error?: string };
            } catch {
                data = {};
            }

            if (requestEpoch !== requestEpochRef.current) return;

            if (!res.ok || !data.reply) {
                throw new Error(data.error || 'Unable to reach Centia AI right now. Please try again.');
            }

            const assistantMsg: UiChatMessage = {
                id: nextMessageId('a'),
                role: 'assistant',
                content: data.reply,
                products: Array.isArray(data.products) ? data.products : [],
                order: data.order || null,
                actions: Array.isArray(data.actions) ? data.actions : [],
                suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
            };
            setMessages(prev => [...prev, assistantMsg]);
        } catch (err) {
            if (requestEpoch !== requestEpochRef.current) return;
            if (err instanceof DOMException && err.name === 'AbortError') {
                setError('Response cancelled.');
            } else {
                const errMsg = err instanceof Error ? err.message : 'Network error. Please retry.';
                setError(errMsg);
                setLastFailedPrompt(trimmed);
            }
        } finally {
            if (requestEpoch === requestEpochRef.current) {
                isSendingRef.current = false;
                abortControllerRef.current = null;
                setLoading(false);
            }
        }
    }, [pathname, currentProductSlug, cartCount, cartSubtotal, cartItems]);

    const handleStopRequest = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
    };

    const handleClearChat = () => {
        requestEpochRef.current += 1;
        isSendingRef.current = false;
        setLoading(false);
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
        }
        setMessages([]);
        setError(null);
        setLastFailedPrompt(null);
        persistMessages([]);
    };

    const handleAddProductToCart = (product: ChatProductCard) => {
        if (!product.inStock) {
            showToast('This item is currently out of stock', 'error');
            return;
        }
        addToCart({
            id: product.id,
            slug: product.slug,
            name: product.name,
            image: product.image || '/no-image.svg',
            price: product.price,
            originalPrice: product.originalPrice ?? undefined,
            size: product.defaultSize,
            stockQuantity: product.stockQuantity,
        }, 1);
    };

    const handleFormSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        void sendMessage(input);
    };

    const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void sendMessage(input);
        }
    };

    return (
        <>
            {/* Floating Launcher */}
            <div className={`${styles.launcherWrap} ${shouldRaiseLauncher ? styles.launcherWrapRaised : ''}`}>
                <button
                    ref={launcherRef}
                    type="button"
                    className={styles.launcherBtn}
                    onClick={() => setIsOpen(o => !o)}
                    aria-label={isOpen ? 'Close Centia AI Assistant' : 'Open Centia AI Assistant'}
                    aria-expanded={isOpen}
                    aria-controls="centia-ai-chat-panel"
                >
                    <span className={styles.launcherBadgeIcon} aria-hidden="true">
                        {isOpen ? <X size={16} /> : <Sparkles size={16} />}
                    </span>
                    <span className={styles.launcherLabel}>{isOpen ? 'Close AI' : 'Ask Centia AI'}</span>
                </button>
            </div>

            {isOpen && (
                <>
                    <div
                        className={styles.panelBackdrop}
                        onClick={closePanel}
                        aria-hidden="true"
                    />

                    <section
                        id="centia-ai-chat-panel"
                        className={styles.chatPanel}
                        role="dialog"
                        aria-label="Centia AI Storefront Assistant"
                    >
                        {/* Header */}
                        <header className={styles.panelHeader}>
                            <div className={styles.headerIdentity}>
                                <div className={styles.headerAvatar} aria-hidden="true">
                                    <Bot size={18} />
                                </div>
                                <div style={{ minWidth: 0 }}>
                                    <div className={styles.headerTitle}>
                                        Centia AI
                                        <span className={styles.statusDot} title="Online" />
                                    </div>
                                    <div className={styles.headerSubtitle}>
                                        {user ? `Helping ${user.displayName || user.fullName || user.email}` : 'Products · Routines · Orders · Any Query'}
                                    </div>
                                </div>
                            </div>

                            <div className={styles.headerActions}>
                                <button
                                    type="button"
                                    className={styles.iconBtn}
                                    onClick={handleClearChat}
                                    aria-label="Clear conversation"
                                    title="Clear conversation"
                                >
                                    <Trash2 size={14} />
                                </button>
                                <button
                                    type="button"
                                    className={styles.iconBtn}
                                    onClick={closePanel}
                                    aria-label="Close chat"
                                    title="Close (Esc)"
                                >
                                    <X size={15} />
                                </button>
                            </div>
                        </header>

                        {/* Messages Body */}
                        <div className={styles.messagesArea}>
                            {messages.length === 0 && (
                                <div className={styles.welcomeBox}>
                                    <div className={styles.welcomeTitle}>Ask Centia AI anything</div>
                                    <div className={styles.welcomeDesc}>
                                        Find products in your BDT budget, build skincare/haircare routines, compare items, check ingredients, inspect coupons & rewards, or track orders.
                                    </div>
                                    <div className={styles.quickPromptsGrid}>
                                        {defaultPrompts.map(prompt => (
                                            <button
                                                key={prompt}
                                                type="button"
                                                className={styles.chipBtn}
                                                disabled={loading}
                                                onClick={() => void sendMessage(prompt)}
                                            >
                                                {prompt}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {messages.map((msg, idx) => (
                                msg.role === 'user' ? (
                                    <div key={msg.id} className={styles.msgRowUser}>
                                        <div className={styles.bubbleUser}>{msg.content}</div>
                                    </div>
                                ) : (
                                    <div key={msg.id} className={styles.msgRowBot}>
                                        <div className={styles.bubbleBot}>
                                            <SafeChatMarkdown content={msg.content} onNavigate={closeForNavigation} />
                                        </div>

                                        {msg.order && (
                                            <div className={styles.orderCard}>
                                                <div className={styles.orderRow}>
                                                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                                        <Package size={13} color="#e2c992" /> #{msg.order.orderNumber}
                                                    </strong>
                                                    <span className={styles.statusBadge}>{msg.order.status.replace(/_/g, ' ')}</span>
                                                </div>
                                                <div className={styles.orderRow} style={{ color: '#a1a1aa' }}>
                                                    <span>{msg.order.itemCount} item(s) · Payment: {msg.order.paymentStatus}</span>
                                                    <strong style={{ color: '#fafafa' }}>৳{msg.order.total.toLocaleString()}</strong>
                                                </div>
                                                {msg.order.trackingNumber && (
                                                    <div style={{ color: '#d4d4d8' }}>
                                                        Tracking: <code>{msg.order.trackingNumber}</code>
                                                    </div>
                                                )}
                                                <div className={styles.actionsRow}>
                                                    <Link
                                                        href={`/track?order=${encodeURIComponent(msg.order.orderNumber)}`}
                                                        onClick={closeForNavigation}
                                                        className={styles.actionLink}
                                                    >
                                                        View Timeline <ExternalLink size={11} />
                                                    </Link>
                                                </div>
                                            </div>
                                        )}

                                        {msg.products && msg.products.length > 0 && (
                                            <div className={styles.productCardsList}>
                                                {msg.products.map(prod => {
                                                    const effective = prod.couponPrice && prod.couponPrice > 0 ? prod.couponPrice : prod.price;
                                                    return (
                                                        <div key={prod.id} className={styles.productCard}>
                                                            <Link
                                                                href={`/product/${prod.slug}`}
                                                                onClick={closeForNavigation}
                                                                className={styles.productImgLink}
                                                            >
                                                                <img
                                                                    src={prod.image || '/no-image.svg'}
                                                                    alt={prod.name}
                                                                    className={styles.productImg}
                                                                    onError={(e) => {
                                                                        const target = e.currentTarget;
                                                                        if (!target.src.endsWith('/no-image.svg')) {
                                                                            target.src = '/no-image.svg';
                                                                        }
                                                                    }}
                                                                />
                                                            </Link>
                                                            <div className={styles.productBody}>
                                                                <Link
                                                                    href={`/product/${prod.slug}`}
                                                                    onClick={closeForNavigation}
                                                                    className={styles.productName}
                                                                >
                                                                    {prod.name}
                                                                </Link>
                                                                <div className={styles.productMeta}>
                                                                    <span className={styles.productPrice}>৳{effective.toLocaleString()}</span>
                                                                    {prod.brand && <span>{prod.brand}</span>}
                                                                    <span>★ {prod.rating.toFixed(1)}</span>
                                                                </div>
                                                            </div>
                                                            <div className={styles.productActions}>
                                                                <button
                                                                    type="button"
                                                                    className={styles.addCartBtn}
                                                                    disabled={!prod.inStock}
                                                                    onClick={() => handleAddProductToCart(prod)}
                                                                >
                                                                    <ShoppingBag size={11} />
                                                                    {prod.inStock ? 'Add' : 'Out'}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {msg.actions && msg.actions.length > 0 && (
                                            <div className={styles.actionsRow}>
                                                {msg.actions.map(act => (
                                                    <Link
                                                        key={`${act.href}-${act.label}`}
                                                        href={act.href}
                                                        onClick={closeForNavigation}
                                                        className={styles.actionLink}
                                                    >
                                                        {act.label} <ExternalLink size={11} />
                                                    </Link>
                                                ))}
                                            </div>
                                        )}

                                        {idx === messages.length - 1 && msg.suggestions && msg.suggestions.length > 0 && (
                                            <div className={styles.quickPromptsGrid}>
                                                {msg.suggestions.map(sugg => (
                                                    <button
                                                        key={sugg}
                                                        type="button"
                                                        className={styles.chipBtn}
                                                        disabled={loading}
                                                        onClick={() => void sendMessage(sugg)}
                                                    >
                                                        {sugg}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )
                            ))}

                            {loading && (
                                <div className={styles.typingRow}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <Loader2 size={14} className="animate-spin" color="#e2c992" />
                                        Centia AI is thinking...
                                    </span>
                                    <button type="button" className={styles.stopBtn} onClick={handleStopRequest}>
                                        Stop
                                    </button>
                                </div>
                            )}

                            {error && (
                                <div className={styles.errorBanner} role="alert">
                                    <span>{error}</span>
                                    {lastFailedPrompt && (
                                        <button
                                            type="button"
                                            className={styles.retryBtn}
                                            onClick={() => void sendMessage(lastFailedPrompt)}
                                        >
                                            Retry
                                        </button>
                                    )}
                                </div>
                            )}

                            <div ref={messagesEndRef} />
                        </div>

                        {/* Composer */}
                        <form className={styles.composer} onSubmit={handleFormSubmit}>
                            <textarea
                                ref={inputRef}
                                className={styles.textarea}
                                placeholder="Ask anything about products, skin/hair, orders..."
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                onKeyDown={handleTextareaKeyDown}
                                rows={1}
                                maxLength={1000}
                                aria-label="Chat message input"
                            />
                            <button
                                type="submit"
                                className={styles.sendBtn}
                                disabled={loading || !input.trim()}
                                aria-label="Send message"
                            >
                                {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                            </button>
                        </form>
                    </section>
                </>
            )}
        </>
    );
}
