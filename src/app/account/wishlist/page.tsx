'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Heart, ShoppingBag, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useWishlist } from '@/lib/WishlistContext';
import { getWishlistProducts } from '@/lib/db/queries';
import type { ProductCard as ProductCardType } from '@/lib/db/queries';
import ProductCard from '@/components/ProductCard';
import AccountPageHeading from '@/components/account/AccountPageHeading';

export default function AccountWishlistPage() {
    const { user } = useAuth();
    const { wishlistCount } = useWishlist();
    const [products, setProducts] = useState<ProductCardType[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const fetchWishlist = async () => {
            if (!user?.id) {
                if (active) setLoading(false);
                return;
            }
            try {
                const data = await getWishlistProducts(user.id);
                if (active) setProducts(data);
            } catch {
                if (active) setProducts([]);
            } finally {
                if (active) setLoading(false);
            }
        };

        fetchWishlist();
        return () => {
            active = false;
        };
    }, [user?.id, wishlistCount]);

    return (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <AccountPageHeading title={`My Wishlist${wishlistCount > 0 ? ` (${wishlistCount})` : ''}`} />

            <div style={{
                background: '#fff', borderRadius: 16, padding: '24px 28px',
                border: '1px solid #f0f0f0', boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            }}>
                {loading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0' }}>
                        <Loader2 size={28} color="#f5c518" style={{ animation: 'spin 1s linear infinite', marginBottom: 12 }} />
                        <span style={{ fontSize: 14, color: '#888' }}>Loading wishlist...</span>
                    </div>
                ) : products.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '48px 16px' }}>
                        <div style={{
                            width: 64, height: 64, borderRadius: '50%', background: '#fafafa',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
                        }}>
                            <Heart size={32} color="#ccc" />
                        </div>
                        <h2 style={{ fontSize: 16, fontWeight: 700, color: '#1a1a1a', margin: '0 0 6px' }}>Your wishlist is empty</h2>
                        <p style={{ fontSize: 13, color: '#999', margin: '0 0 20px', maxWidth: 360, marginInline: 'auto' }}>
                            Tap the heart icon on any product to save it to your personal wishlist.
                        </p>
                        <Link
                            href="/shop"
                            className="account-empty-btn"
                        >
                            <ShoppingBag size={14} /> Browse Catalog
                        </Link>
                    </div>
                ) : (
                    <div
                        className="account-wishlist-grid"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                            gap: 18,
                        }}
                    >
                        {products.map((product, index) => (
                            <ProductCard
                                key={product.id}
                                product={product}
                                index={index}
                                isCarousel={false}
                                showWishlist={true}
                            />
                        ))}
                    </div>
                )}
            </div>
        </motion.div>
    );
}

