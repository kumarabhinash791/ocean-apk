(function () {
  const ext = typeof browser !== 'undefined' ? browser : chrome;

  function storageGet(keys) {
    return new Promise((resolve) => {
      try {
        if (!ext || !ext.storage || !ext.storage.local) return resolve({});
        const ret = ext.storage.local.get(keys, (res) => resolve(res || {}));
        if (ret && typeof ret.then === 'function') ret.then((r) => resolve(r || {})).catch(() => resolve({}));
      } catch (_) {
        resolve({});
      }
    });
  }

  function storageSet(obj) {
    return new Promise((resolve) => {
      try {
        if (!ext || !ext.storage || !ext.storage.local) return resolve();
        const ret = ext.storage.local.set(obj, () => resolve());
        if (ret && typeof ret.then === 'function') ret.then(resolve).catch(resolve);
      } catch (_) {
        resolve();
      }
    });
  }

  function sendExtMessage(msg) {
    return new Promise((resolve) => {
      try {
        if (!ext || !ext.runtime || typeof ext.runtime.sendMessage !== 'function') {
          return resolve({ ok: true });
        }
        const ret = ext.runtime.sendMessage(msg, (res) => resolve(res || { ok: true }));
        if (ret && typeof ret.then === 'function') ret.then((r) => resolve(r || { ok: true })).catch(() => resolve({ ok: true }));
      } catch (_) {
        resolve({ ok: true });
      }
    });
  }

  async function readCol(kind) {
    const key = `col_${kind}`;
    const bag = await storageGet([key]);
    const val = bag ? bag[key] : [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    }
    return [];
  }

  async function writeCol(kind, list) {
    const key = `col_${kind}`;
    await storageSet({ [key]: Array.isArray(list) ? list : [] });
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function extractCode(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const mDash = s.match(/\s*[-–—]\s*([A-Z0-9]{2,5})\s*$/i);
    if (mDash) return mDash[1].toUpperCase();
    const mParen = s.match(/\(([A-Z0-9]{2,5})\)\s*$/i);
    if (mParen) return mParen[1].toUpperCase();
    return s.toUpperCase();
  }

  function buildStorage(bundle) {
    const j = bundle.journey || {};
    const c = bundle.credential || {};
    const p = bundle.payment || {};
    const pax = Array.isArray(j.passengers) ? j.passengers : [];
    const maxFareNum = parseFloat(String(j.options?.maxPtFare || '').replace(/,/g, '').trim());
    const fareLimitOk = Number.isFinite(maxFareNum) && maxFareNum > 0;

    const fromCode = extractCode(j.from);
    const toCode = extractCode(j.to);
    const boardCode = extractCode(j.boarding) || fromCode;

    return {
      irctc_credentials: {
        user_name: c.username || '',
        password: c.password || '',
      },
      journey_details: {
        from: fromCode,
        destination: toCode,
        boarding: boardCode,
        date: j.date || '',
        class: j.class || '',
        quota: j.quota || 'GN',
        'train-no': j.trainNo || '',
      },
      passenger_details: pax.map((item) => ({
        name: item.name || '',
        age: item.age || '',
        gender: item.gender || 'M',
        berth: item.berth || '',
        food: item.food || '',
        childBerth: Boolean(item.childBerth),
      })),
      infant_details: [],
      travel_preferences: {
        AvailabilityCheck: j.availabilityCheck || 'A',
        bookOnlyIfCnf: j.options?.confirmBerths !== false,
      },
      other_preferences: {
        paymentmethod: p.paymentMethod || '',
        backup_payment_method: p.backupPaymentMethod || '',
        acbooktime: j.acbooktime || '09:59:59',
        slbooktime: j.slbooktime || '10:59:59',
        gnbooktime: j.gnbooktime || '07:59:59',
        CaptchaSubmitMode: 'A',
        manualLogin: false,
        mobileNumber: j.contact?.mobile || '',
        email: j.contact?.email || '',
      },
      vpa: p.vpa || '',
      fare_limit: {
        enableFareLimit: fareLimitOk,
        maxFareAmount: fareLimitOk ? String(maxFareNum) : '',
        bookInPopup: false,
      },
      true_captcha_credentials: {
        enabled: false,
        userId: '',
        apiKey: '',
      },
    };
  }

  const historyListeners = [];
  const runListeners = [];

  window.ocean = {
    getAppInfo: async () => ({ name: 'OCEAN GeckoView', version: '1.1.1', maxParallelRuns: 1 }),
    openSupportLink: async () => ({ ok: true }),
    getLicenseAbout: async () => ({ key: 'GECKOVIEW', leftDays: '∞', version: '1.1.1' }),
    refreshLicenseAbout: async () => ({ ok: true, key: 'GECKOVIEW', leftDays: '∞', version: '1.1.1' }),
    quitApp: async () => {
      await sendExtMessage({ action: 'status', text: 'Standby' });
    },
    setShellMode: async () => ({ ok: true }),
    openModalShell: async () => ({ ok: true }),
    openNewBookDraft: async () => ({ ok: true }),
    closeModalShell: async () => ({ ok: true }),
    setToolbarMenuOpen: async () => ({ ok: true }),
    onModalNavigate: () => () => {},
    listProfiles: async (kind) => readCol(kind),
    getProfile: async ({ kind, id }) => (await readCol(kind)).find((x) => x.id === id) || null,
    saveJourney: async (payload) => {
      const list = await readCol('journeys');
      const item = { ...payload, id: payload.id || makeId('jrn') };
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = item; else list.unshift(item);
      await writeCol('journeys', list);
      return item;
    },
    saveCredential: async (payload) => {
      const list = await readCol('credentials');
      const item = { ...payload, id: payload.id || makeId('cred'), status: payload.status || 'ACTIVE' };
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = { ...list[idx], ...item }; else list.unshift(item);
      await writeCol('credentials', list);
      return item;
    },
    setCredentialStatus: async (id, status) => {
      const list = (await readCol('credentials')).map((x) => (x.id === id ? { ...x, status } : x));
      await writeCol('credentials', list);
      return { ok: true };
    },
    savePayment: async (payload) => {
      const list = await readCol('payments');
      const item = { ...payload, id: payload.id || makeId('pay') };
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = item; else list.unshift(item);
      await writeCol('payments', list);
      return item;
    },
    deleteProfile: async (kind, id) => {
      await writeCol(kind, (await readCol(kind)).filter((x) => x.id !== id));
      return { ok: true };
    },
    renameProfile: async (kind, id, name) => {
      await writeCol(kind, (await readCol(kind)).map((x) => (x.id === id ? { ...x, name } : x)));
      return { ok: true };
    },
    getUiState: async () => {
      const bag = await storageGet(['ocean_ui_state']);
      const cur = bag ? bag.ocean_ui_state : {};
      if (cur && typeof cur === 'object') return cur;
      try { return JSON.parse(cur || '{}'); } catch (_) { return {}; }
    },
    setUiState: async (partial) => {
      const cur = await window.ocean.getUiState();
      const next = { ...cur, ...(partial || {}) };
      await storageSet({ ocean_ui_state: next });
      return next;
    },
    getTrueCaptcha: async () => ({ enabled: false, userId: '', apiKey: '' }),
    setTrueCaptcha: async (payload) => payload,
    getProxy: async () => ({ enabled: false }),
    listProxies: async () => ({ proxies: [] }),
    setProxy: async () => ({ ok: true }),
    addProxy: async () => ({ ok: true, proxies: [], count: 0 }),
    deleteProxies: async () => ({ ok: true, proxies: [], count: 0 }),
    testProxy: async () => ({ ok: false, error: 'Proxy disabled in Android build' }),
    openTicketPanel: async (journeyId) => {
      const ui = await window.ocean.getUiState();
      const journeys = await readCol('journeys');
      const creds = (await readCol('credentials')).filter((c) => String(c.status || 'ACTIVE').toUpperCase() === 'ACTIVE');
      const pays = await readCol('payments');
      const journey = journeys.find((j) => j.id === journeyId) || journeys[0];
      const cred = creds.find((c) => c.id === ui.selectedCredentialId) || creds[0];
      const pay = pays.find((p) => p.id === ui.selectedPaymentId) || pays[0];
      if (!journey) return { ok: false, error: 'Journey missing' };
      if (!cred) return { ok: false, error: 'Active ID missing' };
      if (!pay) return { ok: false, error: 'Payment missing' };
      const storageObj = buildStorage({ journey, credential: cred, payment: pay });
      await storageSet({
        ocean_active_run_mode: 'direct',
        ocean_active_run_url: 'https://www.irctc.co.in/nget/train-search',
        ocean_active_run_storage: JSON.stringify(storageObj),
      });
      await sendExtMessage({
        action: 'startRun',
        run: {
          mode: 'direct',
          startUrl: 'https://www.irctc.co.in/nget/train-search',
          storageJson: JSON.stringify(storageObj),
        },
      });
      return { ok: true };
    },
    startRun: async (opts) => {
      const journey = (await readCol('journeys')).find((j) => j.id === opts.journeyId);
      const cred = (await readCol('credentials')).find((c) => c.id === opts.credentialId);
      const pay = (await readCol('payments')).find((p) => p.id === opts.paymentId);
      if (!journey || !cred || !pay) return { ok: false, error: 'Select Journey, ID and Payment' };
      const mode = opts.mode || 'direct';
      const startUrl = mode === 'eticket' ? 'https://www.irctc.co.in/eticket/train-search' : 'https://www.irctc.co.in/nget/train-search';
      const storageObj = buildStorage({ journey, credential: cred, payment: pay });
      await storageSet({
        ocean_active_run_mode: mode,
        ocean_active_run_url: startUrl,
        ocean_active_run_storage: JSON.stringify(storageObj),
      });
      await sendExtMessage({
        action: 'startRun',
        run: {
          mode,
          startUrl,
          storageJson: JSON.stringify(storageObj),
        },
      });
      return { ok: true, run: { engine: 'geckoview-extension', mode, status: 'opening' } };
    },
    focusRun: async () => ({ ok: true }),
    stopRun: async () => ({ ok: true }),
    listRuns: async () => ({ runs: [] }),
    onRunsStatus: (cb) => { runListeners.push(cb); return () => {}; },
    listHistory: async () => ({ items: await readCol('history') }),
    clearHistory: async () => { await writeCol('history', []); historyListeners.forEach((fn) => fn({ items: [] })); return { ok: true }; },
    onHistoryUpdated: (cb) => { historyListeners.push(cb); return () => {}; },
    openirctc: async (opts) => window.ocean.startRun(opts || {}),
    focusirctc: async () => ({ ok: true }),
    closeirctc: async () => ({ ok: true }),
    getirctcStatus: async () => ({ open: false, url: '', runs: [] }),
    onirctcStatus: () => () => {},
    openTrainSearch: async () => ({ ok: false, error: 'Use Form directly on Android' }),
    checkSensorTokens: async () => ({ httpOk: false, ok: false, count: 0 }),
    clearSensorTokens: async () => ({ ok: false }),
    onTrainSelected: () => () => {},
    onNewBookDraft: () => () => {},
  };
})();
