import { SITE_BASE_URL } from '../lib/site-config';

export default function sitemap() {
  const lastModified = new Date();
  return [
    {
      url: SITE_BASE_URL,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_BASE_URL}/privacidad`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${SITE_BASE_URL}/terminos`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${SITE_BASE_URL}/normas`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ];
}
