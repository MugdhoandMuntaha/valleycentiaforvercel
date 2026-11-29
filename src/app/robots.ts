import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://valleycentia.com';

    return {
        rules: {
            userAgent: '*',
            allow: '/',
            disallow: ['/api/', '/checkout/', '/admin/', '/profile/', '/account/', '/auth/'],
        },
        sitemap: `${baseUrl}/sitemap.xml`,
    };
}
