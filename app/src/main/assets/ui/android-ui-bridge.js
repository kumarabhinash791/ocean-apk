(function () {
  function readCol(kind) {
    try {
      const raw = window.OceanBridge ? window.OceanBridge.getCollection(kind) : '[]';
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeCol(kind, list) {
    try {
      if (window.OceanBridge) {
        window.OceanBridge.saveCollection(kind, JSON.stringify(Array.isArray(list) ? list : []));
      }
    } catch (_) {}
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
    const opt = j.options || {};
    const pax = Array.isArray(j.passengers) ? j.passengers : [];
    const maxFareNum = parseFloat(String(opt.maxPtFare || '').replace(/,/g, '').trim());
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
        bookOnlyIfCnf: opt.confirmBerths !== false,
        autoUpgradation: Boolean(opt.autoUpgradation),
        travelInsurance: Boolean(opt.travelInsurance),
        foodOpted: Boolean(opt.foodOpted),
      },
      other_preferences: {
        paymentmethod: p.paymentMethod || '',
        backup_payment_method: opt.backupGateway || p.backupPaymentMethod || '',
        acbooktime: j.acbooktime || '09:59:59',
        slbooktime: j.slbooktime || '10:59:59',
        gnbooktime: j.gnbooktime || '07:59:59',
        CaptchaSubmitMode: opt.captchaManual ? 'M' : 'A',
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
    getAppInfo: async () => ({ name: 'OCEAN Android', version: '1.1.1', maxParallelRuns: 1 }),
    openSupportLink: async () => ({ ok: true }),
    getLicenseAbout: async () => ({ key: 'ANDROID', leftDays: '∞', version: '1.1.1' }),
    refreshLicenseAbout: async () => ({ ok: true, key: 'ANDROID', leftDays: '∞', version: '1.1.1' }),
    quitApp: async () => { window.OceanBridge?.quitApp?.(); },
    setShellMode: async () => ({ ok: true }),
    openModalShell: async () => ({ ok: true }),
    openNewBookDraft: async () => ({ ok: true }),
    closeModalShell: async () => ({ ok: true }),
    setToolbarMenuOpen: async () => ({ ok: true }),
    onModalNavigate: () => () => {},
    listProfiles: async (kind) => readCol(kind),
    getProfile: async ({ kind, id }) => readCol(kind).find((x) => x.id === id) || null,
    saveJourney: async (payload) => {
      const list = readCol('journeys');
      const item = { ...payload, id: payload.id || makeId('jrn') };
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = item; else list.unshift(item);
      writeCol('journeys', list);
      return item;
    },
    saveCredential: async (payload) => {
      const list = readCol('credentials');
      const item = { ...payload, id: payload.id || makeId('cred'), status: payload.status || 'ACTIVE' };
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = { ...list[idx], ...item }; else list.unshift(item);
      writeCol('credentials', list);
      return item;
    },
    setCredentialStatus: async (id, status) => {
      const list = readCol('credentials').map((x) => (x.id === id ? { ...x, status } : x));
      writeCol('credentials', list);
      return { ok: true };
    },
    savePayment: async (payload) => {
      const list = readCol('payments');
      const item = { ...payload, id: payload.id || makeId('pay') };
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = item; else list.unshift(item);
      writeCol('payments', list);
      return item;
    },
    deleteProfile: async (kind, id) => {
      writeCol(kind, readCol(kind).filter((x) => x.id !== id));
      return { ok: true };
    },
    renameProfile: async (kind, id, name) => {
      writeCol(kind, readCol(kind).map((x) => (x.id === id ? { ...x, name } : x)));
      return { ok: true };
    },
    getUiState: async () => {
      try { return JSON.parse(window.OceanBridge?.getUiState?.() || '{}'); } catch (_) { return {}; }
    },
    setUiState: async (partial) => {
      const cur = await window.ocean.getUiState();
      const next = { ...cur, ...(partial || {}) };
      window.OceanBridge?.setUiState?.(JSON.stringify(next));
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
      const journeys = readCol('journeys');
      const creds = readCol('credentials').filter((c) => String(c.status || 'ACTIVE').toUpperCase() === 'ACTIVE');
      const pays = readCol('payments');
      const journey = journeys.find((j) => j.id === journeyId) || journeys[0];
      const cred = creds.find((c) => c.id === ui.selectedCredentialId) || creds[0];
      const pay = pays.find((p) => p.id === ui.selectedPaymentId) || pays[0];
      if (!journey) return { ok: false, error: 'Journey missing' };
      if (!cred) return { ok: false, error: 'Active ID missing' };
      if (!pay) return { ok: false, error: 'Payment missing' };
      const storageJson = JSON.stringify(buildStorage({ journey, credential: cred, payment: pay }));
      window.OceanBridge?.startRun?.(JSON.stringify({ mode: 'direct', startUrl: 'https://www.irctc.co.in/nget/train-search', storageJson }));
      return { ok: true };
    },
    startRun: async (opts) => {
      const journey = readCol('journeys').find((j) => j.id === opts.journeyId);
      const cred = readCol('credentials').find((c) => c.id === opts.credentialId);
      const pay = readCol('payments').find((p) => p.id === opts.paymentId);
      if (!journey || !cred || !pay) return { ok: false, error: 'Select Journey, ID and Payment' };
      const mode = opts.mode || 'direct';
      const startUrl = mode === 'eticket' ? 'https://www.irctc.co.in/eticket/train-search' : 'https://www.irctc.co.in/nget/train-search';
      const storageJson = JSON.stringify(buildStorage({ journey, credential: cred, payment: pay }));
      window.OceanBridge?.startRun?.(JSON.stringify({ mode, startUrl, storageJson }));
      return { ok: true, run: { engine: 'android-webview', mode, status: 'opening' } };
    },
    focusRun: async () => ({ ok: true }),
    stopRun: async () => ({ ok: true }),
    listRuns: async () => ({ runs: [] }),
    onRunsStatus: (cb) => { runListeners.push(cb); return () => {}; },
    listHistory: async () => ({ items: readCol('history') }),
    clearHistory: async () => { writeCol('history', []); historyListeners.forEach((fn) => fn({ items: [] })); return { ok: true }; },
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
