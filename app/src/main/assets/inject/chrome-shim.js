(function () {
  if (window.__ocAndroidShim) return;
  window.__ocAndroidShim = true;

  let storage = {};
  try {
    if (window.OceanBridge && typeof window.OceanBridge.getActiveRunStorage === 'function') {
      const raw = window.OceanBridge.getActiveRunStorage();
      if (raw) storage = JSON.parse(raw);
    }
  } catch (_) {}

  window.__OCEAN_STORAGE__ = storage;

  if (typeof window.getMsg !== 'function') {
    window.getMsg = function (data, type) {
      return { id: 'irctc', sender: 'content_script', msg: { type, data } };
    };
  }
  if (typeof window.startKeepAlivePing !== 'function') {
    window.startKeepAlivePing = function () {};
  }

  function pushStatus(text) {
    const line = String(text || '').trim();
    if (!line) return;
    try {
      if (window.OceanBridge && typeof window.OceanBridge.pushStatus === 'function') {
        window.OceanBridge.pushStatus(line);
      }
    } catch (_) {}
  }

  window.__oceanPushPanelStatus = pushStatus;

  const hostPending = new Map();
  window.__onDirectHostDone = function (reqId, rawJson) {
    const res = hostPending.get(reqId);
    if (!res) return;
    hostPending.delete(reqId);
    try {
      res(typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson);
    } catch (_) {
      res({ ok: false, error: 'Host JSON parse error' });
    }
  };

  window.__oceanNativeDirectBook = function (payload) {
    return new Promise((resolve) => {
      if (!window.OceanBridge || typeof window.OceanBridge.startDirectHost !== 'function') {
        resolve({ ok: false, error: 'OceanBridge.startDirectHost missing' });
        return;
      }
      const reqId = 'host_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      hostPending.set(reqId, resolve);
      window.OceanBridge.startDirectHost(reqId, JSON.stringify(payload || {}));
    });
  };

  function domClick(selector) {
    const el = document.querySelector(selector);
    if (!el) return { success: false, error: 'Not found: ' + selector };
    try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((type) => {
      try {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      } catch (_) {}
    });
    try { el.click(); } catch (_) {}
    return { success: true };
  }

  function domType(selector, text) {
    const el = document.querySelector(selector);
    if (!el) return { success: false, error: 'Not found: ' + selector };
    try { el.focus(); } catch (_) {}
    const proto = Object.getPrototypeOf(el);
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, String(text ?? ''));
    else el.value = String(text ?? '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { success: true };
  }

  function domKey(key) {
    const k = key === '\r' ? 'Enter' : String(key || 'Enter');
    const target = document.activeElement || document.body;
    ['keydown', 'keypress', 'keyup'].forEach((type) => {
      target.dispatchEvent(new KeyboardEvent(type, {
        key: k,
        code: k === 'Enter' ? 'Enter' : k,
        keyCode: k === 'Enter' ? 13 : k.charCodeAt(0),
        bubbles: true,
        cancelable: true,
      }));
    });
    return { success: true };
  }

  const msgListeners = [];
  const runtimeApi = {
    lastError: null,
    getURL: (p) => 'file:///android_asset/' + String(p || '').replace(/^\/+/, ''),
    sendMessage(msg, cb) {
      const callback = typeof cb === 'function' ? cb : () => {};
      const type = msg && msg.type;
      const innerType = (msg && msg.msg && msg.msg.type) || type;

      if (innerType === 'panel_status' || innerType === 'status_update') {
        const d = (msg && msg.msg && msg.msg.data) || (msg && msg.data) || {};
        pushStatus(d.text || d.status || '');
        callback({ success: true });
        return;
      }
      if (type === 'DEBUGGER_CLICK') {
        callback(domClick(msg.selector));
        return;
      }
      if (type === 'DEBUGGER_TYPE') {
        callback(domType(msg.selector, msg.text));
        return;
      }
      if (type === 'DEBUGGER_KEY_PRESS') {
        callback(domKey(msg.key));
        return;
      }
      if (type === 'DEBUGGER_ENTER') {
        callback(domKey('Enter'));
        return;
      }
      callback({ success: true });
    },
    onMessage: {
      addListener(fn) {
        if (typeof fn === 'function') msgListeners.push(fn);
      },
      removeListener(fn) {
        const idx = msgListeners.indexOf(fn);
        if (idx >= 0) msgListeners.splice(idx, 1);
      },
    },
  };

  const storageLocal = {
    get(keys, cb) {
      let result = {};
      if (keys == null) {
        result = { ...storage };
      } else if (typeof keys === 'string') {
        result = { [keys]: storage[keys] };
      } else if (Array.isArray(keys)) {
        for (const k of keys) result[k] = storage[k];
      } else if (typeof keys === 'object') {
        result = { ...keys };
        for (const k of Object.keys(keys)) {
          if (Object.prototype.hasOwnProperty.call(storage, k)) result[k] = storage[k];
        }
      }
      if (typeof cb === 'function') {
        cb(result);
        return;
      }
      return Promise.resolve(result);
    },
    set(items, cb) {
      storage = Object.assign({}, storage, items || {});
      window.__OCEAN_STORAGE__ = storage;
      if (typeof cb === 'function') {
        cb();
        return;
      }
      return Promise.resolve();
    },
  };

  window.chrome = window.chrome || {};
  window.chrome.runtime = runtimeApi;
  window.chrome.storage = { local: storageLocal };
  window.__ocRt = { runtime: runtimeApi, storage: { local: storageLocal } };

  window.__oceanDispatchMessage = function (message) {
    for (const fn of msgListeners.slice()) {
      try { fn(message, { id: 'android' }, () => {}); } catch (_) {}
    }
  };
})();
(function () {
  function hideProp(obj, key, value) {
    try {
      Object.defineProperty(obj, key, {
        value,
        writable: true,
        configurable: true,
        enumerable: false,
      });
    } catch (_) {
      try {
        obj[key] = value;
      } catch (_) {}
    }
  }

  try {
    const desc = Object.getOwnPropertyDescriptor(window, '__ocAndroidShim');
    if (desc && desc.value) return;
  } catch (_) {}
  hideProp(window, '__ocAndroidShim', true);

  let storage = {};
  try {
    if (window.OceanBridge && typeof window.OceanBridge.getActiveRunStorage === 'function') {
      const raw = window.OceanBridge.getActiveRunStorage();
      if (raw) storage = JSON.parse(raw);
    }
  } catch (_) {}

  hideProp(window, '__OCEAN_STORAGE__', storage);

  if (typeof window.getMsg !== 'function') {
    hideProp(window, 'getMsg', function (data, type) {
      return { id: 'irctc', sender: 'content_script', msg: { type, data } };
    });
  }
  if (typeof window.startKeepAlivePing !== 'function') {
    hideProp(window, 'startKeepAlivePing', function () {});
  }

  function pushStatus(text) {
    const line = String(text || '').trim();
    if (!line) return;
    try {
      if (window.OceanBridge && typeof window.OceanBridge.pushStatus === 'function') {
        window.OceanBridge.pushStatus(line);
      }
    } catch (_) {}
  }

  hideProp(window, '__oceanPushPanelStatus', pushStatus);

  const hostPending = new Map();
  hideProp(window, '__onDirectHostDone', function (reqId, rawJson) {
    const res = hostPending.get(reqId);
    if (!res) return;
    hostPending.delete(reqId);
    try {
      res(typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson);
    } catch (_) {
      res({ ok: false, error: 'Host JSON parse error' });
    }
  });

  hideProp(window, '__oceanNativeDirectBook', function (payload) {
    return new Promise((resolve) => {
      if (!window.OceanBridge || typeof window.OceanBridge.startDirectHost !== 'function') {
        resolve({ ok: false, error: 'OceanBridge.startDirectHost missing' });
        return;
      }
      const reqId = 'host_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      hostPending.set(reqId, resolve);
      window.OceanBridge.startDirectHost(reqId, JSON.stringify(payload || {}));
    });
  });

  function domClick(selector) {
    const el = document.querySelector(selector);
    if (!el) return { success: false, error: 'Not found: ' + selector };
    try {
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
    } catch (_) {}
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach((type) => {
      try {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      } catch (_) {}
    });
    try {
      el.click();
    } catch (_) {}
    return { success: true };
  }

  function domType(selector, text) {
    const el = document.querySelector(selector);
    if (!el) return { success: false, error: 'Not found: ' + selector };
    try {
      el.focus();
    } catch (_) {}
    const proto = Object.getPrototypeOf(el);
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, String(text ?? ''));
    else el.value = String(text ?? '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { success: true };
  }

  function domKey(key) {
    const k = key === '\r' ? 'Enter' : String(key || 'Enter');
    const target = document.activeElement || document.body;
    ['keydown', 'keypress', 'keyup'].forEach((type) => {
      target.dispatchEvent(
        new KeyboardEvent(type, {
          key: k,
          code: k === 'Enter' ? 'Enter' : k,
          keyCode: k === 'Enter' ? 13 : k.charCodeAt(0),
          bubbles: true,
          cancelable: true,
        })
      );
    });
    return { success: true };
  }

  const msgListeners = [];
  const runtimeApi = {
    lastError: null,
    getURL: (p) => 'file:///android_asset/' + String(p || '').replace(/^\/+/, ''),
    sendMessage(msg, cb) {
      const callback = typeof cb === 'function' ? cb : () => {};
      const type = msg && msg.type;
      const innerType = (msg && msg.msg && msg.msg.type) || type;

      if (innerType === 'panel_status' || innerType === 'status_update') {
        const d = (msg && msg.msg && msg.msg.data) || (msg && msg.data) || {};
        pushStatus(d.text || d.status || '');
        callback({ success: true });
        return;
      }
      if (type === 'DEBUGGER_CLICK') {
        callback(domClick(msg.selector));
        return;
      }
      if (type === 'DEBUGGER_TYPE') {
        callback(domType(msg.selector, msg.text));
        return;
      }
      if (type === 'DEBUGGER_KEY_PRESS') {
        callback(domKey(msg.key));
        return;
      }
      if (type === 'DEBUGGER_ENTER') {
        callback(domKey('Enter'));
        return;
      }
      callback({ success: true });
    },
    onMessage: {
      addListener(fn) {
        if (typeof fn === 'function') msgListeners.push(fn);
      },
      removeListener(fn) {
        const idx = msgListeners.indexOf(fn);
        if (idx >= 0) msgListeners.splice(idx, 1);
      },
    },
  };

  const storageLocal = {
    get(keys, cb) {
      let result = {};
      if (keys == null) {
        result = { ...storage };
      } else if (typeof keys === 'string') {
        result = { [keys]: storage[keys] };
      } else if (Array.isArray(keys)) {
        for (const k of keys) result[k] = storage[k];
      } else if (typeof keys === 'object') {
        result = { ...keys };
        for (const k of Object.keys(keys)) {
          if (Object.prototype.hasOwnProperty.call(storage, k)) result[k] = storage[k];
        }
      }
      if (typeof cb === 'function') {
        cb(result);
        return;
      }
      return Promise.resolve(result);
    },
    set(items, cb) {
      storage = Object.assign({}, storage, items || {});
      hideProp(window, '__OCEAN_STORAGE__', storage);
      if (typeof cb === 'function') {
        cb();
        return;
      }
      return Promise.resolve();
    },
  };

  hideProp(window, '__ocRt', {
    runtime: runtimeApi,
    storage: { local: storageLocal },
  });

  hideProp(window, '__oceanDispatchMessage', function (message) {
    for (const fn of msgListeners.slice()) {
      try {
        fn(message, { id: 'android' }, () => {});
      } catch (_) {}
    }
  });
})();
