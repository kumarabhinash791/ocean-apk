class PhonePeQRHandlerJS {
  constructor(userId, clientTxnId, TOK, onLog) {
    this.userId = userId;
    this.clientTxnId = clientTxnId;
    this.TOK = TOK || {};
    this.onLog = typeof onLog === 'function' ? onLog : null;
    this.gatewayEntryTime = 0;
    this.port = 'JS-Direct';
    this._flowLog =
      typeof OceanQrFileLog !== 'undefined' ? OceanQrFileLog.create('PhonePe QR') : null;
  }

  log(msg) {
    const line = String(msg);
    console.log(`[${this.port}] [PhonePe-Direct] ${line}`);
    if (this._flowLog) this._flowLog.logUi(line);
    if (this.onLog) this.onLog('PhonePe: ' + line);
  }

  _extractWpsToken(html) {
    const text = String(html || '');
    let m = text.match(/name=["']token["'][^>]+value=["']([^"']*)["']/i);
    if (m && m[1]) return m[1];
    m = text.match(/value=["']([^"']+)["'][^>]+name=["']token["']/i);
    if (m && m[1]) return m[1];
    m = text.match(/token=([A-Za-z0-9._\-+/=%]+)/i);
    return m && m[1] ? decodeURIComponent(m[1]) : null;
  }

  async fetch_wps_token() {
    const ts = Date.now();
    const txnKey = `${this.userId}:${this.clientTxnId}`;
    const payload = new URLSearchParams();
    payload.append('token', this.TOK.access_token || '');
    payload.append('txn', txnKey);
    payload.append(txnKey, `${ts}${this.TOK.csrf || ''}`);

    this.gatewayEntryTime = Date.now();
    this.log('WPS: PaymentRedirect...');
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
    return this._extractWpsToken(html);
  }

  async post_to_mercury(ppToken) {
    const body = new URLSearchParams();
    body.append('token', ppToken);
    this.log('Handshaking with PhonePe...');
    const resp = await fetch('https://mercury-t2.phonepe.com/transact/sltv3', {
      method: 'POST',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://www.wps.pdftool.co.in',
        referer: 'https://www.wps.pdftool.co.in/',
        'user-agent': navigator.userAgent,
      },
      body: body.toString(),
      credentials: 'include',
      redirect: 'manual',
    });
    return resp.type === 'opaqueredirect' || resp.status === 0 || resp.status === 302 || resp.status === 200;
  }

  async get_qr_direct(originalToken) {
    this.log('Exchanging V2 Token...');
    const exResp = await fetch('https://api.phonepe.com/apis/pg/checkout/ui/v2/token/exchange', {
      method: 'GET',
      headers: {
        'x-auth-token': originalToken,
        'x-routing-key': 'W',
        'User-Agent': navigator.userAgent,
        Origin: 'https://mercury-t2.phonepe.com',
        Referer: 'https://mercury-t2.phonepe.com/',
      },
      credentials: 'omit',
    });
    if (exResp.status !== 200) return null;
    const exData = await exResp.json();
    const exToken = exData.token;
    if (!exToken) return null;

    this.log('Fetching Final QR...');
    const payResp = await fetch('https://api.phonepe.com/apis/pg/checkout/ui/v2/pay', {
      method: 'POST',
      headers: {
        'x-auth-token': exToken,
        Authorization: `Bearer ${exToken}`,
        'x-routing-key': 'W',
        'User-Agent': navigator.userAgent,
        'Content-Type': 'application/json',
        Origin: 'https://mercury-t2.phonepe.com',
        Referer: 'https://mercury-t2.phonepe.com/',
      },
      body: JSON.stringify({ type: 'UPI_QR' }),
    });
    if (payResp.status !== 200) return null;
    const payData = await payResp.json();
    return { qr: payData.qrData, token: exToken };
  }

  show_qr(qrB64) {
    try {
      if (window.oceanDirectHost && typeof window.oceanDirectHost.showQr === 'function') {
        window.oceanDirectHost.showQr(qrB64);
      }
    } catch (_) {}
  }

  hide_qr() {
    try {
      if (window.oceanDirectHost && typeof window.oceanDirectHost.hideQr === 'function') {
        window.oceanDirectHost.hideQr();
      }
    } catch (_) {}
  }

  async start_process() {
    this.log('Launching PhonePe Direct Engine...');
    try {
      const wpsToken = await this.fetch_wps_token();
      if (!wpsToken) return false;
      const ok = await this.post_to_mercury(wpsToken);
      if (!ok) return false;
      const bundle = await this.get_qr_direct(wpsToken);
      if (!bundle || !bundle.qr) return false;
      this.show_qr(bundle.qr);
      this.log('PhonePe QR displayed');
      return { ok: true, qrShown: true };
    } catch (e) {
      this.log('PhonePe error: ' + (e.message || e));
      return false;
    }
  }
}
