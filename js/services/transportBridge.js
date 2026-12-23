/**
 * Cross-platform Live Network & External Intent Bridge.
 * Works identically across:
 *   1. Android APK WebView (via window.AndroidBridge native HttpURLConnection — zero CORS)
 *   2. Desktop local Node.js proxy (/api/proxy — zero CORS for td.gov.hk CSVs)
 *   3. Standalone Web / Browser (direct fetch with cache: 'no-store')
 *
 * Enforces strict Live-First / Cache-Busting on every request so users always get fresh data.
 */

let androidCbSeq = 1;
const pendingAndroidRequests = new Map();

// Register global callback receiver for future Android WebView APK integration
if (typeof window !== 'undefined') {
  window.__onAndroidHttpResponse = function (reqId, ok, status, body, errorMsg) {
    const entry = pendingAndroidRequests.get(reqId);
    if (!entry) return;
    pendingAndroidRequests.delete(reqId);
    if (ok) {
      entry.resolve({ ok: status >= 200 && status < 300, status, text: body });
    } else {
      entry.reject(new Error(errorMsg || `Android HTTP error (${status})`));
    }
  };
}

export function isAndroidApk() {
  return typeof window !== 'undefined' && Boolean(window.AndroidBridge && typeof window.AndroidBridge.httpRequest === 'function');
}

export function isLocalProxyAvailable() {
  return (
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  );
}

/**
 * Append a cache-busting timestamp parameter cleanly to a URL.
 */
export function withCacheBuster(url, enabled = true) {
  if (!enabled) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_ts=${Date.now()}`;
}

/**
 * Perform a live no-cache HTTP request with timeout.
 * @param {string} url
 * @param {{ method?: string, headers?: Record<string,string>, body?: string, timeoutMs?: number, useProxy?: boolean, cacheBust?: boolean }} opts
 * @returns {Promise<{ ok: boolean, status: number, text: string }>}
 */
export async function liveHttpRequest(url, opts = {}) {
  const {
    method = 'GET',
    headers = {},
    body = undefined,
    timeoutMs = 7500,
    useProxy = false,
    cacheBust = true
  } = opts;

  const targetUrl = method === 'GET' ? withCacheBuster(url, cacheBust) : url;

  // 1. Android APK native bridge (no CORS limits, HttpURLConnection with useCaches=false)
  if (isAndroidApk()) {
    return new Promise((resolve, reject) => {
      const reqId = `req_${Date.now()}_${androidCbSeq++}`;
      const timer = setTimeout(() => {
        pendingAndroidRequests.delete(reqId);
        reject(new Error('Android HTTP request timeout'));
      }, timeoutMs);

      pendingAndroidRequests.set(reqId, {
        resolve: (res) => {
          clearTimeout(timer);
          resolve(res);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      });

      try {
        window.AndroidBridge.httpRequest(
          reqId,
          targetUrl,
          method,
          JSON.stringify({ 'Cache-Control': 'no-cache, no-store', ...headers }),
          body || ''
        );
      } catch (err) {
        clearTimeout(timer);
        pendingAndroidRequests.delete(reqId);
        reject(err);
      }
    });
  }

  // 2. Local Node.js proxy when needed for non-CORS endpoints (like www.td.gov.hk CSV)
  const finalUrl =
    useProxy && isLocalProxyAvailable()
      ? `/api/proxy?url=${encodeURIComponent(targetUrl)}`
      : targetUrl;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const fetchOpts = {
      method,
      cache: 'no-store',
      headers: method === 'POST' ? { 'Content-Type': 'application/json', ...headers } : headers,
      body,
      signal: controller ? controller.signal : undefined
    };

    const res = await fetch(finalUrl, fetchOpts);
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Open an external URL (Google Street View / Google Maps / YouTube).
 * On Android APK, delegates to Android Intent to launch native YouTube / Maps apps directly.
 */
export function openExternalUrl(url) {
  if (typeof window === 'undefined') return;
  if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === 'function') {
    window.AndroidBridge.openExternalUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Format a Date object into Hong Kong HH:MM:SS display string.
 */
export function formatTimeStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
