import { SITE_BASE_URL, SITE_ORIGIN } from '../lib/site-config';

export default function robots() {
  return {
    rules: {
      userAgent: '*',
      allow: ['/zodia', '/zodia/privacidad', '/zodia/terminos', '/zodia/normas'],
      disallow: ['/zodia/admin', '/zodia/api', '/zodia/dashboard', '/zodia/welcome'],
    },
    sitemap: `${SITE_BASE_URL}/sitemap.xml`,
    host: SITE_ORIGIN,
  };
}
