'use client';

import React, { useEffect, useRef, useState, useMemo, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styles from './AdBannerGrid.module.css';
import type { PromoBannerData } from '@/lib/db/queries';

export interface AdBanner {
  id: number;
  image?: string;
  mobileImage?: string | null;
  video?: string | null;
  videoPoster?: string | null;
  alt: string;
  href?: string | null;
  position?: number;
}

export const DEFAULT_ADS: AdBanner[] = [
  {
    id: 1,
    image: '/ads/ad-skincare.jpg',
    alt: 'Your Glow Essentials – Premium Skincare Collection',
    href: '/shop?category=skincare',
    position: 1,
  },
  {
    id: 2,
    image: '/ads/ad-makeup.jpg',
    alt: 'Makeup Meets Skincare – Radiant Beauty',
    href: '/shop?category=makeup',
    position: 2,
  },
  {
    id: 3,
    image: '/ads/ad-babycare.jpg',
    alt: 'Gentle Care Happy Baby – Organic & Nurturing',
    href: '/shop?category=baby-care',
    position: 3,
  },
  {
    id: 4,
    image: '/ads/ad-haircare.svg',
    alt: 'Healthy Hair Starts Here – Hair Care Collection',
    href: '/shop?category=hair-care',
    position: 4,
  },
];

interface AdBannerGridProps {
  ads?: AdBanner[];
  banners?: PromoBannerData[];
}

interface BannerItemProps {
  ad: AdBanner;
  isMobile: boolean;
  prefersReducedMotion: boolean;
  isSaveDataOrSlow: boolean;
}

function BannerItem({ ad, isMobile, prefersReducedMotion, isSaveDataOrSlow }: BannerItemProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isInViewport, setIsInViewport] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const effectiveImage = (isMobile && ad.mobileImage) ? ad.mobileImage : (ad.image || ad.mobileImage || undefined);
  const hasVideo = Boolean(ad.video && !videoError);
  const shouldPlayVideo = Boolean(
    hasVideo &&
    !prefersReducedMotion &&
    !isSaveDataOrSlow &&
    isInViewport
  );

  const posterUrl = ad.videoPoster || effectiveImage || (ad.video ? `${ad.video}#t=0.001` : undefined);
  const hasImage = Boolean(effectiveImage);

  // IntersectionObserver: Pause and unload video when off-screen to preserve resources
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsInViewport(entry.isIntersecting);
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Manage video playback based on visibility and playback state
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !hasVideo) return;

    if (shouldPlayVideo) {
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => setVideoPlaying(true))
          .catch(() => {
            // Autoplay blocked by browser policy -> show poster/image fallback
            setVideoPlaying(false);
          });
      }
    } else {
      video.pause();
      setVideoPlaying(false);
    }
  }, [shouldPlayVideo, hasVideo]);

  // Handle Page Visibility (pause on tab blur)
  useEffect(() => {
    const handleVisibility = () => {
      const video = videoRef.current;
      if (!video || !hasVideo) return;
      if (document.hidden) {
        video.pause();
        setVideoPlaying(false);
      } else if (shouldPlayVideo) {
        video.play().then(() => setVideoPlaying(true)).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [shouldPlayVideo, hasVideo]);

  // Unload video on unmount
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (video) {
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {}
      }
    };
  }, [hasVideo]);

  const content = (
    <div ref={cardRef} style={{ width: '100%', height: '100%', position: 'relative' }}>
      {/* 1. Underlying Image / Fallback Layer */}
      {hasImage && (
        <Image
          src={effectiveImage!}
          alt={ad.alt}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1540px) 50vw, 740px"
          className={styles.image}
          priority={ad.id <= 2}
        />
      )}

      {/* 2. Video Layer */}
      {hasVideo && (
        <video
          ref={videoRef}
          src={ad.video!}
          poster={posterUrl}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          aria-hidden="true"
          onError={() => setVideoError(true)}
          className={styles.video}
          style={{
            opacity: !hasImage || videoPlaying ? 1 : 0,
          }}
        />
      )}

      {/* 3. Hover Overlay */}
      <div className={styles.overlay} />
    </div>
  );

  // If a link exists, wrap the entire banner in one link
  if (ad.href && ad.href.trim().length > 0) {
    return (
      <Link href={ad.href} className={styles.card} aria-label={ad.alt}>
        {content}
      </Link>
    );
  }

  // Non-clickable banner with no link
  return (
    <div className={`${styles.card} ${styles.cardNoLink}`} aria-label={ad.alt} role="img">
      {content}
    </div>
  );
}

const subscribeMobileMedia = (onStoreChange: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(max-width: 768px)');
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
};

export default function AdBannerGrid({ ads, banners }: AdBannerGridProps) {
  const isMobile = useSyncExternalStore(
    subscribeMobileMedia,
    () => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false),
    () => false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isSaveDataOrSlow, setIsSaveDataOrSlow] = useState(false);

  // Detect user preferences: reduced motion, and Save-Data / 2G connection
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Reduced motion
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(motionQuery.matches);
    const handleMotion = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    motionQuery.addEventListener('change', handleMotion);

    // Network & Data Saver
    const nav = navigator as any;
    const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
    if (conn) {
      const isSlow = conn.saveData === true || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g';
      setIsSaveDataOrSlow(isSlow);
    }

    return () => {
      motionQuery.removeEventListener('change', handleMotion);
    };
  }, []);

  // Normalize items from either `banners` (PromoBannerData[]) or `ads` (AdBanner[])
  const bannerItems = useMemo<AdBanner[]>(() => {
    if (banners && Array.isArray(banners)) {
      const activeBanners = banners.filter(b => b.is_active && (b.image_url || b.mobile_image_url || b.video_url));
      if (activeBanners.length === 0 && (!ads || ads.length === 0)) {
        return [];
      }
      if (activeBanners.length > 0) {
        return activeBanners.map(b => ({
          id: b.position,
          position: b.position,
          image: b.image_url || undefined,
          mobileImage: b.mobile_image_url || undefined,
          video: b.video_url || undefined,
          videoPoster: b.video_poster_url || undefined,
          alt: b.alt_text || b.title,
          href: b.link_url || null,
        }));
      }
    }

    if (ads && Array.isArray(ads) && ads.length > 0) {
      return ads;
    }

    return DEFAULT_ADS;
  }, [banners, ads]);

  // If all 4 positions are inactive or empty, cleanly collapse the section (no empty hole)
  if (!bannerItems || bannerItems.length === 0) {
    return null;
  }

  // Choose responsive reflow class for fewer than 4 banners
  let gridLayoutClass = styles.grid;
  if (bannerItems.length === 1) {
    gridLayoutClass = `${styles.grid} ${styles.gridCount1}`;
  } else if (bannerItems.length === 2) {
    gridLayoutClass = `${styles.grid} ${styles.gridCount2}`;
  } else if (bannerItems.length === 3) {
    gridLayoutClass = `${styles.grid} ${styles.gridCount3}`;
  }

  return (
    <section className={styles.section} aria-label="Promotional Banners">
      <div className={styles.container}>
        <div className={gridLayoutClass}>
          {bannerItems.map((ad) => (
            <BannerItem
              key={ad.id}
              ad={ad}
              isMobile={isMobile}
              prefersReducedMotion={prefersReducedMotion}
              isSaveDataOrSlow={isSaveDataOrSlow}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
