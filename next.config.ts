import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  allowedDevOrigins: [
    '192.168.0.*',
    '192.168.1.*',
    '10.0.0.*',
  ],
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 7, // 7 days cache
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'plus.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.googleusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'img.clerk.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.clerk.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.githubusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.pexels.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.amazonaws.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.vercel.app',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/uploads/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self)',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
  async redirects() {
    const adminBase = (process.env.NEXT_PUBLIC_ADMIN_URL || (
      process.env.NODE_ENV === 'development'
        ? 'http://localhost:3001/admin'
        : 'https://admin-valleycentia.vercel.app/admin'
    )).replace(/\/+$/, '');
    const adminOrigin = adminBase.replace(/\/admin$/, '');

    const omsBase = (process.env.NEXT_PUBLIC_OMS_URL || (
      process.env.NODE_ENV === 'development'
        ? 'http://localhost:3002/admin'
        : 'https://oms-valleycentia.vercel.app/admin'
    )).replace(/\/+$/, '');
    const omsOrigin = omsBase.replace(/\/admin$/, '');

    return [
      {
        source: '/signin',
        destination: '/auth/sign-in',
        permanent: false,
      },
      {
        source: '/signup',
        destination: '/auth/sign-up',
        permanent: false,
      },
      {
        source: '/oms',
        destination: omsBase,
        permanent: false,
      },
      {
        source: '/oms/:path*',
        destination: `${omsOrigin}/admin/:path*`,
        permanent: false,
      },
      {
        source: '/admin/orders',
        destination: `${omsOrigin}/admin/orders`,
        permanent: false,
      },
      {
        source: '/admin/orders/:path*',
        destination: `${omsOrigin}/admin/orders/:path*`,
        permanent: false,
      },
      {
        source: '/admin/social-orders',
        destination: `${omsOrigin}/admin/social-orders`,
        permanent: false,
      },
      {
        source: '/admin/social-orders/:path*',
        destination: `${omsOrigin}/admin/social-orders/:path*`,
        permanent: false,
      },
      {
        source: '/admin/couriers',
        destination: `${omsOrigin}/admin/couriers`,
        permanent: false,
      },
      {
        source: '/admin/couriers/:path*',
        destination: `${omsOrigin}/admin/couriers/:path*`,
        permanent: false,
      },
      {
        source: '/admin/cost-calculator',
        destination: `${omsOrigin}/admin/cost-calculator`,
        permanent: false,
      },
      {
        source: '/admin/cost-calculator/:path*',
        destination: `${omsOrigin}/admin/cost-calculator/:path*`,
        permanent: false,
      },
      {
        source: '/admin/analytics',
        destination: `${omsOrigin}/admin/analytics`,
        permanent: false,
      },
      {
        source: '/admin/analytics/:path*',
        destination: `${omsOrigin}/admin/analytics/:path*`,
        permanent: false,
      },
      {
        source: '/admin/incomplete',
        destination: `${omsOrigin}/admin/incomplete`,
        permanent: false,
      },
      {
        source: '/admin/incomplete/:path*',
        destination: `${omsOrigin}/admin/incomplete/:path*`,
        permanent: false,
      },
      {
        source: '/admin/guard',
        destination: `${omsOrigin}/admin/guard`,
        permanent: false,
      },
      {
        source: '/admin/guard/:path*',
        destination: `${omsOrigin}/admin/guard/:path*`,
        permanent: false,
      },
      {
        source: '/admin/settings/notifications',
        destination: `${omsOrigin}/admin/settings/notifications`,
        permanent: false,
      },
      {
        source: '/admin/settings/notifications/:path*',
        destination: `${omsOrigin}/admin/settings/notifications/:path*`,
        permanent: false,
      },
      {
        source: '/admin',
        destination: adminBase,
        permanent: false,
      },
      {
        source: '/admin/:path*',
        destination: `${adminOrigin}/admin/:path*`,
        permanent: false,
      },
    ];
  },
  async rewrites() {
    const omsBase = (process.env.NEXT_PUBLIC_OMS_URL || (
      process.env.NODE_ENV === 'development'
        ? 'http://localhost:3002/admin'
        : 'https://oms-valleycentia.vercel.app/admin'
    )).replace(/\/+$/, '');
    const omsOrigin = omsBase.replace(/\/admin$/, '');

    return [
      {
        source: '/api/v1/:path*',
        destination: '/api/:path*',
      },
      {
        source: '/api/webhooks/social/:path*',
        destination: `${omsOrigin}/api/webhooks/social/:path*`,
      },
      {
        source: '/api/webhooks/courier/:path*',
        destination: `${omsOrigin}/api/webhooks/courier/:path*`,
      },
    ];
  },
};

export default nextConfig;
