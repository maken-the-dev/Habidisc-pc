import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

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

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'html,body,#root{height:100%;overflow:hidden;}' }} />
        <script dangerouslySetInnerHTML={{ __html: nativeAuthBounce }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
