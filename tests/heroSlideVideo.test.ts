import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    detectVideoMagicType,
    validateVideoUploadCandidate,
    validateHeroVideoUrl,
    validateHeroPosterUrl,
    validateHeroSlideMedia,
    appendFirstFrameFragment,
    resolveHeroSlidePlayback,
    MAX_VIDEO_SIZE_BYTES,
    HERO_SLIDE_MEDIA_REQUIRED_MESSAGE,
} from '../src/lib/heroSlideVideoUtils.ts';
import { deleteUploadedFile } from '../src/lib/fileStorage.ts';
import {
    migrateHeroSlideVideoUp,
    migrateHeroSlideVideoDown,
} from '../scripts/migrateHeroSlideVideo.ts';

describe('Hero Carousel Video Upload, Validation, Migration & Storefront Playback', () => {
    it('detects valid MP4 (H.264 / ISO BMFF) and WebM binary magic signatures', () => {
        const validMp4 = Buffer.from([
            0x00, 0x00, 0x00, 0x18,
            0x66, 0x74, 0x79, 0x70, // 'ftyp'
            0x6d, 0x70, 0x34, 0x32, // 'mp42'
            0x00, 0x00, 0x00, 0x00,
            0x6d, 0x70, 0x34, 0x32, // 'mp42'
            0x69, 0x73, 0x6f, 0x6d, // 'isom'
        ]);
        assert.equal(detectVideoMagicType(validMp4), 'video/mp4');

        const validWebm = Buffer.concat([
            Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x84]),
            Buffer.from('webm', 'ascii'),
            Buffer.alloc(16, 0),
        ]);
        assert.equal(detectVideoMagicType(validWebm), 'video/webm');
    });

    it('rejects PDF, SVG, HTML, executables, and spoofed .mp4 files in magic-byte inspection', () => {
        const pdfBytes = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj');
        assert.equal(detectVideoMagicType(pdfBytes), null);

        const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        assert.equal(detectVideoMagicType(svgBytes), null);

        const htmlBytes = Buffer.from('<!DOCTYPE html><html><body>spoofed</body></html>');
        assert.equal(detectVideoMagicType(htmlBytes), null);

        const exeBytes = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
        assert.equal(detectVideoMagicType(exeBytes), null);

        const movBytes = Buffer.from([
            0x00, 0x00, 0x00, 0x14,
            0x66, 0x74, 0x79, 0x70, // 'ftyp'
            0x71, 0x74, 0x20, 0x20, // 'qt  '
            0x20, 0x05, 0x03, 0x00,
            0x71, 0x74, 0x20, 0x20,
        ]);
        assert.equal(detectVideoMagicType(movBytes), null);
    });

    it('validates client/server video candidates and rejects 50 MB oversize or .pdf files', () => {
        const validCandidate = validateVideoUploadCandidate({
            name: 'hero-banner.mp4',
            size: 4 * 1024 * 1024,
            type: 'video/mp4',
        });
        assert.equal(validCandidate.valid, true);
        assert.equal(validCandidate.error, null);

        const oversize50Mb = validateVideoUploadCandidate({
            name: 'huge-banner.mp4',
            size: 50 * 1024 * 1024,
            type: 'video/mp4',
        });
        assert.equal(oversize50Mb.valid, false);
        assert.ok(oversize50Mb.error?.includes('20 MB'));
        assert.equal(MAX_VIDEO_SIZE_BYTES, 20 * 1024 * 1024);

        const pdfCandidate = validateVideoUploadCandidate({
            name: 'brochure.pdf',
            size: 500 * 1024,
            type: 'application/pdf',
        });
        assert.equal(pdfCandidate.valid, false);
        assert.ok(pdfCandidate.error?.includes('MP4 (H.264) and WebM'));
    });

    it('validates direct video and poster URLs and blocks unsafe protocols or traversal', () => {
        assert.deepEqual(validateHeroVideoUrl(''), { valid: true, normalized: null, error: null });
        assert.deepEqual(validateHeroVideoUrl('/uploads/1794085000-hero.mp4'), {
            valid: true,
            normalized: '/uploads/1794085000-hero.mp4',
            error: null,
        });
        assert.deepEqual(validateHeroVideoUrl('https://cdn.example.com/media/banner.webm'), {
            valid: true,
            normalized: 'https://cdn.example.com/media/banner.webm',
            error: null,
        });

        assert.equal(validateHeroVideoUrl('javascript:alert(1)').valid, false);
        assert.equal(validateHeroVideoUrl('http://insecure.example.com/video.mp4').valid, false);
        assert.equal(validateHeroVideoUrl('/uploads/../secret.mp4').valid, false);
        assert.equal(validateHeroVideoUrl('https://cdn.example.com/file.pdf').valid, false);

        assert.deepEqual(validateHeroPosterUrl('/uploads/poster.jpg'), {
            valid: true,
            normalized: '/uploads/poster.jpg',
            error: null,
        });
        assert.equal(validateHeroPosterUrl('javascript:alert(1)').valid, false);
    });

    it('enforces independent image/video rule: image-only, video-only, and both succeed; neither returns 422 "Add an image or a video."; empty strings normalize to null', () => {
        // 1. Only an image succeeds
        const imageOnly = validateHeroSlideMedia({
            image_url: '/uploads/desktop.webp',
            mobile_image_url: '',
            video_url: '   ',
            video_poster_url: '',
        });
        assert.equal(imageOnly.valid, true);
        assert.equal(imageOnly.status, 200);
        assert.equal(imageOnly.error, null);
        assert.deepEqual(imageOnly.normalized, {
            image_url: '/uploads/desktop.webp',
            mobile_image_url: null,
            video_url: null,
            mobile_video_url: null,
            video_poster_url: null,
        });

        // 2. Only a video succeeds (desktop image is empty string -> normalized to null)
        const videoOnly = validateHeroSlideMedia({
            image_url: '',
            mobile_image_url: '',
            video_url: '/uploads/1794086268852-Recording.mp4',
            video_poster_url: '',
        });
        assert.equal(videoOnly.valid, true);
        assert.equal(videoOnly.status, 200);
        assert.equal(videoOnly.error, null);
        assert.deepEqual(videoOnly.normalized, {
            image_url: null,
            mobile_image_url: null,
            video_url: '/uploads/1794086268852-Recording.mp4',
            mobile_video_url: null,
            video_poster_url: null,
        });

        // 3. Only a mobile image succeeds
        const mobileImageOnly = validateHeroSlideMedia({
            image_url: '',
            mobile_image_url: '/uploads/mobile.jpg',
            video_url: '',
        });
        assert.equal(mobileImageOnly.valid, true);
        assert.equal(mobileImageOnly.status, 200);
        assert.equal(mobileImageOnly.normalized.image_url, null);
        assert.equal(mobileImageOnly.normalized.mobile_image_url, '/uploads/mobile.jpg');

        // 4. Both image and video succeeds
        const both = validateHeroSlideMedia({
            image_url: '/uploads/desktop.jpg',
            mobile_image_url: '/uploads/mobile.jpg',
            video_url: '/uploads/clip.webm',
            video_poster_url: '/uploads/poster.jpg',
        });
        assert.equal(both.valid, true);
        assert.equal(both.status, 200);
        assert.equal(both.error, null);

        // 5. Neither image nor video fails with 422 and "Add an image or a video."
        const neither = validateHeroSlideMedia({
            image_url: '',
            mobile_image_url: '   ',
            video_url: '',
            mobile_video_url: '',
        });
        assert.equal(neither.valid, false);
        assert.equal(neither.status, 422);
        assert.equal(neither.error, HERO_SLIDE_MEDIA_REQUIRED_MESSAGE);
        assert.equal(neither.mediaError, 'Add an image or a video.');
        assert.deepEqual(neither.normalized, {
            image_url: null,
            mobile_image_url: null,
            video_url: null,
            mobile_video_url: null,
            video_poster_url: null,
        });

        // 6. Filled invalid field is still rejected with 422 even when another media field is valid
        const invalidVideoWithValidImg = validateHeroSlideMedia({
            image_url: '/uploads/desktop.jpg',
            video_url: 'https://cdn.example.com/not-a-video.pdf',
        });
        assert.equal(invalidVideoWithValidImg.valid, false);
        assert.equal(invalidVideoWithValidImg.status, 422);

        const invalidDesktopImgWithValidVideo = validateHeroSlideMedia({
            image_url: 'http://insecure.example.com/banner.jpg',
            video_url: '/uploads/valid.mp4',
        });
        assert.equal(invalidDesktopImgWithValidVideo.valid, false);
        assert.equal(invalidDesktopImgWithValidVideo.status, 422);
    });

    it('deletes removed or replaced video files from public/uploads with no orphans', async () => {
        const uploadDir = path.join(process.cwd(), 'public', 'uploads');
        fs.mkdirSync(uploadDir, { recursive: true });
        const tempVideoName = `test-orphan-${Date.now()}.mp4`;
        const tempVideoPath = path.join(uploadDir, tempVideoName);
        fs.writeFileSync(tempVideoPath, Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]));

        assert.equal(fs.existsSync(tempVideoPath), true);
        const deleted = await deleteUploadedFile(`/uploads/${tempVideoName}`);
        assert.equal(deleted, true);
        assert.equal(fs.existsSync(tempVideoPath), false);
    });

    it('resolves storefront playback for Image-only, Video-only, and Both across motion, Save-Data, 2G, and error states', () => {
        // 1. Image-only slide -> renders static image
        const noVideo = resolveHeroSlidePlayback({
            videoUrl: null,
            imageUrl: '/uploads/desktop.jpg',
            mobileImageUrl: '/uploads/mobile.jpg',
            isMobileViewport: false,
            prefersReducedMotion: false,
            saveData: false,
            effectiveType: '4g',
            hasVideoError: false,
        });
        assert.equal(noVideo.shouldRenderVideo, false);
        assert.equal(noVideo.activeVideoSrc, null);
        assert.equal(noVideo.posterSrc, '/uploads/desktop.jpg');
        assert.equal(noVideo.desktopImageSrc, '/uploads/desktop.jpg');

        // 2. Video + Image slide on desktop -> renders video with desktop image as poster
        const withVideoDesktop = resolveHeroSlidePlayback({
            videoUrl: '/uploads/banner.mp4',
            videoPosterUrl: null,
            imageUrl: '/uploads/desktop.jpg',
            mobileImageUrl: '/uploads/mobile.jpg',
            isMobileViewport: false,
            prefersReducedMotion: false,
            saveData: false,
            effectiveType: '4g',
            hasVideoError: false,
        });
        assert.equal(withVideoDesktop.shouldRenderVideo, true);
        assert.equal(withVideoDesktop.activeVideoSrc, '/uploads/banner.mp4');
        assert.equal(withVideoDesktop.posterSrc, '/uploads/desktop.jpg');

        // 3. Video + Image slide on mobile -> uses mobile image as poster and mobileVideoUrl if provided
        const withVideoMobile = resolveHeroSlidePlayback({
            videoUrl: '/uploads/banner.mp4',
            mobileVideoUrl: '/uploads/banner-mobile.mp4',
            imageUrl: '/uploads/desktop.jpg',
            mobileImageUrl: '/uploads/mobile.jpg',
            isMobileViewport: true,
            prefersReducedMotion: false,
            saveData: false,
            effectiveType: '4g',
            hasVideoError: false,
        });
        assert.equal(withVideoMobile.shouldRenderVideo, true);
        assert.equal(withVideoMobile.activeVideoSrc, '/uploads/banner-mobile.mp4');
        assert.equal(withVideoMobile.posterSrc, '/uploads/mobile.jpg');

        // 4. VIDEO-ONLY slide (no image, no poster) -> appends #t=0.001 for first-frame rendering and never sets an empty <img src>
        const videoOnlyActive = resolveHeroSlidePlayback({
            videoUrl: '/uploads/video-only.mp4',
            imageUrl: null,
            mobileImageUrl: null,
            videoPosterUrl: null,
            isMobileViewport: false,
            prefersReducedMotion: false,
            saveData: false,
            effectiveType: '4g',
            hasVideoError: false,
        });
        assert.equal(videoOnlyActive.shouldRenderVideo, true);
        assert.equal(videoOnlyActive.activeVideoSrc, '/uploads/video-only.mp4#t=0.001');
        assert.equal(videoOnlyActive.posterSrc, '');
        assert.equal(videoOnlyActive.desktopImageSrc, null);
        assert.equal(videoOnlyActive.mobileImageSrc, null);
        assert.equal(videoOnlyActive.firstFrameVideoSrc, '/uploads/video-only.mp4#t=0.001');

        // 5. VIDEO-ONLY slide with prefers-reduced-motion or Save-Data -> provides firstFrameVideoSrc (#t=0.001) so a paused first frame renders over background color
        const videoOnlyReducedMotion = resolveHeroSlidePlayback({
            videoUrl: '/uploads/video-only.mp4',
            imageUrl: null,
            mobileImageUrl: null,
            videoPosterUrl: null,
            isMobileViewport: false,
            prefersReducedMotion: true,
            saveData: false,
            effectiveType: '4g',
            hasVideoError: false,
        });
        assert.equal(videoOnlyReducedMotion.shouldRenderVideo, false);
        assert.equal(videoOnlyReducedMotion.firstFrameVideoSrc, '/uploads/video-only.mp4#t=0.001');
        assert.equal(videoOnlyReducedMotion.desktopImageSrc, null);

        const videoOnlySaveData = resolveHeroSlidePlayback({
            videoUrl: '/uploads/video-only.mp4',
            imageUrl: null,
            isMobileViewport: true,
            prefersReducedMotion: false,
            saveData: true,
            effectiveType: '4g',
            hasVideoError: false,
        });
        assert.equal(videoOnlySaveData.shouldRenderVideo, false);
        assert.equal(videoOnlySaveData.firstFrameVideoSrc, '/uploads/video-only.mp4#t=0.001');

        // 6. VIDEO-ONLY slide when video errors -> clears firstFrameVideoSrc so solid background + title fallback renders with no broken image
        const videoOnlyError = resolveHeroSlidePlayback({
            videoUrl: '/uploads/broken.mp4',
            imageUrl: null,
            isMobileViewport: false,
            prefersReducedMotion: false,
            saveData: false,
            effectiveType: '4g',
            hasVideoError: true,
        });
        assert.equal(videoOnlyError.shouldRenderVideo, false);
        assert.equal(videoOnlyError.firstFrameVideoSrc, null);
        assert.equal(videoOnlyError.desktopImageSrc, null);

        // 7. Mobile-image-only slide falls back to mobile image on desktop too
        const mobileImgOnlyOnDesktop = resolveHeroSlidePlayback({
            videoUrl: null,
            imageUrl: null,
            mobileImageUrl: '/uploads/mobile-square.jpg',
            isMobileViewport: false,
            prefersReducedMotion: false,
            saveData: false,
            effectiveType: '4g',
            hasVideoError: false,
        });
        assert.equal(mobileImgOnlyOnDesktop.desktopImageSrc, '/uploads/mobile-square.jpg');
        assert.equal(mobileImgOnlyOnDesktop.mobileImageSrc, '/uploads/mobile-square.jpg');

        assert.equal(appendFirstFrameFragment('/uploads/a.mp4'), '/uploads/a.mp4#t=0.001');
        assert.equal(appendFirstFrameFragment('/uploads/a.mp4#t=1'), '/uploads/a.mp4#t=1');
    });

    it('runs reversible UP and DOWN migrations cleanly (including empty-string to null normalization)', async () => {
        const calls: Array<{ filter: Record<string, unknown>; update: Record<string, unknown> }> = [];
        const mockCollection = {
            async updateMany(filter: Record<string, unknown>, update: Record<string, unknown>) {
                calls.push({ filter, update });
                return { matchedCount: 1, modifiedCount: 1 };
            },
        };

        const upRes = await migrateHeroSlideVideoUp(mockCollection);
        assert.equal(upRes.direction, 'up');
        assert.equal(upRes.modifiedCount, 8);
        assert.equal(calls.length, 8);

        const downRes = await migrateHeroSlideVideoDown(mockCollection);
        assert.equal(downRes.direction, 'down');
        assert.equal(downRes.modifiedCount, 1);
        assert.deepEqual(calls[calls.length - 1].update, {
            $unset: {
                videoUrl: '',
                videoPosterUrl: '',
                mobileVideoUrl: '',
            },
        });
    });

    it('verifies admin API/upload routes enforce 401/403/422 RBAC, admin list renders video-only thumbnails, and modal layout prevents overflow', () => {
        const adminUploadRoute = fs.readFileSync(
            path.join(process.cwd(), 'admin-panel/src/app/api/upload/route.ts'),
            'utf8'
        );
        assert.ok(adminUploadRoute.includes('401: Authentication required'));
        assert.ok(adminUploadRoute.includes('403: Forbidden: Admin privileges required'));
        assert.ok(adminUploadRoute.includes('detectVideoMagicType'));

        const adminSlidesApiRoute = fs.readFileSync(
            path.join(process.cwd(), 'admin-panel/src/app/api/admin/hero-slides/route.ts'),
            'utf8'
        );
        assert.ok(adminSlidesApiRoute.includes('401: Authentication required'));
        assert.ok(adminSlidesApiRoute.includes('403: Admin privileges required'));
        assert.ok(adminSlidesApiRoute.includes('422'));

        const adminPageTsx = fs.readFileSync(
            path.join(process.cwd(), 'admin-panel/src/app/admin/hero-slides/page.tsx'),
            'utf8'
        );
        assert.ok(!adminPageTsx.includes('Desktop Image URL is required'));
        assert.ok(!adminPageTsx.includes('Desktop Image URL *'));
        assert.ok(adminPageTsx.includes('Image or video required'));
        assert.ok(adminPageTsx.includes('Add an image, a video, or both.'));
        assert.ok(adminPageTsx.includes("defaults to the video&apos;s first frame if there is no desktop image"));
        assert.ok(adminPageTsx.includes('minmax(0, 1fr) minmax(0, 1fr)'));
        assert.ok(adminPageTsx.includes('Video Only'));

        const heroCarouselTsx = fs.readFileSync(
            path.join(process.cwd(), 'src/components/HeroCarousel.tsx'),
            'utf8'
        );
        assert.ok(heroCarouselTsx.includes('showPausedFirstFrameFallback'));
        assert.ok(heroCarouselTsx.includes('showSolidColorTextFallback'));
        assert.ok(heroCarouselTsx.includes('hasImageLayer'));

        // Change 1: Video playback does not pause on hover
        assert.ok(!heroCarouselTsx.includes('shouldPlayNow = isInViewport && isTabVisible && !userPaused && !isHovered'));
        assert.ok(heroCarouselTsx.includes('const shouldPlayNow = isInViewport && isTabVisible;'));
        assert.ok(!heroCarouselTsx.includes('isHovered,\n    ]);'));
        assert.ok(heroCarouselTsx.includes('const pauseOnHover = isHovered && !playbackDecision.shouldRenderVideo;'));

        // Change 2: Pause/Play button completely removed from hero banner
        assert.ok(!heroCarouselTsx.includes('Pause banner video'));
        assert.ok(!heroCarouselTsx.includes('Play banner video'));
        assert.ok(!heroCarouselTsx.includes('userPaused'));
        assert.ok(!heroCarouselTsx.includes("import { Pause, Play } from 'lucide-react'"));
    });
});
