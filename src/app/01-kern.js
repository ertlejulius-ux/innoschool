/* InnoSchool Einsatzplanung – Oberfläche: Kern */
'use strict';
const L = window.ISLogic;

// ---------------------------------------------------------------------------
// Helfer
// ---------------------------------------------------------------------------
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const att = esc;
const werte = (m) => (m ? Object.values(m) : []);
const heute = () => L.wienJetzt().datum;
const jetztIso = () => new Date().toISOString();
const sortTermine = (a, b) => (a.datum + a.beginn < b.datum + b.beginn ? -1 : a.datum + a.beginn > b.datum + b.beginn ? 1 : 0);
const fd = (d, art) => L.fmtDatum(d, art);
const zeit = (t) => (t ? t.beginn + '–' + t.ende : '');
function zufall(n) {
  const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  let s = '';
  for (let i = 0; i < n; i++) s += a[b[i] % a.length];
  return s;
}
function neueId() {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const b = new Uint8Array(15);
  crypto.getRandomValues(b);
  let s = '';
  for (let i = 0; i < 15; i++) s += a[b[i] % a.length];
  return s;
}
function speicher(key, wert) {
  try {
    if (wert === undefined) return localStorage.getItem(key);
    if (wert === null) localStorage.removeItem(key);
    else localStorage.setItem(key, wert);
  } catch (e) { /* privater Modus o. Ä. */ }
  return null;
}
function formDaten(form) {
  const o = {};
  const fdata = new FormData(form);
  for (const [k, v] of fdata.entries()) {
    if (k.endsWith('[]')) { const n = k.slice(0, -2); (o[n] = o[n] || []).push(v); }
    else o[k] = typeof v === 'string' ? v : v;
  }
  $$('input[type=checkbox][data-bool]', form).forEach((c) => { o[c.name] = c.checked; });
  $$('[data-liste]', form).forEach((el) => { if (!(el.dataset.liste in o)) o[el.dataset.liste] = []; });
  return o;
}
function opt(wert, text, gewaehlt) { return `<option value="${att(wert)}"${String(wert) === String(gewaehlt) ? ' selected' : ''}>${esc(text)}</option>`; }
function kopierLink(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } finally { ta.remove(); }
  return Promise.resolve();
}
function download(name, inhalt, typ) {
  const blob = inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: typ || 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function groesse(b) { b = +b || 0; return b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : b > 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'; }

// ---------------------------------------------------------------------------
// Datenanbindung: Demo (Browser) oder Server (PocketBase)
// ---------------------------------------------------------------------------
const Demo = {
  name: 'demo',
  key: 'innoschool-demo-v1',
  db: null,
  init() {
    try { const raw = speicher(this.key); if (raw) this.db = JSON.parse(raw); } catch (e) { this.db = null; }
    if (!this.db || !this.db.personen) this.zuruecksetzen(false);
    if (!this.db.demoTokens) this.db.demoTokens = {};
    const gewaehlt = speicher('innoschool-demo-person');
    if (!gewaehlt || !this.db.personen[gewaehlt]) {
      const anna = werte(this.db.personen).find((p) => p.rolle === 'organisation');
      speicher('innoschool-demo-person', anna ? anna.id : '');
    }
  },
  zuruecksetzen(laden) {
    this.db = L.demoDaten(heute(), this.ctx(null));
    this.db.demoTokens = {};
    this.speichern();
    const anna = werte(this.db.personen).find((p) => p.rolle === 'organisation');
    speicher('innoschool-demo-person', anna ? anna.id : '');
    if (laden) location.hash = '#/start';
  },
  speichern() {
    try { localStorage.setItem(this.key, JSON.stringify(this.db)); }
    catch (e) { toast('Speichern im Browser nicht möglich – vielleicht ist der Speicher voll. Große Demo-Dateien löschen hilft.', 'fehler'); }
  },
  ctx(actor) { return { actor, jetzt: jetztIso(), neueId, zufall, appUrl: location.href.split('#')[0].replace(/\/$/, ''), demo: true }; },
  actor() { const p = this.db.personen[speicher('innoschool-demo-person')]; return p ? { person: p } : null; },
  async angemeldet() { return !!this.actor(); },
  async zustand() { return L.zustand(this.db, this.actor(), { jetzt: jetztIso() }); },
  ausfuehrenMit(actor, aktion, daten) {
    const sicherung = JSON.stringify(this.db);
    try {
      const r = L.ausfuehren(this.db, aktion, daten, this.ctx(actor));
      this.effekte(r.effekte);
      this.tokensMerken(r.ergebnis);
      this.speichern();
      return r.ergebnis;
    } catch (e) {
      this.db = JSON.parse(sicherung);
      throw e;
    }
  },
  async aktion(aktion, daten) { return this.ausfuehrenMit(this.actor(), aktion, daten); },
  tokensMerken(erg) {
    const nachrichten = (erg && erg.nachrichten) || (erg && erg.link ? [erg] : []);
    nachrichten.forEach((n) => { if (n.link && n.person) this.db.demoTokens[n.person] = n.link.split('/#/e/')[1]; });
  },
  effekte(liste) {
    (liste || []).forEach((e) => {
      if (e.typ === 'mail') {
        L.ausfuehren(this.db, 'system.mailErgebnis', { nachricht: e.nachricht, ok: true }, this.ctx({ system: true }));
        if (e.text) {
          const m = e.text.match(/#\/e\/([\w-]{20,})/);
          const n = this.db.nachrichten[e.nachricht];
          if (m && n) this.db.demoTokens[n.person] = m[1];
        }
      } else if (e.typ === 'dateien.freigabe') {
        werte(this.db.dateien).forEach((d) => { if (d.material === e.material) d.team = e.team; });
      } else if (e.typ === 'dateien.loeschen') {
        werte(this.db.dateien).forEach((d) => { if (d.material === e.material) delete this.db.dateien[d.id]; });
      }
    });
  },
  async einladung(token) {
    const v = L.einladungAnsicht(this.db, token, { jetzt: jetztIso() });
    L.einladungGeoeffnet(this.db, token, this.ctx(null));
    this.speichern();
    return v;
  },
  async einladungAktion(token, aktion, daten) {
    const actor = L.actorAusEinladung(this.db, token, jetztIso());
    return this.ausfuehrenMit(actor, aktion, daten);
  },
  async hochladen(materialId, datei, notiz) {
    if (datei.size > 3 * 1024 * 1024) throw L.IsFehler('zu_gross', 'Im Demo-Modus sind Dateien bis 3 MB möglich (im Echtbetrieb bis 100 MB).');
    const dataUrl = await new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = nein; r.readAsDataURL(datei); });
    return this.aktion('datei.hinzufuegen', { material: materialId, name: datei.name, groesse: datei.size, typ: datei.type, dataUrl, notiz });
  },
  async dateiUrl(d) { return d.dataUrl; },
  kalenderUrl() { return ''; },
  kalenderLaden() {
    const a = this.actor();
    download('innoschool-einsaetze.ics', L.icsFuer(this.db, a.person.id, jetztIso()), 'text/calendar');
  },
  abmelden() { location.hash = '#/start'; }
};

const Server = {
  name: 'server',
  token: speicher('innoschool-token') || '',
  async anfrage(methode, pfad, body, ohneAuth) {
    const opts = { method: methode, headers: {} };
    if (this.token && !ohneAuth) opts.headers.Authorization = this.token;
    if (body instanceof FormData) opts.body = body;
    else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let res;
    try { res = await fetch(pfad, opts); }
    catch (e) { throw L.IsFehler('offline', 'Keine Verbindung zum Server. Bitte Internetverbindung prüfen.'); }
    const typ = res.headers.get('content-type') || '';
    const daten = typ.includes('json') ? await res.json().catch(() => ({})) : await res.text();
    if (!res.ok) {
      if (res.status === 401 && !ohneAuth && this.token) { this.token = ''; speicher('innoschool-token', null); }
      const d = typeof daten === 'object' ? daten : {};
      const feldFehler = d.data && typeof d.data === 'object' ? Object.values(d.data).map((x) => x && x.message).filter(Boolean).join(' ') : '';
      throw L.IsFehler(d.code || (res.status === 401 ? 'abgemeldet' : 'server'), d.nachricht || feldFehler || d.message || ('Serverfehler ' + res.status), d.details || null);
    }
    return daten;
  },
  async status() { return this.anfrage('GET', '/api/is/status', undefined, true); },
  async angemeldet() { return !!this.token; },
  async anmeldenPasswort(email, passwort) {
    const r = await this.anfrage('POST', '/api/collections/users/auth-with-password', { identity: email, password: passwort }, true);
    this.token = r.token; speicher('innoschool-token', r.token);
  },
  async codeAnfordern(email) { return this.anfrage('POST', '/api/collections/users/request-otp', { email }, true); },
  async anmeldenCode(otpId, code) {
    const r = await this.anfrage('POST', '/api/collections/users/auth-with-otp', { otpId, password: code }, true);
    this.token = r.token; speicher('innoschool-token', r.token);
  },
  async passwortVergessen(email) { return this.anfrage('POST', '/api/collections/users/request-password-reset', { email }, true); },
  async einrichten(daten) { return this.anfrage('POST', '/api/is/setup', daten, true); },
  async zustand() { return this.anfrage('GET', '/api/is/state'); },
  async aktion(aktion, daten) { const r = await this.anfrage('POST', '/api/is/action', { aktion, daten }); return r.ergebnis; },
  async einladung(token) { return this.anfrage('GET', '/api/is/einladung/' + encodeURIComponent(token), undefined, true); },
  async einladungAktion(token, aktion, daten) { const r = await this.anfrage('POST', '/api/is/einladung/' + encodeURIComponent(token), { aktion, daten }, true); return r.ergebnis; },
  async hochladen(materialId, datei, notiz) {
    if (datei.size > 100 * 1024 * 1024) throw L.IsFehler('zu_gross', 'Dateien bis 100 MB sind möglich.');
    const m = S.daten.materialien[materialId];
    const version = werte(S.daten.dateien).filter((d) => d.material === materialId).reduce((mx, d) => Math.max(mx, +d.version || 0), 0) + 1;
    const f = new FormData();
    f.append('material', materialId);
    f.append('version', String(version));
    f.append('notiz', notiz || '');
    f.append('team', m && m.team ? 'true' : 'false');
    f.append('datei', datei, datei.name);
    return this.anfrage('POST', '/api/collections/dateien/records', f);
  },
  async dateiUrl(d) {
    const r = await this.anfrage('POST', '/api/files/token');
    return '/api/files/dateien/' + encodeURIComponent(d.id) + '/' + encodeURIComponent(d.name) + '?download=1&token=' + encodeURIComponent(r.token);
  },
  kalenderUrl() { return S.daten && S.daten.meinIcsToken ? location.origin + '/api/is/kalender/' + S.daten.meinIcsToken + '.ics' : ''; },
  kalenderLaden() { const u = this.kalenderUrl(); if (u) location.href = u; },
  abmelden() { this.token = ''; speicher('innoschool-token', null); location.hash = '#/start'; }
};

// ---------------------------------------------------------------------------
// Zustand der Oberfläche
// ---------------------------------------------------------------------------
const S = {
  backend: null,
  daten: null,
  route: { pfad: ['start'], q: {} },
  ui: {
    kal: { ansicht: 'monat', monat: '', woche: '', person: '', schule: '', besetzung: '', vergangen: false, auswahl: new Set() },
    projekte: 'board',
    materialSuche: '', materialKategorie: '',
    postausgang: 'vorgemerkt',
    menue: false
  },
  einladungToken: '',
  setup: null
};
const istOrg = () => S.daten && S.daten.rolle === 'organisation';
const ich = () => (S.daten ? S.daten.personen[S.daten.ich] : null);
const person = (id) => (S.daten && S.daten.personen[id]) || null;
const pname = (id) => { const p = person(id); return p ? p.name : '–'; };
const schuleZuTermin = (t) => { const b = S.daten.buchungen && S.daten.buchungen[t.buchung]; return b ? S.daten.schulen[b.schule] : null; };
const formatName = (id) => { const f = S.daten.formate[id]; return f ? f.name : ''; };
function terminTitel(t) {
  if (t.titel) return t.titel;
  const s = schuleZuTermin(t);
  return formatName(t.format) + (s ? ' · ' + s.name : '') + (t.klasse ? ' ' + t.klasse : '');
}
function besetzung(t) { return L.besetzungVon(S.daten, t); }
function chip(t) {
  const b = besetzung(t);
  const info = L.BESETZUNG[b.status];
  const zahl = b.status === 'abgesagt' ? '' : ' · ' + b.bestaetigt + '/' + b.benoetigt;
  return `<span class="chip b-${b.status}"><span aria-hidden="true">${info.symbol}</span> ${esc(info.text)}${zahl}</span>`;
}
function einsatzChip(status) {
  const farbe = { bestaetigt: 'gruen', zugeteilt: 'blau', interessiert: 'blau', eingeladen: 'neutral', kann_nicht: 'neutral', nicht_beruecksichtigt: 'neutral', zurueckgezogen: 'rot' }[status] || 'neutral';
  return `<span class="chip ${farbe}">${esc(L.EINSATZ_STATUS[status] || status)}</span>`;
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
function routeLesen() {
  const h = (location.hash || '#/start').replace(/^#\/?/, '');
  const [pfadTeil, query] = h.split('?');
  const q = {};
  if (query) query.split('&').forEach((kv) => { const [k, v] = kv.split('='); if (k) q[decodeURIComponent(k)] = decodeURIComponent((v || '').replace(/\+/g, ' ')); });
  const pfad = pfadTeil.split('/').filter(Boolean).map(decodeURIComponent);
  S.route = { pfad: pfad.length ? pfad : ['start'], q };
}
function geh(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function link(pfad, q) {
  const qs = q ? Object.keys(q).filter((k) => q[k] !== '' && q[k] !== undefined && q[k] !== null).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(q[k])).join('&') : '';
  return '#/' + pfad + (qs ? '?' + qs : '');
}

// ---------------------------------------------------------------------------
// Rückmeldungen
// ---------------------------------------------------------------------------
function toast(text, typ) {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast' + (typ ? ' ' + typ : '');
  t.textContent = text;
  box.appendChild(t);
  setTimeout(() => t.remove(), typ === 'fehler' ? 7000 : 3800);
}
function dialog(inhalt, opts) {
  schliessen();
  const d = document.createElement('dialog');
  d.id = 'dlg';
  d.innerHTML = `<div class="dlg">${inhalt}</div>`;
  if (opts && opts.breit) d.style.width = 'min(860px, calc(100vw - 24px))';
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.showModal();
  const erstes = $('input:not([type=hidden]):not([type=checkbox]), select, textarea', d);
  if (erstes && !(opts && opts.keinFokus)) erstes.focus();
  return d;
}
function schliessen() { const d = $('#dlg'); if (d) d.close(); }
function dlgKopf(titel) { return `<div class="dlg-kopf"><h2>${esc(titel)}</h2><button class="k leise-k klein-k" data-a="schliessen" aria-label="Schließen">✕</button></div>`; }
function bestaetigen(titel, text, knopf, gefahr) {
  return new Promise((ok) => {
    const d = dialog(`${dlgKopf(titel)}<p>${text}</p><div class="aktionen"><button class="k" data-a="schliessen">Abbrechen</button><button class="k ${gefahr ? 'gefahr' : 'primaer'}" id="dlg-ja">${esc(knopf || 'OK')}</button></div>`, { keinFokus: true });
    let antwort = false;
    $('#dlg-ja', d).addEventListener('click', () => { antwort = true; d.close(); });
    d.addEventListener('close', () => ok(antwort));
  });
}
function fehlerZeigen(e) {
  console.error(e);
  if (e && e.code === 'veraltet') {
    dialog(`${dlgKopf('Inzwischen geändert')}<p>${esc(e.message)}</p><p class="klein leise">Deine Eingaben wurden nicht gespeichert, damit nichts überschrieben wird.</p><div class="aktionen"><button class="k primaer" data-a="neu-laden">Neu laden</button></div>`);
    return;
  }
  toast((e && e.message) || 'Es ist ein Fehler aufgetreten.', 'fehler');
}

// Aktion ausführen, neu laden, rendern
async function tu(aktion, daten, okText) {
  try {
    const r = await S.backend.aktion(aktion, daten);
    await neuLaden();
    if (okText) toast(typeof okText === 'function' ? okText(r) : okText);
    return r;
  } catch (e) {
    fehlerZeigen(e);
    if (e && e.code === 'abgemeldet') { S.daten = null; render(); }
    return null;
  }
}
async function neuLaden() {
  S.daten = await S.backend.zustand();
  render();
}

// ---------------------------------------------------------------------------
// Ereignisse (Delegation)
// ---------------------------------------------------------------------------
const AKT = {};   // Klick-Aktionen: data-a="name"
const FORM = {};  // Formulare: data-form="name"
const AEND = {};  // Änderungen: data-change="name"

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el) return;
  const fn = AKT[el.dataset.a];
  if (!fn) return;
  ev.preventDefault();
  Promise.resolve(fn(el, ev)).catch(fehlerZeigen);
});
document.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form[data-form]');
  if (!form) return;
  ev.preventDefault();
  const fn = FORM[form.dataset.form];
  if (!fn) return;
  const knopf = form.querySelector('[type=submit]');
  if (knopf) knopf.disabled = true;
  Promise.resolve(fn(formDaten(form), form, ev.submitter)).catch(fehlerZeigen).finally(() => { if (knopf && document.contains(knopf)) knopf.disabled = false; });
});
document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-change]');
  if (!el) return;
  const fn = AEND[el.dataset.change];
  if (fn) Promise.resolve(fn(el, ev)).catch(fehlerZeigen);
});

AKT['schliessen'] = () => schliessen();
AKT['neu-laden'] = async () => { schliessen(); await neuLaden(); };
AKT['menue'] = () => { S.ui.menue = !S.ui.menue; render(); };
AKT['abmelden'] = () => { S.backend.abmelden(); S.daten = null; render(); };
AKT['kopieren'] = async (el) => {
  const quelle = el.dataset.text !== undefined ? el.dataset.text : ($(el.dataset.von) ? $(el.dataset.von).textContent : '');
  await kopierLink(quelle);
  toast('In die Zwischenablage kopiert.');
};
AKT['kalender-abo'] = () => {
  const url = S.backend.kalenderUrl();
  if (!url) { S.backend.kalenderLaden(); return; }
  dialog(`${dlgKopf('Einsätze im Handykalender')}
    <p>Diesen persönlichen Link im Kalender als <b>Kalender-Abo</b> (Abonnement per URL) hinzufügen. Bestätigte Einsätze erscheinen dann automatisch.</p>
    <div class="vorschau" id="ics-link">${esc(url)}</div>
    <p class="klein leise">Den Link nicht weitergeben. Bei Bedarf kannst du ihn erneuern; der alte hört dann auf zu funktionieren.</p>
    <div class="aktionen"><button class="k" data-a="ics-neu">Link erneuern</button><a class="k" href="${att(url.replace(/^https?:/, 'webcal:'))}">Im Kalender öffnen</a><button class="k primaer" data-a="kopieren" data-von="#ics-link">Link kopieren</button></div>`);
};
AKT['ics-neu'] = async () => { await tu('person.icsNeu', {}, 'Neuer Kalender-Link erstellt.'); AKT['kalender-abo'](); };

// ---------------------------------------------------------------------------
// Rendern
// ---------------------------------------------------------------------------
const ANSICHTEN_ORG = {};
const ANSICHTEN_TEAM = {};

// Einfache Symbole (eigene Zeichnungen, keine externen Dateien)
const IKONEN = {
  start: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  kalender: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  ausschreiben: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
  post: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 7 9-7"/>',
  mehr: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  offen: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4z"/><path d="M10 21h4"/>',
  einsaetze: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  material: '<path d="M4 4h10a4 4 0 014 4v12H8a4 4 0 01-4-4z"/><path d="M4 16a4 4 0 014-4h10"/>',
  aufgaben: '<path d="M9 6h12M9 12h12M9 18h12"/><path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>'
};
function ikon(name) { return `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${IKONEN[name] || ''}</svg>`; }

// App-Installation (Startbildschirm) – Hinweis nur auf Handys, solange noch nicht installiert
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); S.installEvent = ev; });
function installHinweis() {
  const ua = navigator.userAgent || '';
  const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  if (standalone || speicher('innoschool-install-weg') || !/Android|iPhone|iPad|iPod/i.test(ua)) return '';
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const text = S.installEvent ? 'Mit einem Tipp als App auf den Startbildschirm – schneller geöffnet, ohne Adressleiste.'
    : ios ? 'Tippe unten auf „Teilen“ und wähle „Zum Home-Bildschirm“.'
      : 'Tippe oben im Browser auf das Menü (⋮) und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.';
  return `<div class="hinweis info"><span style="display:flex;flex-direction:column;gap:2px;flex:1 1 200px"><b>Als App installieren</b><span class="klein">${text}</span></span>
    <span class="zeile">${S.installEvent ? '<button class="k primaer klein-k" data-a="install">Installieren</button>' : ''}<button class="k leise-k klein-k" data-a="install-weg">Ausblenden</button></span></div>`;
}
AKT['install'] = async () => { const ev = S.installEvent; if (!ev) return; S.installEvent = null; ev.prompt(); try { await ev.userChoice; } catch (e) { /* egal */ } render(); };
AKT['install-weg'] = () => { speicher('innoschool-install-weg', '1'); render(); };
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}

function demoLeiste() {
  if (S.backend.name !== 'demo') return '';
  const personen = werte(Demo.db.personen).sort((a, b) => (a.rolle === b.rolle ? a.name.localeCompare(b.name) : a.rolle === 'organisation' ? -1 : 1));
  const aktuell = speicher('innoschool-demo-person');
  const token = Demo.db.demoTokens[aktuell];
  return `<div class="demo-leiste" role="region" aria-label="Demo-Modus">
    <span><b>Demo-Modus</b><span class="demo-lang"> – Daten nur in diesem Browser</span></span>
    <label>Ansicht als <select data-change="demo-person">${personen.map((p) => opt(p.id, p.name + ' (' + (p.rolle === 'organisation' ? 'Organisation' : 'Team') + ')', aktuell)).join('')}</select></label>
    ${token ? `<a href="#/e/${att(token)}" style="color:#fff;text-decoration:underline">Letzten persönlichen Link öffnen</a>` : ''}
    <button data-a="demo-reset">Demo zurücksetzen</button>
  </div>`;
}
AEND['demo-person'] = (el) => { speicher('innoschool-demo-person', el.value); location.hash = '#/start'; neuLaden(); };
AKT['demo-reset'] = async () => {
  if (await bestaetigen('Demo zurücksetzen?', 'Alle Änderungen im Demo-Modus gehen verloren und die Beispieldaten werden neu erzeugt.', 'Zurücksetzen', true)) {
    Demo.zuruecksetzen(true);
    await neuLaden();
    toast('Demo-Daten neu erzeugt.');
  }
};

function render() {
  routeLesen();
  const app = $('#app');
  const r = S.route;
  // Persönlicher Link funktioniert ohne Anmeldung
  if (r.pfad[0] === 'e' && r.pfad[1]) { renderEinladung(r.pfad[1]); return; }
  if (S.setup) { app.innerHTML = ansichtEinrichtung(); return; }
  if (!S.daten) { app.innerHTML = demoLeisteSicher() + ansichtAnmeldung(); return; }
  const titelAlt = document.title;
  if (istOrg()) {
    const fn = ANSICHTEN_ORG[r.pfad[0]] || ANSICHTEN_ORG.start;
    app.innerHTML = demoLeiste() + layoutOrg(fn(r));
  } else {
    const fn = ANSICHTEN_TEAM[r.pfad[0]] || ANSICHTEN_TEAM.start;
    app.innerHTML = demoLeiste() + layoutTeam(fn(r));
  }
  const h1 = $('h1', app);
  document.title = (h1 ? h1.textContent + ' – ' : '') + 'InnoSchool Einsatzplanung';
  if (document.title !== titelAlt) window.scrollTo(0, 0);
  if (typeof nachRender === 'function') nachRender();
}
function demoLeisteSicher() { return S.backend && S.backend.name === 'demo' ? demoLeiste() : ''; }

function layoutOrg(inhalt) {
  const r = S.route.pfad[0];
  const vorgemerkt = werte(S.daten.nachrichten).filter((n) => n.status === 'vorgemerkt').length;
  const neueMeldungen = werte(S.daten.einsaetze).filter((e) => e.status === 'interessiert' && S.daten.termine[e.termin] && S.daten.termine[e.termin].datum >= heute()).length;
  const nav = [
    ['start', 'Start', neueMeldungen], ['kalender', 'Kalender'], ['ausschreibung', 'Ausschreiben'], ['postausgang', 'Postausgang', vorgemerkt],
    ['projekte', 'Projekte'], ['materialien', 'Materialien'], ['schulen', 'Schulen'], ['team', 'Team'], ['einstellungen', 'Einstellungen'], ['protokoll', 'Protokoll']
  ];
  const aktivMap = { termin: 'kalender', 'termin-neu': 'kalender', projekt: 'projekte', schule: 'schulen' };
  const aktiv = aktivMap[r] || r;
  // Handy: vier Hauptbereiche unten, alles andere unter „Mehr“
  const unten = [['start', 'Start', 'start', neueMeldungen], ['kalender', 'Kalender', 'kalender', 0], ['ausschreibung', 'Ausschreiben', 'ausschreiben', 0], ['postausgang', 'Post', 'post', vorgemerkt]];
  const mehr = nav.filter(([p]) => !unten.some((u) => u[0] === p));
  const inMehr = mehr.some(([p]) => p === aktiv);
  const sheet = S.ui.menue ? `<div class="blatt-hinten" data-a="menue"></div>
    <div class="blatt" role="dialog" aria-label="Weitere Bereiche">
      ${mehr.map(([p, t]) => `<a href="#/${p}" class="${aktiv === p ? 'aktiv' : ''}" ${aktiv === p ? 'aria-current="page"' : ''}>${t}</a>`).join('')}
      <div class="blatt-fuss"><span>${esc(ich() ? ich().name : '')} · Organisation</span>${S.backend.name === 'server' ? '<a href="#" data-a="abmelden">Abmelden</a>' : ''}</div>
    </div>` : '';
  return `<div class="layout">
    <aside class="seitenleiste">
      <div class="marke"><b>${esc((S.daten.einstellungen.app && S.daten.einstellungen.app.appName) || 'InnoSchool')}</b><span>Einsatzplanung</span></div>
      <nav aria-label="Hauptnavigation">${nav.map(([p, t, z]) => `<a href="#/${p}" class="${aktiv === p ? 'aktiv' : ''}" ${aktiv === p ? 'aria-current="page"' : ''}><span>${t}</span>${z ? `<span class="zaehler">${z}</span>` : ''}</a>`).join('')}</nav>
      <div class="fuss"><span>${esc(ich() ? ich().name : '')} · Organisation</span>${S.backend.name === 'server' ? '<a href="#" data-a="abmelden">Abmelden</a>' : ''}</div>
    </aside>
    <main class="inhalt" id="inhalt">${inhalt}</main>
  </div>
  <nav class="org-nav" aria-label="Schnellnavigation">
    ${unten.map(([p, t, ik, z]) => `<a href="#/${p}" class="${aktiv === p ? 'aktiv' : ''}" ${aktiv === p ? 'aria-current="page"' : ''}>${ikon(ik)}<span>${t}</span>${z ? `<b class="punkt">${z}</b>` : ''}</a>`).join('')}
    <button class="${inMehr || S.ui.menue ? 'aktiv' : ''}" data-a="menue" aria-expanded="${S.ui.menue ? 'true' : 'false'}">${ikon('mehr')}<span>Mehr</span></button>
  </nav>${sheet}`;
}
function layoutTeam(inhalt) {
  const r = S.route.pfad[0];
  const offen = teamOffene().length;
  const nav = [['start', 'Start', 'start', 0], ['offen', 'Offen', 'offen', offen], ['einsaetze', 'Einsätze', 'einsaetze', 0], ['materialien', 'Material', 'material', 0], ['aufgaben', 'Aufgaben', 'aufgaben', 0]];
  return `<div class="team">
    <header class="team-kopf"><b>${esc((S.daten.einstellungen.app && S.daten.einstellungen.app.appName) || 'InnoSchool')}</b>
      <span class="zeile klein"><span class="leise">${esc(ich() ? ich().name : '')}</span>${S.backend.name === 'server' ? '<a href="#" data-a="abmelden">Abmelden</a>' : ''}</span></header>
    <main class="team-inhalt" id="inhalt">${inhalt}</main>
    <nav class="team-nav" aria-label="Navigation">${nav.map(([p, t, ik, z]) => `<a href="#/${p}" class="${r === p ? 'aktiv' : ''}" ${r === p ? 'aria-current="page"' : ''}>${ikon(ik)}<span>${t}</span>${z ? `<b class="punkt">${z}</b>` : ''}</a>`).join('')}</nav>
  </div>`;
}

// ---------------------------------------------------------------------------
// Anmeldung & Einrichtung (nur Server-Modus)
// ---------------------------------------------------------------------------
function ansichtAnmeldung() {
  const otp = S.ui.otp;
  return `<div class="mitte"><div class="karte">
    <div class="marke" style="display:flex;flex-direction:column"><b style="font-size:20px">InnoSchool</b><span class="leise">Einsatzplanung</span></div>
    ${otp ? `
      <p>Wir haben einen Code an <b>${esc(otp.email)}</b> geschickt. Er gilt 10 Minuten.</p>
      <form data-form="code" class="liste" style="gap:12px">
        <label class="feld">Code aus der E-Mail<input name="code" inputmode="numeric" autocomplete="one-time-code" required></label>
        <button class="k primaer gross" type="submit">Anmelden</button>
        <button class="k leise-k" type="button" data-a="otp-zurueck">Andere E-Mail-Adresse</button>
      </form>` : `
      <form data-form="code-anfordern" class="liste" style="gap:12px">
        <label class="feld">E-Mail-Adresse<input type="email" name="email" autocomplete="email" required value="${att(speicher('innoschool-email') || '')}"></label>
        <button class="k primaer gross" type="submit">Anmeldecode per E-Mail</button>
      </form>
      <details><summary class="klein">Mit Passwort anmelden</summary>
        <form data-form="passwort" class="liste" style="gap:12px;margin-top:12px">
          <label class="feld">E-Mail-Adresse<input type="email" name="email" autocomplete="username" required value="${att(speicher('innoschool-email') || '')}"></label>
          <label class="feld">Passwort<input type="password" name="passwort" autocomplete="current-password" required></label>
          <button class="k gross" type="submit">Anmelden</button>
          <button class="k leise-k klein-k" type="button" data-a="passwort-vergessen">Passwort vergessen</button>
        </form>
      </details>`}
    <p class="klein leise">Keine öffentlichen Inhalte: Ohne Anmeldung oder persönlichen Link ist hier nichts zu sehen.</p>
  </div></div>`;
}
FORM['code-anfordern'] = async (d) => {
  speicher('innoschool-email', d.email);
  try {
    const r = await Server.codeAnfordern(d.email);
    S.ui.otp = { email: d.email, id: r.otpId };
    render();
  } catch (e) { fehlerZeigen(e); }
};
FORM['code'] = async (d) => {
  try { await Server.anmeldenCode(S.ui.otp.id, d.code.trim()); S.ui.otp = null; await neuLaden(); }
  catch (e) { toast('Der Code stimmt nicht oder ist abgelaufen.', 'fehler'); }
};
AKT['otp-zurueck'] = () => { S.ui.otp = null; render(); };
FORM['passwort'] = async (d) => {
  speicher('innoschool-email', d.email);
  try { await Server.anmeldenPasswort(d.email, d.passwort); await neuLaden(); }
  catch (e) { toast('E-Mail-Adresse oder Passwort stimmen nicht.', 'fehler'); }
};
AKT['passwort-vergessen'] = async (el) => {
  const email = $('input[name=email]', el.closest('form')).value;
  if (!L.istEmail(email)) { toast('Bitte zuerst die E-Mail-Adresse eintragen.', 'fehler'); return; }
  await Server.passwortVergessen(email).catch(() => {});
  toast('Falls die Adresse bekannt ist, kommt gleich eine E-Mail zum Zurücksetzen.');
};
function ansichtEinrichtung() {
  return `<div class="mitte"><div class="karte">
    <h1>Ersteinrichtung</h1>
    <p>Lege die erste Person der Organisation an. Danach meldest du dich mit dieser E-Mail-Adresse an.</p>
    <form data-form="einrichten" class="liste" style="gap:12px">
      <label class="feld">Name<input name="name" required autocomplete="name"></label>
      <label class="feld">E-Mail-Adresse<input type="email" name="email" required autocomplete="email"></label>
      <label class="feld">Passwort (mind. 10 Zeichen)<input type="password" name="passwort" minlength="10" required autocomplete="new-password"></label>
      ${S.setup && S.setup.code ? '<label class="feld">Einrichtungscode <span class="hilfe">steht in der Datei .env (SETUP_CODE)</span><input name="code" required autocomplete="off"></label>' : ''}
      <button class="k primaer gross" type="submit">Einrichten</button>
    </form>
    <p class="klein leise">Der Mailversand (SMTP) wird in der Server-Verwaltung unter <code>/_/</code> eingerichtet – siehe Anleitung.</p>
  </div></div>`;
}
FORM['einrichten'] = async (d) => {
  try {
    await Server.einrichten({ name: d.name, email: d.email, passwort: d.passwort, code: d.code, appUrl: location.origin });
    S.setup = null;
    await Server.anmeldenPasswort(d.email, d.passwort);
    location.hash = '#/start';
    await neuLaden();
    toast('Eingerichtet. Willkommen!');
  } catch (e) { fehlerZeigen(e); }
};

// ---------------------------------------------------------------------------
// Persönlicher Link (ohne Anmeldung)
// ---------------------------------------------------------------------------
async function renderEinladung(token) {
  const app = $('#app');
  S.einladungToken = token;
  if (!S.einladung || S.einladung.token !== token) {
    app.innerHTML = demoLeisteSicher() + '<div class="laden">Wird geladen …</div>';
    try { S.einladung = { token, daten: await S.backend.einladung(token) }; }
    catch (e) { S.einladung = { token, fehler: e }; }
  }
  app.innerHTML = demoLeisteSicher() + ansichtEinladung(S.einladung);
  document.title = 'Einsatzanfrage – InnoSchool';
}
function ansichtEinladung(E) {
  const kopf = `<header class="team-kopf"><b>${esc((E.daten && E.daten.appName) || 'InnoSchool')}</b><span class="klein leise">Persönlicher Link</span></header>`;
  if (E.fehler) {
    return `<div class="team">${kopf}<main class="team-inhalt"><div class="hinweis fehler">${esc(E.fehler.message)}</div><a class="k gross" href="#/start">Zur Anmeldung</a></main></div>`;
  }
  const d = E.daten;
  const zuteilung = d.art === 'zuteilung';
  const karten = d.termine.map((t) => teamKarte(t, { status: t.meinStatus, modus: d.modus, kommentar: t.kommentar, einladung: true })).join('');
  return `<div class="team">${kopf}<main class="team-inhalt">
    <div style="padding:0 4px;display:flex;flex-direction:column;gap:6px">
      <h1>Hallo ${esc(d.vorname)}!</h1>
      <p class="leise">${zuteilung ? `${esc(d.absender)} hat dich für ${d.termine.length === 1 ? 'diesen Einsatz' : 'diese Einsätze'} eingeplant. Bitte bestätige kurz.` :
        `${esc(d.absender)} sucht Unterstützung für ${d.termine.length === 1 ? 'einen Workshop' : d.termine.length + ' Workshops'}.`}${d.frist ? ` Bitte antworte bis <b>${esc(fd(d.frist, 'kurz'))}</b>` : ''}</p>
    </div>
    ${karten || '<p class="leer">Keine Termine.</p>'}
    <p class="klein leise" style="padding:0 4px">${d.modus === 'sofort' && !zuteilung ? '„Ich übernehme“ trägt dich sofort verbindlich ein.' : zuteilung ? 'Mit „Passt, ich bin dabei“ ist der Einsatz bestätigt.' : 'Deine Meldung ist erst verbindlich, wenn die Organisation bestätigt. Du bekommst dann eine Nachricht.'}</p>
    <a class="k gross" href="#/start">Alle meine Einsätze (Anmeldung)</a>
  </main></div>`;
}

// Karte für einen Termin aus Teamsicht (Link-Seite und Team-Bereich)
function teamKarte(t, o) {
  const st = o.status;
  const abgesagt = t.status === 'abgesagt';
  const voll = t.frei <= 0 && st !== 'bestaetigt' && st !== 'zugeteilt';
  let unten = '';
  const ziel = o.einladung ? 'link-antwort' : 'team-antwort';
  if (abgesagt) unten = '<div class="zustand grau fett">Dieser Workshop wurde abgesagt.</div>';
  else if (t.vorbei) unten = '<div class="zustand grau">Der Termin liegt in der Vergangenheit.</div>';
  else if (st === 'bestaetigt') unten = `<div class="zustand gruen"><b>✓ Du bist fix eingeteilt.</b>${o.einladung ? '' : `<button class="k klein-k" data-a="${ziel}" data-termin="${att(t.id)}" data-antwort="nein" data-rueckzug="1" style="align-self:flex-start">Einsatz absagen</button>`}</div>`;
  else if (st === 'zugeteilt') {
    unten = `<div class="zustand blau"><b>Du bist eingeplant – passt das?</b></div>
      <div class="knoepfe"><button class="k primaer gross" data-a="${ziel}" data-termin="${att(t.id)}" data-antwort="ja">Passt, ich bin dabei</button>
      <button class="k gross" data-a="${ziel}" data-termin="${att(t.id)}" data-antwort="nein">Geht leider nicht</button></div>`;
  } else if (st === 'interessiert') {
    unten = `<div class="zustand blau"><b>Interesse gemeldet – die Organisation bestätigt noch.</b>
      <label class="feld" style="color:var(--text)">Kommentar (optional)<input type="text" value="${att(o.kommentar || '')}" placeholder="z. B. ab 7:30 vor Ort" data-kommentar="${att(t.id)}"></label>
      <div class="zeile"><button class="k klein-k" data-a="${ziel}-kommentar" data-termin="${att(t.id)}">Kommentar speichern</button><button class="k klein-k" data-a="${ziel}" data-termin="${att(t.id)}" data-antwort="nein">Doch nicht</button></div></div>`;
  } else if (st === 'kann_nicht') {
    unten = `<div class="zustand grau"><div class="zeile" style="justify-content:space-between"><b>Du kannst nicht – danke für die Rückmeldung!</b>${voll ? '' : `<button class="k klein-k" data-a="${ziel}" data-termin="${att(t.id)}" data-antwort="ja">Doch, ich kann</button>`}</div></div>`;
  } else if (voll) unten = '<div class="zustand gruen fett">✓ Bereits vollständig besetzt – danke!</div>';
  else if (st === 'nicht_beruecksichtigt' || st === 'zurueckgezogen') unten = `<div class="zustand grau">${esc(L.EINSATZ_STATUS[st])}</div>`;
  else {
    unten = `<div class="knoepfe"><button class="k primaer gross" data-a="${ziel}" data-termin="${att(t.id)}" data-antwort="ja">${o.modus === 'sofort' ? 'Ich übernehme' : 'Ich kann'}</button>
      <button class="k gross" data-a="${ziel}" data-termin="${att(t.id)}" data-antwort="nein">Ich kann nicht</button></div>`;
  }
  const details = [];
  if (t.kontakt) details.push(`Kontakt: ${esc(t.kontakt.name)}${t.kontakt.telefon ? ` · <a href="tel:${att(t.kontakt.telefon.replace(/\s/g, ''))}">${esc(t.kontakt.telefon)}</a>` : ''}`);
  if (t.kollegen && t.kollegen.length) details.push('Mit ' + esc(t.kollegen.join(', ')));
  return `<article class="tkarte${st === 'bestaetigt' ? ' ok' : st === 'zugeteilt' ? ' warte' : ''}">
    <div class="zeile" style="justify-content:space-between"><span class="datum">${esc(fd(t.datum, 'kurz'))}</span><span class="fett" style="color:var(--text-2)">${esc(zeit(t))}</span></div>
    <div style="display:flex;flex-direction:column;gap:3px">
      <span class="fett">${esc(t.formatName)}</span>
      <span style="color:var(--text-2)">${esc(t.schule)}${t.klasse ? ' · ' + esc(t.klasse) : ''}</span>
      ${t.ort ? `<a class="klein" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(t.ort)}" target="_blank" rel="noopener">${esc(t.ort)}</a>` : ''}
      <span class="klein leise">${t.benoetigt} ${t.benoetigt === 1 ? 'Person' : 'Personen'} gesucht · ${t.frei > 0 ? 'noch ' + t.frei + ' frei' : 'keine Plätze frei'}</span>
      ${t.hinweise && st === 'bestaetigt' ? `<span class="klein kasten">${esc(t.hinweise)}</span>` : ''}
      ${details.length ? `<span class="klein leise">${details.join(' · ')}</span>` : ''}
    </div>
    ${unten}
  </article>`;
}
async function teamAntwort(el, ueberLink) {
  const termin = el.dataset.termin;
  const antwort = el.dataset.antwort;
  if (el.dataset.rueckzug && !(await bestaetigen('Einsatz absagen?', 'Die Organisation wird informiert und sucht Ersatz.', 'Absagen', true))) return;
  const feld = $(`[data-kommentar="${CSS.escape(termin)}"]`);
  const daten = { termin, antwort };
  if (feld) daten.kommentar = feld.value;
  try {
    if (ueberLink) {
      await S.backend.einladungAktion(S.einladungToken, 'team.antwort', daten);
      S.einladung = null;
      render();
    } else {
      await S.backend.aktion('team.antwort', daten);
      await neuLaden();
    }
    toast(antwort === 'ja' ? 'Danke! Deine Antwort ist gespeichert.' : 'Danke für die Rückmeldung!');
  } catch (e) {
    fehlerZeigen(e);
    if (ueberLink) { S.einladung = null; render(); } else neuLaden();
  }
}
AKT['link-antwort'] = (el) => teamAntwort(el, true);
AKT['team-antwort'] = (el) => teamAntwort(el, false);
async function teamKommentar(el, ueberLink) {
  const termin = el.dataset.termin;
  const feld = $(`[data-kommentar="${CSS.escape(termin)}"]`);
  try {
    if (ueberLink) await S.backend.einladungAktion(S.einladungToken, 'team.kommentar', { termin, kommentar: feld.value });
    else await S.backend.aktion('team.kommentar', { termin, kommentar: feld.value });
    toast('Kommentar gespeichert.');
  } catch (e) { fehlerZeigen(e); }
}
AKT['link-antwort-kommentar'] = (el) => teamKommentar(el, true);
AKT['team-antwort-kommentar'] = (el) => teamKommentar(el, false);
