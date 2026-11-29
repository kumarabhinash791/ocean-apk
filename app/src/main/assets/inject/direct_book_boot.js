(function () {
  if (window.__OCEAN_DIRECT_BOOT__) return;
  try {
    Object.defineProperty(window, '__OCEAN_DIRECT_BOOT__', {
      value: true,
      writable: false,
      configurable: true,
      enumerable: false,
    });
  } catch (_) {
    window.__OCEAN_DIRECT_BOOT__ = true;
  }

  function log(msg) {
    const line = String(msg);
    console.log('[OCEAN Direct]', line);
    try {
      if (typeof window.__oceanPushPanelStatus === 'function') {
        window.__oceanPushPanelStatus(line);
        return;
      }
      const rt = window.__ocRt && window.__ocRt.runtime;
      if (rt && typeof rt.sendMessage === 'function') {
        rt.sendMessage(
          {
            id: 'pdftool',
            msg: { type: 'panel_status', data: { text: line } },
            sender: 'content_script',
          },
          () => {}
        );
      }
    } catch (_) {}
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function countdownPassengerSubmit(waitMs) {
    const endAt = Date.now() + waitMs;
    let lastShown = -1;
    while (true) {
      const left = Math.max(0, endAt - Date.now());
      if (left !== lastShown) {
        const ms = String(left).padStart(5, '0');
        log('Passenger Submit in ' + ms + 'ms');
        lastShown = left;
      }
      if (left <= 0) break;
      await sleep(1);
    }
  }

  function stationCode(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    let m = s.match(/\s*[-–—]\s*([A-Z0-9]{2,5})\s*$/i);
    if (m) return m[1].toUpperCase();
    m = s.match(/\(([A-Z0-9]{2,5})\)\s*$/i);
    if (m) return m[1].toUpperCase();
    m = s.match(/^([A-Z0-9]{2,5})\s*[-–—]\s+/i);
    if (m) return m[1].toUpperCase();
    if (/^[A-Z0-9]{2,5}$/i.test(s)) return s.toUpperCase();
    return s;
  }

  function trainNo(v) {
    const s = String(v || '').trim();
    const m = s.match(/(\d{5})/);
    return m ? m[1] : s.replace(/\D/g, '').slice(0, 5);
  }

  function dateCompact(v) {
    const s = String(v || '').trim();
    if (/^\d{8}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.replace(/-/g, '');
    return s.replace(/\D/g, '').slice(0, 8);
  }

  function readStorage() {
    try {
      const d = Object.getOwnPropertyDescriptor(window, '__OCEAN_STORAGE__');
      if (d && d.value) return d.value;
    } catch (_) {}
    return window.__OCEAN_STORAGE__ || {};
  }

  function readTokens() {
    try {
      return JSON.parse(localStorage.getItem('ir:tokens') || '{}');
    } catch (_) {
      return {};
    }
  }

  function hasAuthTokens() {
    const t = readTokens();
    return Boolean(t && t.access_token);
  }

  function loginGateOk() {
    try {
      if (window.__OCEAN_LOGIN_OK__) return true;
    } catch (_) {}
    return false;
  }

  function buildAllDetails(store) {
    const j = store.journey_details || {};
    const op = store.other_preferences || {};
    const cred = store.pdftool_credentials || {};
    const passengers = Array.isArray(store.passenger_details) ? store.passenger_details : [];
    const list = passengers
      .filter((p) => p && p.name && p.age && p.gender)
      .map((p) => ({
        name: String(p.name).trim(),
        age: Number(p.age),
        gender: String(p.gender).trim().toUpperCase(),
        berth: p.berth || '',
        food: p.food || '',
      }));
    if (!list.length) throw new Error('Kam se kam 1 passenger chahiye');

    const from = stationCode(j.from);
    const to = stationCode(j.destination || j.to);
    const boarding = j.boarding ? stationCode(j.boarding) : from;
    const tn = trainNo(j['train-no'] || j.trainNo);
    const cls = String(j.class || '').trim().toUpperCase();
    const quota = String(j.quota || 'GN').trim().toUpperCase();
    const date = dateCompact(j.date);
    const mobile = String(op.mobileNumber || '').trim();
    const wsUser = String(cred.user_name || '').trim();

    if (!from || !to) throw new Error('From / To missing');
    if (!tn) throw new Error('Train number missing');
    if (!cls || cls === 'ALL') throw new Error('Class select karo');
    if (!date || date.length !== 8) throw new Error('Journey date missing');
    if (!wsUser) throw new Error('pdftool username missing');
    if (!mobile) throw new Error('Mobile number missing');

    const fl = store.fare_limit || {};
    const fareLimit =
      fl.enableFareLimit === true || fl.enableFareLimit === 'true'
        ? String(fl.maxFareAmount || '').trim()
        : '';

    const travel = store.travel_preferences || {};
    const bookOnlyIfCnf = travel.bookOnlyIfCnf !== false;
    const payMethod = String(op.paymentmethod || op.paymentMethod || '').trim();
    const payKey = payMethod.toUpperCase();
    const isEwallet = payKey.includes('IRCWA') || payKey.includes('EWALLET');

    return {
      from,
      to,
      trainNo: tn,
      date,
      cls,
      quota,
      boarding,
      paymentType: isEwallet ? 3 : 2,
      fare_limit: fareLimit,
      bookOnlyIfCnf,
      passenger: list[0],
      passengers: list,
      wsUser,
      mobile,
      paymentmethod: payMethod,
      vpa: String(store.vpa || op.vpa || '').trim(),
    };
  }

  function resolveDirectQrPayment(method) {
    const key = String(method || '').toUpperCase();
    if (key.includes('IRCWA') || key.includes('EWALLET')) {
      return { bankId: '1000', mode: 'ewallet', label: 'pdftool eWallet', txnType: 7, paramList: [{ key: 'TXN_PASSWORD', value: '' }] };
    }
    if (key.includes('RAZORPAY')) {
      return { bankId: '105', mode: 'razorpay', label: 'Razorpay UPI', txnType: 1, paramList: [] };
    }
    if (key.includes('PAYTM')) {
      return { bankId: '117', mode: 'paytm', label: 'Paytm QR', txnType: 1, paramList: [] };
    }
    if (key.includes('IRCUPIQR')) {
      return { bankId: '113', mode: 'ipay', label: 'iPay QR', txnType: 1, paramList: [] };
    }
    return { bankId: '116', mode: 'phonepe', label: 'PhonePe QR', txnType: 1, paramList: [] };
  }

  let running = false;
  let pipelineDone = false;

  async function runDirectAfterLogin() {
    if (running || pipelineDone) return;
    if (!loginGateOk() || !hasAuthTokens()) return;
    running = true;
    try {
      const TOK = readTokens();
      const store = readStorage();
      const allDetails = buildAllDetails(store);
      const api = new pdftoolDirectBookingJS(TOK, log);

      await api.ensureFreshTokens();
      await api.fetchTrainList(allDetails);
      await api.fetchAvailabilityFare(allDetails);
      const inj3 = await api.fetchBoardingEnq(allDetails);

      const waitTimeStr = ((inj3 && inj3.data && inj3.data.minPsgnInputTime) || '35000').split('#')[0];
      let waitMs = parseInt(waitTimeStr, 10);
      if (isNaN(waitMs) || waitMs <= 0) waitMs = 35000;
      await countdownPassengerSubmit(waitMs);

      const inj6 = await api.allLapAvlFareEnq(allDetails);
      const clientTxnId = inj6 && inj6.usedClientTxnId;
      const responseData = inj6 && inj6.data;
      if (!clientTxnId || !responseData) throw new Error('allLap failed');

      const payGate = resolveDirectQrPayment(allDetails.paymentmethod);
      const injPayment = await api.bookingInitPayment({
        clientTxnId,
        amount: String(responseData.totalCollectibleAmount || 0),
        bankId: payGate.bankId,
        txnType: payGate.txnType,
        paramList: payGate.paramList,
      });
      if (!injPayment || injPayment.status !== 200) throw new Error('Payment init failed');

      if (payGate.mode === 'ewallet') {
        const ew = new EwalletDirectHandlerJS(allDetails.wsUser, clientTxnId, api.TOK, log, {
          initData: injPayment.data || {},
          csrf: api.TOK.csrf || '',
          waitMs: 11000,
        });
        await ew.start_process();
      } else if (typeof window.__oceanNativeDirectBook === 'function') {
        await window.__oceanNativeDirectBook({
          mode: payGate.mode,
          tokens: api.TOK,
          wsUser: allDetails.wsUser,
          clientTxnId,
          vpa: allDetails.vpa || '',
          details: {
            wsUser: allDetails.wsUser,
            paymentmethod: allDetails.paymentmethod,
            vpa: allDetails.vpa || '',
          },
        });
      }
    } catch (e) {
      log('Direct Book Error: ' + (e && e.message ? e.message : String(e)));
    } finally {
      running = false;
      pipelineDone = true;
    }
  }

  function debouncedDirectStart() {
    clearTimeout(window.__OCEAN_DIRECT_START_T);
    window.__OCEAN_DIRECT_START_T = setTimeout(() => {
      if (!running && !pipelineDone && loginGateOk() && hasAuthTokens()) {
        runDirectAfterLogin();
      }
    }, 400);
  }

  window.__oceanTryStartDirect = debouncedDirectStart;
  window.__oceanStartDirectBook = runDirectAfterLogin;

  setInterval(() => {
    if (!window.__OCEAN_DIRECT_BOOK__ || running || pipelineDone) return;
    if (loginGateOk() && hasAuthTokens()) debouncedDirectStart();
  }, 500);
})();
