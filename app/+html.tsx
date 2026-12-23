import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const SITE_URL = 'https://habidisc.tool.maken.dev';
const TITLE = 'Habidisc for PC | Daily habit tracker for computer and Android';
const DESCRIPTION =
  'Habidisc for PC is the web habit tracker at habidisc.tool.maken.dev. Open it in the browser, link a computer from the phone, and keep habits, routines, and to-dos in sync with Android.';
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
  <h1>Habidisc for PC</h1>
  <p>${DESCRIPTION}</p>
  <p><a href="https://www.maken.dev/projects/habidisc/terms">Terms of Service</a> · <a href="https://www.maken.dev/projects/habidisc/privacy">Privacy Policy</a></p>
</main>
`;

const badgeHtml = `<a href="https://powerfulwebsites.io/site/habidisc.tool.maken.dev" target="_blank" rel="noopener">
  <img src="https://powerfulwebsites.io/badge/featured-dark.svg" alt="Featured on Powerful Websites" width="240" height="56" />
</a>`;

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
              'html,body{height:100%;overflow:hidden;}body{display:flex;flex-direction:column;margin:0;background:#F7F4EA;}#root{display:flex;flex:1 1 auto;min-height:0;height:auto;}#habidisc-seo{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}#habidisc-badge{flex:0 0 auto;display:flex;justify-content:center;align-items:center;padding:14px 16px 18px;background:#F7F4EA;}#habidisc-badge a{display:inline-flex;line-height:0;}#habidisc-badge img{display:block;width:240px;height:56px;max-width:calc(100vw - 32px);}body.habidisc-app #habidisc-badge{display:none;}',
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: nativeAuthBounce }} />
      </head>
      <body>
        <div id="habidisc-seo" dangerouslySetInnerHTML={{ __html: seoFallback }} />
        <noscript dangerouslySetInnerHTML={{ __html: seoFallback }} />
        {children}
        <footer id="habidisc-badge" dangerouslySetInnerHTML={{ __html: badgeHtml }} />
      </body>
    </html>
  );
}
