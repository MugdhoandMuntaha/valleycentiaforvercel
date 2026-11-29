'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { getWishlist, addToWishlist, removeFromWishlist } from './db/queries';
import { useToast } from './ToastContext';

interface WishlistContextType {
    wishlist: string[];
    wishlistCount: number;
    isWishlisted: (productId: string) => boolean;
    toggleWishlist: (productId: string) => Promise<void>;
    loading: boolean;
}

const WishlistContext = createContext<WishlistContextType>({
    wishlist: [],
    wishlistCount: 0,
    isWishlisted: () => false,
    toggleWishlist: async () => { },
    loading: false,
});

const EMPTY_WISHLIST: string[] = [];

export function WishlistProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [wishlist, setWishlist] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const pendingToggleRef = useRef<Set<string>>(new Set());

    // Load wishlist when user logs in; derive empty list when logged out
    useEffect(() => {
        const userId = user?.id;
        if (!userId) {
            return;
        }

        let cancelled = false;
        queueMicrotask(() => {
            if (!cancelled) setLoading(true);
        });

        getWishlist(userId)
            .then((ids) => {
                if (!cancelled) {
                    setWishlist(ids);
                    setLoading(false);
                }
            })
            .catch(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [user?.id]);

    const activeWishlist = user?.id ? wishlist : EMPTY_WISHLIST;

    const isWishlisted = useCallback((productId: string) => {
        return activeWishlist.includes(productId);
    }, [activeWishlist]);

    const toggleWishlist = useCallback(async (productId: string) => {
        if (!user?.id) {
            showToast('Please sign in to add to wishlist', 'info');
            return;
        }
        if (pendingToggleRef.current.has(productId)) {
            return;
        }

        pendingToggleRef.current.add(productId);
        const wasWishlisted = activeWishlist.includes(productId);

        try {
            if (wasWishlisted) {
                setWishlist(prev => prev.filter(id => id !== productId));
                const { error } = await removeFromWishlist(user.id, productId);
                if (error) {
                    setWishlist(prev => (prev.includes(productId) ? prev : [...prev, productId]));
                    showToast('Could not update wishlist. Please try again.', 'error');
                } else {
                    showToast('Removed from wishlist', 'info');
                }
            } else {
                setWishlist(prev => (prev.includes(productId) ? prev : [...prev, productId]));
                const { error } = await addToWishlist(user.id, productId);
                if (error) {
                    setWishlist(prev => prev.filter(id => id !== productId));
                    showToast('Could not update wishlist. Please try again.', 'error');
                } else {
                    showToast('Added to wishlist ♥', 'success');
                }
            }
        } finally {
            pendingToggleRef.current.delete(productId);
        }
    }, [user, activeWishlist, showToast]);

    return (
        <WishlistContext.Provider value={{
            wishlist: activeWishlist,
            wishlistCount: activeWishlist.length,
            isWishlisted,
            toggleWishlist,
            loading: user?.id ? loading : false,
        }}>
            {children}
        </WishlistContext.Provider>
    );
}

export function useWishlist() {
    return useContext(WishlistContext);
}
