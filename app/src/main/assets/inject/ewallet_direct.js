class EwalletDirectHandlerJS {
  constructor(userId, clientTxnId, TOK, onLog, opts) {
    this.userId = userId;
    this.clientTxnId = clientTxnId;
    this.TOK = TOK || {};
    this.onLog = typeof onLog === 'function' ? onLog : null;
    this.initData = (opts && opts.initData) || {};
    this.csrf = String((opts && opts.csrf) || this.TOK.csrf || '').trim();
    this.waitMs = Number((opts && opts.waitMs) || 11000);
    this.port = 'JS-Direct';
  }

  log(msg) {
    const line = String(msg);
    console.log(`[${this.port}] [eWallet-Direct] ${line}`);
    if (this.onLog) this.onLog('eWallet: ' + line);
  }

  async waitMinPaymentElapsed(waitMs) {
    const total = Math.max(0, Number(waitMs) || 11000);
    const start = Date.now();
    while (Date.now() - start < total) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  buildVerifyPayload() {
    const full = this.initData || {};
    return {
      transationId: full.transationId != null ? full.transationId : 0,
      bankId: full.bankId != null ? full.bankId : 1000,
      txnType: full.txnType != null ? full.txnType : 7,
      txnStatus: full.txnStatus != null ? full.txnStatus : 12,
      amount: full.amount,
      withoutOTP: true,
      paramList: [{ key: 'OTP' }, { key: 'TXN_TYPE', value: 'undefined' }],
    };
  }

  async verifyPayment() {
    const url = `https://www.wps.pdftool.co.in/eticketing/protected/mapps1/verifyPayment/${this.clientTxnId}`;
    const headers = {
      accept: 'application/json, text/plain, */*',
      authorization: `Bearer ${this.TOK.access_token || ''}`,
      bmirak: 'webbm',
      bmiyek: this.TOK.refresh_token || '',
      'content-type': 'application/json; charset=UTF-8',
      greq: this.TOK.greq || '',
      'spa-csrf-token': this.csrf || this.TOK.csrf || '',
      referer: 'https://www.pdftool.co.in/',
      origin: 'https://www.pdftool.co.in',
      'user-agent': navigator.userAgent,
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(this.buildVerifyPayload()),
      credentials: 'include',
    });
    const text = await resp.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (_) {}

    const dto = Array.isArray(data?.bookingResponseDTO)
      ? data.bookingResponseDTO[0]
      : data?.bookingResponseDTO;
    const pnr = String(dto?.pnrNumber || '').trim();
    if (pnr && pnr !== '0') {
      this.log('BOOKED! PNR: ' + pnr);
      return { pnr, status: 'BOOKED', full_data: data };
    }
    const err = String(dto?.errorMessage || data?.errorMessage || 'eWallet verify pending').trim();
    this.log(err);
    return { ok: false, error: err };
  }

  async start_process() {
    this.log('Starting eWallet verification...');
    await this.waitMinPaymentElapsed(this.waitMs);
    return this.verifyPayment();
  }
}
