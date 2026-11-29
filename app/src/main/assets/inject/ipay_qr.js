class IpayQRHandlerJS {
  constructor(userId, clientTxnId, TOK, onLog, opts) {
    this.userId = userId;
    this.clientTxnId = clientTxnId;
    this.TOK = TOK || {};
    this.onLog = typeof onLog === 'function' ? onLog : null;
    this.amount = String((opts && opts.amount) || '').trim();
    this.gatewayEntryTime = 0;
    this.port = 'JS-Direct';
    this._flowLog =
      typeof OceanQrFileLog !== 'undefined' ? OceanQrFileLog.create('iPay QR') : null;
  }

  log(msg) {
    const line = String(msg);
    console.log(`[${this.port}] [iPay-Direct] ${line}`);
    if (this._flowLog) this._flowLog.logUi(line);
    if (this.onLog) this.onLog('iPay: ' + line);
  }

  _extractHidden(html, name) {
    const text = String(html || '');
    let m = text.match(new RegExp(`name=["']${name}["'][^>]*value=["']([^"']*)["']`, 'i'));
    if (m && m[1]) return m[1];
    m = text.match(new RegExp(`value=["']([^"']*)["'][^>]*name=["']${name}["']`, 'i'));
    return m && m[1] ? m[1] : '';
  }

  _extractCustomToken(html) {
    const text = String(html || '');
    const m =
      text.match(/name=["']customToken["'][^>]*\bvalue=["']([^"']+)["']/i) ||
      text.match(/\bvalue=["']([^"']+)["'][^>]*name=["']customToken["']/i);
    return m && m[1] ? m[1].trim() : '';
  }

  show_qr(qrB64) {
    try {
      if (window.oceanDirectHost && typeof window.oceanDirectHost.showQr === 'function') {
        window.oceanDirectHost.showQr(qrB64);
      }
    } catch (_) {}
  }

  async start_process() {
    this.log('Launching iPay QR Direct Engine...');
    const txnKey = `${this.userId}:${this.clientTxnId}`;
    const payload = new URLSearchParams();
    payload.append('token', this.TOK.access_token || '');
    payload.append('txn', txnKey);
    payload.append(txnKey, `${Date.now()}${this.TOK.csrf || ''}`);

    this.gatewayEntryTime = Date.now();
    const resp = await fetch('https://www.wps.pdftool.co.in/eticketing/PaymentRedirect', {
      method: 'POST',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://www.pdftool.co.in',
        referer: 'https://www.pdftool.co.in/',
        'user-agent': navigator.userAgent,
      },
      body: payload.toString(),
      credentials: 'include',
      redirect: 'follow',
    });
    const html = await resp.text();
    const encdata = this._extractHidden(html, 'encdata');
    if (!encdata) {
      this.log('iPay encdata missing');
      return false;
    }

    const reqBody = new URLSearchParams();
    reqBody.append('encdata', encdata);
    const r2 = await fetch('https://www.pdftoolipay.com/pgui/jsp/pdftoolRequestAction', {
      method: 'POST',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://www.wps.pdftool.co.in',
        referer: 'https://www.wps.pdftool.co.in/',
        'user-agent': navigator.userAgent,
      },
      body: reqBody.toString(),
      credentials: 'include',
      redirect: 'follow',
    });
    const h2 = await r2.text();
    const customToken = this._extractCustomToken(h2);
    if (!customToken) {
      this.log('iPay customToken missing');
      return false;
    }

    const fd = new FormData();
    fd.append('token', customToken);
    fd.append('upiCustName', 'dummy');
    fd.append('paymentType', 'UP');
    fd.append('mopType', 'UP');
    fd.append('amount', this.amount || '₹ 0.00');
    fd.append('currencyCode', '356');
    fd.append('IsQr', 'Y');

    const qrResp = await fetch('https://www.pdftoolipay.com/pgui/jsp/payUpi', {
      method: 'POST',
      headers: {
        Origin: 'https://www.pdftoolipay.com',
        Referer: 'https://www.pdftoolipay.com/pgui/jsp/surchargePaymentPage.jsp',
        'User-Agent': navigator.userAgent,
      },
      body: fd,
      credentials: 'include',
    });
    const qrData = await qrResp.json();
    if (!qrData || !qrData.imageData) {
      this.log('iPay QR image missing');
      return false;
    }
    this.show_qr(qrData.imageData);
    this.log('iPay QR displayed');
    return { ok: true, qrShown: true };
  }
}
