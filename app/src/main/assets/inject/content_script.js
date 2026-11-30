if (window === window.top && location.href.includes('/nget')) {
  (function () {
    if (window.__OCEAN_WEB2_CS_READY__) return;
    window.__OCEAN_WEB2_CS_READY__ = true;

    const rt =
      (typeof window.__ocRt === 'object' && window.__ocRt) ||
      (typeof chrome !== 'undefined' && chrome);
    const storage = rt && rt.storage && rt.storage.local;

    function pushStatus(msg) {
      const text = String(msg || '').trim();
      if (!text) return;
      console.log('[OCEAN nget]', text);
      try {
        if (typeof window.__oceanPushPanelStatus === 'function') {
          window.__oceanPushPanelStatus(text);
          return;
        }
      } catch (_) {}
      try {
        if (rt && rt.runtime && typeof rt.runtime.sendMessage === 'function') {
          rt.runtime.sendMessage(
            {
              id: 'pdftool',
              msg: { type: 'panel_status', data: { text } },
              sender: 'content_script',
            },
            () => {}
          );
        }
      } catch (_) {}
    }

    function readAllStorage() {
      return new Promise((resolve) => {
        try {
          if (window.__OCEAN_STORAGE__ && typeof window.__OCEAN_STORAGE__ === 'object') {
            resolve(window.__OCEAN_STORAGE__);
            return;
          }
        } catch (_) {}
        if (!storage || typeof storage.get !== 'function') {
          resolve({});
          return;
        }
        storage.get(null, (data) => resolve(data || {}));
      });
    }

    function sleep(ms) {
      return new Promise((r) => setTimeout(r, ms));
    }

    function normText(el) {
      return ((el && (el.innerText || el.textContent)) || '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function isVisible(el) {
      if (!el) return false;
      const st = window.getComputedStyle(el);
      if (
        st.display === 'none' ||
        st.visibility === 'hidden' ||
        parseFloat(st.opacity) === 0
      ) {
        return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    }

    function isLogoutish(el) {
      const t = normText(el).toUpperCase();
      if (!t) return false;
      if (t === 'LOGOUT' || t === 'LOG OUT' || t === 'SIGN OUT') return true;
      if (/\bLOG\s*OUT\b/.test(t) && t.length < 24) return true;
      return false;
    }

    function readTokens() {
      try {
        return JSON.parse(localStorage.getItem('ir:tokens') || '{}');
      } catch (_) {
        return {};
      }
    }

    function hasAccessToken() {
      const t = readTokens();
      return Boolean(t && t.access_token);
    }

    function isLoggedInUi() {
      const hasLogout = Array.from(
        document.querySelectorAll(
          'a.search_btn.loginText, a.loginText, a.search_btn, app-header a, .h_head1 a, label b'
        )
      ).some((el) => {
        const t = normText(el).toUpperCase();
        return t === 'LOGOUT' || t === 'LOG OUT' || /^LOGOUT\b/.test(t);
      });
      if (hasLogout) return true;
      return Array.from(document.querySelectorAll('label')).some((el) =>
        /^WELCOME,/i.test(normText(el))
      );
    }

    function isLoginFormOpen() {
      return Boolean(
        document.querySelector(
          "app-login input[formcontrolname='userid'], app-login input[formcontrolname='password'], app-login #userid, input[formcontrolname='userid']"
        )
      );
    }

    function triggerDirectAfterLogin(reason) {
      if (window.__OCEAN_DIRECT_TRIGGERED__) return;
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

      if (!window.__OCEAN_DIRECT_BOOK__) {
        window.__OCEAN_DIRECT_TRIGGERED__ = true;
        pushStatus('Logged in (' + reason + ')');
        return;
      }

      if (window.__OCEAN_DIRECT_PIPELINE_DONE__) return;

      const startFn = () => {
        if (typeof window.__oceanTryStartDirect === 'function') {
          window.__OCEAN_DIRECT_TRIGGERED__ = true;
          window.__oceanTryStartDirect(reason || 'post-login');
          return true;
        }
        if (typeof window.__oceanStartDirectBook === 'function') {
          window.__OCEAN_DIRECT_TRIGGERED__ = true;
          window.__oceanStartDirectBook();
          return true;
        }
        return false;
      };

      if (startFn()) return;

      let tries = 0;
      const iv = setInterval(() => {
        tries += 1;
        if (startFn() || tries > 40) {
          clearInterval(iv);
        }
      }, 250);
    }

    function clickDom(el) {
      if (!el || isLogoutish(el)) return false;
      try {
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
      } catch (_) {}
      try {
        el.focus();
      } catch (_) {}
      try {
        el.click();
        return true;
      } catch (_) {
        try {
          el.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
          );
          return true;
        } catch (__) {
          return false;
        }
      }
    }

    function fillInput(el, value) {
      if (!el) return false;
      const str = String(value ?? '');
      try {
        el.focus();
        el.value = '';
        el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        el.value = str;
        el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
        el.blur();
        return String(el.value || '') === str;
      } catch (_) {
        return false;
      }
    }

    function findLanguageEnglishBtn() {
      const dialogs = Array.from(
        document.querySelectorAll(
          'div.ui-dialog[role="dialog"], div[role="dialog"], .ui-dialog, p-dialog, .p-dialog, .modal, .ui-confirmdialog'
        )
      );
      for (const dlg of dialogs) {
        const txt = normText(dlg).toLowerCase();
        if (
          txt.includes('preferred language') ||
          txt.includes('welcome to pdftool') ||
          (txt.includes('english') && txt.includes('hindi'))
        ) {
          const btn = Array.from(
            dlg.querySelectorAll('button, a, span.ui-button-text, .ui-button')
          ).find((b) => /^english$/i.test(normText(b)));
          if (btn) return btn.closest('button, a, .ui-button') || btn;
        }
      }
      return null;
    }

    async function dismissOverlays() {
      if (isLoginFormOpen()) return;
      const langBtn = findLanguageEnglishBtn();
      if (langBtn && isVisible(langBtn)) {
        clickDom(langBtn);
        await sleep(250);
      }
      for (const dlg of document.querySelectorAll(
        'div.ui-dialog[role="dialog"], div[role="dialog"], .ui-dialog'
      )) {
        if (dlg.querySelector("app-login, input[formcontrolname='userid']")) continue;
        const txt = normText(dlg).toLowerCase();
        if (txt.includes('user id') || txt.includes('password') || txt.includes('sign in')) {
          continue;
        }
        const okBtn = Array.from(dlg.querySelectorAll('button')).find((b) =>
          /^(ok|okay|continue|close)$/i.test(normText(b))
        );
        if (okBtn && isVisible(okBtn)) {
          clickDom(okBtn);
          await sleep(200);
        }
      }
    }

    function findUserIconBtn() {
      const icon = document.querySelector('i.fa.fa-user, i.fa-user, .fa-user');
      if (icon) {
        return icon.closest('a, button, span, div') || icon;
      }
      return null;
    }

    function findLoginTriggerBtn() {
      const candidates = Array.from(
        document.querySelectorAll(
          'a.search_btn.loginText, a.loginText, a.search_btn, button.search_btn, app-header a, .h_head1 a, .h_head1 button, a, button'
        )
      );
      for (const el of candidates) {
        const t = normText(el).toUpperCase();
        if (!t || t.includes('LOGOUT')) continue;
        if (
          t === 'LOGIN' ||
          t === 'LOGIN / REGISTER' ||
          t.includes('LOGIN / REGISTER') ||
          t.replace(/\s+/g, '') === 'LOGIN/REGISTER'
        ) {
          if (isVisible(el) || el.offsetParent !== null) return el;
        }
      }
      return null;
    }

    function findSignInBtn() {
      const scope = document.querySelector('app-login') || document;
      const btns = Array.from(scope.querySelectorAll('button'));
      for (const b of btns) {
        const t = normText(b).toUpperCase();
        if ((t === 'SIGN IN' || t.includes('SIGN IN')) && !b.disabled) {
          return b;
        }
      }
      return scope.querySelector('button.search_btn.train_Search') || null;
    }

    async function openLoginFormIfNeeded() {
      if (isLoginFormOpen()) return true;

      for (let i = 0; i < 8; i += 1) {
        if (isLoginFormOpen()) return true;
        if (isLoggedInUi() || hasAccessToken()) return false;

        let loginBtn = findLoginTriggerBtn();
        if (!loginBtn) {
          const userIcon = findUserIconBtn();
          if (userIcon) {
            clickDom(userIcon);
            await sleep(450);
            loginBtn = findLoginTriggerBtn();
          }
        }

        if (loginBtn) {
          clickDom(loginBtn);
          let waitTicks = 20;
          while (waitTicks > 0 && !isLoginFormOpen()) {
            await sleep(300);
            waitTicks -= 1;
          }
          if (isLoginFormOpen()) return true;
        }

        await sleep(350);
      }

      return isLoginFormOpen();
    }

    function watchForLoginOrTokens() {
      if (window.__OCEAN_LOGIN_WATCH_STARTED__) return;
      window.__OCEAN_LOGIN_WATCH_STARTED__ = true;

      let ticks = 0;
      const iv = setInterval(() => {
        ticks += 1;
        if (window.__OCEAN_DIRECT_TRIGGERED__ || window.__OCEAN_DIRECT_PIPELINE_DONE__) {
          clearInterval(iv);
          return;
        }
        if (hasAccessToken()) {
          clearInterval(iv);
          triggerDirectAfterLogin('ir:tokens');
          return;
        }
        if (isLoggedInUi() && !isLoginFormOpen()) {
          clearInterval(iv);
          triggerDirectAfterLogin('logged-in-ui');
          return;
        }
        if (ticks > 240) {
          clearInterval(iv);
        }
      }, 500);

      window.addEventListener('ocean-tokens-updated', () => {
        if (hasAccessToken()) {
          clearInterval(iv);
          triggerDirectAfterLogin('token-event');
        }
      });
    }

    async function runWeb2LoginFlow(data) {
      watchForLoginOrTokens();

      if (hasAccessToken() || (isLoggedInUi() && !isLoginFormOpen())) {
        triggerDirectAfterLogin('already-ready');
        return;
      }

      const cred = (data && data.irctc_credentials) || {};
      const prefs = (data && data.other_preferences) || {};
      const manualLogin =
        prefs.manualLogin === true ||
        prefs.manualLogin === 'true' ||
        prefs.manualLogin === 1 ||
        prefs.manualLogin === '1';

      await dismissOverlays();

      const opened = await openLoginFormIfNeeded();
      if (!opened) {
        if (hasAccessToken() || isLoggedInUi()) {
          triggerDirectAfterLogin('after-overlay');
        } else {
          pushStatus('Waiting login / token...');
        }
        return;
      }

      if (!cred.user_name || (!manualLogin && !cred.password)) {
        pushStatus('Credentials missing — save in IDs');
        return;
      }

      pushStatus('Filling login...');
      const userEl = document.querySelector(
        "app-login input[formcontrolname='userid'], input[formcontrolname='userid'], #userid"
      );
      const passEl = document.querySelector(
        "app-login input[formcontrolname='password'], input[formcontrolname='password'], #password"
      );

      if (userEl) fillInput(userEl, cred.user_name);
      await sleep(200);

      if (manualLogin) {
        pushStatus('Manual login ON — complete login');
        return;
      }

      if (passEl) fillInput(passEl, cred.password);
      await sleep(300);

      const signInBtn = findSignInBtn();
      if (signInBtn) {
        signInBtn.removeAttribute('disabled');
        signInBtn.classList.remove('disable-book');
        clickDom(signInBtn);
        pushStatus('Signing in...');
      } else {
        pushStatus('SIGN IN button not found');
      }
    }

    async function boot() {
      let urlWait = 0;
      while (!location.href.includes('train-search') && urlWait < 40) {
        await sleep(350);
        urlWait += 1;
      }
      if (!location.href.includes('train-search')) return;

      const data = await readAllStorage();
      window.__OCEAN_USER_DATA__ = data;
      await runWeb2LoginFlow(data);
    }

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(boot, 350);
    } else {
      window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 350));
    }
  })();
}
