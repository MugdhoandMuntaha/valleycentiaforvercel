"use server";

import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import WishlistItem from '@/lib/models/WishlistItem';
import Product from '@/lib/models/Product';
import { getVerifiedUserId } from '@/lib/serverSession';
import { attachCouponsToCards, mapProductsToCards } from './helpers';
import type { ProductCard } from './types';

async function resolveWishlistUserId(requestedUserId?: string): Promise<string | null> {
    const sessionUserId = await getVerifiedUserId();
    if (!sessionUserId) return null;
    if (requestedUserId && requestedUserId !== sessionUserId) {
        return null;
    }
    return sessionUserId;
}

export async function getWishlist(userId?: string): Promise<string[]> {
    const sessionUserId = await resolveWishlistUserId(userId);
    if (!sessionUserId) return [];

    await connectToDatabase();
    const items = await WishlistItem.find({ userId: sessionUserId }).lean();
    return items.map(item => String(item.productId));
}

export async function addToWishlist(userId: string, productId: string): Promise<{ error: string | null }> {
    const sessionUserId = await resolveWishlistUserId(userId);
    if (!sessionUserId) {
        return { error: 'Unauthorized: user session required' };
    }
    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
        return { error: 'Invalid product ID' };
    }

    await connectToDatabase();
    try {
        await WishlistItem.findOneAndUpdate(
            { userId: sessionUserId, productId },
            { userId: sessionUserId, productId },
            { upsert: true }
        );
        return { error: null };
    } catch (err) {
        console.error('Error adding to wishlist:', err);
        return { error: err instanceof Error ? err.message : 'Failed' };
    }
}

export async function removeFromWishlist(userId: string, productId: string): Promise<{ error: string | null }> {
    const sessionUserId = await resolveWishlistUserId(userId);
    if (!sessionUserId) {
        return { error: 'Unauthorized: user session required' };
    }
    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
        return { error: 'Invalid product ID' };
    }

    await connectToDatabase();
    try {
        await WishlistItem.deleteOne({ userId: sessionUserId, productId });
        return { error: null };
    } catch (err) {
        console.error('Error removing from wishlist:', err);
        return { error: err instanceof Error ? err.message : 'Failed' };
    }
}

export async function getWishlistProducts(userId?: string): Promise<ProductCard[]> {
    const sessionUserId = await resolveWishlistUserId(userId);
    if (!sessionUserId) return [];

    await connectToDatabase();
    const wishlistItems = await WishlistItem.find({ userId: sessionUserId }).lean();
    if (!wishlistItems.length) return [];

    const productIds = wishlistItems.map(w => w.productId);
    const products = await Product.find({
        _id: { $in: productIds },
        isActive: true,
        isDeleted: { $ne: true },
    })
        .populate('brandId', 'name slug')
        .populate('categoryId', 'name slug')
        .lean();

    return attachCouponsToCards(mapProductsToCards(products as unknown as Record<string, unknown>[]));
}
