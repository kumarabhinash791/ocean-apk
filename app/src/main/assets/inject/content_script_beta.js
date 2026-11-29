if (window === window.top && location.href.includes('/eticket')) {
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
      const cred = data.pdftool_credentials || {};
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
