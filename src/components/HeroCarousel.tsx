'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { resolveHeroSlidePlayback } from '@/lib/heroSlideVideoUtils';

export interface HeroSlide {
    image?: string | null;
    mobileImage?: string | null;
    video?: string | null;
    videoPoster?: string | null;
    mobileVideo?: string | null;
    title?: string;
    subtitle?: string;
    ctaText?: string;
    textColor?: string;
    alt: string;
    background: string;
    link?: string;
}

interface HeroCarouselProps {
    slides?: HeroSlide[];
}

export default function HeroCarousel({ slides = [] }: HeroCarouselProps) {
    const [current, setCurrent] = useState(0);
    const [imgError, setImgError] = useState<Set<number>>(new Set());
    const [videoErrors, setVideoErrors] = useState<Set<number>>(new Set());
    const [videoPlaying, setVideoPlaying] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [isInViewport, setIsInViewport] = useState(true);
    const [isTabVisible, setIsTabVisible] = useState(true);
    const [isMobileViewport, setIsMobileViewport] = useState(false);
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const [connectionState, setConnectionState] = useState<{ saveData: boolean; effectiveType: string | null }>({
        saveData: false,
        effectiveType: null,
    });

    const [isDragging, setIsDragging] = useState(false);
    const [dragStartX, setDragStartX] = useState(0);
    const [dragDelta, setDragDelta] = useState(0);

    const containerRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const autoPlayRef = useRef<NodeJS.Timeout | null>(null);

    // 1. Detect viewport breakpoint (mobile <= 768px), prefers-reduced-motion, and Network Information API (Save-Data / 2G)
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const mobileMq = window.matchMedia('(max-width: 768px)');
        const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');

        const onMobileChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
        const onMotionChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
        mobileMq.addEventListener?.('change', onMobileChange);
        motionMq.addEventListener?.('change', onMotionChange);

        const nav = navigator as Navigator & {
            connection?: {
                saveData?: boolean;
                effectiveType?: string;
                addEventListener?: (type: string, fn: () => void) => void;
                removeEventListener?: (type: string, fn: () => void) => void;
            };
        };

        const syncConnection = () => {
            if (nav.connection) {
                setConnectionState({
                    saveData: Boolean(nav.connection.saveData),
                    effectiveType: nav.connection.effectiveType || null,
                });
            }
        };
        nav.connection?.addEventListener?.('change', syncConnection);

        const frameId = window.requestAnimationFrame(() => {
            setIsMobileViewport(mobileMq.matches);
            setPrefersReducedMotion(motionMq.matches);
            syncConnection();
        });

        return () => {
            window.cancelAnimationFrame(frameId);
            mobileMq.removeEventListener?.('change', onMobileChange);
            motionMq.removeEventListener?.('change', onMotionChange);
            nav.connection?.removeEventListener?.('change', syncConnection);
        };
    }, []);

    // 2. IntersectionObserver & Page Visibility API: pause/reset video when off-screen or tab hidden
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const handleVisibility = () => {
            setIsTabVisible(!document.hidden);
        };
        document.addEventListener('visibilitychange', handleVisibility);

        let observer: IntersectionObserver | null = null;
        if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
            observer = new IntersectionObserver(
                (entries) => {
                    const entry = entries[0];
                    if (entry) {
                        setIsInViewport(entry.isIntersecting);
                    }
                },
                { threshold: 0.15 }
            );
            observer.observe(containerRef.current);
        }

        return () => {
            document.removeEventListener('visibilitychange', handleVisibility);
            observer?.disconnect();
        };
    }, []);

    const goTo = useCallback((index: number) => {
        setCurrent(index);
        setDragDelta(0);
        setVideoPlaying(false);
    }, []);

    const handleImgError = (index: number) => {
        setImgError((prev) => new Set(prev).add(index));
    };

    const handleVideoError = (index: number) => {
        setVideoErrors((prev) => new Set(prev).add(index));
        setVideoPlaying(false);
    };

    const goNext = useCallback(() => {
        if (slides.length === 0) return;
        setCurrent((prev) => (prev + 1) % slides.length);
        setDragDelta(0);
        setVideoPlaying(false);
    }, [slides.length]);

    const goPrev = useCallback(() => {
        if (slides.length === 0) return;
        setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
        setDragDelta(0);
        setVideoPlaying(false);
    }, [slides.length]);

    const slide = slides[current];

    const playbackDecision = useMemo(() => {
        if (!slide) {
            return {
                shouldRenderVideo: false,
                activeVideoSrc: null,
                posterSrc: '',
                firstFrameVideoSrc: null,
                desktopImageSrc: null,
                mobileImageSrc: null,
            };
        }
        return resolveHeroSlidePlayback({
            videoUrl: slide.video,
            mobileVideoUrl: slide.mobileVideo,
            imageUrl: slide.image,
            mobileImageUrl: slide.mobileImage,
            videoPosterUrl: slide.videoPoster,
            isMobileViewport,
            prefersReducedMotion,
            saveData: connectionState.saveData,
            effectiveType: connectionState.effectiveType,
            hasVideoError: videoErrors.has(current),
        });
    }, [slide, isMobileViewport, prefersReducedMotion, connectionState, videoErrors, current]);

    // 3. Control active <video> playback (muted + playsInline before play(), catch blocked autoplay promise)
    useEffect(() => {
        const videoEl = videoRef.current;
        if (!videoEl || !playbackDecision.shouldRenderVideo) {
            return;
        }

        videoEl.muted = true;
        videoEl.defaultMuted = true;
        videoEl.playsInline = true;

        const shouldPlayNow = isInViewport && isTabVisible;

        if (shouldPlayNow) {
            const playPromise = videoEl.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(() => {
                    // Autoplay blocked (e.g. iOS Low Power Mode):
                    // If a poster/image exists, keep it visible; if video-only, the video stays paused on its first frame (#t=0.001).
                    setVideoPlaying(false);
                });
            }
        } else {
            videoEl.pause();
            if (!isInViewport || !isTabVisible) {
                try {
                    videoEl.currentTime = 0;
                } catch {}
            }
        }
    }, [
        current,
        playbackDecision.shouldRenderVideo,
        playbackDecision.activeVideoSrc,
        isInViewport,
        isTabVisible,
    ]);

    // Unload video on unmount to avoid mobile memory growth
    useEffect(() => {
        const videoEl = videoRef.current;
        return () => {
            if (videoEl) {
                try {
                    videoEl.pause();
                    videoEl.removeAttribute('src');
                    videoEl.load();
                } catch {}
            }
        };
    }, [current]);

    // 4. Auto-advance timer:
    // - For image slides: advances every 5000ms (pauses on hover so copy can be read).
    // - For video slides: plays continuously without freezing on hover; waits for video onEnded when multi-slide (with a 20s safety cap), or loops when single-slide.
    const resetAutoPlay = useCallback(() => {
        if (autoPlayRef.current) clearInterval(autoPlayRef.current);
        const pauseOnHover = isHovered && !playbackDecision.shouldRenderVideo;
        if (slides.length <= 1 || pauseOnHover || !isInViewport || !isTabVisible) {
            return;
        }
        const intervalMs = playbackDecision.shouldRenderVideo && videoPlaying ? 20000 : 5000;
        autoPlayRef.current = setInterval(goNext, intervalMs);
    }, [goNext, slides.length, isHovered, isInViewport, isTabVisible, playbackDecision.shouldRenderVideo, videoPlaying]);

    useEffect(() => {
        resetAutoPlay();
        return () => {
            if (autoPlayRef.current) clearInterval(autoPlayRef.current);
        };
    }, [resetAutoPlay]);

    // Pointer handlers for drag/swipe
    const handlePointerDown = (e: React.PointerEvent) => {
        if (slides.length <= 1) return;
        setIsDragging(true);
        setDragStartX(e.clientX);
        setDragDelta(0);
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (!isDragging) return;
        setDragDelta(e.clientX - dragStartX);
    };

    const handlePointerUp = () => {
        if (!isDragging) return;
        setIsDragging(false);
        const threshold = 80;
        if (dragDelta < -threshold) {
            goNext();
        } else if (dragDelta > threshold) {
            goPrev();
        } else {
            setDragDelta(0);
        }
        resetAutoPlay();
    };

    // Only navigate if it was a click (not a drag)
    const wasClick = useRef(true);
    const handleClickDown = () => { wasClick.current = true; };
    const handleClickMove = () => { if (Math.abs(dragDelta) > 5) wasClick.current = false; };
    const handleClick = (e: React.MouseEvent) => {
        if (!wasClick.current) e.preventDefault();
    };

    if (!slides || slides.length === 0 || !slide) {
        return null;
    }

    const hasImageLayer = Boolean(
        (playbackDecision.desktopImageSrc || playbackDecision.mobileImageSrc) &&
        !imgError.has(current)
    );

    const showPausedFirstFrameFallback = Boolean(
        !hasImageLayer &&
        !playbackDecision.shouldRenderVideo &&
        playbackDecision.firstFrameVideoSrc
    );

    const showSolidColorTextFallback = Boolean(
        !hasImageLayer &&
        !playbackDecision.shouldRenderVideo &&
        !playbackDecision.firstFrameVideoSrc
    );

    return (
        <section
            ref={containerRef}
            className="hero-section"
            style={{
                position: 'relative',
                width: '100%',
                overflow: 'hidden',
                background: slide.background || '#f0efed',
                cursor: isDragging ? 'grabbing' : 'grab',
                userSelect: 'none',
                touchAction: 'pan-y',
                transition: 'none',
            }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => {
                setIsHovered(false);
                handlePointerUp();
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
        >
            {/* Slide Content */}
            <div
                className="hero-slide-content"
                role={!hasImageLayer ? 'img' : undefined}
                aria-label={!hasImageLayer ? slide.alt : undefined}
                style={{
                    position: 'relative',
                    width: '100%',
                    lineHeight: 0,
                    transition: 'none',
                    ...(hasImageLayer
                        ? {}
                        : {
                              aspectRatio: '1920 / 600',
                              background: slide.background || '#f0efed',
                          }),
                }}
            >
                {/* 1. Image / Poster Layer (Only rendered when a valid image or poster URL exists — never renders <img src="">) */}
                {hasImageLayer && (
                    <>
                        {playbackDecision.desktopImageSrc && (
                            <div className="desktop-hero-image" style={{ position: 'relative' }}>
                                <Image
                                    src={playbackDecision.desktopImageSrc}
                                    alt={slide.alt}
                                    width={1920}
                                    height={700}
                                    priority={current === 0}
                                    sizes="100vw"
                                    style={{
                                        width: '100%',
                                        height: 'auto',
                                        display: 'block',
                                    }}
                                    draggable={false}
                                    onError={() => handleImgError(current)}
                                />
                            </div>
                        )}

                        {playbackDecision.mobileImageSrc && (
                            <div className="mobile-hero-image" style={{ position: 'relative' }}>
                                <Image
                                    src={playbackDecision.mobileImageSrc}
                                    alt={slide.alt}
                                    width={800}
                                    height={800}
                                    priority={current === 0}
                                    sizes="100vw"
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'cover',
                                        display: 'block',
                                    }}
                                    draggable={false}
                                    onError={() => handleImgError(current)}
                                />
                            </div>
                        )}
                    </>
                )}

                {/* 2. Paused First-Frame Fallback for Video-Only Slides under Reduced-Motion / Save-Data / 2G */}
                {showPausedFirstFrameFallback && playbackDecision.firstFrameVideoSrc && (
                    <video
                        key={`hero-video-still-${current}-${playbackDecision.firstFrameVideoSrc}`}
                        src={playbackDecision.firstFrameVideoSrc}
                        muted
                        playsInline
                        preload="metadata"
                        aria-hidden="true"
                        tabIndex={-1}
                        draggable={false}
                        disablePictureInPicture
                        onError={() => handleVideoError(current)}
                        className="hero-slide-video-still"
                        style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'center',
                            display: 'block',
                            pointerEvents: 'none',
                            zIndex: 2,
                        }}
                    />
                )}

                {/* 3. Solid Background Fallback (if video errors and no image/poster exists — never broken icon or skipped slide) */}
                {showSolidColorTextFallback && (
                    <div
                        style={{
                            width: '100%',
                            height: '100%',
                            minHeight: '220px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '40px',
                            background: slide.background || '#f0efed',
                        }}
                    >
                        <span
                            style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: '32px',
                                fontWeight: 700,
                                color: slide.textColor || '#4a3f35',
                                textAlign: 'center',
                                lineHeight: 1.3,
                            }}
                        >
                            {slide.title || slide.alt}
                        </span>
                        {slide.subtitle && (
                            <span
                                style={{
                                    fontFamily: "'Inter', sans-serif",
                                    fontSize: '15px',
                                    color: slide.textColor || '#4a3f35',
                                    opacity: 0.85,
                                    marginTop: '8px',
                                    textAlign: 'center',
                                    lineHeight: 1.4,
                                }}
                            >
                                {slide.subtitle}
                            </span>
                        )}
                    </div>
                )}

                {/* 4. Active Playing Video Layer */}
                {playbackDecision.shouldRenderVideo && playbackDecision.activeVideoSrc && (
                    <video
                        ref={videoRef}
                        key={`hero-video-${current}-${playbackDecision.activeVideoSrc}`}
                        src={playbackDecision.activeVideoSrc}
                        poster={playbackDecision.posterSrc || undefined}
                        muted
                        loop={slides.length <= 1}
                        playsInline
                        autoPlay
                        preload="metadata"
                        aria-hidden="true"
                        tabIndex={-1}
                        draggable={false}
                        disablePictureInPicture
                        onPlaying={() => setVideoPlaying(true)}
                        onEnded={() => {
                            if (slides.length > 1) {
                                goNext();
                            }
                        }}
                        onError={() => handleVideoError(current)}
                        className="hero-slide-video"
                        style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'center',
                            display: 'block',
                            // When a poster/image exists, crossfade onPlaying; when video-only, show immediately over background (#t=0.001)
                            opacity: (!hasImageLayer || videoPlaying) ? 1 : 0,
                            transition: 'opacity 0.25s ease',
                            pointerEvents: 'none',
                            userSelect: 'none',
                            WebkitUserSelect: 'none',
                            zIndex: 2,
                        }}
                    />
                )}
            </div>

            {/* Click Overlay Link — makes the entire slide clickable */}
            {slide.link && (
                <Link
                    href={slide.link}
                    onMouseDown={handleClickDown}
                    onMouseMove={handleClickMove}
                    onClick={handleClick}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 5,
                        cursor: 'pointer',
                    }}
                    draggable={false}
                    aria-label={slide.alt}
                />
            )}


            {/* Carousel Dots */}
            <div
                className="hero-dots"
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '0px',
                    position: 'absolute',
                    bottom: '16px',
                    left: 0,
                    right: 0,
                    zIndex: 10,
                    pointerEvents: 'none',
                }}
            >
                {slides.map((_, idx) => (
                    <button
                        key={idx}
                        onClick={() => {
                            goTo(idx);
                            resetAutoPlay();
                        }}
                        style={{
                            width: '20px',
                            height: '32px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            padding: 0,
                            pointerEvents: 'auto',
                        }}
                        aria-label={`Slide ${idx + 1}`}
                    >
                        <span
                            style={{
                                width: '7px',
                                height: '7px',
                                borderRadius: '50%',
                                background: idx === current ? '#1a1a1a' : 'transparent',
                                border: `1.5px solid ${idx === current ? '#1a1a1a' : 'rgba(26, 26, 26, 0.4)'}`,
                                display: 'block',
                                transition: 'all 0.3s ease',
                                transform: idx === current ? 'scale(1.1)' : 'scale(1)',
                            }}
                        />
                    </button>
                ))}
            </div>
        </section>
    );
}
