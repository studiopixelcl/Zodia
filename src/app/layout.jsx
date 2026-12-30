import '../styles/globals.css';
import { Cinzel, Space_Grotesk } from 'next/font/google';
import AuthProvider from "../components/AuthProvider";
import { SITE_NAME, SITE_FULL_TITLE, SITE_ORIGIN, SITE_BASE_URL, CREATOR_NAME } from '../lib/site-config';

const cinzel = Cinzel({
  subsets: ['latin'],
  variable: '--font-cinzel',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

export const viewport = {
  themeColor: '#07080D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: SITE_FULL_TITLE,
  description: 'Conexiones auténticas basadas en quién eres realmente. Astrología, numerología, comunidad viva y videojuegos RPG en un solo lugar.',
  applicationName: SITE_NAME,
  authors: [{ name: CREATOR_NAME }],
  keywords: ['Zodia', 'Astrología', 'Numerología', 'Conexiones', 'Citas conscientes', 'Signos zodiacales', 'Horóscopo', 'Sinastría', 'Zelios'],
  manifest: '/zodia/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: SITE_NAME,
  },
  icons: {
    icon: [
      { url: '/zodia/assets/logo.png', type: 'image/png' },
      { url: '/zodia/assets/ico.png', type: 'image/png' },
    ],
    apple: [
      { url: '/zodia/assets/logo.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: '/zodia/assets/logo.png',
  },
  openGraph: {
    title: SITE_FULL_TITLE,
    description: 'Conexiones auténticas basadas en quién eres realmente. Astrología, numerología, comunidad viva y videojuegos RPG en un solo lugar.',
    url: SITE_BASE_URL,
    siteName: SITE_NAME,
    images: [
      {
        url: `${SITE_BASE_URL}/assets/og-banner.png`,
        width: 1200,
        height: 675,
        type: 'image/png',
        alt: SITE_FULL_TITLE,
      },
    ],
    locale: 'es_CL',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_FULL_TITLE,
    description: 'Conexiones auténticas basadas en quién eres realmente. Astrología, numerología, comunidad viva y videojuegos RPG en un solo lugar.',
    images: [`${SITE_BASE_URL}/assets/og-banner.png`],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${cinzel.variable} ${spaceGrotesk.variable}`}>
      <head>
        {/* Fallback directo para crawlers de WhatsApp y mensajería */}
        <meta property="og:image" content={`${SITE_BASE_URL}/assets/og-banner.png`} />
        <meta property="og:image:secure_url" content={`${SITE_BASE_URL}/assets/og-banner.png`} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="675" />
        <link rel="image_src" href={`${SITE_BASE_URL}/assets/og-banner.png`} />
      </head>
      <body>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}