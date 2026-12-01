(function (global) {
  'use strict';

  const DEFAULT_ORIGIN = 'https://www.irctc.co.in';
  const DEFAULT_REFERER = 'https://www.irctc.co.in/nget/booking/psgninput';
  const pendingCalls = new Map();

  global.__onBridgeResult = function (callId, rawResult) {
    const resolver = pendingCalls.get(callId);
    if (!resolver) return;
    pendingCalls.delete(callId);

    try {
      resolver(typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult);
    } catch (err) {
      resolver({
        ok: false,
        status: 0,
        body: '',
        error: 'Bridge JSON parse failed'
      });
    }
  };

  function getFreshTokens() {
    const sources = [
      () => {
        const raw = localStorage.getItem('ir:tokens');
        return raw ? JSON.parse(raw) : null;
      },
      () => {
        const raw = sessionStorage.getItem('ir:tokens');
        return raw ? JSON.parse(raw) : null;
      },
      () => global.__IR_TOKENS__ || global.irTokens || null
    ];

    for (const read of sources) {
      try {
        const data = read();
        if (data && typeof data === 'object') {
          const accessToken = data.access_token || data.accessToken || '';
          const refreshToken = data.refresh_token || data.refreshToken || '';
          const csrf = data.csrf || data.spa_csrf_token || data['spa-csrf-token'] || '';
          const greq = data.greq || '';
          const bmiyek = data.bmiyek || '';

          if (accessToken || csrf || greq || refreshToken) {
            return {
              access_token: accessToken,
              refresh_token: refreshToken,
              csrf,
              greq,
              bmiyek
            };
          }
        }
      } catch (_) {}
    }

    return {
      access_token: '',
      refresh_token: '',
      csrf: '',
      greq: '',
      bmiyek: ''
    };
  }

  function buildNetworkHeaders(customHeaders = {}, tokens = {}, cookie = '') {
    const headers = {
      'content-type': 'application/json; charset=UTF-8',
      'accept': 'application/json, text/plain, */*',
      'origin': DEFAULT_ORIGIN,
      'referer': DEFAULT_REFERER,
      'accept-language': 'en-US,en;q=0.9',
      'content-language': 'en'
    };

    if (tokens.access_token) {
      headers.authorization = `Bearer ${tokens.access_token}`;
    }
    if (tokens.csrf) {
      headers['spa-csrf-token'] = tokens.csrf;
    }
    if (tokens.greq) {
      headers.greq = tokens.greq;
    }
    if (tokens.bmiyek) {
      headers.bmiyek = tokens.bmiyek;
    }
    if (cookie) {
      headers.cookie = cookie;
    }

    for (const [key, value] of Object.entries(customHeaders || {})) {
      if (!key) continue;
      const lower = key.toLowerCase();
      if (lower === 'x-requested-with' || value === undefined || value === null || value === '') {
        continue;
      }
      headers[lower] = String(value);
    }

    return headers;
  }

  function sendViaBridge(targetUrl, options = {}) {
    return new Promise((resolve) => {
      const tokens = options.tokens || getFreshTokens();
      const hasAnyToken = Boolean(
        tokens.access_token || tokens.csrf || tokens.greq || tokens.refresh_token
      );

      if (!hasAnyToken) {
        resolve({
          ok: false,
          status: 0,
          body: '',
          error: 'Fresh token missing — pehle active session/token grab karein'
        });
        return;
      }

      const cookie = typeof options.cookie === 'string' ? options.cookie : (document.cookie || '');
      const headers = buildNetworkHeaders(options.headers, tokens, cookie);
      const callId = 'net_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);

      pendingCalls.set(callId, resolve);

      const packet = JSON.stringify({
        targetUrl,
        method: options.method || 'POST',
        headers,
        payload:
          typeof options.payload === 'string'
            ? options.payload
            : JSON.stringify(options.payload || {}),
        tokens,
        cookie
      });

      if (global.OceanBridge && typeof global.OceanBridge.sendBridgeRequest === 'function') {
        global.OceanBridge.sendBridgeRequest(callId, packet);
      } else {
        pendingCalls.delete(callId);
        resolve({
          ok: false,
          status: 0,
          body: '',
          error: 'OceanBridge.sendBridgeRequest missing'
        });
      }
    });
  }

  async function requestAllLap(targetUrl, payload) {
    const res = await sendViaBridge(targetUrl, {
      method: 'POST',
      payload,
      tokens: getFreshTokens()
    });

    if (!res.ok || res.status !== 200) {
      const detail = res.error || (res.body ? String(res.body).slice(0, 180) : 'Request failed');
      const message = `allLap HTTP ${res.status}: ${detail}`;
      if (typeof global.markReasonStop === 'function') {
        global.markReasonStop(message);
      }
      const err = new Error(message);
      err.status = res.status;
      err.responseBody = res.body || '';
      throw err;
    }

    if (!res.body) return {};
    try {
      return JSON.parse(res.body);
    } catch (_) {
      return { raw: res.body };
    }
  }

  global.irctcNetwork = {
    getFreshTokens,
    buildNetworkHeaders,
    sendViaBridge,
    requestAllLap
  };
})(window);
