if (location.href.includes('/nget')) {
  (function () {
    const rt = (typeof window.__ocRt === 'object' && window.__ocRt) || (typeof chrome !== 'undefined' && chrome);
    const storage = rt && rt.storage && rt.storage.local;

    function sendStatus(text) {
      try {
        if (typeof window.__oceanPushPanelStatus === 'function') {
          window.__oceanPushPanelStatus(String(text || ''));
        }
      } catch (_) {}
    }

    function readAllStorage() {
      return new Promise((resolve) => {
        if (!storage || typeof storage.get !== 'function') return resolve({});
        storage.get(null, (data) => resolve(data || {}));
      });
    }

    function clickEl(el) {
      if (!el) return;
      try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
      try { el.focus(); } catch (_) {}
      el.click();
    }

    function fillInput(el, value) {
      if (!el) return;
      el.focus();
      el.value = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.value = String(value ?? '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.blur();
    }

    async function runLogin(data) {
      const cred = data.pdftool_credentials || {};
      if (!cred.user_name || !cred.password) return;
      sendStatus('Filling login...');
      const userEl = document.querySelector("input[formcontrolname='userid'], #userid");
      const passEl = document.querySelector("input[formcontrolname='password'], #password");
      if (userEl) fillInput(userEl, cred.user_name);
      if (passEl) fillInput(passEl, cred.password);
    }

    async function boot() {
      const data = await readAllStorage();
      window.__OCEAN_USER_DATA__ = data;
      if (location.href.includes('train-search')) {
        await runLogin(data);
      }
      if (window.__OCEAN_DIRECT_BOOK__) {
        try {
          Object.defineProperty(window, '__OCEAN_LOGIN_OK__', {
            value: true,
            writable: true,
            configurable: true,
            enumerable: false,
          });
        } catch (_) {
          window.__OCEAN_LOGIN_OK__ = true;
        }
        if (typeof window.__oceanTryStartDirect === 'function') {
          window.__oceanTryStartDirect('content_script');
        }
      }
    }

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(boot, 250);
    } else {
      window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 250));
    }
  })();
}
