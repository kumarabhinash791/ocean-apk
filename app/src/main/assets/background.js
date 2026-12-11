(function () {
  const ext = typeof browser !== 'undefined' ? browser : chrome;
  const NATIVE_PORT = 'oceanNative';

  function sendNative(payload) {
    try {
      if (ext && ext.runtime && typeof ext.runtime.sendNativeMessage === 'function') {
        const ret = ext.runtime.sendNativeMessage(NATIVE_PORT, payload);
        if (ret && typeof ret.catch === 'function') {
          ret.catch(() => {});
        }
      }
    } catch (_) {}
  }

  function storageSet(obj) {
    return new Promise((resolve) => {
      try {
        if (!ext || !ext.storage || !ext.storage.local) return resolve();
        const res = ext.storage.local.set(obj, () => resolve());
        if (res && typeof res.then === 'function') res.then(resolve).catch(resolve);
      } catch (_) {
        resolve();
      }
    });
  }

  if (ext && ext.runtime && ext.runtime.onMessage && typeof ext.runtime.onMessage.addListener === 'function') {
    ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
      (async () => {
        if (!message || typeof message !== 'object') {
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
          return;
        }

        const action = message.action || message.type || (message.msg && message.msg.type) || '';

        if (action === 'status' || action === 'panel_status') {
          const d = (message.msg && message.msg.data) || message.data || message;
          sendNative({ action: 'status', text: String(d.text || d.msg || '') });
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
          return;
        }

        if (action === 'showQr') {
          sendNative({ action: 'showQr', qr: String(message.qr || message.data || '') });
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
          return;
        }

        if (action === 'hideQr') {
          sendNative({ action: 'hideQr' });
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
          return;
        }

        if (action === 'startRun') {
          const cfg = message.run || message.payload || message;
          await storageSet({
            ocean_active_run_mode: cfg.mode || 'direct',
            ocean_active_run_url: cfg.startUrl || 'https://www.pdftool.co.in/nget/train-search',
            ocean_active_run_storage: cfg.storageJson || '{}',
          });
          sendNative({
            action: 'openTarget',
            url: cfg.startUrl || 'https://www.pdftool.co.in/nget/train-search',
          });
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
          return;
        }

        if (action === 'openTarget' || action === 'reloadTarget') {
          sendNative({ action: 'openTarget' });
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
          return;
        }

        if (action === 'openForm') {
          sendNative({ action: 'openForm' });
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
          return;
        }

        if (typeof sendResponse === 'function') sendResponse({ ok: true });
      })();
      return true;
    });
  }
})();
