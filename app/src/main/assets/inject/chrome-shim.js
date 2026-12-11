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
    const desc = Object.getOwnPropertyDescriptor(window, '__ocGeckoShim');
    if (desc && desc.value) return;
  } catch (_) {}
  hideProp(window, '__ocGeckoShim', true);

  const ext = typeof browser !== 'undefined' ? browser : chrome;
  let storage = {};

  function readStorageLocal(keys) {
    return new Promise((resolve) => {
      try {
        if (!ext || !ext.storage || !ext.storage.local) return resolve({});
        const ret = ext.storage.local.get(keys, (res) => resolve(res || {}));
        if (ret && typeof ret.then === 'function') {
          ret.then((r) => resolve(r || {})).catch(() => resolve({}));
        }
      } catch (_) {
        resolve({});
      }
    });
  }

  function writeStorageLocal(obj) {
    return new Promise((resolve) => {
      try {
        if (!ext || !ext.storage || !ext.storage.local) return resolve();
        const ret = ext.storage.local.set(obj, () => resolve());
        if (ret && typeof ret.then === 'function') {
          ret.then(resolve).catch(resolve);
        }
      } catch (_) {
        resolve();
      }
    });
  }

  function sendExtMsg(payload) {
    try {
      if (ext && ext.runtime && typeof ext.runtime.sendMessage === 'function') {
        const ret = ext.runtime.sendMessage(payload);
        if (ret && typeof ret.catch === 'function') ret.catch(() => {});
      }
    } catch (_) {}
  }

  hideProp(window, '__OCEAN_STORAGE__', storage);

  (async () => {
    const bag = await readStorageLocal(['ocean_active_run_storage']);
    if (bag && bag.ocean_active_run_storage) {
      try {
        const parsed =
          typeof bag.ocean_active_run_storage === 'string'
            ? JSON.parse(bag.ocean_active_run_storage)
            : bag.ocean_active_run_storage;
        if (parsed && typeof parsed === 'object') {
          storage = Object.assign({}, parsed, storage);
          hideProp(window, '__OCEAN_STORAGE__', storage);
        }
      } catch (_) {}
    }
  })();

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
    sendExtMsg({ action: 'status', text: line });
  }

  hideProp(window, '__oceanPushPanelStatus', pushStatus);

  hideProp(window, 'oceanDirectHost', {
    status: pushStatus,
    showQr: (qr) => {
      sendExtMsg({ action: 'showQr', qr: String(qr || '') });
    },
    hideQr: () => {
      sendExtMsg({ action: 'hideQr' });
    },
  });

  hideProp(window, '__oceanNativeDirectBook', async function (payload) {
    try {
      const mode = String((payload && payload.mode) || 'phonepe').toLowerCase();
      const wsUser = (payload && payload.wsUser) || '';
      const clientTxnId = (payload && payload.clientTxnId) || '';
      const TOK = (payload && payload.tokens) || {};
      const vpa = (payload && payload.vpa) || '';

      let Engine = null;
      if (mode === 'paytm' && typeof PaytmQRHandlerJS !== 'undefined') {
        Engine = PaytmQRHandlerJS;
      } else if (mode === 'phonepe' && typeof PhonePeQRHandlerJS !== 'undefined') {
        Engine = PhonePeQRHandlerJS;
      } else if (mode === 'razorpay' && typeof RazorpayUPIHandlerJS !== 'undefined') {
        Engine = RazorpayUPIHandlerJS;
      } else if (mode === 'ipay' && typeof IpayQRHandlerJS !== 'undefined') {
        Engine = IpayQRHandlerJS;
      }

      if (!Engine) {
        return { ok: false, error: mode + ' handler missing in extension' };
      }

      const opts = mode === 'razorpay' ? { vpa } : undefined;
      const engine = new Engine(wsUser, clientTxnId, TOK, pushStatus, opts);
      const res = await engine.start_process();
      if (!res || res === false) {
        return { ok: false, error: mode + ' failed' };
      }
      if (typeof res === 'object') {
        return Object.assign({ ok: true }, res);
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e && e.message) || String(e) };
    }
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
    getURL: (p) => {
      try {
        if (ext && ext.runtime && typeof ext.runtime.getURL === 'function') {
          return ext.runtime.getURL(p);
        }
      } catch (_) {}
      return String(p || '');
    },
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
      sendExtMsg(msg);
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

  if (ext && ext.runtime && ext.runtime.onMessage && typeof ext.runtime.onMessage.addListener === 'function') {
    ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
      for (const fn of msgListeners.slice()) {
        try {
          fn(message, sender, sendResponse);
        } catch (_) {}
      }
    });
  }

  const storageLocal = {
    async get(keys, cb) {
      let bag = await readStorageLocal(keys);
      if (!bag || !Object.keys(bag).length) {
        bag = storage;
      }
      let result = {};
      if (keys == null) {
        result = Object.assign({}, storage, bag);
      } else if (typeof keys === 'string') {
        result = { [keys]: bag[keys] !== undefined ? bag[keys] : storage[keys] };
      } else if (Array.isArray(keys)) {
        for (const k of keys) {
          result[k] = bag[k] !== undefined ? bag[k] : storage[k];
        }
      } else if (typeof keys === 'object') {
        result = Object.assign({}, keys);
        for (const k of Object.keys(keys)) {
          if (bag[k] !== undefined) result[k] = bag[k];
          else if (storage[k] !== undefined) result[k] = storage[k];
        }
      }
      if (typeof cb === 'function') {
        cb(result);
        return;
      }
      return result;
    },
    async set(items, cb) {
      storage = Object.assign({}, storage, items || {});
      hideProp(window, '__OCEAN_STORAGE__', storage);
      await writeStorageLocal(items || {});
      if (typeof cb === 'function') {
        cb();
        return;
      }
    },
  };

  hideProp(window, '__ocRt', {
    runtime: runtimeApi,
    storage: { local: storageLocal },
  });

  hideProp(window, '__oceanDispatchMessage', function (message) {
    for (const fn of msgListeners.slice()) {
      try {
        fn(message, { id: 'gecko' }, () => {});
      } catch (_) {}
    }
  });
})();
