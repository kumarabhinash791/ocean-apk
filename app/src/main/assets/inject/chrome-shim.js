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
      try { obj[key] = value; } catch (_) {}
    }
  }

  try {
    const already = Object.getOwnPropertyDescriptor(window, '__ocShim');
    if (already && already.value) return;
  } catch (_) {}
  hideProp(window, '__ocShim', true);

  const msgListeners = [];
  let lastError = null;
  let storage = {};

  try {
    const prev = Object.getOwnPropertyDescriptor(window, '__OCEAN_STORAGE__');
    if (prev && prev.value && typeof prev.value === 'object') storage = prev.value;
  } catch (_) {}

  function domClick(selector) {
    const el = document.querySelector(selector);
    if (!el) return { success: false, error: 'not found: ' + selector };
    try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
    try { el.focus(); } catch (_) {}
    el.click();
    return { success: true };
  }

  function domType(selector, text) {
    const el = document.querySelector(selector);
    if (!el) return { success: false, error: 'not found: ' + selector };
    el.focus();
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.value = String(text ?? '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
    return { success: true };
  }

  function domKey(key) {
    const active = document.activeElement || document.body;
    const isEnter = key === '\r' || key === 'Enter';
    active.dispatchEvent(new KeyboardEvent('keydown', {
      key: isEnter ? 'Enter' : key,
      code: isEnter ? 'Enter' : '',
      keyCode: isEnter ? 13 : 0,
      bubbles: true,
      cancelable: true,
    }));
    return { success: true };
  }

  const runtimeApi = {};
  Object.defineProperty(runtimeApi, 'lastError', {
    get() { return lastError; },
    configurable: true,
  });

  runtimeApi.sendMessage = function (msg, callback) {
    const cb = typeof callback === 'function' ? callback : () => {};
    lastError = null;
    const type = msg && msg.type;
    const innerType = (msg && msg.msg && msg.msg.type) || type;

    if (innerType === 'status_update' || innerType === 'panel_status') {
      const data = (msg && msg.msg && msg.msg.data) || (msg && msg.data) || {};
      const text = data.status || data.text || '';
      if (text && typeof window.__oceanPushPanelStatus === 'function') {
        try { window.__oceanPushPanelStatus(String(text)); } catch (_) {}
      }
      cb({ success: true });
      return;
    }

    if (type === 'DEBUGGER_CLICK') {
      cb(domClick(msg.selector));
      return;
    }

    if (type === 'DEBUGGER_TYPE') {
      cb(domType(msg.selector, msg.text));
      return;
    }

    if (type === 'DEBUGGER_KEY_PRESS' || type === 'DEBUGGER_ENTER') {
      cb(domKey(msg.key || 'Enter'));
      return;
    }

    cb({ success: true });
  };

  runtimeApi.onMessage = {
    addListener(fn) {
      if (typeof fn === 'function') msgListeners.push(fn);
    },
    removeListener(fn) {
      const i = msgListeners.indexOf(fn);
      if (i >= 0) msgListeners.splice(i, 1);
    },
  };

  const storageLocal = {
    get(keys, callback) {
      const cb = typeof callback === 'function' ? callback : () => {};
      if (keys == null) { cb({ ...storage }); return; }
      if (typeof keys === 'string') { cb({ [keys]: storage[keys] }); return; }
      if (Array.isArray(keys)) {
        const out = {};
        for (const k of keys) out[k] = storage[k];
        cb(out);
        return;
      }
      if (typeof keys === 'object') {
        const out = { ...keys };
        for (const k of Object.keys(keys)) {
          if (Object.prototype.hasOwnProperty.call(storage, k)) out[k] = storage[k];
        }
        cb(out);
        return;
      }
      cb({});
    },
    set(items, callback) {
      storage = { ...storage, ...(items || {}) };
      hideProp(window, '__OCEAN_STORAGE__', storage);
      if (typeof callback === 'function') callback();
    },
  };

  hideProp(window, '__ocRt', {
    runtime: runtimeApi,
    storage: { local: storageLocal },
  });

  hideProp(window, '__oceanDispatchMessage', function (message) {
    for (const fn of msgListeners.slice()) {
      try { fn(message, { id: 'android' }, () => {}); } catch (_) {}
    }
  });

  hideProp(window, '__OCEAN_STORAGE__', storage);
})();
