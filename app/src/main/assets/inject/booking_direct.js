class pdftoolDirectBookingJS {
  constructor(TOK, onLog) {
    this.TOK = TOK || {};
    this.BASE = 'https://www.pdftool.co.in';
    this.port = 'JS-Direct';
    this.onLog = typeof onLog === 'function' ? onLog : null;
    this.lastClientTxnId = null;
    this._callSeq = 0;
  }

  log(msg) {
    const line = String(msg);
    console.log(`[${this.port}] [pdftool-Direct] ${line}`);
    if (this.onLog) this.onLog(line);
  }

  genClientTxnId(len = 8) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += chars[bytes[i] % chars.length];
    }
    return out;
  }

  makeHeaders(referer, csrf) {
    const tokenCsrf = csrf || this.TOK.csrf || '';
    return {
      accept: 'application/json, text/plain, */*',
      'accept-language': navigator.language || 'en-US,en;q=0.9',
      'content-type': 'application/json; charset=UTF-8',
      'content-language': 'en',
      authorization: `Bearer ${this.TOK.access_token || ''}`,
      bmiyek: this.TOK.refresh_token || '',
      greq: this.TOK.greq || '',
      bmirak: 'webbm',
      origin: 'https://www.pdftool.co.in',
      referer: referer || 'https://www.pdftool.co.in/nget/train-search',
      'user-agent': navigator.userAgent,
      ...(tokenCsrf ? { 'spa-csrf-token': String(tokenCsrf) } : {}),
    };
  }

  async request(path, { method = 'GET', body = null, referer = null } = {}) {
    const url = path.startsWith('http') ? path : `${this.BASE}${path}`;
    const headers = this.makeHeaders(referer, this.TOK.csrf);
    this._callSeq += 1;

    const resp = await fetch(url, {
      method,
      headers,
      body: body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      credentials: 'include',
    });

    const newCsrf =
      resp.headers.get('csrf-token') ||
      resp.headers.get('spa-csrf-token') ||
      '';
    if (newCsrf) this.TOK.csrf = newCsrf;

    const text = await resp.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (_) {}

    return {
      status: resp.status,
      data,
      text,
      csrf: newCsrf || this.TOK.csrf,
    };
  }

  async requestWithRetry(path, opts = {}, { maxRetries = 20, delayMs = 400, statusLabel = null } = {}) {
    let res = null;
    if (statusLabel) this.log(statusLabel);
    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      res = await this.request(path, opts);
      if (res.status === 200) return res;
      if (statusLabel) this.log(`${statusLabel} (${attempt})`);
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
    return res;
  }

  mapPassenger(p, index) {
    return {
      passengerName: String(p.name || '').trim().slice(0, 16),
      passengerAge: Number(p.age || 0),
      passengerGender: String(p.gender || '').toUpperCase() === 'F' ? 'F' : 'M',
      passengerBerthChoice: p.berth || '',
      passengerFoodChoice: p.food || null,
      passengerFoodChoiceBackUp: 'D',
      passengerBedrollChoice: null,
      passengerNationality: 'IN',
      passengerSerialNumber: index + 1,
      childBerthFlag: Boolean(p.childBerth),
      passengerCardType: 'NULL_IDCARD',
      passengerIcardFlag: false,
      passengerCardNumber: null,
    };
  }

  async ensureFreshTokens() {
    this.log('Refreshing session (validateUser)...');
    const res = await this.request('/eticketing/protected/mapps1/validateUser?source=3', {
      method: 'GET',
      referer: 'https://www.pdftool.co.in/nget/train-search',
    });
    this.log('Session check status: ' + res.status);
    return this.TOK;
  }

  async fetchTrainList(details) {
    this.log('Direct: altAvlEnq...');
    const body = {
      concessionBooking: false,
      srcStn: details.from,
      destStn: details.to,
      jrnyClass: details.cls,
      jrnyDate: details.date,
      quotaCode: details.quota,
      ticketType: 'E',
      currentBooking: 'false',
      flexiFlag: false,
      ftBooking: false,
      handicapFlag: false,
      loyaltyRedemptionBooking: false,
    };
    const res = await this.requestWithRetry(
      '/eticketing/protected/mapps1/altAvlEnq/TC',
      { method: 'POST', body, referer: 'https://www.pdftool.co.in/nget/train-search' },
      { maxRetries: 20, delayMs: 400, statusLabel: 'Checking train list' }
    );
    if (!res || res.status >= 400) throw new Error('Train list failed');
    this.log('altAvlEnq OK');
    return res;
  }

  async fetchAvailabilityFare(details) {
    const path = `/eticketing/protected/mapps1/avlFarenquiry/${details.trainNo}/${details.date}/${details.from}/${details.to}/${details.cls}/${details.quota}/N`;
    const body = {
      paymentFlag: 'N',
      concessionBooking: false,
      ftBooking: false,
      loyaltyRedemptionBooking: false,
      ticketType: 'E',
      classCode: details.cls,
      fromStnCode: details.from,
      toStnCode: details.to,
      quotaCode: details.quota,
      trainNumber: String(details.trainNo),
      journeyDate: details.date,
      isLogedinReq: true,
      moreThanOneDay: true,
    };
    const res = await this.requestWithRetry(
      path,
      { method: 'POST', body, referer: 'https://www.pdftool.co.in/nget/booking/train-list' },
      { maxRetries: 40, delayMs: 350, statusLabel: 'Checking availability' }
    );
    if (!res || res.status >= 400) throw new Error('Availability check failed');
    this.log('avlFarenquiry OK');
    return res;
  }

  async fetchBoardingEnq(details) {
    const body = {
      alternateAvlInputDTO: [
        {
          trainNo: String(details.trainNo),
          destStn: details.to,
          srcStn: details.from,
          jrnyDate: details.date,
          quotaCode: details.quota,
          jrnyClass: details.cls,
        },
      ],
      concessionPassengers: false,
      destStn: details.to,
      jrnyClass: details.cls,
      jrnyDate: details.date,
      quotaCode: details.quota,
      srcStn: details.from,
      trainNo: String(details.trainNo),
      reservationMode: 'WS_TA_B2C',
    };
    const res = await this.requestWithRetry(
      '/eticketing/protected/mapps1/boardingStationEnq',
      { method: 'POST', body, referer: 'https://www.pdftool.co.in/nget/booking/train-list' },
      { maxRetries: 40, delayMs: 350, statusLabel: 'Checking boarding' }
    );
    if (!res || res.status >= 400) throw new Error('Boarding enquiry failed');
    this.log('boardingStationEnq OK');
    return res;
  }

  async allLapAvlFareEnq(details) {
    const wsUser = this.TOK.wsUserLogin || details.wsUser;
    if (!wsUser) throw new Error('wsUserLogin missing');

    const cid = this.genClientTxnId(8);
    this.lastClientTxnId = cid;
    this.TOK.lastClientTxnId = cid;
    this.TOK.wsUserLogin = wsUser;

    const passengers =
      Array.isArray(details.passengers) && details.passengers.length
        ? details.passengers.slice(0, 6)
        : [details.passenger];

    const lap = {
      trainNo: String(details.trainNo),
      journeyDate: details.date,
      fromStation: details.from,
      toStation: details.to,
      journeyClass: details.cls,
      quota: details.quota,
      coachId: null,
      reservationChoice: 4,
      ignoreChoiceIfWl: false,
      travelInsuranceOpted: 'true',
      warrentType: 0,
      coachPreferred: false,
      autoUpgradation: false,
      bookOnlyIfCnf: details.bookOnlyIfCnf !== false,
      addMealInput: null,
      concessionBooking: false,
      passengerList: passengers.map((p, i) => this.mapPassenger(p, i)),
      ssQuotaSplitCoach: 'Y',
    };

    const payload = {
      clusterFlag: 'N',
      onwardFlag: 'N',
      cod: 'false',
      reservationMode: 'WS_TA_B2C',
      autoUpgradationSelected: true,
      gnToCkOpted: false,
      paymentType: String(details.paymentType || 2),
      twoPhaseAuthRequired: false,
      captureAddress: 0,
      wsUserLogin: wsUser,
      moreThanOneDay: false,
      clientTransactionId: cid,
      boardingStation: details.boarding,
      reservationUptoStation: details.to,
      mobileNumber: details.mobile,
      ticketType: 'E',
      captcha: '',
      bookOnlyIfCnf: details.bookOnlyIfCnf !== false,
      lapAvlRequestDTO: [lap],
    };

    const res = await this.requestWithRetry(
      '/eticketing/protected/mapps1/allLapAvlFareEnq/Y',
      { method: 'POST', body: payload, referer: 'https://www.pdftool.co.in/nget/booking/psgninput' },
      { maxRetries: 40, delayMs: 500, statusLabel: 'Passenger Submit' }
    );
    if (!res || res.status >= 400) throw new Error('allLapAvlFareEnq failed');
    this.log('allLapAvlFareEnq OK');
    return { ...res, usedClientTxnId: cid };
  }

  async addonServices({ captcha, clientTxnId, paymentType }) {
    const body = {
      captchaAns: captcha || null,
      captchaType: 'BOOKINGWS',
      clientTxnId,
      paymentType: paymentType || 2,
      addonLapServices: [{ travelInsuranceOpted: true }],
    };
    return this.requestWithRetry(
      '/eticketing/protected/mapps1/addonServices',
      { method: 'POST', body, referer: 'https://www.pdftool.co.in/nget/booking/reviewBooking' },
      { maxRetries: 30, delayMs: 400, statusLabel: 'Addon services' }
    );
  }

  async bookingInitPayment({ clientTxnId, amount, bankId = '116', txnType = 1, paramList = [] }) {
    this.log('Direct: bookingInitPayment...');
    const body = {
      bankId: String(bankId),
      transationId: 0,
      txnType: Number(txnType) || 1,
      txnStatus: 1,
      amount: String(amount),
      paramList: Array.isArray(paramList) ? paramList : [],
    };
    const path = `/eticketing/protected/mapps1/bookingInitPayment/${clientTxnId}?insurenceApplicable=`;
    const res = await this.requestWithRetry(
      path,
      { method: 'POST', body, referer: 'https://www.pdftool.co.in/nget/payment/bkgPaymentOptions' },
      { maxRetries: 30, delayMs: 800, statusLabel: 'Init payment' }
    );
    if (!res || res.status !== 200) throw new Error('bookingInitPayment failed');
    this.log('bookingInitPayment OK');
    return res;
  }
}
