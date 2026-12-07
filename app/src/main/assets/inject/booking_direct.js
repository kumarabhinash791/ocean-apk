if (typeof window.irctcDirectBookingJS === 'undefined') {
  class irctcDirectBookingJS {
    constructor(TOK, onLog) {
      this.TOK = TOK || {};
      this.BASE = 'https://www.irctc.co.in';
      this.port = 'JS-Direct';
      this.onLog = typeof onLog === 'function' ? onLog : null;
      this.lastClientTxnId = null;
    }

    log(msg) {
      const line = String(msg);
      console.log(`[${this.port}] [irctc-Direct] ${line}`);
      if (this.onLog) this.onLog(line);
    }

    syncFreshTokens() {
      try {
        const prevCsrf = this.TOK && this.TOK.csrf ? String(this.TOK.csrf) : '';
        if (
          typeof window !== 'undefined' &&
          window.irctcNetwork &&
          typeof window.irctcNetwork.getFreshTokens === 'function'
        ) {
          const fresh = window.irctcNetwork.getFreshTokens();
          if (fresh && typeof fresh === 'object') {
            if (fresh.access_token) this.TOK.access_token = fresh.access_token;
            if (fresh.refresh_token) this.TOK.refresh_token = fresh.refresh_token;
            if (fresh.csrf) this.TOK.csrf = fresh.csrf;
            if (fresh.greq) this.TOK.greq = fresh.greq;
            if (fresh.bmiyek) this.TOK.bmiyek = fresh.bmiyek;
          }
        } else if (typeof localStorage !== 'undefined') {
          const raw =
            localStorage.getItem('ir:tokens') || sessionStorage.getItem('ir:tokens') || '';
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              if (parsed.access_token) this.TOK.access_token = parsed.access_token;
              if (parsed.refresh_token) this.TOK.refresh_token = parsed.refresh_token;
              if (!this.TOK.csrf && parsed.csrf) this.TOK.csrf = parsed.csrf;
              if (parsed.greq) this.TOK.greq = parsed.greq;
              if (parsed.bmiyek) this.TOK.bmiyek = parsed.bmiyek;
            }
          }
        }
        if (!this.TOK.csrf && prevCsrf) {
          this.TOK.csrf = prevCsrf;
        }
      } catch (_) {}
      return this.TOK;
    }

    seatsFromAvailStatus(statusStr) {
      const raw = String(statusStr || '').trim();
      const m = raw.match(/AVAILABLE[-\s]*(\d+)/i);
      if (!m) return 0;
      const n = parseInt(m[1], 10);
      return Number.isFinite(n) ? n : 0;
    }

    parseAvailKind(statusStr) {
      const raw = String(statusStr || '').trim();
      const s = raw.toUpperCase().replace(/\s+/g, ' ');
      if (!s) return { kind: 'unknown', raw };
      if (s.includes('#')) return { kind: 'closed', raw };
      if (/^AVAILABLE/i.test(s)) return { kind: 'available', raw };
      if (/\bRAC\b/.test(s)) return { kind: 'rac', raw };
      if (/\bWL\b/.test(s) || /WAITLIST/.test(s) || /GNWL|TQWL|PQWL|RLWL|CKWL/.test(s)) {
        return { kind: 'wl', raw };
      }
      if (/NOT AVAILABLE|REGRET|TRAIN DEPARTED|CANCELLED|NOT AVL/.test(s)) {
        return { kind: 'unavailable', raw };
      }
      return { kind: 'unknown', raw };
    }

    seatStopPanelStatus(statusStr, errorMessage) {
      const err = String(errorMessage || '').trim();
      if (err) {
        if (/no seats?\s*available/i.test(err)) return 'No seats available';
        if (/not available|not avl/i.test(err)) return 'NOT AVAILABLE';
        if (/regret/i.test(err)) return 'REGRET';
        if (/train departed/i.test(err)) return 'TRAIN DEPARTED';
        if (/cancelled/i.test(err)) return 'CANCELLED';
      }
      const st = String(statusStr || '').trim();
      if (!st) return null;
      const p = this.parseAvailKind(st);
      if (p.kind === 'closed') return 'Seat not open';
      if (p.kind === 'unavailable') {
        if (/REGRET/i.test(p.raw)) return 'REGRET';
        if (/TRAIN DEPARTED/i.test(p.raw)) return 'TRAIN DEPARTED';
        if (/CANCELLED/i.test(p.raw)) return 'CANCELLED';
        if (/NOT AVAILABLE|NOT AVL/i.test(p.raw)) return 'NOT AVAILABLE';
        return String(p.raw || 'NOT AVAILABLE').slice(0, 40);
      }
      return null;
    }

    checkProceedAfterAllLap(avlStatus, bookOnlyIfCnf = true) {
      const p = this.parseAvailKind(avlStatus);
      const cnfOnly = bookOnlyIfCnf !== false;
      if (p.kind === 'available') return { ok: true, panelStatus: null, kind: p.kind };
      if (p.kind === 'rac') {
        if (cnfOnly) {
          return {
            ok: false,
            kind: p.kind,
            panelStatus: 'RAC · No seat available',
            error: 'RAC · No seat available',
          };
        }
        return { ok: true, kind: p.kind, panelStatus: 'RAC · Proceeding booking', proceedAs: 'rac' };
      }
      if (p.kind === 'wl') {
        if (cnfOnly) {
          return {
            ok: false,
            kind: p.kind,
            panelStatus: 'WL · No seat available',
            error: 'WL · No seat available',
          };
        }
        return { ok: true, kind: p.kind, panelStatus: 'WL · Proceeding booking', proceedAs: 'wl' };
      }
      if (p.kind === 'closed') {
        return { ok: false, kind: p.kind, panelStatus: 'Seat not open', error: 'Seat not open' };
      }
      const msg = this.seatStopPanelStatus(avlStatus) || 'NOT AVAILABLE';
      return { ok: false, kind: 'unavailable', panelStatus: msg, error: msg };
    }

    pickCollectibleAmount(...candidates) {
      for (const v of candidates) {
        if (v == null || v === '') continue;
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) return n;
      }
      return 0;
    }

    pushPanelAvailFromStatus(statusStr, amount) {
      const p = this.parseAvailKind(statusStr);
      const a = Number(amount);
      let amtTxt = 0;
      if (Number.isFinite(a) && a > 0) {
        amtTxt = Number.isInteger(a) ? a : Math.round(a * 10) / 10;
      }
      let label = 'Available';
      let seats = 0;
      if (p.kind === 'available') {
        seats = this.seatsFromAvailStatus(statusStr);
      } else if (p.kind === 'rac') {
        label = 'RAC';
        const m = String(statusStr).match(/RAC\s*(\d+)/i);
        seats = m ? parseInt(m[1], 10) : 0;
      } else if (p.kind === 'wl') {
        label = 'WL';
        const m = String(statusStr).match(/(?:GNWL|TQWL|PQWL|RLWL|CKWL|WL)\s*(\d+)/i);
        seats = m ? parseInt(m[1], 10) : 0;
      }
      this.log(`${label}-${seats}|${amtTxt}`);
    }

    metricsFromAvlFareResponse(data) {
      const root = data || {};
      const day0 = root.avlDayList?.[0] || {};
      const seats = this.seatsFromAvailStatus(day0.availablityStatus);
      const amount = this.pickCollectibleAmount(
        root.totalCollectibleAmount,
        root.totalFare,
        root.totalFareAmount,
        day0.totalCollectibleAmount,
        day0.totalFare,
        day0.fare
      );
      return { seats, amount };
    }

    metricsFromLapResponse(data) {
      const root = data || {};
      const dto0 = root.avlFareResponseDTO?.[0] || {};
      const day0 = dto0.avlDayList?.[0] || {};
      const seats = this.seatsFromAvailStatus(
        day0.availablityStatus || dto0.availabilityStatus || root.availabilityStatus
      );
      const amount = this.pickCollectibleAmount(
        root.totalCollectibleAmount,
        dto0.totalCollectibleAmount,
        dto0.totalFare,
        dto0.totalCollectibleAmt,
        day0.totalCollectibleAmount,
        day0.totalFare,
        day0.fare
      );
      return { seats, amount };
    }

    refererPathForUrl(url) {
      const u = String(url || '');
      if (/validateUser/i.test(u) || /altAvlEnq/i.test(u)) return '/nget/train-search';
      if (/avlFarenquiry/i.test(u) || /boardingStationEnq/i.test(u)) return '/nget/booking/train-list';
      if (/allLapAvlFareEnq/i.test(u)) return '/nget/booking/psgninput';
      if (/addonServices/i.test(u)) return '/nget/booking/reviewBooking';
      if (/bookingInitPayment/i.test(u)) return '/nget/payment/bkgPaymentOptions';
      return '/nget/train-search';
    }

    makeHeaders(referer, csrf, url = '') {
      this.syncFreshTokens();
      const tokenCsrf = this.TOK.csrf || csrf || '';
      const resolvedReferer =
        referer || `${this.BASE}${this.refererPathForUrl(url)}`;
      const headers = {
        accept: 'application/json, text/plain, */*',
        'accept-language': 'en-US,en;q=0.9',
        'content-type': 'application/json; charset=UTF-8',
        'content-language': 'en',
        bmirak: 'webbm',
        origin: this.BASE,
        referer: resolvedReferer,
      };
      if (this.TOK.access_token) {
        headers.authorization = `Bearer ${this.TOK.access_token}`;
      }
      if (this.TOK.bmiyek) {
        headers.bmiyek = this.TOK.bmiyek;
      } else if (this.TOK.refresh_token) {
        headers.bmiyek = this.TOK.refresh_token;
      }
      if (this.TOK.greq) {
        headers.greq = this.TOK.greq;
      }
      if (tokenCsrf) {
        headers['spa-csrf-token'] = String(tokenCsrf);
      }
      return headers;
    }

    isClientIpBlock(status, text) {
      if (Number(status) !== 510) return false;
      const body = String(text || '');
      return /Unable to Process Request/i.test(body) || /Client IP\s*:/i.test(body);
    }

    isAkamaiBlock(status, text) {
      if (this.isClientIpBlock(status, text)) return false;
      const body = String(text || '');
      const low = body.toLowerCase();
      return (
        status === 510 ||
        status === 503 ||
        status === 403 ||
        body.includes('Akamai HTML Blocked') ||
        body.includes('We are experiencing High Load - Please retry') ||
        body.includes('An error occurred while processing your request') ||
        low.includes('high load') ||
        low.includes('please retry') ||
        low.includes('too many requests') ||
        (low.includes('<html') &&
          (low.includes('reference #') || low.includes('access denied') || low.includes('blocked')))
      );
    }

    isInvalidAccessToken(status, data, text) {
      const body = String(text || '');
      const err = String(
        (data && (data.error || data.error_description || data.errorMessage || data.message)) || ''
      );
      const blob = `${err}\n${body}`.toLowerCase();
      const hit =
        blob.includes('invalid_token') ||
        blob.includes('invalid access token') ||
        (Number(status) === 401 && blob.includes('access token'));
      if (!hit) return null;
      const desc = String(
        (data && (data.error_description || data.errorMessage || data.error)) ||
          'Invalid access token'
      ).trim();
      return desc.length > 120 ? `${desc.slice(0, 117)}…` : desc || 'Invalid access token';
    }

    stopOnInvalidToken(res) {
      const msg = this.isInvalidAccessToken(res?.status, res?.data, res?.text);
      if (!msg) return false;
      const statusText = `TOKEN EXPIRED · ${msg}`;
      this.log(statusText);
      const err = new Error(statusText);
      err.code = 'INVALID_TOKEN';
      err.panelStatus = statusText;
      err.fatal = true;
      throw err;
    }

    isAllLapIncomplete(res) {
      if (!res) return true;
      if (this.isInvalidAccessToken(res.status, res.data, res.text)) return false;
      if (this.isClientIpBlock(res.status, res.text)) return true;
      if (this.isAkamaiBlock(res.status, res.text)) return true;
      if (res.status === 200 && res.data && typeof res.data === 'object') {
        if (
          res.data.captchaDto?.captchaQuestion ||
          Array.isArray(res.data.bankDetailDTO) ||
          Array.isArray(res.data.avlFareResponseDTO) ||
          res.data.errorMessage
        ) {
          return false;
        }
      }
      const dto0 = res?.data?.avlFareResponseDTO?.[0];
      if (!dto0) return true;
      return false;
    }

    async requestAllLapWithPolicy(load) {
      const path = '/eticketing/protected/mapps1/allLapAvlFareEnq/Y';
      const opts = {
        method: 'POST',
        body: load,
        referer: 'https://www.irctc.co.in/nget/booking/psgninput',
      };
      const statusLabel = 'Passenger Submit';
      const maxHighLoad = 100;
      let clientIpFails = 0;
      let forbiddenFails = 0;
      let highLoadAttempt = 0;
      let res = null;

      this.syncFreshTokens();
      this.log(statusLabel);

      while (true) {
        res = await this.request(path, opts);
        this.stopOnInvalidToken(res);

        if (res.status === 403) {
          forbiddenFails += 1;
          const msg = `${statusLabel} (${forbiddenFails}/3) (403 Akamai)`;
          this.log(msg);
          if (forbiddenFails >= 3) {
            const err = new Error('403 Akamai block — stopped to prevent IP ban');
            err.panelStatus = '403 Blocked — Airplane mode ON/OFF karein';
            err.code = 'AKAMAI_403';
            throw err;
          }
          await new Promise((r) => setTimeout(r, 4000 + Math.floor(Math.random() * 2000)));
          continue;
        }

        if (this.isClientIpBlock(res.status, res.text)) {
          clientIpFails += 1;
          const panelMsg = `${statusLabel} (${clientIpFails}) (510/Client IP)`;
          this.log(panelMsg);
          if (clientIpFails >= 3) {
            const err = new Error(panelMsg);
            err.panelStatus = panelMsg;
            err.code = 'CLIENT_IP_510';
            throw err;
          }
          await new Promise((r) => setTimeout(r, 10000));
          continue;
        }

        const blocked = this.isAkamaiBlock(res.status, res.text);
        const incomplete = this.isAllLapIncomplete(res);
        const ok = res.status === 200 && !blocked && !incomplete;

        if (ok || res?.data?.captchaDto?.captchaQuestion) {
          return res;
        }

        highLoadAttempt += 1;
        const why = blocked ? ' (Akamai/high-load)' : ' (seat not open)';
        const retryMsg = `${statusLabel} (${highLoadAttempt})${why}`;
        this.log(retryMsg);
        if (highLoadAttempt >= maxHighLoad) {
          const snippet =
            res && res.text ? String(res.text).replace(/\s+/g, ' ').trim().slice(0, 140) : '';
          const reason =
            (res && res.data && (res.data.errorMessage || res.data.errorMsg)) ||
            (res && res.status && res.status !== 200
              ? `allLap HTTP ${res.status}${snippet ? ` · ${snippet}` : ''}`
              : `allLap high-load (${maxHighLoad} tries)`);
          const err = new Error(String(reason).trim());
          err.panelStatus = String(reason).trim();
          throw err;
        }
        const wait = Math.floor(Math.random() * (2500 - 1000 + 1)) + 1000;
        await new Promise((r) => setTimeout(r, wait));
      }
    }

    async request(path, { method = 'GET', body = null, referer = null } = {}) {
      const url = path.startsWith('http') ? path : `${this.BASE}${path}`;
      const headers = this.makeHeaders(referer, this.TOK.csrf, url);
      const payloadStr =
        body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body);
      const cookieStr = typeof document !== 'undefined' ? document.cookie || '' : '';

      try {
        const targetRefPath = this.refererPathForUrl(url);
        if (
          typeof history !== 'undefined' &&
          typeof location !== 'undefined' &&
          location.pathname !== targetRefPath
        ) {
          history.replaceState(history.state, '', targetRefPath);
        }
      } catch (_) {}

      if (
        typeof window !== 'undefined' &&
        window.irctcNetwork &&
        typeof window.irctcNetwork.sendViaBridge === 'function' &&
        window.OceanBridge &&
        typeof window.OceanBridge.sendBridgeRequest === 'function'
      ) {
        const bridgeRes = await window.irctcNetwork.sendViaBridge(url, {
          method,
          headers,
          payload: payloadStr,
          tokens: { ...this.TOK },
          cookie: cookieStr,
        });

        const text = String(
          bridgeRes && bridgeRes.body != null
            ? bridgeRes.body
            : bridgeRes && bridgeRes.error
              ? bridgeRes.error
              : ''
        );
        let data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch (_) {}

        return {
          status: Number(bridgeRes && bridgeRes.status ? bridgeRes.status : 0),
          data,
          text,
          csrf: this.TOK.csrf,
        };
      }

      const resp = await fetch(url, {
        method,
        headers,
        body: method === 'GET' || method === 'HEAD' || !payloadStr ? undefined : payloadStr,
        credentials: 'include',
      });
      const newCsrf =
        resp.headers.get('csrf-token') || resp.headers.get('spa-csrf-token') || '';
      if (newCsrf) {
        this.TOK.csrf = newCsrf;
        try {
          const cur = JSON.parse(localStorage.getItem('ir:tokens') || '{}');
          cur.csrf = newCsrf;
          localStorage.setItem('ir:tokens', JSON.stringify(cur));
        } catch (_) {}
      }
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

    async requestWithRetry(
      path,
      opts = {},
      {
        maxRetries = 100,
        delayMs = 300,
        longDelay = false,
        acceptStatus = null,
        extraRetry = null,
        statusLabel = null,
      } = {}
    ) {
      let res;
      let clientIpFails = 0;
      let forbiddenFails = 0;
      if (statusLabel) this.log(statusLabel);

      for (let i = 0; i < maxRetries; i++) {
        res = await this.request(path, opts);
        this.stopOnInvalidToken(res);

        if (res.status === 403) {
          forbiddenFails += 1;
          const msg = statusLabel
            ? `${statusLabel} (${forbiddenFails}/3) (403 Akamai)`
            : `403 Akamai (${forbiddenFails}/3)`;
          this.log(msg);
          if (forbiddenFails >= 3) {
            const err = new Error('403 Akamai block — stopped to prevent IP ban');
            err.panelStatus = '403 Blocked — Airplane mode ON/OFF karein';
            err.code = 'AKAMAI_403';
            throw err;
          }
          await new Promise((r) => setTimeout(r, 4000 + Math.floor(Math.random() * 2000)));
          continue;
        }

        const clientIp = this.isClientIpBlock(res.status, res.text);
        const blocked = this.isAkamaiBlock(res.status, res.text);
        const ok = res.status === 200 && !blocked && !clientIp;
        const accept = acceptStatus && acceptStatus(res);
        const needExtra = extraRetry && extraRetry(res);

        if ((ok && !needExtra) || accept) return res;

        if (clientIp) {
          clientIpFails += 1;
          const msg = statusLabel
            ? `${statusLabel} (${clientIpFails}) (510/Client IP)`
            : `Retry ${clientIpFails}/3 status=${res.status} (510/Client IP)`;
          this.log(msg);
          if (clientIpFails >= 3) {
            const err = new Error(msg);
            err.panelStatus = msg;
            err.code = 'CLIENT_IP_510';
            throw err;
          }
          await new Promise((r) => setTimeout(r, 10000));
          continue;
        }

        const why = blocked ? ' (Akamai/high-load)' : needExtra ? ' (seat not open)' : '';
        const attempt = i + 1;
        if (statusLabel) {
          this.log(`${statusLabel} (${attempt})${why}`);
        } else {
          this.log(`Retry ${attempt}/${maxRetries} status=${res.status}${why}`);
        }
        if (i < maxRetries - 1) {
          const wait = longDelay
            ? Math.floor(Math.random() * (3000 - 1000 + 1)) + 1000
            : delayMs;
          await new Promise((r) => setTimeout(r, wait));
        }
      }
      return res;
    }

    genClientTxnId(len = 8) {
      const c = 'abcdefghijklmnopqrstuvwxyz0123456789';
      const b = new Uint8Array(len);
      crypto.getRandomValues(b);
      let s = '';
      for (let i = 0; i < len; i++) s += c[b[i] % c.length];
      return s;
    }

    mapPassenger(p, index, foodOpted = true) {
      const hasFood = foodOpted !== false;
      return {
        passengerName: String(p.name || '').trim().slice(0, 16),
        passengerAge: Number(p.age || 0),
        passengerGender: String(p.gender || '').toUpperCase() === 'F' ? 'F' : 'M',
        passengerBerthChoice: p.berth || '',
        passengerFoodChoice: hasFood ? p.food || null : null,
        passengerFoodChoiceBackUp: hasFood ? 'D' : null,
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
      this.syncFreshTokens();
      this.log('Refreshing session (validateUser)...');
      const path = '/eticketing/protected/mapps1/validateUser?source=3';
      const referer = 'https://www.irctc.co.in/nget/train-search';

      let r = await this.request(path, { method: 'GET', referer });
      this.stopOnInvalidToken(r);
      if (r.status === 401) {
        r = await this.request(path, { method: 'GET', referer });
        this.stopOnInvalidToken(r);
        if (r.status === 200 && r.csrf) {
          await this.request(path, { method: 'GET', referer });
        }
      }
      if (!this.TOK.csrf) {
        const err = new Error('Token refresh failed (no CSRF). Re-login.');
        err.panelStatus = 'Token refresh failed (no CSRF)';
        throw err;
      }
      this.log('Session OK');
      return this.TOK;
    }

    async fetchTrainList(details) {
      this.log('Checking train list');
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
        { method: 'POST', body, referer: 'https://www.irctc.co.in/nget/train-search' },
        { maxRetries: 20, delayMs: 400 }
      );
      if (res.status >= 400) {
        const reason = res?.data?.errorMessage || `Train list HTTP ${res.status}`;
        const err = new Error(reason);
        err.panelStatus = reason;
        throw err;
      }
      this.log('altAvlEnq OK');
      return res;
    }

    async fetchAvailabilityFare(details) {
      const q = String(details.quota || '').toUpperCase().trim();
      const c = String(details.cls || '').toUpperCase().trim();
      let targetH = 0;
      if (q === 'GN') targetH = 7;
      else if (q === 'TQ' || q === 'PT') {
        targetH = ['1A', '2A', '3A', '3E', 'CC', 'EC'].includes(c) ? 9 : 10;
      }

      if (targetH > 0) {
        const target = new Date();
        target.setHours(targetH, 59, 59, 0);
        while (true) {
          const left = target.getTime() - Date.now();
          if (left <= 0) break;
          this.log(`Waiting for ${q} booking... ${Math.ceil(left / 1000)}s`);
          await new Promise((r) => setTimeout(r, 1000));
        }
      }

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
        { method: 'POST', body, referer: 'https://www.irctc.co.in/nget/booking/train-list' },
        {
          maxRetries: 100,
          delayMs: 300,
          statusLabel: 'Checking availability',
          extraRetry: (o) =>
            String(o?.data?.avlDayList?.[0]?.availablityStatus || '').includes('#'),
        }
      );
      if (res.status >= 400) {
        const reason = res?.data?.errorMessage || `Availability HTTP ${res.status}`;
        const err = new Error(reason);
        err.panelStatus = reason;
        throw err;
      }
      const avlSt = res?.data?.avlDayList?.[0]?.availablityStatus || '';
      const avlStop = this.checkProceedAfterAllLap(avlSt, details.bookOnlyIfCnf !== false);
      if (!avlStop.ok) {
        const msg = avlStop.panelStatus || 'NOT AVAILABLE';
        const err = new Error(msg);
        err.code = 'NO_SEAT';
        err.panelStatus = msg;
        throw err;
      }
      const avlMetrics = this.metricsFromAvlFareResponse(res.data);
      this.pushPanelAvailFromStatus(avlSt, avlMetrics.amount);
      this.log('avlFarenquiry OK');
      return res;
    }

    async fetchBoardingEnq(details) {
      const autoUpg = Boolean(details.autoUpgradation);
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
        autoUpgradationSelected: autoUpg,
        captureAddress: 0,
        clusterFlag: 'N',
        cod: 'false',
        gnToCkOpted: false,
        journalistBooking: false,
        onwardFlag: 'N',
        passBooking: false,
        paymentType: 1,
        reservationMode: 'WS_TA_B2C',
        twoPhaseAuthRequired: false,
      };
      const res = await this.requestWithRetry(
        '/eticketing/protected/mapps1/boardingStationEnq',
        { method: 'POST', body, referer: 'https://www.irctc.co.in/nget/booking/train-list' },
        { maxRetries: 100, delayMs: 300, statusLabel: 'Checking boarding' }
      );
      if (res.status >= 400) {
        const reason = res?.data?.errorMessage || `Boarding HTTP ${res.status}`;
        const err = new Error(reason);
        err.panelStatus = reason;
        throw err;
      }
      this.log('boardingStationEnq OK');
      return res;
    }

    async allLapAvlFareEnq(details) {
      this.syncFreshTokens();
      const wsUser = this.TOK.wsUserLogin || details.wsUser;
      if (!wsUser) {
        const err = new Error('wsUserLogin missing');
        err.panelStatus = 'wsUserLogin missing';
        throw err;
      }

      const cid = this.genClientTxnId(8);
      this.lastClientTxnId = cid;
      this.TOK.lastClientTxnId = cid;
      this.TOK.wsUserLogin = wsUser;

      const passengers =
        Array.isArray(details.passengers) && details.passengers.length
          ? details.passengers.slice(0, 6)
          : [details.passenger];
      const cnfOnly = details.bookOnlyIfCnf !== false;
      const autoUpg = Boolean(details.autoUpgradation);
      const insOpted =
        details.travelInsurance !== undefined ? Boolean(details.travelInsurance) : true;
      const foodOpted =
        details.foodOpted !== undefined ? Boolean(details.foodOpted) : true;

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
        travelInsuranceOpted: insOpted ? 'true' : 'false',
        warrentType: 0,
        coachPreferred: false,
        autoUpgradation: autoUpg,
        bookOnlyIfCnf: cnfOnly,
        addMealInput: null,
        concessionBooking: false,
        passengerList: passengers.map((p, i) => this.mapPassenger(p, i, foodOpted)),
        ssQuotaSplitCoach: 'Y',
      };

      const payload = {
        clusterFlag: 'N',
        onwardFlag: 'N',
        cod: 'false',
        reservationMode: 'WS_TA_B2C',
        autoUpgradationSelected: autoUpg,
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
        bookOnlyIfCnf: cnfOnly,
        lapAvlRequestDTO: [lap],
        gstDetails: { gstIn: '', error: null },
        tktAddress: null,
      };

      const res = await this.requestAllLapWithPolicy(payload);

      if (
        this.isAllLapIncomplete(res) &&
        !(res && res.data && res.data.captchaDto && res.data.captchaDto.captchaQuestion)
      ) {
        const snippet =
          res && res.text ? String(res.text).replace(/\s+/g, ' ').trim().slice(0, 140) : '';
        const reason =
          (res && res.data && (res.data.errorMessage || res.data.errorMsg)) ||
          (res && res.status && res.status !== 200
            ? `allLap HTTP ${res.status}${snippet ? ` · ${snippet}` : ''}`
            : 'allLap high-load / incomplete');
        const err = new Error(String(reason).trim());
        err.panelStatus = String(reason).trim();
        throw err;
      }

      const cap = res?.data?.captchaDto?.captchaQuestion;
      const dto0 = res?.data?.avlFareResponseDTO?.[0];
      const avlStatus =
        (dto0 && dto0.avlDayList && dto0.avlDayList[0] && dto0.avlDayList[0].availablityStatus) ||
        '';
      const hasBanks = Array.isArray(res?.data?.bankDetailDTO) && res.data.bankDetailDTO.length > 0;
      const captchaRequired = Boolean(cap);
      const proceed = this.checkProceedAfterAllLap(avlStatus, cnfOnly);
      const noCaptchaPath = !captchaRequired && hasBanks && proceed.ok;

      this.log(`allLap done | avl=${avlStatus} | captcha=${captchaRequired ? 'yes' : 'no'}`);
      const lapMetrics = this.metricsFromLapResponse(res.data);
      if (proceed.ok && (lapMetrics.amount > 0 || avlStatus)) {
        this.pushPanelAvailFromStatus(avlStatus, lapMetrics.amount);
      }
      if (!proceed.ok) {
        const msg = proceed.panelStatus || 'NOT AVAILABLE';
        const err = new Error(msg);
        err.code = 'NO_SEAT';
        err.panelStatus = msg;
        throw err;
      }

      return {
        ...res,
        usedClientTxnId: cid,
        captchaBase64: cap,
        captchaRequired,
        noCaptchaPath,
        availabilityStatus: avlStatus,
        proceedCheck: proceed,
        bookOnlyIfCnf: cnfOnly,
      };
    }

    async addonServices({ captcha, clientTxnId, paymentType, travelInsuranceOpted = true }) {
      const captchaAns =
        captcha === null || captcha === undefined || String(captcha).trim() === ''
          ? null
          : String(captcha).trim();
      const body = {
        captchaAns,
        captchaType: 'BOOKINGWS',
        clientTxnId,
        paymentType,
        addonLapServices: [{ travelInsuranceOpted: Boolean(travelInsuranceOpted) }],
      };
      const res = await this.requestWithRetry(
        '/eticketing/protected/mapps1/addonServices',
        { method: 'POST', body, referer: 'https://www.irctc.co.in/nget/booking/reviewBooking' },
        { maxRetries: 100, delayMs: 300, acceptStatus: (r) => r.status === 400 }
      );
      const errMsg = String(res?.data?.errorMessage || res?.data?.errorMsg || '').trim();
      if (errMsg) {
        const seatMsg = this.seatStopPanelStatus('', errMsg);
        if (seatMsg) {
          const err = new Error(seatMsg);
          err.code = 'NO_SEAT';
          err.panelStatus = seatMsg;
          throw err;
        }
      }
      return res;
    }

    async bookingInitPayment({ clientTxnId, amount, bankId = '117', txnType = 1, paramList = [] }) {
      this.log('Init payment');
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
        { method: 'POST', body, referer: 'https://www.irctc.co.in/nget/payment/bkgPaymentOptions' },
        { maxRetries: 100, delayMs: 5000 }
      );
      if (res.status !== 200 || this.isAkamaiBlock(res.status, res.text)) {
        const reason = res?.data?.errorMessage || `Payment init HTTP ${res.status}`;
        const err = new Error(reason);
        err.panelStatus = reason;
        throw err;
      }
      this.log('bookingInitPayment OK');
      return res;
    }
  }

  window.irctcDirectBookingJS = irctcDirectBookingJS;
}
