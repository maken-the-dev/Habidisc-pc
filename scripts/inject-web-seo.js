const fs = require('fs');
const path = require('path');

const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
const SITE_URL = 'https://habidisc.tool.maken.dev';
const TITLE = 'Habidisc for PC | Daily habit tracker for computer and Android';
const DESCRIPTION =
  'Habidisc for PC is the web habit tracker at habidisc.tool.maken.dev. Open it in the browser, link a computer from the phone, and keep habits, routines, and to-dos in sync with Android.';
const OG_IMAGE = 'https://www.maken.dev/downloads/habidisc/screenshot.jpg';
const LOGO = `${SITE_URL}/app-icon.png`;

if (!fs.existsSync(distIndex)) {
  console.error('dist/index.html is missing. Run the web export first.');
  process.exit(1);
}

const jsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Habidisc',
  applicationCategory: 'LifestyleApplication',
  operatingSystem: 'Web, Android',
  url: SITE_URL,
  description: DESCRIPTION,
  image: OG_IMAGE,
  logo: LOGO,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  publisher: { '@type': 'Organization', name: 'Maken.Dev', url: 'https://www.maken.dev' },
});

const seoFallback = `<main><h1>Habidisc for PC</h1><p>${DESCRIPTION}</p><p><a href="https://www.maken.dev/projects/habidisc/terms">Terms of Service</a> · <a href="https://www.maken.dev/projects/habidisc/privacy">Privacy Policy</a></p></main>`;

const badgeHtml = `<footer id="habidisc-badge"><a href="https://powerfulwebsites.io/site/habidisc.tool.maken.dev" target="_blank" rel="noopener">
  <img src="https://powerfulwebsites.io/badge/featured-dark.svg" alt="Featured on Powerful Websites" width="240" height="56" />
</a></footer>`;

const badgeCss = `<style id="habidisc-badge-style">html,body{height:100%;}body{display:flex;flex-direction:column;margin:0;overflow:hidden;background:#F7F4EA;}#root{display:flex;flex:1 1 auto;min-height:0;height:auto!important;}#habidisc-badge{flex:0 0 auto;display:flex;justify-content:center;align-items:center;padding:14px 16px 18px;background:#F7F4EA;}#habidisc-badge a{display:inline-flex;line-height:0;}#habidisc-badge img{display:block;width:240px;height:56px;max-width:calc(100vw - 32px);}body.habidisc-app #habidisc-badge{display:none;}</style>`;

const headTags = [
  `<title>${TITLE}</title>`,
  `<meta name="description" content="${DESCRIPTION}" />`,
  `<meta name="author" content="Maken.Dev" />`,
  `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />`,
  `<meta name="theme-color" content="#F0F2F0" />`,
  `<link rel="canonical" href="${SITE_URL}/" />`,
  `<link rel="icon" href="/app-icon.png" type="image/png" />`,
  `<link rel="apple-touch-icon" href="/app-icon.png" />`,
  `<meta property="og:site_name" content="Habidisc" />`,
  `<meta property="og:locale" content="en_US" />`,
  `<meta property="og:title" content="${TITLE}" />`,
  `<meta property="og:description" content="${DESCRIPTION}" />`,
  `<meta property="og:type" content="website" />`,
  `<meta property="og:url" content="${SITE_URL}/" />`,
  `<meta property="og:image" content="${OG_IMAGE}" />`,
  `<meta property="og:image:alt" content="Habidisc habit tracker" />`,
  `<meta name="twitter:card" content="summary_large_image" />`,
  `<meta name="twitter:title" content="${TITLE}" />`,
  `<meta name="twitter:description" content="${DESCRIPTION}" />`,
  `<meta name="twitter:image" content="${OG_IMAGE}" />`,
  `<script type="application/ld+json">${jsonLd}</script>`,
  `<style>#habidisc-seo{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}</style>`,
].join('\n    ');

let html = fs.readFileSync(distIndex, 'utf8');
html = html.replace(/<title>[\s\S]*?<\/title>/, '');
html = html.replace(/<meta name="description"[^>]*>\s*/g, '');
html = html.replace(/<meta name="theme-color"[^>]*>\s*/g, '');
html = html.replace('</head>', `    ${headTags}\n    ${badgeCss}\n  </head>`);
html = html.replace(
  /<noscript>[\s\S]*?<\/noscript>/,
  `<noscript>${seoFallback}</noscript>`,
);
if (!html.includes('id="habidisc-seo"')) {
  html = html.replace('<div id="root">', `<div id="habidisc-seo">${seoFallback}</div>\n    <div id="root">`);
}
if (!html.includes('id="habidisc-badge"')) {
  html = html.replace('</body>', `    ${badgeHtml}\n  </body>`);
}

fs.writeFileSync(distIndex, html);
console.log('Injected Habidisc SEO tags into dist/index.html');
