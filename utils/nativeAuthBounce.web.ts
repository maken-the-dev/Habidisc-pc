function collectAuthParams() {
  const params = new URLSearchParams(window.location.search || '');
  const hash = (window.location.hash || '').replace(/^#/, '');
  if (hash) {
    new URLSearchParams(hash).forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }
  return params;
}

function appIntentUrl(params: URLSearchParams) {
  return `intent://login-callback?${params.toString()}#Intent;scheme=forge;package=com.maken.dev.forge;end`;
}

/** Send Android auth callbacks back to the Habidisc app before the website consumes them. */
export function bounceNativeAuthCallback() {
  if (typeof window === 'undefined') return;
  if (!/Android/i.test(window.navigator.userAgent || '')) return;

  const params = collectAuthParams();
  const hasSession = Boolean(params.get('code') || (params.get('access_token') && params.get('refresh_token')));
  if (!hasSession) return;

  const target = appIntentUrl(params);
  window.location.replace(target);
  window.setTimeout(() => {
    if (document.getElementById('habidisc-return')) return;
    const button = document.createElement('button');
    button.id = 'habidisc-return';
    button.textContent = 'Return to Habidisc';
    button.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:99999;padding:16px;border:0;border-radius:14px;background:#1F6B4A;color:#fff;font:700 16px sans-serif';
    button.onclick = () => window.location.replace(target);
    document.body.appendChild(button);
  }, 900);
}

bounceNativeAuthCallback();
