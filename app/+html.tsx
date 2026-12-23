import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const SITE_URL = 'https://habidisc.tool.maken.dev';
const TITLE = 'Habidisc — Daily habit tracker for PC and Android';
const DESCRIPTION =
  'Habidisc is a daily habit tracker for PC and Android. Open it in the browser, link a computer from the phone, and keep habits, routines, and to-dos in sync.';
const OG_IMAGE = 'https://www.maken.dev/downloads/habidisc/screenshot.jpg';
const LOGO = `${SITE_URL}/app-icon.png`;

const nativeAuthBounce = `
(function () {
  try {
    if (!/Android/i.test(navigator.userAgent || '')) return;
    var params = new URLSearchParams(window.location.search || '');
    var hash = (window.location.hash || '').replace(/^#/, '');
    if (hash) {
      new URLSearchParams(hash).forEach(function (value, key) {
        if (!params.has(key)) params.set(key, value);
      });
    }
    var hasSession = params.get('code') || (params.get('access_token') && params.get('refresh_token'));
    if (!hasSession) return;
    var target = 'intent://login-callback?' + params.toString() + '#Intent;scheme=forge;package=com.maken.dev.forge;end';
    window.location.replace(target);
    window.setTimeout(function () {
      if (document.getElementById('habidisc-return')) return;
      var button = document.createElement('button');
      button.id = 'habidisc-return';
      button.textContent = 'Return to Habidisc';
      button.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:99999;padding:16px;border:0;border-radius:14px;background:#1F6B4A;color:#fff;font:700 16px sans-serif';
      button.onclick = function () { window.location.replace(target); };
      document.body.appendChild(button);
    }, 900);
  } catch (e) {}
})();
`;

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
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  publisher: {
    '@type': 'Organization',
    name: 'Maken.Dev',
    url: 'https://www.maken.dev',
  },
});

const seoFallback = `
<main>
  <h1>Habidisc</h1>
  <p>${DESCRIPTION}</p>
  <p>Use Habidisc on this computer. Open Habidisc on your phone, go to Settings, tap Link a computer, and scan the QR code.</p>
  <p><a href="${SITE_URL}">Open Habidisc</a> · <a href="https://www.maken.dev/projects/habidisc">Habidisc on Maken.Dev</a> · <a href="https://play.google.com/store/apps/details?id=com.maken.dev.forge">Habidisc on Google Play</a></p>
</main>
`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <meta name="author" content="Maken.Dev" />
        <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
        <meta name="theme-color" content="#F0F2F0" />
        <link rel="canonical" href={`${SITE_URL}/`} />
        <link rel="icon" href="/app-icon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/app-icon.png" />
        <meta property="og:site_name" content="Habidisc" />
        <meta property="og:locale" content="en_US" />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${SITE_URL}/`} />
        <meta property="og:image" content={OG_IMAGE} />
        <meta property="og:image:alt" content="Habidisc habit tracker" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={TITLE} />
        <meta name="twitter:description" content={DESCRIPTION} />
        <meta name="twitter:image" content={OG_IMAGE} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html:
              'html,body,#root{height:100%;overflow:hidden;}#habidisc-seo{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}',
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: nativeAuthBounce }} />
      </head>
      <body>
        <div id="habidisc-seo" dangerouslySetInnerHTML={{ __html: seoFallback }} />
        <noscript dangerouslySetInnerHTML={{ __html: seoFallback }} />
        {children}
      </body>
    </html>
  );
}
