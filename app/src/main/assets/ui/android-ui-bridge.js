(function () {
  function readCol(kind) {
    try {
      const raw = window.OceanBridge ? window.OceanBridge.getCollection(kind) : '[]';[span_282](start_span)[span_282](end_span)
      const parsed = JSON.parse(raw || '[]');[span_283](start_span)[span_283](end_span)
      return Array.isArray(parsed) ? parsed : [];[span_284](start_span)[span_284](end_span)
    } catch (_) {
      return [];[span_285](start_span)[span_285](end_span)
    }
  }

  function writeCol(kind, list) {
    try {
      if (window.OceanBridge) {
        window.OceanBridge.saveCollection(kind, JSON.stringify(Array.isArray(list) ? list : []));[span_286](start_span)[span_286](end_span)
      }
    } catch (_) {}
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;[span_287](start_span)[span_287](end_span)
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
    const j = bundle.journey || {};[span_288](start_span)[span_288](end_span)
    const c = bundle.credential || {};[span_289](start_span)[span_289](end_span)
    const p = bundle.payment || {};[span_290](start_span)[span_290](end_span)
    const pax = Array.isArray(j.passengers) ? j.passengers : [];[span_291](start_span)[span_291](end_span)
    const maxFareNum = parseFloat(String(j.options?.maxPtFare || '').replace(/,/g, '').trim());[span_292](start_span)[span_292](end_span)
    const fareLimitOk = Number.isFinite(maxFareNum) && maxFareNum > 0;[span_293](start_span)[span_293](end_span)

    const fromCode = extractCode(j.from);
    const toCode = extractCode(j.to);
    const boardCode = extractCode(j.boarding) || fromCode;

    return {
      irctc_credentials: {
        user_name: c.username || '',[span_294](start_span)[span_294](end_span)
        password: c.password || '',[span_295](start_span)[span_295](end_span)
      },
      journey_details: {
        from: fromCode,
        destination: toCode,
        boarding: boardCode,
        date: j.date || '',[span_296](start_span)[span_296](end_span)
        class: j.class || '',[span_297](start_span)[span_297](end_span)
        quota: j.quota || 'GN',[span_298](start_span)[span_298](end_span)
        'train-no': j.trainNo || '',[span_299](start_span)[span_299](end_span)
      },
      passenger_details: pax.map((item) => ({
        name: item.name || '',[span_300](start_span)[span_300](end_span)
        age: item.age || '',[span_301](start_span)[span_301](end_span)
        gender: item.gender || 'M',[span_302](start_span)[span_302](end_span)
        berth: item.berth || '',[span_303](start_span)[span_303](end_span)
        food: item.food || '',[span_304](start_span)[span_304](end_span)
        childBerth: Boolean(item.childBerth),[span_305](start_span)[span_305](end_span)
      })),
      infant_details: [],[span_306](start_span)[span_306](end_span)
      travel_preferences: {
        AvailabilityCheck: j.availabilityCheck || 'A',[span_307](start_span)[span_307](end_span)
        bookOnlyIfCnf: j.options?.confirmBerths !== false,[span_308](start_span)[span_308](end_span)
      },
      other_preferences: {
        paymentmethod: p.paymentMethod || '',[span_309](start_span)[span_309](end_span)
        backup_payment_method: p.backupPaymentMethod || '',[span_310](start_span)[span_310](end_span)
        acbooktime: j.acbooktime || '09:59:59',[span_311](start_span)[span_311](end_span)
        slbooktime: j.slbooktime || '10:59:59',[span_312](start_span)[span_312](end_span)
        gnbooktime: j.gnbooktime || '07:59:59',[span_313](start_span)[span_313](end_span)
        CaptchaSubmitMode: 'A',[span_314](start_span)[span_314](end_span)
        manualLogin: false,[span_315](start_span)[span_315](end_span)
        mobileNumber: j.contact?.mobile || '',[span_316](start_span)[span_316](end_span)
        email: j.contact?.email || '',[span_317](start_span)[span_317](end_span)
      },
      vpa: p.vpa || '',[span_318](start_span)[span_318](end_span)
      fare_limit: {
        enableFareLimit: fareLimitOk,[span_319](start_span)[span_319](end_span)
        maxFareAmount: fareLimitOk ? String(maxFareNum) : '',[span_320](start_span)[span_320](end_span)
        bookInPopup: false,[span_321](start_span)[span_321](end_span)
      },
      true_captcha_credentials: {
        enabled: false,[span_322](start_span)[span_322](end_span)
        userId: '',[span_323](start_span)[span_323](end_span)
        apiKey: '',[span_324](start_span)[span_324](end_span)
      },
    };
  }

  const historyListeners = [];[span_325](start_span)[span_325](end_span)
  const runListeners = [];[span_326](start_span)[span_326](end_span)

  window.ocean = {
    getAppInfo: async () => ({ name: 'OCEAN Android', version: '1.1.1', maxParallelRuns: 1 }),[span_327](start_span)[span_327](end_span)
    openSupportLink: async () => ({ ok: true }),[span_328](start_span)[span_328](end_span)
    getLicenseAbout: async () => ({ key: 'ANDROID', leftDays: '∞', version: '1.1.1' }),[span_329](start_span)[span_329](end_span)
    refreshLicenseAbout: async () => ({ ok: true, key: 'ANDROID', leftDays: '∞', version: '1.1.1' }),[span_330](start_span)[span_330](end_span)
    quitApp: async () => { window.OceanBridge?.quitApp?.(); },[span_331](start_span)[span_331](end_span)
    setShellMode: async () => ({ ok: true }),[span_332](start_span)[span_332](end_span)
    openModalShell: async () => ({ ok: true }),[span_333](start_span)[span_333](end_span)
    openNewBookDraft: async () => ({ ok: true }),[span_334](start_span)[span_334](end_span)
    closeModalShell: async () => ({ ok: true }),[span_335](start_span)[span_335](end_span)
    setToolbarMenuOpen: async () => ({ ok: true }),[span_336](start_span)[span_336](end_span)
    onModalNavigate: () => () => {},[span_337](start_span)[span_337](end_span)
    listProfiles: async (kind) => readCol(kind),[span_338](start_span)[span_338](end_span)
    getProfile: async ({ kind, id }) => readCol(kind).find((x) => x.id === id) || null,[span_339](start_span)[span_339](end_span)
    saveJourney: async (payload) => {
      const list = readCol('journeys');[span_340](start_span)[span_340](end_span)
      const item = { ...payload, id: payload.id || makeId('jrn') };[span_341](start_span)[span_341](end_span)
      const idx = list.findIndex((x) => x.id === item.id);[span_342](start_span)[span_342](end_span)
      if (idx >= 0) list[idx] = item; else list.unshift(item);[span_343](start_span)[span_343](end_span)
      writeCol('journeys', list);[span_344](start_span)[span_344](end_span)
      return item;[span_345](start_span)[span_345](end_span)
    },
    saveCredential: async (payload) => {
      const list = readCol('credentials');[span_346](start_span)[span_346](end_span)
      const item = { ...payload, id: payload.id || makeId('cred'), status: payload.status || 'ACTIVE' };[span_347](start_span)[span_347](end_span)
      const idx = list.findIndex((x) => x.id === item.id);[span_348](start_span)[span_348](end_span)
      if (idx >= 0) list[idx] = { ...list[idx], ...item }; else list.unshift(item);[span_349](start_span)[span_349](end_span)
      writeCol('credentials', list);[span_350](start_span)[span_350](end_span)
      return item;[span_351](start_span)[span_351](end_span)
    },
    setCredentialStatus: async (id, status) => {
      const list = readCol('credentials').map((x) => (x.id === id ? { ...x, status } : x));[span_352](start_span)[span_352](end_span)
      writeCol('credentials', list);[span_353](start_span)[span_353](end_span)
      return { ok: true };[span_354](start_span)[span_354](end_span)
    },
    savePayment: async (payload) => {
      const list = readCol('payments');[span_355](start_span)[span_355](end_span)
      const item = { ...payload, id: payload.id || makeId('pay') };[span_356](start_span)[span_356](end_span)
      const idx = list.findIndex((x) => x.id === item.id);[span_357](start_span)[span_357](end_span)
      if (idx >= 0) list[idx] = item; else list.unshift(item);[span_358](start_span)[span_358](end_span)
      writeCol('payments', list);[span_359](start_span)[span_359](end_span)
      return item;[span_360](start_span)[span_360](end_span)
    },
    deleteProfile: async (kind, id) => {
      writeCol(kind, readCol(kind).filter((x) => x.id !== id));[span_361](start_span)[span_361](end_span)
      return { ok: true };[span_362](start_span)[span_362](end_span)
    },
    renameProfile: async (kind, id, name) => {
      writeCol(kind, readCol(kind).map((x) => (x.id === id ? { ...x, name } : x)));[span_363](start_span)[span_363](end_span)
      return { ok: true };[span_364](start_span)[span_364](end_span)
    },
    getUiState: async () => {
      try { return JSON.parse(window.OceanBridge?.getUiState?.() || '{}'); } catch (_) { return {}; }[span_365](start_span)[span_365](end_span)
    },
    setUiState: async (partial) => {
      const cur = await window.ocean.getUiState();[span_366](start_span)[span_366](end_span)
      const next = { ...cur, ...(partial || {}) };[span_367](start_span)[span_367](end_span)
      window.OceanBridge?.setUiState?.(JSON.stringify(next));[span_368](start_span)[span_368](end_span)
      return next;[span_369](start_span)[span_369](end_span)
    },
    getTrueCaptcha: async () => ({ enabled: false, userId: '', apiKey: '' }),[span_370](start_span)[span_370](end_span)
    setTrueCaptcha: async (payload) => payload,[span_371](start_span)[span_371](end_span)
    getProxy: async () => ({ enabled: false }),[span_372](start_span)[span_372](end_span)
    listProxies: async () => ({ proxies: [] }),[span_373](start_span)[span_373](end_span)
    setProxy: async () => ({ ok: true }),[span_374](start_span)[span_374](end_span)
    addProxy: async () => ({ ok: true, proxies: [], count: 0 }),[span_375](start_span)[span_375](end_span)
    deleteProxies: async () => ({ ok: true, proxies: [], count: 0 }),[span_376](start_span)[span_376](end_span)
    testProxy: async () => ({ ok: false, error: 'Proxy disabled in Android build' }),[span_377](start_span)[span_377](end_span)
    openTicketPanel: async (journeyId) => {
      const ui = await window.ocean.getUiState();[span_378](start_span)[span_378](end_span)
      const journeys = readCol('journeys');[span_379](start_span)[span_379](end_span)
      const creds = readCol('credentials').filter((c) => String(c.status || 'ACTIVE').toUpperCase() === 'ACTIVE');[span_380](start_span)[span_380](end_span)
      const pays = readCol('payments');[span_381](start_span)[span_381](end_span)
      const journey = journeys.find((j) => j.id === journeyId) || journeys[0];[span_382](start_span)[span_382](end_span)
      const cred = creds.find((c) => c.id === ui.selectedCredentialId) || creds[0];[span_383](start_span)[span_383](end_span)
      const pay = pays.find((p) => p.id === ui.selectedPaymentId) || pays[0];[span_384](start_span)[span_384](end_span)
      if (!journey) return { ok: false, error: 'Journey missing' };[span_385](start_span)[span_385](end_span)
      if (!cred) return { ok: false, error: 'Active ID missing' };[span_386](start_span)[span_386](end_span)
      if (!pay) return { ok: false, error: 'Payment missing' };[span_387](start_span)[span_387](end_span)
      const storageJson = JSON.stringify(buildStorage({ journey, credential: cred, payment: pay }));[span_388](start_span)[span_388](end_span)
      window.OceanBridge?.startRun?.(JSON.stringify({ mode: 'direct', startUrl: 'https://www.irctc.co.in/nget/train-search', storageJson }));[span_389](start_span)[span_389](end_span)
      return { ok: true };[span_390](start_span)[span_390](end_span)
    },
    startRun: async (opts) => {
      const journey = readCol('journeys').find((j) => j.id === opts.journeyId);[span_391](start_span)[span_391](end_span)
      const cred = readCol('credentials').find((c) => c.id === opts.credentialId);[span_392](start_span)[span_392](end_span)
      const pay = readCol('payments').find((p) => p.id === opts.paymentId);[span_393](start_span)[span_393](end_span)
      if (!journey || !cred || !pay) return { ok: false, error: 'Select Journey, ID and Payment' };[span_394](start_span)[span_394](end_span)
      const mode = opts.mode || 'direct';[span_395](start_span)[span_395](end_span)
      const startUrl = mode === 'eticket' ? 'https://www.irctc.co.in/eticket/train-search' : 'https://www.irctc.co.in/nget/train-search';[span_396](start_span)[span_396](end_span)
      const storageJson = JSON.stringify(buildStorage({ journey, credential: cred, payment: pay }));[span_397](start_span)[span_397](end_span)
      window.OceanBridge?.startRun?.(JSON.stringify({ mode, startUrl, storageJson }));[span_398](start_span)[span_398](end_span)
      return { ok: true, run: { engine: 'android-webview', mode, status: 'opening' } };[span_399](start_span)[span_399](end_span)
    },
    focusRun: async () => ({ ok: true }),[span_400](start_span)[span_400](end_span)
    stopRun: async () => ({ ok: true }),[span_401](start_span)[span_401](end_span)
    listRuns: async () => ({ runs: [] }),[span_402](start_span)[span_402](end_span)
    onRunsStatus: (cb) => { runListeners.push(cb); return () => {}; },[span_403](start_span)[span_403](end_span)
    listHistory: async () => ({ items: readCol('history') }),[span_404](start_span)[span_404](end_span)
    clearHistory: async () => { writeCol('history', []); historyListeners.forEach((fn) => fn({ items: [] })); return { ok: true }; },[span_405](start_span)[span_405](end_span)
    onHistoryUpdated: (cb) => { historyListeners.push(cb); return () => {}; },[span_406](start_span)[span_406](end_span)
    openirctc: async (opts) => window.ocean.startRun(opts || {}),[span_407](start_span)[span_407](end_span)
    focusirctc: async () => ({ ok: true }),[span_408](start_span)[span_408](end_span)
    closeirctc: async () => ({ ok: true }),[span_409](start_span)[span_409](end_span)
    getirctcStatus: async () => ({ open: false, url: '', runs: [] }),[span_410](start_span)[span_410](end_span)
    onirctcStatus: () => () => {},[span_411](start_span)[span_411](end_span)
    openTrainSearch: async () => ({ ok: false, error: 'Use Form directly on Android' }),[span_412](start_span)[span_412](end_span)
    checkSensorTokens: async () => ({ httpOk: false, ok: false, count: 0 }),[span_413](start_span)[span_413](end_span)
    clearSensorTokens: async () => ({ ok: false }),[span_414](start_span)[span_414](end_span)
    onTrainSelected: () => () => {},[span_415](start_span)[span_415](end_span)
    onNewBookDraft: () => () => {},[span_416](start_span)[span_416](end_span)
  };
})();
