const GENDER_OPTIONS = `
  <option value="M">Male</option>
  <option value="F">Female</option>
  <option value="T">Transgender</option>
`;

const BERTH_OPTIONS = `
  <option value="">No Preference</option>
  <option value="UB">Upper</option>
  <option value="LB">Lower</option>
  <option value="MB">Middle</option>
  <option value="SL">Side Lower</option>
  <option value="SU">Side Upper</option>
  <option value="WS">Window Side</option>
  <option value="CB">Cabin</option>
  <option value="CP">Coupe</option>
  <option value="SM">Side Middle</option>
`;

const FOOD_OPTIONS = `
  <option value="">No Preference</option>
  <option value="V">Veg</option>
  <option value="N">Non Veg</option>
  <option value="D">No Food</option>
`;

const state = {
  selectedJourneyId: null,
  selectedCredentialId: null,
  selectedPaymentId: null,
  credentialEditMode: false,
  maxRuns: 1,
  visiblePassengers: 1,
  ticketsFilter: 'all',
  ticketsSearch: '',
};

let apkPickedTrain = null;

function toast(message) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.style.cssText =
      'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;padding:10px 14px;border-radius:10px;background:#111827;color:#fff;font-size:12px;border:1px solid rgba(167,139,250,0.5);';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.hidden = false;
  el.style.display = 'block';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.hidden = true;
    el.style.display = 'none';
  }, 2000);
}

function val(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}

function setVal(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value ?? '';
}

function defaultJourneyDateIso() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ensureDefaultJourneyDate() {
  const el = document.getElementById('journey-date');
  if (!el) return;
  if (!String(el.value || '').trim()) {
    el.value = defaultJourneyDateIso();
  }
}

function sanitizePassengerNameValue(raw) {
  return String(raw || '')
    .replace(/[^a-zA-Z\s]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, 16)
    .toUpperCase();
}

function sanitizePassengerAgeValue(raw) {
  let digits = String(raw || '').replace(/\D/g, '').slice(0, 3);
  if (digits && Number(digits) > 125) digits = '125';
  return digits;
}

function stationCodeShort(raw) {
  if (window.OceanStations?.normalizeToStationCode) {
    const c = window.OceanStations.normalizeToStationCode(raw);
    if (c) return c;
  }
  const s = String(raw || '').trim();
  if (!s) return '';
  const parts = s.split(' - ');
  if (parts.length > 1) return parts[parts.length - 1].trim().toUpperCase();
  const mParen = s.match(/\(([A-Z0-9]{2,5})\)\s*$/i);
  if (mParen) return mParen[1].toUpperCase();
  if (/^[A-Z0-9]{2,5}$/i.test(s)) return s.toUpperCase();
  return s.slice(0, 4).toUpperCase();
}

function setStationInput(id, raw) {
  setVal(id, stationCodeShort(raw));
}

function buildAutoTicketName() {
  const from = stationCodeShort(val('from-station-input'));
  const to = stationCodeShort(val('destination-station-input'));
  if (!from || !to) return '';
  const namePart = val('passenger-name-1')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase();
  return namePart ? `${from}_${to}_${namePart}` : `${from}_${to}`;
}

function updateAutoTicketName() {
  const name = buildAutoTicketName();
  if (name) setVal('journey-profile-name', name);
}

function bindPassengerNameInput(el) {
  if (!el || el.dataset.oceanBound === '1') return;
  el.dataset.oceanBound = '1';
  el.setAttribute('maxlength', '16');
  el.setAttribute('autocomplete', 'off');
  el.setAttribute('spellcheck', 'false');
  el.addEventListener('input', () => {
    const cleaned = sanitizePassengerNameValue(el.value);
    if (el.value !== cleaned) el.value = cleaned;
    if (el.id === 'passenger-name-1') updateAutoTicketName();
  });
}

function bindPassengerAgeInput(el) {
  if (!el || el.dataset.oceanBound === '1') return;
  el.dataset.oceanBound = '1';
  el.setAttribute('maxlength', '3');
  el.setAttribute('inputmode', 'numeric');
  el.setAttribute('autocomplete', 'off');
  el.addEventListener('input', () => {
    const cleaned = sanitizePassengerAgeValue(el.value);
    if (el.value !== cleaned) el.value = cleaned;
  });
}

function wirePassengerFieldConstraints() {
  for (let i = 1; i <= 6; i += 1) {
    bindPassengerNameInput(document.getElementById(`passenger-name-${i}`));
    bindPassengerAgeInput(document.getElementById(`age-${i}`));
  }
}

function syncPassengerVisibility() {
  for (let i = 1; i <= 6; i += 1) {
    const row = document.getElementById(`passenger-row-${i}`);
    if (!row) continue;
    row.classList.toggle('is-hidden', i > state.visiblePassengers);
  }
  const addBtn = document.getElementById('addPassengerBtn');
  if (addBtn) addBtn.hidden = state.visiblePassengers >= 6;
}

function buildPassengerRows() {
  const root = document.getElementById('passengerRows');
  if (!root) return;
  root.innerHTML = '';
  for (let i = 1; i <= 6; i += 1) {
    const row = document.createElement('div');
    row.className = 'passenger-row' + (i > state.visiblePassengers ? ' is-hidden' : '');
    row.id = `passenger-row-${i}`;
    row.dataset.index = String(i);
    row.innerHTML = `
      <span class="psg-sno">${i}</span>
      <input type="text" id="passenger-name-${i}" name="passenger-name-${i}" placeholder="Enter full name" maxlength="16" autocomplete="off" spellcheck="false" />
      <input type="text" id="age-${i}" name="age-${i}" placeholder="Age" maxlength="3" inputmode="numeric" autocomplete="off" />
      <select id="passenger-gender-${i}" name="passenger-gender-${i}">${GENDER_OPTIONS}</select>
      <select id="passenger-berth-${i}" name="passenger-berth-${i}">${BERTH_OPTIONS}</select>
      <select id="passenger-food-${i}" name="passenger-food-${i}">${FOOD_OPTIONS}</select>
      <button type="button" class="psg-remove" data-action="remove-passenger" data-index="${i}" aria-label="Remove passenger">×</button>
      <input id="passengerchildberth${i}" name="passengerchildberth${i}" type="checkbox" hidden />
    `;
    root.appendChild(row);
  }
  syncPassengerVisibility();
  wirePassengerFieldConstraints();
}

function addPassengerRow() {
  if (state.visiblePassengers >= 6) {
    toast('Max 6 passengers');
    return;
  }
  state.visiblePassengers += 1;
  syncPassengerVisibility();
}

function removePassengerRow(index) {
  const i = Number(index);
  if (!i || state.visiblePassengers <= 1) {
    setVal(`passenger-name-${i}`, '');
    setVal(`age-${i}`, '');
    setVal(`passenger-gender-${i}`, 'M');
    setVal(`passenger-berth-${i}`, '');
    setVal(`passenger-food-${i}`, '');
    return;
  }
  for (let j = i; j < state.visiblePassengers; j += 1) {
    setVal(`passenger-name-${j}`, val(`passenger-name-${j + 1}`));
    setVal(`age-${j}`, val(`age-${j + 1}`));
    setVal(`passenger-gender-${j}`, val(`passenger-gender-${j + 1}`) || 'M');
    setVal(`passenger-berth-${j}`, val(`passenger-berth-${j + 1}`));
    setVal(`passenger-food-${j}`, val(`passenger-food-${j + 1}`));
  }
  const last = state.visiblePassengers;
  setVal(`passenger-name-${last}`, '');
  setVal(`age-${last}`, '');
  setVal(`passenger-gender-${last}`, 'M');
  setVal(`passenger-berth-${last}`, '');
  setVal(`passenger-food-${last}`, '');
  state.visiblePassengers -= 1;
  syncPassengerVisibility();
}

function readBookOptions() {
  const insChecked = document.querySelector('input[name="travelInsurance"]:checked')?.value === '1';
  const foodChecked = document.querySelector('input[name="foodOpt"]:checked')?.value === '1';
  return {
    autoUpgradation: Boolean(document.getElementById('optAutoUpgradation')?.checked),
    captchaManual: Boolean(document.getElementById('optCaptchaManual')?.checked),
    travelInsurance: insChecked,
    foodOpted: foodChecked,
    confirmBerths: Boolean(document.getElementById('optConfirmBerths')?.checked ?? true),
    maxPtFare: val('maxPtFare'),
    backupGateway: val('journeyBackupGateway'),
    ipMode: 'auto',
  };
}


function writeBookOptions(opt) {
  const o = opt || {};
  setVal('maxPtFare', o.maxPtFare || '');
  setVal('journeyBackupGateway', o.backupGateway || '');

  const autoUpg = document.getElementById('optAutoUpgradation');
  if (autoUpg) autoUpg.checked = Boolean(o.autoUpgradation);

  const capMan = document.getElementById('optCaptchaManual');
  if (capMan) capMan.checked = Boolean(o.captchaManual);

  const insVal = o.travelInsurance ? '1' : '0';
  const insRadio = document.querySelector(`input[name="travelInsurance"][value="${insVal}"]`);
  if (insRadio) insRadio.checked = true;

  const foodVal = o.foodOpted ? '1' : '0';
  const foodRadio = document.querySelector(`input[name="foodOpt"][value="${foodVal}"]`);
  if (foodRadio) foodRadio.checked = true;

  const cnfBerths = document.getElementById('optConfirmBerths');
  if (cnfBerths) cnfBerths.checked = o.confirmBerths !== false;
}


function readPassengers() {
  const list = [];
  for (let i = 1; i <= 6; i += 1) {
    const name = sanitizePassengerNameValue(val(`passenger-name-${i}`)).trim();
    if (!name) continue;
    list.push({
      name,
      age: sanitizePassengerAgeValue(val(`age-${i}`)),
      gender: val(`passenger-gender-${i}`),
      berth: val(`passenger-berth-${i}`),
      food: val(`passenger-food-${i}`),
      childBerth: Boolean(document.getElementById(`passengerchildberth${i}`)?.checked),
    });
  }
  return list;
}

function writePassengers(passengers) {
  for (let i = 1; i <= 6; i += 1) {
    const p = passengers[i - 1];
    setVal(`passenger-name-${i}`, sanitizePassengerNameValue(p?.name || ''));
    setVal(`age-${i}`, sanitizePassengerAgeValue(String(p?.age ?? '')));
    setVal(`passenger-gender-${i}`, p?.gender || 'M');
    setVal(`passenger-berth-${i}`, p?.berth || '');
    setVal(`passenger-food-${i}`, p?.food || '');
  }
}

function collectJourneyPayload() {
  updateAutoTicketName();
  return {
    id: state.selectedJourneyId || undefined,
    name: buildAutoTicketName() || val('journey-profile-name') || 'Journey',
    from: stationCodeShort(val('from-station-input')),
    to: stationCodeShort(val('destination-station-input')),
    date: val('journey-date'),
    trainNo: val('train-no').trim(),
    class: val('journey-class-input'),
    quota: val('quota-input'),
    boarding: stationCodeShort(val('boarding-station-input')),
    availabilityCheck: 'A',
    slbooktime: val('slbooktime') || '10:59:59',
    acbooktime: val('acbooktime') || '09:59:59',
    gnbooktime: val('gnbooktime') || '07:59:59',
    passengers: readPassengers(),
    infants: [],
    contact: {
      mobile: val('mobileNumber').trim(),
      email: val('email').trim(),
    },
    options: readBookOptions(),
  };
}

function fillJourneyEditor(j) {
  if (!j) return;
  state.selectedJourneyId = j.id;
  setVal('journey-profile-name', j.name || '');
  setStationInput('from-station-input', j.from || '');
  setStationInput('destination-station-input', j.to || '');
  setVal('journey-date', j.date || defaultJourneyDateIso());
  setVal('train-no', j.trainNo || '');
  setVal('journey-class-input', j.class || '');
  setVal('quota-input', j.quota || 'TQ');
  setStationInput('boarding-station-input', j.boarding || '');
  const pax = j.passengers || [];
  state.visiblePassengers = Math.max(1, Math.min(6, pax.length || 1));
  syncPassengerVisibility();
  writePassengers(pax);
  setVal('mobileNumber', j.contact?.mobile || '');
  writeBookOptions(j.options || {});
  updateAutoTicketName();
  syncSaveJourneyButton();
}

function clearJourneyEditor() {
  state.selectedJourneyId = null;
  setVal('journey-profile-name', '');
  setVal('from-station-input', '');
  setVal('destination-station-input', '');
  setVal('journey-date', defaultJourneyDateIso());
  setVal('train-no', '');
  setVal('journey-class-input', '');
  setVal('quota-input', 'TQ');
  setVal('boarding-station-input', '');
  state.visiblePassengers = 1;
  syncPassengerVisibility();
  writePassengers([]);
  setVal('mobileNumber', '');
  writeBookOptions({
    autoUpgradation: false,
    captchaManual: false,
    travelInsurance: false,
    foodOpted: false,
    confirmBerths: true,
    maxPtFare: '',
    backupGateway: '',
  });
  syncSaveJourneyButton();
}

function syncSaveJourneyButton() {
  const btn = document.getElementById('saveJourneyBtn');
  if (!btn) return;
  btn.textContent = state.selectedJourneyId ? 'UPDATE' : 'SAVE';
}

function paymentNeedsVpa(method) {
  const m = String(method || '').trim().toUpperCase();
  if (!m || m.includes('QR') || m === 'IRCWA') return false;
  return m === 'IRCUPIID' || m === 'PAYTMUPIID' || m === 'RAZORPAYUPI' || m.endsWith('UPIID');
}

function syncVpaFieldVisibility() {
  const field = document.getElementById('vpaField');
  if (!field) return;
  const show = paymentNeedsVpa(val('paymentMethod'));
  field.hidden = !show;
  field.style.display = show ? '' : 'none';
}

function fillSelect(selectId, items, selectedId, labelFn) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const prev = selectedId || '';
  sel.innerHTML = `<option value="">- Select -</option>`;
  for (const item of items) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = labelFn(item);
    sel.appendChild(opt);
  }
  sel.value = prev;
  if (prev && sel.value !== prev) sel.value = '';
}

function activateModalLocal(modalName) {
  const name = modalName || 'book';
  document.querySelectorAll('.modal-panel').forEach((panel) => {
    const on = panel.dataset.modal === name;
    panel.classList.toggle('is-active', on);
  });
  if (name === 'book') ensureDefaultJourneyDate();
  if (name === 'payment') syncVpaFieldVisibility();
}

function formatTicketDate(iso) {
  if (!iso) return '—';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

function trainNumberOnly(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/(\d{3,5})/);
  return m ? m[1] : s.split('-')[0].trim() || '—';
}

function renderTicketsList(journeys) {
  const list = document.getElementById('ticketsList');
  const empty = document.getElementById('ticketsEmpty');
  const totalEl = document.getElementById('ticketsTotalCount');
  if (!list) return;
  list.innerHTML = '';
  if (totalEl) totalEl.textContent = String(journeys.length).padStart(2, '0');
  if (empty) empty.hidden = journeys.length > 0;
  journeys.forEach((j) => {
    const row = document.createElement('div');
    row.className = `table-row ticket${j.id === state.selectedJourneyId ? ' is-selected' : ''}`;
    row.innerHTML = `
      <span class="ticket-train">${trainNumberOnly(j.trainNo)}</span>
      <span class="ticket-name">${j.name || '—'}</span>
      <span class="ticket-bold">${stationCodeShort(j.from) || '—'}</span>
      <span class="ticket-bold">${stationCodeShort(j.to) || '—'}</span>
      <span class="ticket-bold">${formatTicketDate(j.date)}</span>
      <span class="ticket-bold">${j.quota || 'GN'}</span>
      <span class="ticket-bold">${j.class || '—'}</span>
      <span class="ticket-act"><button type="button" class="btn btn-sm btn-primary" data-action="ticket-open" data-id="${j.id}">Open</button></span>
      <span class="ticket-act"><button type="button" class="btn btn-sm btn-secondary" data-action="ticket-edit" data-id="${j.id}">Edit</button></span>
      <span class="ticket-act"><button type="button" class="btn btn-sm btn-secondary danger" data-action="ticket-delete" data-id="${j.id}">Delete</button></span>
    `;
    list.appendChild(row);
  });
}

function renderAccountsList(credentials) {
  const list = document.getElementById('accountsList');
  const empty = document.getElementById('accountsEmpty');
  const count = document.getElementById('accountsCount');
  const activeEl = document.getElementById('accountsActiveCount');
  const inactiveEl = document.getElementById('accountsInactiveCount');
  if (!list) return;
  list.innerHTML = '';

  const total = credentials.length;
  const activeCount = credentials.filter((c) => String(c.status || 'ACTIVE').toUpperCase() === 'ACTIVE').length;
  const inactiveCount = total - activeCount;
  if (count) count.textContent = String(total);
  if (activeEl) activeEl.textContent = String(activeCount);
  if (inactiveEl) inactiveEl.textContent = String(inactiveCount);
  if (empty) empty.hidden = total > 0;

  credentials.forEach((c) => {
    const status = String(c.status || 'ACTIVE').toUpperCase();
    const row = document.createElement('div');
    row.className = `table-row account${c.id === state.selectedCredentialId ? ' is-selected' : ''}`;

    const userSpan = document.createElement('span');
    userSpan.textContent = c.username || c.name || '—';

    const passSpan = document.createElement('span');
    passSpan.textContent = c.password || '—';

    const statusBtn = document.createElement('button');
    statusBtn.type = 'button';
    statusBtn.className = `account-action ${status === 'ACTIVE' ? 'is-active' : 'is-deactive'}`;
    statusBtn.textContent = status;
    statusBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.ocean?.setCredentialStatus?.(c.id, status === 'ACTIVE' ? 'DEACTIVE' : 'ACTIVE');
      await refreshLists();
    });

    const delWrap = document.createElement('span');
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'account-del';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.ocean?.deleteProfile?.('credentials', c.id);
      if (state.selectedCredentialId === c.id) state.selectedCredentialId = null;
      await refreshLists();
    });
    delWrap.appendChild(delBtn);

    row.append(userSpan, passSpan, statusBtn, delWrap);
    row.addEventListener('click', async () => {
      state.selectedCredentialId = c.id;
      await window.ocean?.setUiState?.({ selectedCredentialId: c.id });
      await refreshLists();
    });
    list.appendChild(row);
  });
}

function renderPaymentsList(payments) {
  const list = document.getElementById('paymentsList');
  const empty = document.getElementById('paymentsEmpty');
  if (!list) return;
  list.innerHTML = '';
  if (empty) empty.hidden = payments.length > 0;
  payments.forEach((p) => {
    const row = document.createElement('div');
    row.className = `table-row payment${p.id === state.selectedPaymentId ? ' is-selected' : ''}`;
    const label = p.vpa && p.vpa !== p.paymentMethod ? `${p.paymentMethod} · ${p.vpa}` : p.paymentMethod;
    row.innerHTML = `<span>${label}</span><span>${p.id === state.selectedPaymentId ? 'Active' : ''}</span>`;
    row.addEventListener('click', async () => {
      state.selectedPaymentId = p.id;
      setVal('paymentMethod', p.paymentMethod || 'IRCUPIID');
      setVal('backupPaymentMethod', p.backupPaymentMethod || '');
      setVal('vpa', p.vpa || '');
      syncVpaFieldVisibility();
      await window.ocean?.setUiState?.({ selectedPaymentId: p.id });
      await refreshLists();
    });
    list.appendChild(row);
  });
}

function renderHistory(items) {
  const list = document.getElementById('historyList');
  const empty = document.getElementById('historyEmpty');
  const rows = Array.isArray(items) ? items : [];
  if (empty) empty.hidden = rows.length > 0;
  if (!list) return;
  list.innerHTML = '';
  rows.forEach((h, idx) => {
    const row = document.createElement('div');
    row.className = `history-row${idx % 2 === 0 ? ' is-alt' : ''}`;
    row.innerHTML = `<span>${idx + 1}</span><span>${h.ticketName || '—'}</span><span>${h.userId || '—'}</span><span>${h.fromStn || '—'}</span><span>${h.toStn || '—'}</span><span>${h.journeyDate || '—'}</span><span>${h.bankName || '—'}</span><span class="col-pnr">${h.pnr || '—'}</span><span>${h.fare || '—'}</span><span>${h.bookingDate || '—'}</span>`;
    list.appendChild(row);
  });
}

async function refreshLists() {
  if (!window.ocean?.listProfiles) return;
  const journeys = await window.ocean.listProfiles('journeys');
  const credentials = await window.ocean.listProfiles('credentials');
  const payments = await window.ocean.listProfiles('payments');

  const activeCredentials = credentials.filter(
    (c) => String(c.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
  );
  fillSelect('credentialSelect', activeCredentials, state.selectedCredentialId, (c) =>
    c.username || c.name || 'Login'
  );
  fillSelect('paymentSelect', payments, state.selectedPaymentId, (p) =>
    p.name || p.paymentMethod || 'Payment'
  );
  renderTicketsList(journeys);
  renderAccountsList(credentials);
  renderPaymentsList(payments);
}

function validateJourneyForm() {
  const from = stationCodeShort(val('from-station-input'));
  const to = stationCodeShort(val('destination-station-input'));
  const date = val('journey-date').trim();
  const train = val('train-no').trim();
  const cls = val('journey-class-input').trim();
  const quota = val('quota-input').trim();
  const mobile = val('mobileNumber').trim();
  const payId = val('paymentSelect').trim() || state.selectedPaymentId || '';
  const p1name = val('passenger-name-1').trim();
  const p1age = val('age-1').trim();

  if (!from) return { ok: false, message: 'FROM station fill/select nahi kiya' };
  if (!to) return { ok: false, message: 'TO station fill/select nahi kiya' };
  if (!date) return { ok: false, message: 'DATE select nahi kiya' };
  if (!train) return { ok: false, message: 'TRAIN number fill nahi kiya' };
  if (!cls) return { ok: false, message: 'CLASS select nahi kiya' };
  if (!quota) return { ok: false, message: 'QUOTA select nahi kiya' };
  if (!p1name) return { ok: false, message: 'Passenger 1 NAME fill nahi kiya' };
  const ageNum = Number(p1age);
  if (!p1age || !/^\d{1,3}$/.test(p1age) || ageNum < 1 || ageNum > 125) {
    return { ok: false, message: 'Passenger 1 AGE 1-125 fill karo' };
  }
  if (!/^\d{10}$/.test(mobile)) return { ok: false, message: 'MOBILE number 10 digit fill karo' };
  if (!payId) return { ok: false, message: 'BANK / GATEWAY select nahi kiya' };
  return { ok: true };
}

async function saveJourney() {
  const check = validateJourneyForm();
  if (!check.ok) {
    toast(check.message);
    return;
  }
  const credId = val('credentialSelect') || state.selectedCredentialId || '';
  const payId = val('paymentSelect') || state.selectedPaymentId || '';
  if (credId) state.selectedCredentialId = credId;
  if (payId) state.selectedPaymentId = payId;
  await window.ocean?.setUiState?.({
    selectedCredentialId: state.selectedCredentialId,
    selectedPaymentId: state.selectedPaymentId,
  });

  const payload = collectJourneyPayload();
  const saved = await window.ocean.saveJourney(payload);
  state.selectedJourneyId = saved.id;
  await window.ocean?.setUiState?.({ selectedJourneyId: saved.id });
  fillJourneyEditor(saved);
  toast(`Saved: ${saved.name}`);
  await refreshLists();
}

async function saveCredential() {
  const username = (val('irctc-login') || val('irctc-login')).trim();
  const password = val('irctc-password') || val('irctc-password');
  if (!username) {
    toast('Enter ID');
    return;
  }
  if (!password) {
    toast('Enter password');
    return;
  }
  const saved = await window.ocean.saveCredential({ name: username, username, password });
  state.selectedCredentialId = saved.id;
  await window.ocean?.setUiState?.({ selectedCredentialId: saved.id });
  setVal('irctc-login', '');
  setVal('irctc-password', '');
  setVal('irctc-login', '');
  setVal('irctc-password', '');
  toast(`Added: ${username}`);
  await refreshLists();
}

async function savePayment() {
  const method = val('paymentMethod').trim();
  if (!method) {
    toast('Gateway select karo');
    return;
  }
  const saved = await window.ocean.savePayment({
    id: state.selectedPaymentId || undefined,
    name: method,
    paymentMethod: method,
    backupPaymentMethod: val('backupPaymentMethod'),
    vpa: paymentNeedsVpa(method) ? val('vpa').trim() : '',
  });
  state.selectedPaymentId = saved.id;
  await window.ocean?.setUiState?.({ selectedPaymentId: saved.id });
  toast(`Saved: ${method}`);
  await refreshLists();
}

async function startRun() {
  const credId = val('credentialSelect') || state.selectedCredentialId;
  const payId = val('paymentSelect') || state.selectedPaymentId;
  if (!state.selectedJourneyId || !credId || !payId) {
    toast('Journey save/select + ID + Payment chuno');
    return;
  }
  const mode = val('runMode') || 'direct';
  const res = await window.ocean.startRun({
    journeyId: state.selectedJourneyId,
    credentialId: credId,
    paymentId: payId,
    mode,
  });
  if (!res?.ok) {
    toast(res?.error || 'Launch failed');
  }
}

async function solveApkCaptchaAuto(capB64) {
  if (!capB64) return { answer: '', err: 'Captcha empty' };

  try {
    if (window.ErailOCR && typeof window.ErailOCR.solveAnswer === 'function') {
      if (!window.ErailOCR.ready && typeof window.ErailOCR.init === 'function') {
        await window.ErailOCR.init();
      }
      const dataUrl = capB64.startsWith('data:image')
        ? capB64
        : `data:image/png;base64,${capB64}`;
      const r = await window.ErailOCR.solveAnswer(dataUrl);
      if (r && r.answer !== undefined && r.answer !== null && String(r.answer).trim() !== '') {
        return { answer: String(r.answer).trim(), err: '' };
      }
    }
  } catch (e) {
    return { answer: '', err: String(e?.message || e || 'OCR failed').slice(0, 40) };
  }

  try {
    const tc = await window.ocean?.getTrueCaptcha?.();
    if (tc && tc.userId && tc.apiKey) {
      const tcRes = await fetch('https://api.apitruecaptcha.org/one/gettext', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userid: tc.userId, apikey: tc.apiKey, data: capB64 }),
      });
      const tcJson = await tcRes.json();
      if (tcJson && tcJson.result) {
        return { answer: String(tcJson.result).trim(), err: '' };
      }
    }
  } catch (_) {}

  return { answer: '', err: 'ErailOCR not loaded' };
}

function parseApkErailTrains(rawText, isoDate) {
  const parts = String(rawText || '').trim().split('^');
  const dObj = isoDate ? new Date(`${isoDate}T12:00:00`) : null;
  const dow = dObj && !Number.isNaN(dObj.getTime()) ? (dObj.getDay() + 6) % 7 : -1;
  const out = [];

  for (const rec of parts.slice(1)) {
    const row = rec.trim();
    if (!row) continue;
    const f = row.split('~');
    if (f.length < 12) continue;
    const trainNo = (f[0] || '').trim();
    const name = (f[1] || '').trim();
    const boardCode = (f[7] || '').trim();
    const alightCode = (f[9] || '').trim();
    const depart = (f[10] || '').trim().replace(/\./g, ':');
    const arrive = (f[11] || '').trim().replace(/\./g, ':');
    const daysBits = f.length > 13 && /^[01]{7}$/.test(f[13] || '') ? f[13] : '';
    if (dow >= 0 && daysBits && daysBits[dow] !== '1') continue;

    const classes = [...new Set((row.match(/\b(1A|2A|3A|3E|SL|2S|CC|FC)\b/g) || []))];
    if (trainNo && name) {
      out.push({ trainNo, name, boardCode, alightCode, depart, arrive, classes });
    }
  }
  return out;
}

function applyApkPickedTrainToForm() {
  if (!apkPickedTrain) {
    toast('Pehle koi class select karo');
    return;
  }
  const chosenQuota = document.querySelector('input[name="apk_search_quota"]:checked')?.value || 'TQ';
  setVal('train-no', `${apkPickedTrain.trainNo} - ${apkPickedTrain.name}`);
  const clsSel = document.getElementById('journey-class-input');
  if (clsSel && apkPickedTrain.classCode) clsSel.value = apkPickedTrain.classCode;
  const qSel = document.getElementById('quota-input');
  if (qSel) qSel.value = chosenQuota;
  if (apkPickedTrain.boardCode) setStationInput('from-station-input', apkPickedTrain.boardCode);
  if (apkPickedTrain.alightCode) setStationInput('destination-station-input', apkPickedTrain.alightCode);
  updateAutoTicketName();
  const modal = document.getElementById('trainSearchModal');
  if (modal) modal.style.display = 'none';
  toast(`Applied: ${apkPickedTrain.trainNo} (${apkPickedTrain.classCode} · ${chosenQuota})`);
}

async function checkApkSeatAvailability() {
  const seatBox = document.getElementById('apkSeatStatusBox');
  const fareBox = document.getElementById('apkFareBox');
  const applyBtn = document.getElementById('apkAvlSelectBtn');
  if (!apkPickedTrain) return;

  const chosenQuota = document.querySelector('input[name="apk_search_quota"]:checked')?.value || 'TQ';
  if (seatBox) {
    seatBox.textContent = 'Auto checking...';
    seatBox.style.color = '#fbbf24';
  }
  if (fareBox) {
    fareBox.textContent = 'Checking...';
    fareBox.style.color = '#94a3b8';
  }
  if (applyBtn) {
    applyBtn.textContent = `Apply ${apkPickedTrain.classCode} (${chosenQuota})`;
  }

  const dParts = String(apkPickedTrain.date || '').split('-');
  const apiDate = dParts.length === 3 ? `${dParts[2]}-${dParts[1]}-${dParts[0]}` : apkPickedTrain.date;
  const hasNative = Boolean(window.OceanBridge && typeof window.OceanBridge.fetchAvailabilityJson === 'function');

  let lastErr = 'Not Available';

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      let capB64 = '';
      if (hasNative) {
        const capRes = JSON.parse(
          window.OceanBridge.fetchAvailabilityJson(JSON.stringify({ step: 'captcha' })) || '{}'
        );
        if (!capRes.ok) throw new Error(capRes.error || 'Captcha fetch failed');
        capB64 = String(capRes.captchaBase64 || '');
      } else {
        await fetch('https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?lang=en', {
          credentials: 'include',
        });
        const capResp = await fetch(`https://www.indianrail.gov.in/enquiry/captchaDraw.png?${Date.now()}_${attempt}`, {
          credentials: 'include',
        });
        if (!capResp.ok) throw new Error(`Captcha HTTP ${capResp.status}`);
        const capBlob = await capResp.blob();
        capB64 = await new Promise((resolve) => {
          const r = new FileReader();
          r.onloadend = () => resolve(String(r.result || '').split(',')[1] || '');
          r.readAsDataURL(capBlob);
        });
      }

      const solved = await solveApkCaptchaAuto(capB64);
      if (!solved.answer) {
        lastErr = solved.err || 'ErailOCR not loaded';
        break;
      }

      let rawBody = '';
      if (hasNative) {
        const avlRes = JSON.parse(
          window.OceanBridge.fetchAvailabilityJson(
            JSON.stringify({
              step: 'availability',
              captcha: solved.answer,
              trainNo: apkPickedTrain.trainNo,
              dt: apiDate,
              sourceStation: apkPickedTrain.boardCode,
              destinationStation: apkPickedTrain.alightCode,
              classc: apkPickedTrain.classCode,
              quota: chosenQuota,
              traintype: 'EXP',
            })
          ) || '{}'
        );
        rawBody = String(avlRes.body || '');
        if (!avlRes.ok && !rawBody) throw new Error(avlRes.error || 'Availability HTTP error');
      } else {
        const params = new URLSearchParams({
          inputCaptcha: solved.answer,
          inputPage: 'TBIS_CALL_FOR_FARE',
          trainNo: apkPickedTrain.trainNo,
          dt: apiDate,
          sourceStation: apkPickedTrain.boardCode,
          destinationStation: apkPickedTrain.alightCode,
          classc: apkPickedTrain.classCode,
          quota: chosenQuota,
          traintype: 'EXP',
          language: 'en',
          _: String(Date.now()),
        });
        const avlResp = await fetch(`https://www.indianrail.gov.in/enquiry/CommonCaptcha?${params.toString()}`, {
          credentials: 'include',
        });
        rawBody = await avlResp.text();
      }

      let data = {};
      try {
        data = JSON.parse(rawBody);
      } catch (_) {
        throw new Error(rawBody.replace(/<[^>]+>/g, ' ').trim().slice(0, 45) || 'Invalid response');
      }

      const errMsg = String(data?.errorMessage || '').trim();
      if (errMsg && /invalid captcha|wrong captcha|captcha not matched|session/i.test(errMsg)) {
        lastErr = errMsg;
        continue;
      }

      let status = errMsg || 'Not Available';
      let fare = data?.totalFare ?? data?.fare ?? '';

      if (Array.isArray(data?.avlDayList) && data.avlDayList.length > 0) {
        const hit = data.avlDayList.find((d) => d.availablityDate === apkPickedTrain.date) || data.avlDayList[0];
        if (hit?.availablityStatus) status = hit.availablityStatus;
        if ((fare === '' || fare == null) && hit?.totalFare != null) fare = hit.totalFare;
      }

      const up = String(status).toUpperCase();
      if (seatBox) {
        seatBox.textContent = status;
        seatBox.style.color = up.includes('AVAILABLE')
          ? '#4ade80'
          : (up.includes('WL') || up.includes('RAC'))
            ? '#fbbf24'
            : '#f87171';
      }
      if (fareBox) {
        fareBox.textContent = fare !== '' && fare != null ? `Rs. ${fare}` : 'N/A';
        fareBox.style.color = '#2dd4bf';
      }
      return;
    } catch (e) {
      lastErr = String(e?.message || 'Fetch error').slice(0, 45);
    }
  }

  if (seatBox) {
    seatBox.textContent = lastErr;
    seatBox.style.color = '#f87171';
  }
  if (fareBox) {
    fareBox.textContent = '—';
    fareBox.style.color = '#94a3b8';
  }
}

async function openApkTrainSearch(ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  const from = stationCodeShort(val('from-station-input'));
  const to = stationCodeShort(val('destination-station-input'));
  const date = val('journey-date').trim();

  if (!from || !to || !date) {
    toast('Pehle FROM, TO aur DATE bharo');
    return;
  }

  apkPickedTrain = null;
  const modal = document.getElementById('trainSearchModal');
  const titleEl = document.getElementById('trainSearchTitle');
  const listEl = document.getElementById('trainSearchList');
  const actionBtn = document.getElementById('apkAvlSelectBtn');
  const seatBox = document.getElementById('apkSeatStatusBox');
  const fareBox = document.getElementById('apkFareBox');
  if (!modal || !listEl) return;

  if (seatBox) {
    seatBox.textContent = '—';
    seatBox.style.color = '#e2e8f0';
  }
  if (fareBox) {
    fareBox.textContent = '—';
    fareBox.style.color = '#2dd4bf';
  }
  if (actionBtn) {
    actionBtn.textContent = 'Apply to Form';
    actionBtn.onclick = applyApkPickedTrainToForm;
  }

  modal.style.display = 'block';
  if (titleEl) titleEl.textContent = `${from} → ${to} · ${date}`;
  listEl.innerHTML = '<div style="padding:10px;color:#94a3b8;">Trains load ho rahi hain...</div>';

  try {
    const url = `https://erail.in/rail/getTrains.aspx?Station_From=${encodeURIComponent(from)}&Station_To=${encodeURIComponent(to)}&DataSource=0&Language=0&Cache=true`;
    let txt = '';
    if (window.OceanBridge && typeof window.OceanBridge.fetchAvailabilityJson === 'function') {
      const res = JSON.parse(
        window.OceanBridge.fetchAvailabilityJson(JSON.stringify({ step: 'get', url })) || '{}'
      );
      if (res.ok && res.body) txt = res.body;
    }
    if (!txt) {
      const resp = await fetch(url);
      txt = await resp.text();
    }

    const trains = parseApkErailTrains(txt, date);
    if (!trains.length) {
      listEl.innerHTML = '<div style="padding:10px;color:#f87171;">Is date par koi train nahi mili.</div>';
      return;
    }

    listEl.innerHTML = '';
    trains.forEach((tr) => {
      const card = document.createElement('div');
      card.style.cssText =
        'padding:10px;border:1px solid rgba(45,160,170,0.28);border-radius:10px;background:rgba(5,16,30,0.85);display:grid;gap:6px;';
      const clsBtns = (tr.classes.length ? tr.classes : ['SL', '3A', '2A'])
        .map(
          (c) =>
            `<button type="button" class="btn btn-sm btn-secondary apk-pick-cls" data-no="${tr.trainNo}" data-name="${tr.name}" data-from="${tr.boardCode}" data-to="${tr.alightCode}" data-cls="${c}">${c}</button>`
        )
        .join(' ');
      card.innerHTML = `
        <div style="font-weight:700;color:#fff;font-size:12px;">${tr.trainNo} · ${tr.name}</div>
        <div style="font-size:11px;color:#94a3b8;">${tr.boardCode} (${tr.depart}) → ${tr.alightCode} (${tr.arrive})</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">${clsBtns}</div>
      `;
      listEl.appendChild(card);
    });

    listEl.querySelectorAll('.apk-pick-cls').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        listEl.querySelectorAll('.apk-pick-cls').forEach((b) => {
          b.style.background = '';
          b.style.color = '';
        });
        btn.style.background = '#0e6b7a';
        btn.style.color = '#fff';

        apkPickedTrain = {
          trainNo: btn.dataset.no || '',
          name: btn.dataset.name || '',
          boardCode: btn.dataset.from || from,
          alightCode: btn.dataset.to || to,
          classCode: btn.dataset.cls || '',
          date,
        };
        checkApkSeatAvailability();
      });
    });

    document.querySelectorAll('input[name="apk_search_quota"]').forEach((r) => {
      r.onchange = () => {
        if (apkPickedTrain) checkApkSeatAvailability();
      };
    });
  } catch (e) {
    listEl.innerHTML = `<div style="padding:10px;color:#f87171;">Error: ${e.message || e}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  buildPassengerRows();
  ensureDefaultJourneyDate();
  syncVpaFieldVisibility();

  try {
    if (window.OceanStations?.initStationAutocomplete) {
      await window.OceanStations.initStationAutocomplete();
    }
  } catch (_) {}

  try {
    const ui = (await window.ocean?.getUiState?.()) || {};
    state.selectedJourneyId = ui.selectedJourneyId || null;
    state.selectedCredentialId = ui.selectedCredentialId || null;
    state.selectedPaymentId = ui.selectedPaymentId || null;

    if (state.selectedJourneyId) {
      const j = await window.ocean?.getProfile?.({ kind: 'journeys', id: state.selectedJourneyId });
      if (j) fillJourneyEditor(j);
    }
    if (state.selectedPaymentId) {
      const p = await window.ocean?.getProfile?.({ kind: 'payments', id: state.selectedPaymentId });
      if (p) {
        setVal('paymentMethod', p.paymentMethod || 'IRCUPIID');
        setVal('backupPaymentMethod', p.backupPaymentMethod || '');
        setVal('vpa', p.vpa || '');
        syncVpaFieldVisibility();
      }
    }

    await refreshLists();
    const hist = await window.ocean?.listHistory?.();
    renderHistory(hist?.items || []);
  } catch (_) {}

  document.getElementById('search-trains-btn')?.addEventListener('click', openApkTrainSearch);
  document.getElementById('closeTrainSearchBtn')?.addEventListener('click', () => {
    const modal = document.getElementById('trainSearchModal');
    if (modal) modal.style.display = 'none';
  });
  document.getElementById('saveJourneyBtn')?.addEventListener('click', saveJourney);
  document.getElementById('saveCredentialBtn')?.addEventListener('click', saveCredential);
  document.getElementById('savePaymentBtn')?.addEventListener('click', savePayment);
  document.getElementById('startRunBtn')?.addEventListener('click', startRun);
  document.getElementById('paymentMethod')?.addEventListener('change', syncVpaFieldVisibility);

  document.getElementById('deletePaymentBtn')?.addEventListener('click', async () => {
    if (!state.selectedPaymentId) return;
    await window.ocean?.deleteProfile?.('payments', state.selectedPaymentId);
    state.selectedPaymentId = null;
    await refreshLists();
    toast('Payment deleted');
  });

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'search-trains') {
      await openApkTrainSearch(e);
    } else if (action === 'book-open') {
      clearJourneyEditor();
      activateModalLocal('book');
    } else if (action === 'open-tickets') {
      await refreshLists();
      activateModalLocal('tickets');
    } else if (action === 'open-accounts') {
      await refreshLists();
      activateModalLocal('accounts');
    } else if (action === 'open-payment') {
      await refreshLists();
      activateModalLocal('payment');
    } else if (action === 'open-history') {
      const h = await window.ocean?.listHistory?.();
      renderHistory(h?.items || []);
      activateModalLocal('history');
    } else if (action === 'add-passenger') {
      addPassengerRow();
    } else if (action === 'remove-passenger') {
      removePassengerRow(btn.dataset.index);
    } else if (action === 'random-mobile') {
      setVal('mobileNumber', '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'));
    } else if (action === 'book-swap') {
      const a = val('from-station-input');
      const b = val('destination-station-input');
      setStationInput('from-station-input', b);
      setStationInput('destination-station-input', a);
      updateAutoTicketName();
    } else if (action === 'ticket-open') {
      await window.ocean?.openTicketPanel?.(btn.dataset.id);
    } else if (action === 'ticket-edit') {
      const j = await window.ocean?.getProfile?.({ kind: 'journeys', id: btn.dataset.id });
      if (j) {
        fillJourneyEditor(j);
        activateModalLocal('book');
      }
    } else if (action === 'ticket-delete') {
      await window.ocean?.deleteProfile?.('journeys', btn.dataset.id);
      if (state.selectedJourneyId === btn.dataset.id) clearJourneyEditor();
      await refreshLists();
    } else if (action === 'history-clear') {
      await window.ocean?.clearHistory?.();
      renderHistory([]);
    }
  });
});
