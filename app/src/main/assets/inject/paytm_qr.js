class PaytmQRHandlerJS {
  constructor(userId, clientTxnId, TOK, onLog) {
    this.userId = userId;
    this.clientTxnId = clientTxnId;
    this.TOK = TOK || {};
    this.onLog = typeof onLog === 'function' ? onLog : null;
    this.gatewayEntryTime = 0;
    this.port = 'JS-Direct';
    this._flowLog =
      typeof OceanQrFileLog !== 'undefined' ? OceanQrFileLog.create('Paytm QR') : null;
  }

  log(msg) {
    const line = String(msg);
    console.log(`[${this.port}] [Paytm-Direct] ${line}`);
    if (this._flowLog) this._flowLog.logUi(line);
    if (this.onLog) this.onLog('Paytm: ' + line);
  }

  _extractHidden(html, name) {
    const text = String(html || '');
    let m = text.match(new RegExp(`name=["']${name}["'][^>]*value=["']([^"']*)["']`, 'i'));
    if (m && m[1]) return m[1];
    m = text.match(new RegExp(`value=["']([^"']*)["'][^>]*name=["']${name}["']`, 'i'));
    return m && m[1] ? m[1] : '';
  }

  _extractFormAction(html) {
    const m = String(html || '').match(/<form[^>]*action=["']([^"']+)["']/i);
    return m && m[1] ? m[1] : '';
  }

  _decodePushAppData(html) {
    const m = String(html || '').match(/var\s+pushAppData\s*=\s*"([^"]+)"/);
    if (!m || !m[1]) return null;
    try {
      return JSON.parse(atob(m[1]));
    } catch (_) {
      return null;
    }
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
    this.log('Launching Paytm Direct Engine...');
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
    const mid = this._extractHidden(html, 'MID');
    const enc = this._extractHidden(html, 'ENC_DATA');
    const checksum = this._extractHidden(html, 'CHECKSUMHASH');
    const action =
      this._extractFormAction(html) ||
      'https://secure.paytmpayments.com/theia/processTransaction';

    if (!mid || !enc || !checksum) {
      this.log('Paytm redirect fields missing');
      return false;
    }

    const body = new URLSearchParams();
    body.append('MID', mid);
    body.append('ENC_DATA', enc);
    body.append('CHECKSUMHASH', checksum);

    const txResp = await fetch(action, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://www.wps.pdftool.co.in',
        referer: 'https://www.wps.pdftool.co.in/',
        'user-agent': navigator.userAgent,
      },
      body: body.toString(),
      credentials: 'include',
      redirect: 'follow',
    });
    const txHtml = await txResp.text();
    const appData = this._decodePushAppData(txHtml);
    const qrRaw = appData?.qr?.dataurl || '';
    if (!qrRaw) {
      this.log('Paytm QR data not found');
      return false;
    }
    this.show_qr(qrRaw);
    this.log('Paytm QR displayed');
    return { ok: true, qrShown: true };
  }
}
