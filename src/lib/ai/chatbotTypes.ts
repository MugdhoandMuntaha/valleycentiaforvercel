// Pure types, NLU classifiers, extractors, and safe math/history helpers for Centia AI Chatbot.
// Kept free of Next.js / Mongoose imports so unit tests can import directly under Node.js.

export type ChatMessageRole = 'user' | 'assistant';

export interface ChatHistoryItem {
    role: ChatMessageRole;
    content: string;
}

export interface ChatProductCard {
    id: string;
    slug: string;
    name: string;
    subtitle: string | null;
    brand: string | null;
    category: string | null;
    price: number;
    originalPrice: number | null;
    couponPrice: number | null;
    couponCode: string | null;
    rating: number;
    reviewCount: number;
    inStock: boolean;
    stockQuantity: number;
    image: string;
    defaultSize?: string;
}

export interface ChatOrderCard {
    orderNumber: string;
    status: string;
    paymentStatus: string;
    total: number;
    itemCount: number;
    createdAt: string;
    trackingNumber: string | null;
    trackingUrl: string | null;
    estimatedDelivery: string | null;
}

export interface ChatActionLink {
    label: string;
    href: string;
}

export interface ChatPageContext {
    pathname?: string;
    productSlug?: string | null;
    cartCount?: number;
    cartSubtotal?: number;
    cartItemNames?: string[];
}

export type ChatIntent =
    | 'order_tracking'
    | 'my_orders'
    | 'coupon'
    | 'rewards'
    | 'shipping'
    | 'returns'
    | 'payment'
    | 'authenticity'
    | 'contact'
    | 'cart_help'
    | 'routine'
    | 'comparison'
    | 'ingredient_science'
    | 'product_detail'
    | 'product_search'
    | 'math_calc'
    | 'greeting'
    | 'general_ai';

export interface IngredientKnowledgeEntry {
    key: string;
    name: string;
    aliases: string[];
    summary: string;
    bestFor: string[];
    caution: string;
}

export interface CurrentProductToolContext {
    id: string;
    slug: string;
    name: string;
    subtitle: string | null;
    brand: string | null;
    category: string | null;
    price: number;
    originalPrice: number | null;
    couponPrice: number | null;
    couponCode: string | null;
    rating: number;
    reviewCount: number;
    inStock: boolean;
    stockQuantity: number;
    description: string | null;
    howToUse: string | null;
    ingredients: string | null;
    sizes: string[];
    concerns: string[];
}

export interface CouponToolInfo {
    code: string;
    description: string | null;
    discountType: 'percentage' | 'fixed_amount' | 'free_shipping';
    discountValue: number;
    minimumOrderValue: number;
    maxDiscountAmount: number | null;
}

export interface StorePolicyToolInfo {
    shippingDhaka: number;
    shippingOutsideDhaka: number;
    freeShippingThreshold: number;
    contactEmail: string;
    contactPhone: string;
    storeName: string;
    aboutTagline: string | null;
}

export interface RewardsToolInfo {
    points: number;
    tier: string;
    nextTier: string | null;
    pointsToNextTier: number;
    pendingPoints: number;
}

export interface ChatToolContext {
    query: string;
    pageContext: ChatPageContext;
    isAuthenticated: boolean;
    budget: { minPrice?: number; maxPrice?: number };
    orderLookup: { orderNumber: string | null; phone: string | null };
    orderNeedsPhoneVerification: boolean;
    matchedOrder: ChatOrderCard | null;
    recentOrders: ChatOrderCard[];
    currentProduct: CurrentProductToolContext | null;
    products: ChatProductCard[];
    comparisonProducts: ChatProductCard[];
    coupons: CouponToolInfo[];
    storePolicy: StorePolicyToolInfo;
    rewards: RewardsToolInfo | null;
    ingredientMatches: IngredientKnowledgeEntry[];
    hasClinicalCaution: boolean;
    mathAnswer: string | null;
}

export interface ChatApiResponse {
    reply: string;
    engine: 'llm' | 'hybrid';
    provider?: string;
    intent: ChatIntent;
    products: ChatProductCard[];
    order: ChatOrderCard | null;
    actions: ChatActionLink[];
    suggestions: string[];
}

export const INGREDIENT_KNOWLEDGE_BASE: IngredientKnowledgeEntry[] = [
    {
        key: 'niacinamide',
        name: 'Niacinamide (Vitamin B3)',
        aliases: ['niacinamide', 'vitamin b3', 'b3'],
        summary: 'Strengthens the skin barrier, helps regulate excess sebum, calms redness, and gradually minimizes enlarged pores and post-acne marks.',
        bestFor: ['Oily & combination skin', 'Enlarged pores', 'Uneven tone', 'Compromised barrier'],
        caution: '2%–5% works gently for most skin types; 10% serums can tingle on very sensitive skin, so introduce every other day first.',
    },
    {
        key: 'salicylic-acid',
        name: 'Salicylic Acid (BHA)',
        aliases: ['salicylic', 'bha', 'beta hydroxy'],
        summary: 'Oil-soluble exfoliant that penetrates inside clogged pores to dissolve excess sebum, blackheads, whiteheads, and acne congestion.',
        bestFor: ['Acne-prone skin', 'Blackheads & clogged pores', 'Seborrheic/flaky scalp'],
        caution: 'Start 2–3 nights a week and avoid stacking on the exact same night as strong Retinol or AHA peels to prevent over-exfoliation.',
    },
    {
        key: 'vitamin-c',
        name: 'Vitamin C (Ascorbic Acid & Derivatives)',
        aliases: ['vitamin c', 'ascorbic', 'vit c', 'ethyl ascorbic'],
        summary: 'Antioxidant brightener that helps fade dark spots, boosts collagen support, and enhances UV protection when worn under morning sunscreen.',
        bestFor: ['Dark spots', 'Dullness', 'Early fine lines', 'Sun-damage support'],
        caution: 'L-Ascorbic Acid is best in AM before sunscreen; sensitive skin can try gentler derivatives like Sodium Ascorbyl Phosphate.',
    },
    {
        key: 'hyaluronic-acid',
        name: 'Hyaluronic Acid',
        aliases: ['hyaluronic', 'hyaluronate'],
        summary: 'Humectant that draws moisture into the upper skin layers for plumper hydration without heavy oiliness.',
        bestFor: ['Dehydrated skin', 'All skin types', 'Post-cleansing layering'],
        caution: 'Apply to slightly damp skin and seal with a moisturizer so it locks hydration in rather than pulling moisture out.',
    },
    {
        key: 'retinol',
        name: 'Retinol / Retinoids',
        aliases: ['retinol', 'retinoid', 'tretinoin', 'adapalene', 'retinal'],
        summary: 'Vitamin A derivative that accelerates cellular turnover for smoother texture, clearer pores, and long-term anti-aging firmness.',
        bestFor: ['Fine lines & wrinkles', 'Textured skin', 'Stubborn breakouts'],
        caution: 'Use only at night (PM), pea-sized amount, 2 nights/week initially, always with daily SPF 50+. Avoid retinoids during pregnancy or breastfeeding.',
    },
    {
        key: 'glycolic-acid',
        name: 'Glycolic Acid / AHA',
        aliases: ['glycolic', 'lactic acid', 'mandelic', 'aha'],
        summary: 'Water-soluble alpha hydroxy acid that gently resurfaces dull surface cells for brighter tone and smoother texture.',
        bestFor: ['Dull skin', 'Uneven tone', 'Rough texture'],
        caution: 'Use at night 1–3 times weekly and wear broad-spectrum sunscreen the next morning.',
    },
    {
        key: 'ceramide',
        name: 'Ceramides',
        aliases: ['ceramide', 'ceramides', 'barrier cream'],
        summary: 'Lipids naturally present in healthy skin that seal cracks in the moisture barrier and calm dryness or irritation.',
        bestFor: ['Dry or flaky skin', 'Sensitive/reactive skin', 'Over-exfoliated barrier recovery'],
        caution: 'Safe for daily AM and PM layering with almost any active ingredient.',
    },
    {
        key: 'sunscreen-uv',
        name: 'Broad-Spectrum UV Filters (SPF 30–50+)',
        aliases: ['spf', 'sunscreen', 'sunblock', 'pa++++', 'uv'],
        summary: 'Shields against UVA (aging & dark spots) and UVB (sunburn); essential in Bangladesh humidity to preserve results from every skincare active.',
        bestFor: ['Daily protection', 'Preventing dark spots', 'Anti-aging'],
        caution: 'Apply ~2 finger-lengths across face and neck 15 minutes before sun exposure and reapply every 2–3 hours outdoors.',
    },
    {
        key: 'rosemary',
        name: 'Rosemary & Caffeine Scalp Actives',
        aliases: ['rosemary', 'caffeine', 'biotin', 'redensyl', 'capixyl'],
        summary: 'Supports scalp micro-circulation and follicle nourishment to reduce breakage and promote fuller-looking hair over consistent 8–12 week use.',
        bestFor: ['Hair fall & thinning', 'Weak roots', 'Scalp revitalization'],
        caution: 'Dilute essential oils in a carrier oil or use formulated scalp serums/shampoos rather than applying raw essential oil directly.',
    },
    {
        key: 'anti-dandruff',
        name: 'Ketoconazole / Zinc Pyrithione / Tea Tree',
        aliases: ['ketoconazole', 'zinc pyrithione', 'tea tree', 'piroctone'],
        summary: 'Targets Malassezia yeast and excess scalp oil responsible for itching, flaking, and stubborn dandruff.',
        bestFor: ['Dandruff & flaky scalp', 'Itchy oily scalp'],
        caution: 'Leave medicated/anti-dandruff shampoo on the scalp for 3–5 minutes before rinsing; follow with conditioner on mid-lengths/ends only.',
    },
    {
        key: 'keratin',
        name: 'Keratin & Argan / Hair Repair Lipids',
        aliases: ['keratin', 'argan', 'peptide', 'peptides', 'collagen', 'onion'],
        summary: 'Coats and reinforces porous hair cuticles to tame frizz, reduce split ends, and restore softness and shine.',
        bestFor: ['Frizzy, heat-styled, or dry hair', 'Damaged strands'],
        caution: 'Focus hair masks and leave-in serums on mid-lengths and ends rather than heavy buildup on oily scalps.',
    },
];

const STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
    'i', 'me', 'my', 'we', 'our', 'you', 'your', 'they', 'their', 'it', 'its',
    'this', 'that', 'these', 'those', 'what', 'which', 'who', 'whom', 'whose',
    'where', 'when', 'why', 'how', 'can', 'could', 'would', 'should', 'will', 'do', 'does', 'did',
    'have', 'has', 'had', 'for', 'from', 'with', 'without', 'about', 'into', 'onto', 'of', 'in', 'on', 'at', 'to', 'by',
    'or', 'and', 'but', 'if', 'so', 'than', 'then', 'too', 'very', 'much', 'many', 'some', 'any', 'all', 'best', 'good', 'top',
    'please', 'plz', 'pls', 'hi', 'hello', 'hey', 'need', 'want', 'looking', 'find', 'show', 'suggest', 'recommend', 'tell', 'give',
    'product', 'products', 'item', 'items', 'buy', 'shop', 'store', 'valleycentia', 'under', 'below', 'above', 'over', 'between',
    'price', 'tk', 'taka', 'bdt', 'erp', 'ki', 'amar', 'ami', 'kono', 'valo', 'bhalo', 'lagbe', 'chai', 'daam', 'dam', 'koto',
]);

function parseNumericToken(raw: string): number | null {
    const cleaned = raw.replace(/,/g, '').trim();
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num <= 0 || num > 1_000_000) return null;
    return Math.round(num);
}

/**
 * Extract numeric BDT price bounds from natural-language queries (English + Banglish).
 */
export function extractBudgetRange(query: string): { minPrice?: number; maxPrice?: number } {
    if (!query || typeof query !== 'string') return {};
    const q = query.toLowerCase();

    // "between 500 and 1200" or "500 - 1500" or "500 to 1500"
    const betweenMatch =
        q.match(/\b(?:between|from)\s*(?:৳|tk|bdt)?\s*([\d,]+)\s*(?:and|to|-)\s*(?:৳|tk|bdt)?\s*([\d,]+)/i) ||
        q.match(/(?:৳|tk|bdt)?\s*([\d,]+)\s*(?:-|to)\s*(?:৳|tk|bdt)?\s*([\d,]+)\s*(?:tk|taka|bdt)?\b/i);

    if (betweenMatch) {
        const first = parseNumericToken(betweenMatch[1]);
        const second = parseNumericToken(betweenMatch[2]);
        if (first !== null && second !== null) {
            return first <= second
                ? { minPrice: first, maxPrice: second }
                : { minPrice: second, maxPrice: first };
        }
    }

    // Upper bound: under / below / max / less than / within / Bangla "takar niche" / "er moddhe" / "kom"
    const upperMatch =
        q.match(/\b(?:under|below|less\s+than|max|maximum|upto|up\s+to|within|budget)\s*(?:of|:)?\s*(?:৳|tk|taka|takar|bdt)?\s*([\d,]+)/i) ||
        q.match(/(?:৳|tk|taka|takar|bdt)?\s*([\d,]+)\s*(?:tk|taka|takar|bdt)?\s*(?:er\s+)?(?:niche|moddhe|vitore|bhitore|kom|or\s+less|below|under)\b/i);

    if (upperMatch) {
        const maxPrice = parseNumericToken(upperMatch[1]);
        if (maxPrice !== null) {
            return { maxPrice };
        }
    }

    // Lower bound: above / over / min / more than
    const lowerMatch = q.match(/\b(?:above|over|more\s+than|min|minimum|at\s+least)\s*(?:৳|tk|taka|bdt)?\s*([\d,]+)/i);
    if (lowerMatch) {
        const minPrice = parseNumericToken(lowerMatch[1]);
        if (minPrice !== null) {
            return { minPrice };
        }
    }

    return {};
}

/**
 * Extract order number (e.g. VC-2811-123456) and Bangladesh mobile phone number.
 */
export function extractOrderLookup(query: string): { orderNumber: string | null; phone: string | null } {
    if (!query || typeof query !== 'string') return { orderNumber: null, phone: null };

    const orderMatch = query.match(/\b(VC-[A-Z0-9]{2,}(?:-[A-Z0-9]+)*)\b/i);
    const phoneMatch = query.match(/(?:\+?880[-\s]?|0)1[3-9]\d{2}[-\s]?\d{6}\b/);

    return {
        orderNumber: orderMatch ? orderMatch[1].toUpperCase() : null,
        phone: phoneMatch ? phoneMatch[0].replace(/[\s-]/g, '') : null,
    };
}

/**
 * Sanitize client-provided conversation history to prevent prompt/role injection and unbounded payloads.
 */
export function sanitizeChatHistory(raw: unknown): ChatHistoryItem[] {
    if (!Array.isArray(raw)) return [];
    const cleaned: ChatHistoryItem[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const role = (item as { role?: unknown }).role;
        const content = (item as { content?: unknown }).content;
        if (role !== 'user' && role !== 'assistant') continue;
        if (typeof content !== 'string') continue;
        const trimmed = content.trim();
        if (!trimmed) continue;
        cleaned.push({
            role,
            content: trimmed.slice(0, 1000),
        });
    }
    return cleaned.slice(-12);
}

// Recursive-descent math evaluator for arithmetic strings containing ONLY numbers, parentheses, and +-*/
function evaluateArithmeticTokens(expr: string): number | null {
    const cleaned = expr.replace(/\s+/g, '');
    if (!cleaned || cleaned.length > 80 || !/^[0-9+\-*/().]+$/.test(cleaned)) {
        return null;
    }

    let pos = 0;

    function parseExpression(): number | null {
        let value = parseTerm();
        if (value === null) return null;
        while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
            const op = cleaned[pos++];
            const rhs = parseTerm();
            if (rhs === null) return null;
            value = op === '+' ? value + rhs : value - rhs;
        }
        return value;
    }

    function parseTerm(): number | null {
        let value = parseFactor();
        if (value === null) return null;
        while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/')) {
            const op = cleaned[pos++];
            const rhs = parseFactor();
            if (rhs === null) return null;
            if (op === '/') {
                if (rhs === 0) return null;
                value /= rhs;
            } else {
                value *= rhs;
            }
        }
        return value;
    }

    function parseFactor(): number | null {
        if (pos >= cleaned.length) return null;
        if (cleaned[pos] === '+') {
            pos++;
            return parseFactor();
        }
        if (cleaned[pos] === '-') {
            pos++;
            const val = parseFactor();
            return val === null ? null : -val;
        }
        if (cleaned[pos] === '(') {
            pos++;
            const inner = parseExpression();
            if (inner === null || cleaned[pos] !== ')') return null;
            pos++;
            return inner;
        }
        const start = pos;
        let sawDigit = false;
        let sawDot = false;
        while (pos < cleaned.length) {
            const ch = cleaned[pos];
            if (ch >= '0' && ch <= '9') {
                sawDigit = true;
                pos++;
            } else if (ch === '.' && !sawDot) {
                sawDot = true;
                pos++;
            } else {
                break;
            }
        }
        if (!sawDigit) return null;
        const parsed = Number(cleaned.slice(start, pos));
        return Number.isFinite(parsed) ? parsed : null;
    }

    const result = parseExpression();
    if (result === null || pos !== cleaned.length || !Number.isFinite(result)) {
        return null;
    }
    return Math.round(result * 100) / 100;
}

/**
 * Safely evaluates simple math & discount queries (e.g. "20% off 1450", "1200 + 80") without eval().
 */
export function tryEvaluateSimpleMath(query: string): string | null {
    if (!query || typeof query !== 'string') return null;
    const trimmed = query.trim();
    if (!trimmed) return null;

    // Pattern 1: "20% off 1500" / "15% discount on 1200"
    const offMatch = trimmed.match(/([\d,.]+)\s*%\s*(?:off|discount(?:\s+on)?)\s*(?:৳|tk|bdt)?\s*([\d,.]+)/i);
    if (offMatch) {
        const pct = Number(offMatch[1].replace(/,/g, ''));
        const base = Number(offMatch[2].replace(/,/g, ''));
        if (Number.isFinite(pct) && Number.isFinite(base) && pct >= 0 && pct <= 100 && base >= 0) {
            const saved = Math.round(base * (pct / 100) * 100) / 100;
            const finalAmt = Math.round((base - saved) * 100) / 100;
            return `${pct}% off ৳${base.toLocaleString()} saves **৳${saved.toLocaleString()}**, making the final amount **৳${finalAmt.toLocaleString()}**.`;
        }
    }

    // Pattern 2: "20% of 1500"
    const ofMatch = trimmed.match(/([\d,.]+)\s*%\s*of\s*(?:৳|tk|bdt)?\s*([\d,.]+)/i);
    if (ofMatch) {
        const pct = Number(ofMatch[1].replace(/,/g, ''));
        const base = Number(ofMatch[2].replace(/,/g, ''));
        if (Number.isFinite(pct) && Number.isFinite(base) && base >= 0) {
            const value = Math.round(base * (pct / 100) * 100) / 100;
            return `${pct}% of ${base.toLocaleString()} is **${value.toLocaleString()}**.`;
        }
    }

    // Pattern 3: Pure arithmetic or "what is 1200 + 80" / "calculate (500 * 2) - 100"
    const stripped = trimmed
        .replace(/^(?:calculate|calc|compute|what\s+is|whats|evaluate)\s+/i, '')
        .replace(/\?+$/, '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/,/g, '')
        .trim();

    if (!/[+\-*/]/.test(stripped)) return null;
    if (/^\d{1,4}[-]\d{1,5}$/.test(stripped)) {
        // Avoid treating plain budget ranges like "500-1200" as subtraction unless "calculate" was requested
        if (!/^(?:calculate|calc|compute|what\s+is|whats|evaluate)/i.test(trimmed)) {
            return null;
        }
    }

    const result = evaluateArithmeticTokens(stripped);
    if (result === null) return null;
    return `\`${stripped}\` = **${result.toLocaleString()}**`;
}

export interface BeautySignals {
    keywords: string[];
    categories: string[];
    concerns: string[];
    sort: 'price-low' | 'top-rated' | 'newest' | undefined;
    isHairCare: boolean;
    isSkinCare: boolean;
    isSunCare: boolean;
}

const CONCERN_SYNONYMS: Array<[RegExp, string]> = [
    [/\b(hair\s*fall|hairfall|chul\s*pora|thinning|hair\s*loss|balding)\b/i, 'hair-fall'],
    [/\b(dandruff|khushki|flaky\s*scalp|itchy\s*scalp|flakes)\b/i, 'dandruff'],
    [/\b(acne|pimple|pimples|breakout|breakouts|brono|blackhead|whitehead|blemish)\b/i, 'acne'],
    [/\b(dark\s*spot|dark\s*spots|pigmentation|hyperpigmentation|kalo\s*dag|melasma|uneven\s*tone|brighten|glow)\b/i, 'dark-spots'],
    [/\b(sun|sunburn|uv|spf|tan|sunscreen|sunblock|rod)\b/i, 'sun-protection'],
    [/\b(aging|anti[-\s]*aging|wrinkle|wrinkles|fine\s*lines|firmness)\b/i, 'anti-aging'],
    [/\b(dry|dryness|dehydrat|flaky|shukna|moistur)\b/i, 'dryness'],
    [/\b(oily|oil\s*control|sebum|greasy|teltele|pore|pores)\b/i, 'oily-skin'],
    [/\b(frizz|frizzy|damaged\s*hair|split\s*ends|rukho)\b/i, 'frizz'],
];

const CATEGORY_SYNONYMS: Array<[RegExp, string]> = [
    [/\b(shampoo|shampo)\b/i, 'shampoo'],
    [/\b(conditioner)\b/i, 'conditioner'],
    [/\b(hair\s*oil|chuler\s*tel)\b/i, 'hair-oil'],
    [/\b(hair\s*serum)\b/i, 'hair-serum'],
    [/\b(hair\s*mask)\b/i, 'hair-mask'],
    [/\b(face\s*wash|facewash|cleanser)\b/i, 'face-wash'],
    [/\b(moisturizer|moisturiser|cream|lotion|gel\s*cream)\b/i, 'moisturizer'],
    [/\b(serum)\b/i, 'serum'],
    [/\b(toner)\b/i, 'toner'],
    [/\b(face\s*mask|sheet\s*mask|clay\s*mask)\b/i, 'face-mask'],
    [/\b(sunscreen|sunblock|spf)\b/i, 'sunscreen'],
    [/\b(after[-\s]*sun)\b/i, 'after-sun'],
    [/\b(lip\s*spf|lip\s*balm)\b/i, 'lip-spf'],
    [/\b(roll[-\s]*on|deodorant)\b/i, 'roll-on'],
];

export function extractBeautySignals(query: string): BeautySignals {
    const q = (query || '').toLowerCase();
    const concerns: string[] = [];
    const categories: string[] = [];

    for (const [pattern, slug] of CONCERN_SYNONYMS) {
        if (pattern.test(q) && !concerns.includes(slug)) {
            concerns.push(slug);
        }
    }

    for (const [pattern, slug] of CATEGORY_SYNONYMS) {
        if (pattern.test(q) && !categories.includes(slug)) {
            categories.push(slug);
        }
    }

    // Remove bare 'serum' if user specifically asked for 'hair-serum' only
    if (categories.includes('hair-serum') && !/\b(face\s*serum|vitamin\s*c\s*serum|niacinamide\s*serum)\b/i.test(q)) {
        const idx = categories.indexOf('serum');
        if (idx !== -1 && categories.length > 1) {
            categories.splice(idx, 1);
        }
    }

    let sort: BeautySignals['sort'];
    if (/\b(cheapest|lowest\s*price|budget|affordable|kom\s*dam)\b/i.test(q)) {
        sort = 'price-low';
    } else if (/\b(best|top\s*rated|popular|bestseller|best\s*seller|highest\s*rated|most\s*reviewed)\b/i.test(q)) {
        sort = 'top-rated';
    } else if (/\b(new|newest|latest|recent|just\s*arrived)\b/i.test(q)) {
        sort = 'newest';
    }

    const words = q
        .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
        .split(/\s+/)
        .map(w => w.trim())
        .filter(w => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

    const keywords = Array.from(new Set(words)).slice(0, 8);

    const isHairCare = /\b(hair|scalp|chul|shampoo|conditioner|dandruff|frizz|hairfall|keratin|rosemary|onion)\b/i.test(q);
    const isSunCare = /\b(sunscreen|sunblock|spf|uv|sun\s*care|sunburn|tan)\b/i.test(q);
    const isSkinCare = /\b(skin|face|acne|pimple|serum|moistur|cleanser|facewash|toner|dark\s*spot|pore|oily|dry|glow)\b/i.test(q);

    return { keywords, categories, concerns, sort, isHairCare, isSkinCare, isSunCare };
}

export function findIngredientKnowledge(query: string): IngredientKnowledgeEntry[] {
    if (!query || typeof query !== 'string') return [];
    const q = query.toLowerCase();
    return INGREDIENT_KNOWLEDGE_BASE.filter(entry =>
        entry.aliases.some(alias => {
            const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp(`\\b${escaped}\\b`, 'i').test(q);
        })
    );
}

export function hasClinicalCautionSignals(query: string): boolean {
    if (!query || typeof query !== 'string') return false;
    return /\b(pregnant|pregnancy|breastfeeding|nursing|eczema|psoriasis|severe\s*cystic|allergic\s*reaction|chemical\s*burn|bleeding|prescription)\b/i.test(query);
}

export function detectChatIntents(
    query: string,
    pageContext?: ChatPageContext
): { primary: ChatIntent; secondary: ChatIntent[] } {
    const q = (query || '').trim().toLowerCase();
    const secondary: ChatIntent[] = [];
    const { orderNumber } = extractOrderLookup(query);
    const ingredientMatches = findIngredientKnowledge(query);
    const mathVal = tryEvaluateSimpleMath(query);
    const signals = extractBeautySignals(query);
    const budget = extractBudgetRange(query);

    const add = (intent: ChatIntent) => {
        if (!secondary.includes(intent)) secondary.push(intent);
    };

    if (orderNumber || /\b(track\s*(?:my\s*)?order|order\s*status|where\s*is\s*my\s*order|parcel|consignment|delivery\s*status|courier\s*status)\b/i.test(q)) {
        add('order_tracking');
    }
    if (/\b(my\s*orders|order\s*history|past\s*orders|recent\s*orders|last\s*order)\b/i.test(q)) {
        add('my_orders');
    }
    if (/\b(coupon|coupons|promo|promo\s*code|voucher|discount\s*code|offer|offers|deal)\b/i.test(q)) {
        add('coupon');
    }
    if (/\b(reward|rewards|points|tier|bronze|silver|gold|diamond|platinum|vip|centia\s*code\s*black|loyalty)\b/i.test(q)) {
        add('rewards');
    }
    if (/\b(shipping|delivery\s*charge|delivery\s*fee|free\s*shipping|dhaka|outside\s*dhaka|how\s*long\s*does\s*delivery|shipping\s*time)\b/i.test(q)) {
        add('shipping');
    }
    if (/\b(return|returns|refund|exchange|damaged|broken\s*item|wrong\s*item|cancel\s*order)\b/i.test(q)) {
        add('returns');
    }
    if (/\b(payment|pay|cod|cash\s*on\s*delivery|bkash|nagad|rocket|card|sslcommerz|online\s*pay)\b/i.test(q)) {
        add('payment');
    }
    if (/\b(authentic|original|fake|genuine|real\s*or\s*fake|seal|barcode)\b/i.test(q)) {
        add('authenticity');
    }
    if (/\b(contact|support|customer\s*care|phone\s*number|email|helpline|office|address|whatsapp)\b/i.test(q)) {
        add('contact');
    }
    if (/\b(cart|bag|checkout|my\s*bag|my\s*cart)\b/i.test(q)) {
        add('cart_help');
    }
    if (/\b(routine|regimen|step\s*by\s*step|am\s*pm|morning\s*routine|night\s*routine|daily\s*routine|layer|layering)\b/i.test(q)) {
        add('routine');
    }
    if (/\b(compare|comparison|vs\b|versus|difference\s*between|better\s*than|which\s*one)\b/i.test(q)) {
        add('comparison');
    }
    if (ingredientMatches.length > 0 || /\b(ingredient|ingredients|benefit|benefits|side\s*effect|safe\s*to\s*mix|can\s*i\s*use\s*with|what\s+is\s+[a-z\s]+good\s+for)\b/i.test(q)) {
        add('ingredient_science');
    }
    if (
        pageContext?.productSlug &&
        /\b(this\s*product|this\s*item|current\s*product|how\s*to\s*use|ingredients|in\s*stock|available|price|review|rating|size|ml)\b/i.test(q)
    ) {
        add('product_detail');
    }
    if (mathVal) {
        add('math_calc');
    }
    const hasShoppingSignal =
        signals.categories.length > 0 ||
        signals.concerns.length > 0 ||
        signals.sort !== undefined ||
        budget.maxPrice !== undefined ||
        budget.minPrice !== undefined ||
        /\b(find|search|show|recommend|suggest|need|want|buy|product|under|below|cheapest|bestseller|best\s*seller)\b/i.test(q);
    if (hasShoppingSignal) {
        // When user asks to buy/recommend a product mentioning an ingredient (e.g. "niacinamide serum under 1200"),
        // prioritize product_search ahead of ingredient_science while retaining ingredient context.
        const explicitScienceQuestion = /\b(what\s+is|can\s+i\s+(?:mix|use|layer)|safe\s+(?:with|during|while)|pregnant|breastfeeding|side\s*effect|how\s+does\s+.*\s+work)\b/i.test(q);
        if (secondary.includes('ingredient_science') && !explicitScienceQuestion && (
            budget.maxPrice !== undefined ||
            budget.minPrice !== undefined ||
            /\b(recommend|suggest|find|show|buy|cheapest|best|looking\s+for|need\s+a|want\s+a)\b/i.test(q)
        )) {
            secondary.unshift('product_search');
        } else {
            add('product_search');
        }
    }
    if (/^(hi|hello|hey|assalamu\s*alaikum|salam|good\s*(morning|afternoon|evening)|namaste|hola|yo)(?:\s+(?:there|centia|ai|assistant|bot|buddy|friend|team))?[!.,\s]*$/i.test(q)) {
        add('greeting');
    }

    if (secondary.length === 0) {
        return { primary: 'general_ai', secondary: ['general_ai'] };
    }

    const primary = secondary[0];
    return { primary, secondary };
}
