(function (global) {
  'use strict';

  const DEFAULT_ORIGIN = 'https://www.irctc.co.in';
  const pendingCalls = new Map();

  const MAPPS_REFERERS = [
    [/validateUser/i, 'https://www.irctc.co.in/nget/train-search'],
    [/altAvlEnq/i, 'https://www.irctc.co.in/nget/train-search'],
    [/avlFarenquiry/i, 'https://www.irctc.co.in/nget/booking/train-list'],
    [/boardingStationEnq/i, 'https://www.irctc.co.in/nget/booking/train-list'],
    [/allLapAvlFareEnq/i, 'https://www.irctc.co.in/nget/booking/psgninput'],
    [/addonServices/i, 'https://www.irctc.co.in/nget/booking/reviewBooking'],
    [/bookingInitPayment/i, 'https://www.irctc.co.in/nget/payment/bkgPaymentOptions'],
    [/mapps1\//i, 'https://www.irctc.co.in/nget/train-search'],
  ];

  function refererForUrl(url) {
    const u = String(url || '');
    for (const [re, ref] of MAPPS_REFERERS) {
      if (re.test(u)) return ref;
    }
    return 'https://www.irctc.co.in/nget/train-search';
  }

  function saveCapturedTokens(partial) {
    if (!partial || typeof partial !== 'object' || !Object.keys(partial).length) return;
    try {
      const cur = JSON.parse(localStorage.getItem('ir:tokens') || '{}');
      const next = Object.assign({}, cur, partial, {
        lastUpdated: new Date().toISOString(),
        source: 'android-hook',
      });
      localStorage.setItem('ir:tokens', JSON.stringify(next));
      try {
        window.dispatchEvent(new Event('ocean-tokens-updated'));
      } catch (_) {}

      if (window.__OCEAN_DIRECT_BOOK__ && next.access_token && !window.__OCEAN_DIRECT_PIPELINE_DONE__) {
        if (window.__OCEAN_LOGIN_OK__ && typeof window.__oceanTryStartDirect === 'function') {
          window.__oceanTryStartDirect('token-hook');
        } else {
          window.__OCEAN_PENDING_DIRECT__ = true;
        }
      }
    } catch (_) {}
  }

  function harvestFromHeaders(headersObj) {
    if (!headersObj) return;
    const out = {};
    const entries = headersObj instanceof Headers
      ? Array.from(headersObj.entries())
      : Array.isArray(headersObj)
        ? headersObj
        : Object.entries(headersObj);

    for (const [k, v] of entries) {
      const key = String(k || '').toLowerCase();
      const val = String(v || '');
      if (!val) continue;
      if (key === 'authorization') {
        const m = val.match(/^bearer\s+(.+)/i);
        if (m) out.access_token = m[1].trim();
      } else if (key === 'bmiyek') {
        out.refresh_token = val;
      } else if (key === 'greq') {
        out.greq = val;
      } else if (key === 'spa-csrf-token' || key === 'csrf-token') {
        out.csrf = val;
      }
    }
    if (Object.keys(out).length) saveCapturedTokens(out);
  }

  if (typeof global.fetch === 'function' && !global.__OCEAN_FETCH_HOOKED__) {
    global.__OCEAN_FETCH_HOOKED__ = true;
    const origFetch = global.fetch.bind(global);
    global.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (/irctc\.co\.in/i.test(url) && init && init.headers) {
        harvestFromHeaders(init.headers);
      }
      const resp = await origFetch(input, init);
      try {
        if (/irctc\.co\.in/i.test(url) && resp && resp.headers) {
          const csrf = resp.headers.get('csrf-token') || resp.headers.get('spa-csrf-token');
          if (csrf) saveCapturedTokens({ csrf });

          if (/authprovider\/webtoken/i.test(url)) {
            resp.clone().json().then((j) => {
              const p = {};
              if (j && j.access_token) p.access_token = j.access_token;
              if (j && j.refresh_token) p.refresh_token = j.refresh_token;
              if (Object.keys(p).length) saveCapturedTokens(p);
            }).catch(() => {});
          }
        }
      } catch (_) {}
      return resp;
    };
  }

  if (typeof global.XMLHttpRequest === 'function' && !global.__OCEAN_XHR_HOOKED__) {
    global.__OCEAN_XHR_HOOKED__ = true;
    const origOpen = XMLHttpRequest.prototype.open;
    const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    const origSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url) {
      this.__ocUrl = String(url || '');
      this.__ocHeaders = {};
      return origOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
      if (this.__ocHeaders) this.__ocHeaders[k] = v;
      return origSetHeader.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function (body) {
      const url = this.__ocUrl || '';
      if (/irctc\.co\.in/i.test(url)) {
        harvestFromHeaders(this.__ocHeaders);
        try {
          if (typeof body === 'string' && body.trim().startsWith('{')) {
            const parsedBody = JSON.parse(body);
            if (parsedBody && parsedBody.wsUserLogin) {
              saveCapturedTokens({ wsUserLogin: String(parsedBody.wsUserLogin) });
            }
          }
        } catch (_) {}
        this.addEventListener('load', function () {
          try {
            const csrf = this.getResponseHeader('csrf-token') || this.getResponseHeader('spa-csrf-token');
            if (csrf) saveCapturedTokens({ csrf });
            if (/authprovider\/webtoken/i.test(url) && this.responseText) {
              const j = JSON.parse(this.responseText);
              const p = {};
              if (j && j.access_token) p.access_token = j.access_token;
              if (j && j.refresh_token) p.refresh_token = j.refresh_token;
              if (Object.keys(p).length) saveCapturedTokens(p);
            }
          } catch (_) {}
        });
      }
      return origSend.apply(this, arguments);
    };
  }

  global.__onBridgeResult = function (callId, rawResult) {
    const resolver = pendingCalls.get(callId);
    if (!resolver) return;
    pendingCalls.delete(callId);
    try {
      resolver(typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult);
    } catch (_) {
      resolver({ ok: false, status: 0, body: '', error: 'Bridge JSON parse failed' });
    }
  };

  function getFreshTokens() {
    try {
      const data = JSON.parse(localStorage.getItem('ir:tokens') || '{}');
      return {
        access_token: data.access_token || '',
        refresh_token: data.refresh_token || '',
        csrf: data.csrf || data.spa_csrf_token || '',
        greq: data.greq || '',
        bmiyek: data.bmiyek || data.refresh_token || '',
        wsUserLogin: data.wsUserLogin || '',
      };
    } catch (_) {
      return {
        access_token: '',
        refresh_token: '',
        csrf: '',
        greq: '',
        bmiyek: '',
        wsUserLogin: '',
      };
    }
  }

  function buildNetworkHeaders(customHeaders = {}, tokens = {}, cookie = '', targetUrl = '') {
    const headers = {
      'content-type': 'application/json; charset=UTF-8',
      'accept': 'application/json, text/plain, */*',
      'origin': DEFAULT_ORIGIN,
      'referer': refererForUrl(targetUrl),
      'accept-language': 'en-US,en;q=0.9',
      'content-language': 'en',
      'bmirak': 'webbm',
    };
    if (tokens.access_token) headers.authorization = `Bearer ${tokens.access_token}`;
    if (tokens.csrf) headers['spa-csrf-token'] = tokens.csrf;
    if (tokens.greq) headers.greq = tokens.greq;
    if (tokens.bmiyek) headers.bmiyek = tokens.bmiyek;
    if (cookie) headers.cookie = cookie;

    for (const [key, value] of Object.entries(customHeaders || {})) {
      if (!key) continue;
      const lower = key.toLowerCase();
      if (lower === 'x-requested-with' || value === undefined || value === null || value === '') continue;
      headers[lower] = String(value);
    }
    return headers;
  }

  function sendViaBridge(targetUrl, options = {}) {
    return new Promise((resolve) => {
      const tokens = options.tokens || getFreshTokens();
      const cookie = typeof options.cookie === 'string' ? options.cookie : (document.cookie || '');
      const headers = buildNetworkHeaders(options.headers, tokens, cookie, targetUrl);
      const callId = 'net_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      pendingCalls.set(callId, resolve);

      const packet = JSON.stringify({
        targetUrl,
        method: options.method || 'POST',
        headers,
        payload: typeof options.payload === 'string' ? options.payload : JSON.stringify(options.payload || {}),
        tokens,
        cookie,
      });

      if (global.OceanBridge && typeof global.OceanBridge.sendBridgeRequest === 'function') {
        global.OceanBridge.sendBridgeRequest(callId, packet);
      } else {
        pendingCalls.delete(callId);
        resolve({ ok: false, status: 0, body: '', error: 'OceanBridge.sendBridgeRequest missing' });
      }
    });
  }

  const api = {
    getFreshTokens,
    buildNetworkHeaders,
    sendViaBridge,
    refererForUrl,
  };
  global.irctcNetwork = api;
  global.irctcNetwork = api;
})(window);
