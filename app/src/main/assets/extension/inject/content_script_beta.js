if (window === window.top && location.href.includes('/eticket')) {
  (function () {
    const rt =
      (typeof window.__ocRt === 'object' && window.__ocRt) ||
      (typeof browser !== 'undefined' && browser) ||
      (typeof chrome !== 'undefined' && chrome);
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
        try {
          if (
            window.__OCEAN_STORAGE__ &&
            typeof window.__OCEAN_STORAGE__ === 'object' &&
            Object.keys(window.__OCEAN_STORAGE__).length > 0
          ) {
            resolve(window.__OCEAN_STORAGE__);
            return;
          }
        } catch (_) {}

        if (!storage || typeof storage.get !== 'function') {
          resolve({});
          return;
        }

        const handleData = (data) => {
          const bag = data || {};
          if (bag.ocean_active_run_storage) {
            try {
              const parsed =
                typeof bag.ocean_active_run_storage === 'string'
                  ? JSON.parse(bag.ocean_active_run_storage)
                  : bag.ocean_active_run_storage;
              if (parsed && typeof parsed === 'object') {
                window.__OCEAN_STORAGE__ = parsed;
                resolve(Object.assign({}, parsed, bag));
                return;
              }
            } catch (_) {}
          }
          resolve(bag);
        };

        try {
          const ret = storage.get(null, handleData);
          if (ret && typeof ret.then === 'function') {
            ret.then(handleData).catch(() => resolve({}));
          }
        } catch (_) {
          resolve({});
        }
      });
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

    async function bootBeta() {
      const data = await readAllStorage();
      const cred = data.irctc_credentials || {};
      const userEl = document.querySelector("#username, input[formcontrolname='userid']");
      const passEl = document.querySelector("#password, input[formcontrolname='password']");
      if (cred.user_name && userEl) {
        sendStatus('Beta login fill...');
        fillInput(userEl, cred.user_name);
        if (cred.password && passEl) fillInput(passEl, cred.password);
      }
    }

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(bootBeta, 300);
    } else {
      window.addEventListener('DOMContentLoaded', () => setTimeout(bootBeta, 300));
    }
  })();
}
