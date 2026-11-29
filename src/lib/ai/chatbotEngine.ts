import {
    detectChatIntents,
    type ChatActionLink,
    type ChatApiResponse,
    type ChatHistoryItem,
    type ChatIntent,
    type ChatProductCard,
    type ChatToolContext,
} from './chatbotTypes.ts';

export type LlmProviderType = 'openai_compatible' | 'gemini' | 'anthropic';

export interface ConfiguredLlmProvider {
    type: LlmProviderType;
    name: string;
    apiKey: string;
    baseUrl: string;
    model: string;
}

/**
 * Dynamically inspects environment variables to pick an available LLM provider at runtime.
 */
export function resolveConfiguredLlmProvider(env: Record<string, string | undefined> = process.env): ConfiguredLlmProvider | null {
    const aiKey = env.AI_API_KEY?.trim();
    if (aiKey) {
        return {
            type: 'openai_compatible',
            name: 'openai-compatible',
            apiKey: aiKey,
            baseUrl: (env.AI_API_BASE_URL || 'https://api.siliconflow.cn/v1').replace(/\/+$/, ''),
            model: env.AI_MODEL_NAME || 'Qwen/Qwen2.5-7B-Instruct',
        };
    }

    const geminiKey = (env.GEMINI_API_KEY || env.GOOGLE_API_KEY)?.trim();
    if (geminiKey) {
        return {
            type: 'gemini',
            name: 'gemini',
            apiKey: geminiKey,
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            model: env.GEMINI_MODEL_NAME || 'gemini-2.5-flash',
        };
    }

    const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
    if (anthropicKey) {
        return {
            type: 'anthropic',
            name: 'anthropic',
            apiKey: anthropicKey,
            baseUrl: 'https://api.anthropic.com/v1',
            model: env.ANTHROPIC_MODEL_NAME || 'claude-3-5-haiku-latest',
        };
    }

    return null;
}

export function buildGroundedSystemPrompt(context: ChatToolContext): string {
    const lines: string[] = [
        `You are **Centia AI**, the helpful, intelligent AI assistant for **${context.storePolicy.storeName}** (Bangladesh's authentic beauty, skincare, haircare & suncare storefront).`,
        'You can answer ANY query clearly and concisely — including skincare/haircare science, product recommendations, routines, comparisons, order tracking, shipping/coupons/rewards, general knowledge, writing/math, and English or Bangla/Banglish queries.',
        'STRICT GROUNDING RULES:',
        '- Never invent product names, prices, stock levels, order statuses, or coupon codes.',
        '- Only cite products, coupons, order details, or reward balances present in LIVE STOREFRONT CONTEXT below.',
        '- If the user asks about a personal order and no verified order is in context, explain they should include their Order ID (e.g. VC-2811-123456) plus checkout phone number (for guests) or sign in.',
        '- For pregnancy, breastfeeding, eczema, or severe medical reactions, recommend consulting a qualified dermatologist.',
        '- Use clean markdown (**bold**, bullet lists) and format BDT prices with `৳`.',
        '',
        'LIVE STOREFRONT CONTEXT:',
        `- Shipping: ৳${context.storePolicy.shippingDhaka} inside Dhaka, ৳${context.storePolicy.shippingOutsideDhaka} outside Dhaka. Free shipping on orders >= ৳${context.storePolicy.freeShippingThreshold}.`,
        `- Contact: Email ${context.storePolicy.contactEmail}, Phone ${context.storePolicy.contactPhone}.`,
        '- Payment methods: Cash on Delivery (COD) and SSLCommerz online payment (bKash, Nagad, Rocket, Visa, Mastercard).',
        '- Returns: Easy return/replacement within 7 days for unopened items or damaged/wrong deliveries via support or /returns.',
        `- Auth status: ${context.isAuthenticated ? 'Signed in customer' : 'Guest visitor'}.`,
    ];

    if (context.pageContext.cartCount !== undefined) {
        lines.push(
            `- User cart: ${context.pageContext.cartCount} item(s), subtotal ৳${Number(context.pageContext.cartSubtotal || 0).toLocaleString()}` +
            (context.pageContext.cartItemNames?.length ? ` (${context.pageContext.cartItemNames.slice(0, 5).join(', ')})` : '')
        );
    }

    if (context.currentProduct) {
        const cp = context.currentProduct;
        lines.push(
            `- Viewing PDP Product: ${cp.name} (${cp.brand || 'Valleycentia'}, ${cp.category || 'Beauty'}) — Price ৳${cp.price}` +
            (cp.couponPrice ? ` (Coupon price ৳${cp.couponPrice} with ${cp.couponCode})` : '') +
            `, ${cp.inStock ? `In Stock (${cp.stockQuantity})` : 'Out of Stock'}, Rating ${cp.rating.toFixed(1)} (${cp.reviewCount} reviews).` +
            (cp.sizes.length ? ` Sizes: ${cp.sizes.join('; ')}.` : '') +
            (cp.ingredients ? ` Ingredients: ${cp.ingredients.slice(0, 400)}.` : '') +
            (cp.howToUse ? ` How to use: ${cp.howToUse.slice(0, 350)}.` : '')
        );
    }

    if (context.coupons.length > 0) {
        lines.push(
            '- Active Coupons: ' +
            context.coupons
                .map(c => {
                    const desc = c.discountType === 'free_shipping'
                        ? 'Free shipping'
                        : c.discountType === 'percentage'
                            ? `${c.discountValue}% off`
                            : `৳${c.discountValue} off`;
                    return `${c.code} (${desc}${c.minimumOrderValue > 0 ? `, min order ৳${c.minimumOrderValue}` : ''})`;
                })
                .join(' | ')
        );
    } else {
        lines.push('- Active Coupons: None currently active.');
    }

    if (context.rewards) {
        const rw = context.rewards;
        lines.push(
            `- Customer Rewards: ${rw.points} points, Current Tier: ${rw.tier}` +
            (rw.nextTier ? `, ${rw.pointsToNextTier} pts away from ${rw.nextTier}` : ' (Top tier)') +
            (rw.pendingPoints > 0 ? `, ${rw.pendingPoints} pending points` : '')
        );
    }

    if (context.matchedOrder) {
        const o = context.matchedOrder;
        lines.push(
            `- Verified Order Match: #${o.orderNumber}, Status: ${o.status}, Payment: ${o.paymentStatus}, Total: ৳${o.total}, Items: ${o.itemCount}` +
            (o.trackingNumber ? `, Tracking #: ${o.trackingNumber}` : '')
        );
    } else if (context.orderLookup.orderNumber) {
        lines.push(
            `- Order Lookup Note: Order #${context.orderLookup.orderNumber} could not be disclosed` +
            (context.orderNeedsPhoneVerification ? ' (ask guest for checkout phone number or to sign in).' : ' (not found or phone/account mismatch).')
        );
    }

    if (context.recentOrders.length > 0) {
        lines.push(
            '- Customer Recent Orders: ' +
            context.recentOrders.map(o => `#${o.orderNumber} (${o.status}, ৳${o.total})`).join('; ')
        );
    }

    const catalogItems = context.comparisonProducts.length >= 2 ? context.comparisonProducts : context.products;
    if (catalogItems.length > 0) {
        lines.push(
            '- Matched Storefront Catalog Products: ' +
            catalogItems
                .slice(0, 6)
                .map(p => `${p.name} (/product/${p.slug}) — ৳${p.couponPrice || p.price}${p.brand ? ` by ${p.brand}` : ''}, Rating ${p.rating.toFixed(1)}, ${p.inStock ? 'In Stock' : 'Out of Stock'}`)
                .join(' | ')
        );
    }

    if (context.ingredientMatches.length > 0) {
        lines.push(
            '- Ingredient Reference: ' +
            context.ingredientMatches.map(i => `${i.name}: ${i.summary} Caution: ${i.caution}`).join(' | ')
        );
    }

    if (context.mathAnswer) {
        lines.push(`- Verified Calculation Result: ${context.mathAnswer}`);
    }

    return lines.join('\n');
}

/**
 * Calls the configured external LLM provider with a 12-second timeout. Returns null on failure/missing config.
 */
export async function callLlmProvider(
    systemPrompt: string,
    history: ChatHistoryItem[],
    userMessage: string,
    env: Record<string, string | undefined> = process.env
): Promise<{ text: string; provider: string } | null> {
    const provider = resolveConfiguredLlmProvider(env);
    if (!provider) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);

    try {
        if (provider.type === 'openai_compatible') {
            const res = await fetch(`${provider.baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${provider.apiKey}`,
                },
                body: JSON.stringify({
                    model: provider.model,
                    messages: [
                        { role: 'system', content: systemPrompt },
                        ...history.map(h => ({ role: h.role, content: h.content })),
                        { role: 'user', content: userMessage },
                    ],
                    temperature: 0.45,
                    max_tokens: 700,
                }),
                signal: controller.signal,
            });
            if (!res.ok) return null;
            const data = await res.json();
            const text = data?.choices?.[0]?.message?.content?.trim();
            return text ? { text, provider: provider.name } : null;
        }

        if (provider.type === 'gemini') {
            const url = `${provider.baseUrl}/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;
            const contents = [
                ...history.map(h => ({
                    role: h.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: h.content }],
                })),
                { role: 'user', parts: [{ text: userMessage }] },
            ];
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: systemPrompt }] },
                    contents,
                    generationConfig: { temperature: 0.45, maxOutputTokens: 700 },
                }),
                signal: controller.signal,
            });
            if (!res.ok) return null;
            const data = await res.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            return text ? { text, provider: provider.name } : null;
        }

        // Anthropic Messages API
        const res = await fetch(`${provider.baseUrl}/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': provider.apiKey,
                'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
                model: provider.model,
                max_tokens: 700,
                system: systemPrompt,
                messages: [
                    ...history.map(h => ({ role: h.role, content: h.content })),
                    { role: 'user', content: userMessage },
                ],
            }),
            signal: controller.signal,
        });
        if (!res.ok) return null;
        const data = await res.json();
        const text = data?.content?.[0]?.text?.trim();
        return text ? { text, provider: provider.name } : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function buildActionsAndSuggestions(
    primary: ChatIntent,
    context: ChatToolContext
): { products: ChatProductCard[]; actions: ChatActionLink[]; suggestions: string[] } {
    const actions: ChatActionLink[] = [];
    const suggestions: string[] = [];
    const products = context.comparisonProducts.length >= 2
        ? context.comparisonProducts
        : context.products.slice(0, 4);

    if (primary === 'order_tracking' || primary === 'my_orders') {
        actions.push({ label: 'Track Order Page', href: '/track' });
        if (context.isAuthenticated) actions.push({ label: 'My Orders', href: '/account/orders' });
        else actions.push({ label: 'Sign In', href: '/signin' });
        suggestions.push('How long does Dhaka delivery take?', 'What is the return policy?', 'Show active coupon codes');
    } else if (primary === 'coupon') {
        actions.push({ label: 'Browse Shop', href: '/shop' });
        if ((context.pageContext.cartCount || 0) > 0) actions.push({ label: 'Go to Checkout', href: '/checkout' });
        suggestions.push('How does free shipping work?', 'Show best sellers under ৳1,500', 'Check my reward points');
    } else if (primary === 'rewards') {
        actions.push({ label: 'Rewards Portal', href: '/account/rewards' });
        if (!context.isAuthenticated) actions.push({ label: 'Sign In', href: '/signin' });
        suggestions.push('Show active promo codes', 'Build an acne skincare routine', 'What payment methods work?');
    } else if (primary === 'shipping' || primary === 'payment' || primary === 'returns' || primary === 'contact' || primary === 'authenticity') {
        actions.push({ label: 'Shipping Info', href: '/shipping' });
        actions.push({ label: 'Returns Policy', href: '/returns' });
        actions.push({ label: 'Help Center', href: '/help' });
        suggestions.push('Are there any active coupons?', 'Show skincare best sellers', 'Track my order');
    } else if (primary === 'cart_help') {
        actions.push({ label: 'View Cart', href: '/cart' });
        actions.push({ label: 'Proceed to Checkout', href: '/checkout' });
        suggestions.push('Apply coupon or see active offers', 'How much more for free shipping?', 'Recommend a sunscreen under ৳1,200');
    } else if (primary === 'product_detail' && context.currentProduct) {
        actions.push({ label: 'View All Shop Products', href: '/shop' });
        suggestions.push(
            `How do I use ${context.currentProduct.name}?`,
            'Show active coupon codes',
            'Recommend products to pair in a routine'
        );
    } else {
        actions.push({ label: 'Explore Full Catalog', href: '/shop' });
        suggestions.push(
            'Build an AM/PM oily skin routine',
            'Show best hair fall products under ৳1,500',
            'Are there any active coupons?'
        );
    }

    return { products, actions, suggestions };
}

/**
 * Deterministic, live-DB-grounded hybrid assistant used automatically whenever external LLM keys are unset or unavailable.
 */
export function buildHybridFallbackReply(
    query: string,
    primary: ChatIntent,
    secondary: ChatIntent[],
    context: ChatToolContext
): string {
    const { storePolicy } = context;

    if (primary === 'greeting') {
        return (
            `Hello! I'm **Centia AI**, your personal beauty & shopping assistant at **${storePolicy.storeName}**.\n\n` +
            `Ask me anything — finding products within your budget, building an AM/PM skincare or haircare routine, checking ingredients, comparing items, tracking an order, coupons, shipping, rewards, or general questions!`
        );
    }

    if (primary === 'math_calc' && context.mathAnswer) {
        return `Here is the calculation:\n\n${context.mathAnswer}`;
    }

    if (primary === 'order_tracking') {
        if (context.matchedOrder) {
            const o = context.matchedOrder;
            return (
                `Here is the latest status for order **#${o.orderNumber}**:\n` +
                `- **Order Status:** \`${o.status.replace(/_/g, ' ').toUpperCase()}\`\n` +
                `- **Payment Status:** \`${o.paymentStatus.replace(/_/g, ' ').toUpperCase()}\`\n` +
                `- **Total:** **৳${o.total.toLocaleString()}** (${o.itemCount} item${o.itemCount === 1 ? '' : 's'})\n` +
                (o.trackingNumber ? `- **Courier Tracking #:** \`${o.trackingNumber}\`\n` : '') +
                (o.estimatedDelivery ? `- **Estimated Delivery:** ${new Date(o.estimatedDelivery).toLocaleDateString()}\n` : '') +
                `\nNeed the full timeline? Open the [Track Order page](/track?order=${encodeURIComponent(o.orderNumber)}).`
            );
        }
        if (context.orderLookup.orderNumber && context.orderNeedsPhoneVerification) {
            return (
                `To protect customer privacy for guest orders, please include the **phone number used at checkout** along with your order number ` +
                `(for example: \`Track ${context.orderLookup.orderNumber} phone 017XXXXXXXX\`), or [sign in](/signin) if you placed the order with an account.`
            );
        }
        if (context.orderLookup.orderNumber) {
            return (
                `I could not find an accessible order matching **#${context.orderLookup.orderNumber}**. ` +
                `Double-check the order number and checkout phone number, or view it on [Track Order](/track).`
            );
        }
        return (
            `I can check your order live! Just reply with your **Order ID** (for example \`VC-2811-123456\`)` +
            (context.isAuthenticated
                ? ` — or ask **"Show my recent orders"**.`
                : ` along with your **checkout phone number** (or [sign in](/signin) to view your account orders).`)
        );
    }

    if (primary === 'my_orders') {
        if (!context.isAuthenticated) {
            return `Please [sign in](/signin) to view your personal order history, or share a specific **Order ID + phone number** so I can look it up on [Track Order](/track).`;
        }
        if (context.recentOrders.length === 0) {
            return `You don't have any orders on your account yet! Ready to discover something great? Browse our [Shop](/shop).`;
        }
        const list = context.recentOrders
            .map(o => `- **#${o.orderNumber}** — \`${o.status.replace(/_/g, ' ')}\` • ৳${o.total.toLocaleString()} (${o.itemCount} items)`)
            .join('\n');
        return `Here are your most recent orders:\n${list}\n\nOpen [My Orders](/account/orders) for full invoices and delivery tracking.`;
    }

    if (primary === 'coupon') {
        if (context.coupons.length === 0) {
            return (
                `There are no site-wide promo codes active right now, though several products carry automatic discounts and orders of **৳${storePolicy.freeShippingThreshold.toLocaleString()}+** enjoy **Free Shipping**! ` +
                `Check the product cards in [Shop](/shop) for special coupon prices.`
            );
        }
        const lines = context.coupons.map(c => {
            const deal = c.discountType === 'free_shipping'
                ? 'Free Shipping'
                : c.discountType === 'percentage'
                    ? `${c.discountValue}% off${c.maxDiscountAmount ? ` (up to ৳${c.maxDiscountAmount})` : ''}`
                    : `৳${c.discountValue} off`;
            const minNote = c.minimumOrderValue > 0 ? ` on orders ≥ ৳${c.minimumOrderValue.toLocaleString()}` : '';
            return `- **\`${c.code}\`** — ${deal}${minNote}${c.description ? `: ${c.description}` : ''}`;
        });
        return `Here are the active promo codes at **${storePolicy.storeName}**:\n${lines.join('\n')}\n\nApply any eligible code directly in your Cart or [Checkout](/checkout)!`;
    }

    if (primary === 'rewards') {
        const balanceBlock = context.rewards
            ? `Your **Rewards Balance**: **${context.rewards.points.toLocaleString()} pts** (**${context.rewards.tier} Tier**)` +
              (context.rewards.nextTier ? ` — ${context.rewards.pointsToNextTier.toLocaleString()} pts away from **${context.rewards.nextTier}**.` : ' — top tier unlocked!') +
              (context.rewards.pendingPoints > 0 ? ` (+${context.rewards.pendingPoints} pending pts)` : '') +
              `\n\n`
            : '';
        return (
            balanceBlock +
            `**Valleycentia Rewards** lets you earn **1 point per ৳100** spent on delivered orders across 7 luxury tiers:\n` +
            `- **Bronze** (0 pts) → **Silver** (100) → **Gold** (300) → **Diamond** (700) → **Platinum** (1,500) → **VIP** (3,000) → **Centia Code Black** (6,000).\n\n` +
            `View your tier progress and ledger on [Rewards](/account/rewards).`
        );
    }

    if (primary === 'shipping' || primary === 'cart_help') {
        const cartSub = Number(context.pageContext.cartSubtotal || 0);
        const remaining = Math.max(0, storePolicy.freeShippingThreshold - cartSub);
        const cartNote = (context.pageContext.cartCount || 0) > 0
            ? remaining === 0
                ? `\n\nGreat news: your current bag (**৳${cartSub.toLocaleString()}**) already qualifies for **FREE shipping**!`
                : `\n\nYour current bag is **৳${cartSub.toLocaleString()}** — add **৳${remaining.toLocaleString()}** more to unlock **FREE shipping**!`
            : '';
        return (
            `**Delivery & Shipping Fees:**\n` +
            `- **Inside Dhaka:** **৳${storePolicy.shippingDhaka}** (typically 1–2 business days)\n` +
            `- **Outside Dhaka:** **৳${storePolicy.shippingOutsideDhaka}** (typically 2–4 business days)\n` +
            `- **Free Shipping:** Automatically unlocked on orders of **৳${storePolicy.freeShippingThreshold.toLocaleString()}+**!` +
            cartNote
        );
    }

    if (primary === 'payment') {
        return (
            `We support flexible and secure payments across Bangladesh:\n` +
            `- **Cash on Delivery (COD):** Pay in cash when your parcel arrives.\n` +
            `- **Online Payment (SSLCommerz):** Pay securely via **bKash**, **Nagad**, **Rocket**, **Visa**, **Mastercard**, or Internet Banking.`
        );
    }

    if (primary === 'returns') {
        return (
            `**Returns & Cancellations:**\n` +
            `- Unopened items in original packaging can be returned within **7 days** of delivery.\n` +
            `- If an item arrives damaged, defective, or incorrect, contact us right away for a **free replacement or refund**.\n` +
            `- Orders can be cancelled before courier dispatch from [My Orders](/account/orders) or by contacting support. See full details on [Returns](/returns).`
        );
    }

    if (primary === 'authenticity') {
        return (
            `**100% Authenticity Guarantee:**\n` +
            `${storePolicy.aboutTagline || 'Every item at Valleycentia is sourced directly from authorized brand distributors.'} ` +
            `All products ship sealed and verified for Bangladesh’s climate.`
        );
    }

    if (primary === 'contact') {
        return (
            `**Customer Care & Support:**\n` +
            `- **Email:** \`${storePolicy.contactEmail}\`\n` +
            `- **Phone:** \`${storePolicy.contactPhone}\`\n` +
            `- Quick self-service: [Help Center](/help) · [Track Order](/track)`
        );
    }

    if (primary === 'product_detail' && context.currentProduct) {
        const cp = context.currentProduct;
        return (
            `**${cp.name}**${cp.brand ? ` by **${cp.brand}**` : ''}:\n` +
            `- **Price:** **৳${(cp.couponPrice || cp.price).toLocaleString()}**` +
            (cp.couponCode ? ` (Code \`${cp.couponCode}\`)` : '') +
            ` · **Stock:** ${cp.inStock ? `In Stock (${cp.stockQuantity})` : 'Currently Out of Stock'} · **Rating:** ${cp.rating.toFixed(1)}★ (${cp.reviewCount})\n` +
            (cp.sizes.length ? `- **Sizes:** ${cp.sizes.join(', ')}\n` : '') +
            (cp.howToUse ? `- **How to Use:** ${cp.howToUse}\n` : '') +
            (cp.ingredients ? `- **Key Ingredients:** ${cp.ingredients.slice(0, 320)}\n` : '') +
            (cp.description && !cp.howToUse && !cp.ingredients ? `\n${cp.description.slice(0, 280)}` : '')
        );
    }

    if (primary === 'comparison' && context.comparisonProducts.length >= 2) {
        const rows = context.comparisonProducts.slice(0, 3).map(p => {
            const eff = p.couponPrice || p.price;
            return (
                `- **${p.name}**${p.brand ? ` (${p.brand})` : ''}: **৳${eff.toLocaleString()}** · ${p.rating.toFixed(1)}★ (${p.reviewCount} reviews) · ` +
                `${p.inStock ? 'In Stock' : 'Out of Stock'}` +
                (p.subtitle ? ` — ${p.subtitle}` : '')
            );
        });
        return `Here is a side-by-side comparison from our catalog:\n\n${rows.join('\n')}\n\nWant help choosing based on your skin or hair type? Tell me your main concern!`;
    }

    if (primary === 'ingredient_science' && context.ingredientMatches.length > 0) {
        const info = context.ingredientMatches
            .slice(0, 2)
            .map(i => `**${i.name}**\n${i.summary}\n- **Best for:** ${i.bestFor.join(', ')}\n- **Usage tip:** ${i.caution}`)
            .join('\n\n');
        const cautionNote = context.hasClinicalCaution
            ? `\n\n*Medical note: Because you mentioned pregnancy, nursing, or a clinical skin condition, please confirm active ingredients with your dermatologist before use.*`
            : '';
        const catalogNote = context.products.length > 0
            ? `\n\nI also found **${context.products.length} matching product(s)** in our catalog below.`
            : '';
        return `${info}${cautionNote}${catalogNote}`;
    }

    if (primary === 'routine') {
        const isHair = /\b(hair|scalp|chul|dandruff|frizz|hairfall)\b/i.test(query);
        const caution = context.hasClinicalCaution
            ? `\n\n*Since you mentioned pregnancy or a medical skin condition, stick to gentle cleansers, ceramide moisturizers, and mineral SPF, and consult your doctor before strong actives like Retinol or high-% acids.*`
            : '';
        if (isHair) {
            return (
                `**Recommended Hair & Scalp Routine:**\n` +
                `1. **Pre-wash Oil / Scalp Treatment (2×/week):** Massage lightweight rosemary or nourishing hair oil into the scalp 30–60 mins before washing.\n` +
                `2. **Targeted Cleanser:** Wash scalp thoroughly with a gentle anti-hair-fall or anti-dandruff shampoo.\n` +
                `3. **Conditioner / Mask:** Apply from mid-lengths to ends for 3–5 minutes and rinse cool.\n` +
                `4. **Leave-In Hair Serum:** Smooth 1–2 drops on damp ends to seal shine and tame frizz.` +
                caution +
                (context.products.length > 0 ? `\n\nCheck out matching Valleycentia picks below:` : '')
            );
        }
        return (
            `**Balanced AM / PM Skincare Routine:**\n` +
            `- **AM (Protect):** Gentle Face Wash → Hydrating Toner/Serum (Vitamin C or Niacinamide) → Lightweight Moisturizer → **Broad-Spectrum Sunscreen SPF 50+** (reapply outdoors every 2–3 hrs).\n` +
            `- **PM (Repair):** Cleanser → Targeted Treatment (Salicylic Acid 2–3 nights/wk for pores, or Retinol/Repair Serum) → Barrier Moisturizer.` +
            caution +
            (context.products.length > 0 ? `\n\nHere are matching in-stock options from our catalog:` : '')
        );
    }

    if (context.products.length > 0 && (secondary.includes('product_search') || primary === 'ingredient_science')) {
        const budgetText = context.budget.maxPrice
            ? ` under **৳${context.budget.maxPrice.toLocaleString()}**`
            : context.budget.minPrice
                ? ` above **৳${context.budget.minPrice.toLocaleString()}**`
                : '';
        return (
            `I found **${context.products.length} product(s)** matching **"${query.trim().slice(0, 80)}"**${budgetText}.\n\n` +
            `You can add any item directly to your cart below or ask me to compare them or build a routine!`
        );
    }

    if (secondary.includes('product_search')) {
        return (
            `I couldn't find exact in-stock matches for **"${query.trim().slice(0, 80)}"**` +
            (context.budget.maxPrice ? ` under ৳${context.budget.maxPrice.toLocaleString()}` : '') +
            `. Try widening your budget or asking for a category like **sunscreen**, **niacinamide serum**, **face wash**, or **anti-hairfall shampoo**, or explore the full [Shop](/shop).`
        );
    }

    // Open-ended general query fallback when no external LLM key is configured
    const hasProvider = Boolean(resolveConfiguredLlmProvider());
    const llmHint = hasProvider
        ? `My live AI language model was temporarily unavailable, so I answered using local store tools.`
        : `I'm currently running in **local storefront mode** (no external LLM API key is set in \`.env.local\`). Configure \`AI_API_KEY\`, \`GEMINI_API_KEY\`, or \`ANTHROPIC_API_KEY\` to unlock full open-ended LLM answers alongside live catalog tools.`;
    return (
        `I can help with anything related to **Valleycentia**, skincare/haircare science, product search & budgets, order tracking, coupons, shipping, rewards, and quick math!\n\n` +
        `${llmHint}`
    );
}

/**
 * Generates the final grounded response using the configured LLM if available, falling back seamlessly to the hybrid engine.
 */
export async function generateChatResponse(
    query: string,
    history: ChatHistoryItem[],
    context: ChatToolContext,
    env: Record<string, string | undefined> = process.env
): Promise<ChatApiResponse> {
    const { primary, secondary } = detectChatIntents(query, context.pageContext);
    const systemPrompt = buildGroundedSystemPrompt(context);
    const { products, actions, suggestions } = buildActionsAndSuggestions(primary, context);

    // Try live LLM first; on timeout, error, or missing key, fall back seamlessly
    const llmResult = await callLlmProvider(systemPrompt, history, query, env);
    if (llmResult) {
        return {
            reply: llmResult.text,
            engine: 'llm',
            provider: llmResult.provider,
            intent: primary,
            products: primary === 'greeting' || primary === 'order_tracking' || primary === 'math_calc' ? [] : products,
            order: context.matchedOrder,
            actions,
            suggestions,
        };
    }

    const fallbackReply = buildHybridFallbackReply(query, primary, secondary, context);
    return {
        reply: fallbackReply,
        engine: 'hybrid',
        intent: primary,
        products: primary === 'greeting' || primary === 'order_tracking' || primary === 'math_calc' ? [] : products,
        order: context.matchedOrder,
        actions,
        suggestions,
    };
}
