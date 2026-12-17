/**
 * Site configuration
 */
const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://tiyoypdf.tiyoy060.workers.dev'
).replace(/\/$/, '');

export const siteConfig = {
  name: 'TiyoyPDF',
  description: 'Professional PDF Tools - Free, Private & Browser-Based. Merge, split, compress, convert, and edit PDF files online without uploading to servers.',
  url: siteUrl,
  ogImage: '/images/og-image.png',
  links: {},
  creator: 'TiyoyPDF Team',
  keywords: [
    'PDF tools',
    'PDF editor',
    'merge PDF',
    'split PDF',
    'compress PDF',
    'convert PDF',
    'free PDF tools',
    'online PDF editor',
    'browser-based PDF',
    'private PDF processing',
  ],
  // SEO-related settings
  seo: {
    titleTemplate: '%s | TiyoyPDF',
    defaultTitle: 'TiyoyPDF - Professional PDF Tools',
    locale: 'en_US',
  },
};

/**
 * Navigation configuration
 */
export const navConfig = {
  mainNav: [
    { title: 'Home', href: '/' },
    { title: 'Tools', href: '/tools' },
    { title: 'About', href: '/about' },
    { title: 'FAQ', href: '/faq' },
  ],
  footerNav: [
    { title: 'Privacy', href: '/privacy' },
    { title: 'Contact', href: '/contact' },
  ],
};
