/* ─── Shared product type for all carousel sections ─── */

export interface ProductSize {
    id: string;
    label: string;
    ml: string | null;
    price: number;
    is_default: boolean;
    stockQuantity?: number;
    imageIds?: string[];
    primaryImageUrl?: string | null;
}

export interface SectionProduct {
    id: string;
    slug: string;
    image: string;
    title: string;
    subtitle?: string | null;
    description: string;
    price: number;
    originalPrice?: number;
    discountPercent?: number;
    couponPrice?: number;
    couponCode?: string;
    rating: number;
    reviewCount: string;
    badge?: string;
    badgeColor?: string;
    inStock?: boolean;
    stockQuantity?: number;
    sizes?: ProductSize[] | null;
}

/* ═══════════════════════════════════════════════════════
   BEST SELLERS
   ═══════════════════════════════════════════════════════ */

export const bestSellerProducts: SectionProduct[] = [
    {
        id: '1',
        slug: 'anti-dandruff-shampoo',
        image: 'https://images.unsplash.com/photo-1526947425960-945c6e72858f?w=400&q=80',
        title: 'Anti Dandruff Shampoo with Salicylic Acid & Biotin - 250 ml',
        description: 'Reduces Dandruff Up To 100% | Treats Itchy Scalp',
        price: 445,
        originalPrice: 484,
        discountPercent: 8,
        couponPrice: 359,
        couponCode: 'FLAT20',
        rating: 4.66,
        reviewCount: '1.4K',
        badge: 'Best Seller',
    },
    {
        id: '2',
        slug: 'rosemary-rice-water-spray',
        image: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=400&q=80',
        title: 'Rosemary & Rice Water Hair Growth Spray for Hair Growth &...',
        description: 'Promotes Hair Growth | Hair Fall Control',
        price: 375,
        originalPrice: 399,
        discountPercent: 6,
        couponPrice: 303,
        couponCode: 'FLAT20',
        rating: 4.78,
        reviewCount: '904',
        badge: 'Best Seller',
    },
    {
        id: '3',
        slug: 'exfoliating-body-wash',
        image: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=400&q=80',
        title: 'Exfoliating Body Wash with Lactic Acid & Salicylic Acid - 236 ml',
        description: 'Fades Tan | Removes Dead Skin | Treats Bumpy Skin',
        price: 359,
        originalPrice: 399,
        discountPercent: 10,
        couponPrice: 290,
        couponCode: 'FLAT20',
        rating: 4.67,
        reviewCount: '2.9K',
        badge: 'Best Seller',
    },
    {
        id: '4',
        slug: 'salicylic-acid-face-wash',
        image: 'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?w=400&q=80',
        title: '2% Salicylic Acid Face Wash for Acne & Oil Control - 100 ml',
        description: 'Removes Excess Oil & Dirt | Reduces Acne | Fades Acne Marks',
        price: 260,
        originalPrice: 299,
        discountPercent: 13,
        couponPrice: 210,
        couponCode: 'FLAT20',
        rating: 4.84,
        reviewCount: '501',
        badge: 'Best Seller',
    },
    {
        id: '5',
        slug: 'vitamin-c-brightening-serum',
        image: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=400&q=80',
        title: 'Vitamin C Brightening Serum with Hyaluronic Acid - 30 ml',
        description: 'Brightens Skin | Reduces Dark Spots | Deep Hydration',
        price: 499,
        originalPrice: 599,
        discountPercent: 17,
        couponPrice: 399,
        couponCode: 'FLAT20',
        rating: 4.72,
        reviewCount: '1.2K',
        badge: 'Best Seller',
    },
    {
        id: '6',
        slug: 'keratin-smooth-shampoo',
        image: 'https://images.unsplash.com/photo-1585232004423-244e0e6904e3?w=400&q=80',
        title: 'Keratin Smooth Shampoo for Frizz Control - 300 ml',
        description: 'Smoothens Hair | Controls Frizz | Adds Shine',
        price: 425,
        originalPrice: 499,
        discountPercent: 15,
        couponPrice: 340,
        couponCode: 'FLAT20',
        rating: 4.55,
        reviewCount: '678',
        badge: 'Best Seller',
    },
];

/* ═══════════════════════════════════════════════════════
   NEW LAUNCHES
   ═══════════════════════════════════════════════════════ */

export const newLaunchProducts: SectionProduct[] = [
    {
        id: '1',
        slug: 'rosemary-rice-water-spray',
        image: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=400&q=80',
        title: 'Fenugreek & Curry Leaves Hair Strengthening Spray - 200 ml',
        description: 'Strengthens Hair | Reduces Breakage',
        price: 399,
        couponPrice: 322,
        couponCode: 'FLAT20',
        rating: 4.71,
        reviewCount: '7',
        badge: 'New Launch',
    },
    {
        id: '2',
        slug: 'exfoliating-body-wash',
        image: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=400&q=80',
        title: 'Epsom Salt Body Wash with Lavender Oil & Aloe Vera - 236 ml',
        description: 'Relaxes muscle stiffness | Eases post-workout soreness | Calms & soothes...',
        price: 449,
        couponPrice: 363,
        couponCode: 'FLAT20',
        rating: 4.67,
        reviewCount: '6',
        badge: 'New Launch',
    },
    {
        id: '3',
        slug: 'salicylic-acid-face-wash',
        image: 'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?w=400&q=80',
        title: 'Oil Control Face Moisturizer with Niacinamide & Vitamin B5 - 100...',
        description: 'Controls Excess Oil & Sebum | Lightweight, Matte & Non-Greasy |...',
        price: 449,
        couponPrice: 363,
        couponCode: 'FLAT20',
        rating: 4.75,
        reviewCount: '8',
        badge: 'New Launch',
    },
    {
        id: '4',
        slug: 'vitamin-c-brightening-serum',
        image: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=400&q=80',
        title: '0.1% Retinol Night Cream for Fine Lines & Wrinkles - 30 gm',
        description: 'Reduces Fine Lines, Wrinkles & Sunspots | Boosts Collagen for...',
        price: 449,
        couponPrice: 363,
        couponCode: 'FLAT20',
        rating: 4.71,
        reviewCount: '7',
        badge: 'New Launch',
    },
    {
        id: '5',
        slug: 'anti-dandruff-shampoo',
        image: 'https://images.unsplash.com/photo-1526947425960-945c6e72858f?w=400&q=80',
        title: 'Tea Tree & Salicylic Acid Anti-Acne Face Serum - 30 ml',
        description: 'Fights Acne | Reduces Blemishes | Clears Pores',
        price: 399,
        couponPrice: 322,
        couponCode: 'FLAT20',
        rating: 4.80,
        reviewCount: '12',
        badge: 'New Launch',
    },
    {
        id: '6',
        slug: 'keratin-smooth-shampoo',
        image: 'https://images.unsplash.com/photo-1585232004423-244e0e6904e3?w=400&q=80',
        title: 'Argan Oil Deep Conditioning Hair Mask - 200 gm',
        description: 'Deep Nourishment | Repairs Damage | Adds Shine',
        price: 499,
        couponPrice: 399,
        couponCode: 'FLAT20',
        rating: 4.65,
        reviewCount: '9',
        badge: 'New Launch',
    },
];

/* ═══════════════════════════════════════════════════════
   POWER CARE DUOS
   ═══════════════════════════════════════════════════════ */

export const powerCareDuoProducts: SectionProduct[] = [
    {
        id: '1',
        slug: 'anti-dandruff-shampoo',
        image: 'https://images.unsplash.com/photo-1526947425960-945c6e72858f?w=400&q=80',
        title: 'Anti-Dandruff Shampoo (250 ml) & Conditioner (175 gm) Combo...',
        description: 'Reduces Dandruff Up to 100% | Treats Itchy Scalp | Controls Excess Oil',
        price: 849,
        originalPrice: 994,
        discountPercent: 15,
        couponPrice: 565,
        couponCode: 'FLAT35',
        rating: 4.58,
        reviewCount: '117',
        badge: 'Selling Fast',
        badgeColor: '#000000',
    },
    {
        id: '2',
        slug: 'rosemary-rice-water-spray',
        image: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=400&q=80',
        title: 'Anti-Hair Fall Shampoo (250 ml) & Conditioner (175 gm) Combo...',
        description: 'Reduces Breakage | Strengthens Hair | Enhances Smoothness',
        price: 849,
        originalPrice: 994,
        discountPercent: 15,
        couponPrice: 565,
        couponCode: 'FLAT35',
        rating: 4.65,
        reviewCount: '118',
        badge: 'Selling Fast',
        badgeColor: '#000000',
    },
    {
        id: '3',
        slug: 'exfoliating-body-wash',
        image: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=400&q=80',
        title: 'Exfoliating Body Wash with Lactic Acid & Salicylic Acid - 236 ml |...',
        description: 'Removes Dead Skin | Unclogs pores | Treats Bumpy Skin',
        price: 678,
        originalPrice: 798,
        discountPercent: 15,
        couponPrice: 515,
        couponCode: 'FLAT25',
        rating: 4.67,
        reviewCount: '2.9K',
        badge: 'Best Seller',
        badgeColor: '#000000',
    },
    {
        id: '4',
        slug: 'vitamin-c-brightening-serum',
        image: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=400&q=80',
        title: 'Rosemary & Rice Water Hair Growth Spray - 200 ml | Pack of 2',
        description: 'Promotes Hair Growth | Hair Fall Control',
        price: 700,
        originalPrice: 798,
        discountPercent: 12,
        couponPrice: 532,
        couponCode: 'FLAT25',
        rating: 4.91,
        reviewCount: '520',
        badge: 'Trending',
        badgeColor: '#000000',
    },
    {
        id: '5',
        slug: 'salicylic-acid-face-wash',
        image: 'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?w=400&q=80',
        title: 'Daily Moisturizer & Sunscreen SPF 50+ Combo Pack',
        description: 'UV Protection | Deep Hydration | Non-Greasy Formula',
        price: 799,
        originalPrice: 950,
        discountPercent: 16,
        couponPrice: 599,
        couponCode: 'FLAT25',
        rating: 4.73,
        reviewCount: '340',
        badge: 'Selling Fast',
        badgeColor: '#000000',
    },
    {
        id: '6',
        slug: 'keratin-smooth-shampoo',
        image: 'https://images.unsplash.com/photo-1585232004423-244e0e6904e3?w=400&q=80',
        title: 'Keratin Shampoo & Hair Mask Repair Duo - 500 ml',
        description: 'Deep Repair | Smoothens Frizz | Restores Shine',
        price: 920,
        originalPrice: 1099,
        discountPercent: 16,
        couponPrice: 690,
        couponCode: 'FLAT25',
        rating: 4.60,
        reviewCount: '205',
        badge: 'Trending',
        badgeColor: '#000000',
    },
];
