if (window === window.top && location.href.includes('/nget')) {
  (function () {
    if (window.__OCEAN_WEB2_CS_READY__) return;
    window.__OCEAN_WEB2_CS_READY__ = true;

    const rt =
      (typeof window.__ocRt === 'object' && window.__ocRt) ||
      (typeof browser !== 'undefined' && browser) ||
      (typeof chrome !== 'undefined' && chrome);
    const storage = rt && rt.storage && rt.storage.local;

    let userData = {};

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
          const ret = rt.runtime.sendMessage(
            {
              id: 'irctc',
              action: 'status',
              text,
              msg: { type: 'panel_status', data: { text } },
              sender: 'content_script',
            },
            () => {}
          );
          if (ret && typeof ret.catch === 'function') ret.catch(() => {});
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

    function sleep(ms) {
      return new Promise((r) => setTimeout(r, ms));
    }

    function charDelayMs() {
      return Math.floor(Math.random() * (155 - 85 + 1)) + 85;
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

    function findPanelLogoutBtn() {
      const links = Array.from(
        document.querySelectorAll('a.search_btn.loginText, a.loginText, a.search_btn')
      );
      for (const a of links) {
        const t = normText(a).toUpperCase();
        if (t === 'LOGOUT' || t === 'LOG OUT' || /^LOGOUT\b/.test(t)) {
          if (isVisible(a) || a.offsetParent !== null) return a;
        }
      }
      for (const b of document.querySelectorAll('a.search_btn b, a.loginText b, label b')) {
        if (normText(b).toUpperCase() === 'LOGOUT') {
          const a = b.closest('a');
          if (a && (isVisible(a) || a.offsetParent !== null)) return a;
        }
      }
      return null;
    }

    function findPanelLoginRegisterBtn() {
      const buttons = Array.from(document.querySelectorAll('button.search_btn, button'));
      for (const btn of buttons) {
        const t = normText(btn).toUpperCase();
        if (
          t === 'LOGIN / REGISTER' ||
          t.includes('LOGIN / REGISTER') ||
          t.replace(/\s/g, '') === 'LOGIN/REGISTER'
        ) {
          if (isVisible(btn) || btn.offsetParent !== null) return btn;
        }
      }
      return null;
    }

    function isLoggedInUi() {
      if (findPanelLogoutBtn()) return true;
      const welcome = Array.from(document.querySelectorAll('label')).some((el) =>
        /^WELCOME,/i.test(normText(el))
      );
      if (welcome) return true;
      return Array.from(
        document.querySelectorAll('app-header a, .h_head1 a, .h_head1 span, a.loginText, a.search_btn')
      ).some((el) => {
        const t = normText(el).toUpperCase();
        return t === 'LOGOUT' || t === 'LOG OUT';
      });
    }

    function isLoginFormOpen() {
      return Boolean(
        document.querySelector(
          "app-login input[formcontrolname='userid'], app-login input[formcontrolname='password'], app-login #userid, input[formcontrolname='userid']"
        )
      );
    }

    function isManualLoginEnabled() {
      const v = userData && userData.other_preferences && userData.other_preferences.manualLogin;
      return v === true || v === 'true' || v === 1 || v === '1';
    }

    function triggerDirectAfterLogin(reason) {
      if (window.__OCEAN_POST_LOGIN_FIRED__ || window.__OCEAN_DIRECT_TRIGGERED__) {
        return;
      }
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
        window.__OCEAN_POST_LOGIN_FIRED__ = true;
        window.__OCEAN_DIRECT_TRIGGERED__ = true;
        pushStatus('Logged in (' + reason + ')');
        return;
      }

      if (window.__OCEAN_DIRECT_PIPELINE_DONE__) return;

      const startFn = () => {
        if (typeof window.__oceanTryStartDirect === 'function') {
          window.__OCEAN_POST_LOGIN_FIRED__ = true;
          window.__OCEAN_DIRECT_TRIGGERED__ = true;
          window.__oceanTryStartDirect(reason || 'post-login');
          return true;
        }
        if (typeof window.__oceanStartDirectBook === 'function') {
          window.__OCEAN_POST_LOGIN_FIRED__ = true;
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

    async function fillInput(el, value) {
      if (!el) return false;
      const str = String(value ?? '');
      try {
        el.focus();
        el.value = '';
        el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));

        for (const ch of str) {
          el.dispatchEvent(
            new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true })
          );
          el.value = String(el.value || '') + ch;
          el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
          el.dispatchEvent(
            new KeyboardEvent('keyup', { key: ch, bubbles: true, cancelable: true })
          );
          await sleep(charDelayMs());
        }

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
          txt.includes('welcome to irctc') ||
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
      if (isLoginFormOpen()) return false;
      let acted = false;

      const langBtn = findLanguageEnglishBtn();
      if (langBtn && isVisible(langBtn)) {
        clickDom(langBtn);
        acted = true;
        await sleep(250);
      }

      for (const dlg of document.querySelectorAll(
        'div.ui-dialog[role="dialog"], div[role="dialog"], .ui-dialog'
      )) {
        if (dlg.querySelector("app-login, input[formcontrolname='userid']")) continue;
        const txt = normText(dlg).toLowerCase();
        if (txt.includes('preferred language') || txt.includes('welcome to irctc')) continue;
        if (txt.includes('user id') || txt.includes('password') || txt.includes('sign in')) {
          continue;
        }
        const okBtn = Array.from(dlg.querySelectorAll('button')).find((b) =>
          /^(ok|okay|continue|close)$/i.test(normText(b))
        );
        if (okBtn && isVisible(okBtn)) {
          clickDom(okBtn);
          acted = true;
          await sleep(200);
        }
      }
      return acted;
    }

    function findUserIconBtn() {
      const icon = document.querySelector('i.fa.fa-user, i.fa-user, .fa-user');
      if (icon) {
        return icon.closest('a, button, span, div') || icon;
      }
      const header = document.querySelector('app-header, .h_head1, .navbar');
      if (header) {
        const cand = Array.from(header.querySelectorAll('a, button, span')).find((el) =>
          el.querySelector && el.querySelector('i.fa-user, .fa-user')
        );
        if (cand) return cand;
      }
      return null;
    }

    function findLoginTriggerBtn() {
      const panelBtn = findPanelLoginRegisterBtn();
      if (panelBtn) return panelBtn;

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
          let waitTicks = 25;
          while (waitTicks > 0 && !isLoginFormOpen()) {
            await sleep(350);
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

      let checkCount = 0;
      const iv = setInterval(() => {
        checkCount += 1;
        if (
          window.__OCEAN_DIRECT_TRIGGERED__ ||
          window.__OCEAN_POST_LOGIN_FIRED__ ||
          window.__OCEAN_DIRECT_PIPELINE_DONE__
        ) {
          clearInterval(iv);
          return;
        }
        if (window.__OCEAN_DIRECT_BOOK__ && hasAccessToken()) {
          clearInterval(iv);
          triggerDirectAfterLogin('ir_tokens');
          return;
        }
        if (isLoggedInUi() && !isLoginFormOpen()) {
          clearInterval(iv);
          triggerDirectAfterLogin('signed_in_wait');
          return;
        }
        if (isLoginFormOpen() && checkCount % 12 === 0) {
          pushStatus('Waiting login / token...');
        }
        if (checkCount > 240) {
          clearInterval(iv);
        }
      }, 500);

      window.__OCEAN_LOGIN_WATCH_IV__ = iv;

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
        triggerDirectAfterLogin('already-logged-in');
        return;
      }

      const cred = (data && data.irctc_credentials) || {};
      const manualLogin = isManualLoginEnabled();

      for (let i = 0; i < 6; i += 1) {
        if (isLoginFormOpen()) break;
        const did = await dismissOverlays();
        if (!did && i > 1) break;
        await sleep(250);
      }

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

      if (userEl) await fillInput(userEl, cred.user_name);
      await sleep(200);

      if (manualLogin) {
        pushStatus('Fill pass aur SIGN IN dabao  -  Pass: ' + (cred.password || ''));
        return;
      }

      if (passEl) await fillInput(passEl, cred.password);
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
      userData = data;
      window.__OCEAN_USER_DATA__ = data;
      await runWeb2LoginFlow(data);
    }

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(boot, 300);
    } else {
      window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 300));
    }
  })();
}
