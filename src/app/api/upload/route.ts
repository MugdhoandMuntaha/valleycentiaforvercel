import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { auth } from '@clerk/nextjs/server';
import { detectImageMagicType, deleteUploadedFile } from '@/lib/fileStorage';
import {
    detectVideoMagicType,
    MAX_IMAGE_SIZE_BYTES,
    MAX_VIDEO_SIZE_BYTES,
} from '@/lib/heroSlideVideoUtils';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { requireAdminSession } from '@/lib/serverSession';
import { validateCsrfOrigin } from '@/lib/csrf';
import connectToDatabase from '@/lib/mongodb';
import Product from '@/lib/models/Product';
import HeroSlide from '@/lib/models/HeroSlide';
import PromoBanner from '@/lib/models/PromoBanner';
import Brand from '@/lib/models/Brand';
import Review from '@/lib/models/Review';
import VisibleChange from '@/lib/models/VisibleChange';
import AboutContent from '@/lib/models/AboutContent';
import Category from '@/lib/models/Category';
import User from '@/lib/models/User';

async function isAdminCaller(): Promise<boolean> {
    try {
        await requireAdminSession();
        return true;
    } catch {
        return false;
    }
}

export async function POST(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        if (process.env.NODE_ENV !== 'test') {
            const clientIp = getClientIp(req);
            const rateCheck = checkRateLimit(`upload_post_${userId}_${clientIp}`, 25, 60_000);
            if (!rateCheck.success) {
                return NextResponse.json(
                    { error: 'Too many upload requests. Please wait a minute and try again.' },
                    { status: 429 }
                );
            }
        }

        const formData = await req.formData();
        const file = formData.get('file') as File | null;
        const requestedMediaType = (formData.get('mediaType') as string | null)?.toLowerCase() || '';

        if (!file) {
            return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
        }

        const lowerName = (file.name || '').toLowerCase();
        const isVideoRequest =
            requestedMediaType === 'video' ||
            (file.type || '').toLowerCase().startsWith('video/') ||
            lowerName.endsWith('.mp4') ||
            lowerName.endsWith('.webm');

        const callerIsAdmin = await isAdminCaller();
        if (isVideoRequest && !callerIsAdmin) {
            return NextResponse.json({ error: 'Forbidden: Admin privileges required for video uploads' }, { status: 403 });
        }

        const maxSize = isVideoRequest ? MAX_VIDEO_SIZE_BYTES : MAX_IMAGE_SIZE_BYTES;
        if (file.size <= 0) {
            return NextResponse.json({ error: 'Uploaded file is empty' }, { status: 400 });
        }
        if (file.size > maxSize) {
            return NextResponse.json(
                {
                    error: isVideoRequest
                        ? 'Video size must be 20 MB or less'
                        : 'Image size must be 5 MB or less',
                },
                { status: 400 }
            );
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        let ext = '';
        let realMime = '';

        if (requestedMediaType === 'video') {
            const videoMagic = detectVideoMagicType(buffer);
            if (!videoMagic) {
                return NextResponse.json(
                    { error: 'Invalid video file. Only MP4 (H.264) and WebM videos are allowed.' },
                    { status: 400 }
                );
            }
            realMime = videoMagic;
            ext = videoMagic === 'video/mp4' ? '.mp4' : '.webm';
        } else if (requestedMediaType === 'image') {
            const imageMagic = detectImageMagicType(buffer);
            if (!imageMagic) {
                return NextResponse.json(
                    { error: 'Invalid image file. File content signature does not match allowed types (JPG, PNG, WebP).' },
                    { status: 400 }
                );
            }
            realMime = imageMagic;
            ext = imageMagic === 'image/jpeg' ? '.jpg' : imageMagic === 'image/png' ? '.png' : '.webp';
        } else {
            const imageMagic = detectImageMagicType(buffer);
            const videoMagic = imageMagic ? null : detectVideoMagicType(buffer);
            if (imageMagic) {
                if (file.size > MAX_IMAGE_SIZE_BYTES) {
                    return NextResponse.json({ error: 'Image size must be 5 MB or less' }, { status: 400 });
                }
                realMime = imageMagic;
                ext = imageMagic === 'image/jpeg' ? '.jpg' : imageMagic === 'image/png' ? '.png' : '.webp';
            } else if (videoMagic) {
                if (!callerIsAdmin) {
                    return NextResponse.json({ error: 'Forbidden: Admin privileges required for video uploads' }, { status: 403 });
                }
                realMime = videoMagic;
                ext = videoMagic === 'video/mp4' ? '.mp4' : '.webm';
            } else {
                return NextResponse.json(
                    {
                        error: isVideoRequest
                            ? 'Invalid video file. Only MP4 (H.264) and WebM videos are allowed.'
                            : 'Invalid image file. File content signature does not match allowed types (JPG, PNG, WebP).',
                    },
                    { status: 400 }
                );
            }
        }

        const uploadDir = path.join(process.cwd(), 'public', 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const defaultBase = realMime.startsWith('video/') ? 'video' : 'image';
        const safeBaseName =
            path
                .basename(file.name)
                .replace(/\.[^.]+$/, '')
                .replace(/[^a-zA-Z0-9_\-]/g, '') || defaultBase;
        const filename = `${uniqueSuffix}-${safeBaseName.slice(0, 40)}${ext}`;
        const filePath = path.join(uploadDir, filename);

        await fs.promises.writeFile(filePath, buffer);

        const fileUrl = `/uploads/${filename}`;
        return NextResponse.json(
            {
                url: fileUrl,
                name: file.name,
                size: file.size,
                mimeType: realMime,
            },
            {
                headers: {
                    'X-Content-Type-Options': 'nosniff',
                },
            }
        );
    } catch (error: unknown) {
        console.error('Error uploading file:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        if (!validateCsrfOrigin(req)) {
            return NextResponse.json({ error: 'Forbidden: Invalid request origin' }, { status: 403 });
        }

        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }

        if (process.env.NODE_ENV !== 'test') {
            const clientIp = getClientIp(req);
            const rateCheck = checkRateLimit(`upload_del_${userId}_${clientIp}`, 20, 60_000);
            if (!rateCheck.success) {
                return NextResponse.json({ error: 'Too many delete requests.' }, { status: 429 });
            }
        }

        const { url } = await req.json();
        if (!url || typeof url !== 'string' || !url.startsWith('/uploads/')) {
            return NextResponse.json({ error: 'Invalid upload URL' }, { status: 400 });
        }

        const callerIsAdmin = await isAdminCaller();
        if (!callerIsAdmin) {
            await connectToDatabase();
            const [
                usedByProduct,
                usedByHero,
                usedByPromo,
                usedByBrand,
                usedByCategory,
                usedByVisibleChange,
                usedByAbout,
                usedByOtherReview,
                usedByOtherUser,
            ] = await Promise.all([
                Product.exists({ 'images.url': url }),
                HeroSlide.exists({
                    $or: [
                        { imageUrl: url },
                        { mobileImageUrl: url },
                        { videoUrl: url },
                        { videoPosterUrl: url },
                        { mobileVideoUrl: url },
                    ],
                }),
                PromoBanner.exists({
                    $or: [
                        { imageUrl: url },
                        { mobileImageUrl: url },
                        { videoUrl: url },
                        { videoPosterUrl: url },
                    ],
                }),
                Brand.exists({ logoUrl: url }),
                Category.exists({ imageUrl: url }),
                VisibleChange.exists({ $or: [{ beforeImage: url }, { afterImage: url }] }),
                AboutContent.exists({}), // check JSON content if referenced below
                Review.exists({ 'images.url': url, userId: { $ne: userId } }),
                User.exists({ avatarUrl: url, clerkId: { $ne: userId } }),
            ]);

            const usedInAboutContent = usedByAbout
                ? await AboutContent.find({}, { content: 1 }).lean().then((docs) =>
                      docs.some((d) => JSON.stringify(d.content ?? '').includes(url))
                  )
                : false;

            if (
                usedByProduct ||
                usedByHero ||
                usedByPromo ||
                usedByBrand ||
                usedByCategory ||
                usedByVisibleChange ||
                usedInAboutContent ||
                usedByOtherReview ||
                usedByOtherUser
            ) {
                return NextResponse.json(
                    { error: 'Forbidden: You do not have permission to delete this media file' },
                    { status: 403 }
                );
            }
        }

        const deleted = await deleteUploadedFile(url);
        return NextResponse.json({ deleted });
    } catch (error: unknown) {
        console.error('Error deleting uploaded file:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
