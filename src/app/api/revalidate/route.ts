import { NextRequest, NextResponse } from 'next/server.js';
import { revalidateTag, revalidatePath } from 'next/cache.js';
import crypto from 'crypto';
import { checkRateLimit } from '../../../lib/rateLimit.ts';

const TAG_TO_PATHS: Record<string, string[]> = {
  'promo-banners': ['/', '/api/promo-banners'],
  navigation: ['/', '/api/navigation'],
  categories: ['/', '/shop', '/api/navigation'],
  hero: ['/'],
  brands: ['/'],
  sections: ['/'],
  'visible-changes': ['/'],
  products: ['/', '/shop'],
  orders: ['/account/orders', '/track'],
  about: ['/about', '/about-us'],
  'site-settings': ['/', '/cart', '/checkout', '/terms', '/privacy', '/returns', '/shipping'],
};

/**
 * Constant-time string comparison to prevent timing attacks
 */
function timingSafeCompare(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    // 1. Rate limiting by IP
    const forwarded = req.headers.get('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : '127.0.0.1';
    const rateLimit = checkRateLimit(`revalidate:${ip}`, 120, 60000); // 120 requests/minute
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }

    // 2. Secret authentication
    const configuredSecret = process.env.REVALIDATE_SECRET;
    if (!configuredSecret) {
      console.error('[Revalidate] REVALIDATE_SECRET is not configured on storefront');
      return NextResponse.json(
        { error: 'Server misconfiguration: REVALIDATE_SECRET not set' },
        { status: 500 }
      );
    }

    const authHeader = req.headers.get('authorization') || '';
    const secretHeader = req.headers.get('x-revalidate-secret') || '';
    const bearerSecret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const providedSecret = secretHeader.trim() || bearerSecret;

    if (!providedSecret || !timingSafeCompare(providedSecret, configuredSecret)) {
      return NextResponse.json({ error: 'Unauthorized: Invalid revalidation secret' }, { status: 401 });
    }

    // 3. Body validation
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Request body must be an object' }, { status: 400 });
    }

    const bodyObj = body as Record<string, unknown>;
    const tags: string[] = Array.isArray(bodyObj.tags) ? bodyObj.tags.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0) : [];
    const rawPaths = Array.isArray(bodyObj.paths) ? bodyObj.paths : (typeof bodyObj.path === 'string' ? [bodyObj.path] : []);
    const paths: string[] = rawPaths.filter((p: unknown): p is string => typeof p === 'string' && p.trim().length > 0);

    if (tags.length === 0 && paths.length === 0) {
      return NextResponse.json(
        { error: 'Either "tags" (array of strings) or "paths" (array of strings) must be provided' },
        { status: 400 }
      );
    }

    // 4. Invalidation execution
    const revalidateTagFn = revalidateTag as unknown as (tag: string, profile?: string | { expire?: number }) => void;
    const revalidatedTags: string[] = [];
    const autoPaths = new Set<string>();
    let revalidateRootLayout = false;

    for (const tag of tags) {
      const cleanTag = tag.trim();
      try {
        revalidateTagFn(cleanTag, { expire: 0 });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('static generation store missing')) {
          throw err;
        }
      }
      revalidatedTags.push(cleanTag);

      const mapped = TAG_TO_PATHS[cleanTag];
      if (mapped) {
        for (const p of mapped) autoPaths.add(p);
      }
      if (cleanTag === 'site-settings') {
        revalidateRootLayout = true;
      }
      if (cleanTag.startsWith('product:')) {
        const slug = cleanTag.slice('product:'.length).trim();
        if (slug) autoPaths.add(`/product/${slug}`);
      }
    }

    const revalidatedPaths: string[] = [];
    const safeRevalidatePath = (targetPath: string, type?: 'page' | 'layout') => {
      try {
        revalidatePath(targetPath, type);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('static generation store missing')) {
          throw err;
        }
      }
    };

    for (const p of paths) {
      const cleanPath = p.trim();
      safeRevalidatePath(cleanPath);
      revalidatedPaths.push(cleanPath);
      autoPaths.delete(cleanPath);
    }

    for (const autoPath of autoPaths) {
      safeRevalidatePath(autoPath);
    }
    if (revalidateRootLayout) {
      safeRevalidatePath('/', 'layout');
    }

    return NextResponse.json({
      success: true,
      revalidatedTags,
      revalidatedPaths,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    console.error('[Revalidate] Unexpected error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
