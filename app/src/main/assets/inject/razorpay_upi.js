class RazorpayUPIHandlerJS {
  constructor(userId, clientTxnId, TOK, onLog, opts) {
    this.userId = userId;
    this.clientTxnId = clientTxnId;
    this.TOK = TOK || {};
    this.onLog = typeof onLog === 'function' ? onLog : null;
    this.vpa = String((opts && opts.vpa) || '').trim();
    this.gatewayEntryTime = 0;
    this.port = 'JS-Direct';
    this._flowLog =
      typeof OceanQrFileLog !== 'undefined' ? OceanQrFileLog.create('Razorpay UPI') : null;
  }

  log(msg) {
    const line = String(msg);
    console.log(`[${this.port}] [Razorpay-Direct] ${line}`);
    if (this._flowLog) this._flowLog.logUi(line);
    if (this.onLog) this.onLog('Razorpay: ' + line);
  }

  _extractEncdata(html) {
    const text = String(html || '');
    const m =
      text.match(/name=["']encdata["']\s+value=["']([^"']+)["']/i) ||
      text.match(/value=["']([^"']+)["']\s+name=["']encdata["']/i);
    return m && m[1] ? m[1] : null;
  }

  async start_process() {
    this.log('Launching Razorpay UPI Collect...');
    if (!this.vpa || !this.vpa.includes('@')) {
      this.log('VPA missing — set UPI ID in Payment');
      return { ok: false, error: 'VPA missing' };
    }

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
    const encdata = this._extractEncdata(html);
    if (!encdata) {
      this.log('Razorpay encdata missing');
      return false;
    }

    const hsBody = new URLSearchParams();
    hsBody.append('encdata', encdata);
    const hsResp = await fetch('https://checkout.razorpay.com/integration/pdftool', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: 'https://www.pdftool.co.in',
        Referer: 'https://www.wps.pdftool.co.in/',
        'User-Agent': navigator.userAgent,
      },
      body: hsBody.toString(),
      credentials: 'include',
      redirect: 'follow',
    });
    const hsHtml = await hsResp.text();
    const orderMatch = hsHtml.match(/(order_[A-Za-z0-9]{14,})/);
    const keyMatch = hsHtml.match(/["']key["']\s*:\s*["'](rzp_live_[^"']+)["']/);
    if (!orderMatch || !keyMatch) {
      this.log('Razorpay order/key missing');
      return false;
    }
    this.log(`Razorpay order ready: ${orderMatch[1]} for VPA ${this.vpa}`);
    return { ok: true, orderId: orderMatch[1] };
  }
}
