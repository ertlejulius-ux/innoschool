/* InnoSchool Einsatzplanung v2 – Oberfläche */
(function () {
  'use strict';
  var $app = document.getElementById('app');
  var DEMO_MODUS = true;   // wird beim Start auf false gesetzt, wenn ein InnoSchool-Server antwortet
  var SPEICHER = 'is2-demo-3', TOKEN_KEY = 'is2-token';
  var S = { db: null, versatz: 0, wer: null, ui: {}, status: {} };
  var TOKEN = null;

  /* ---------- Hilfen ---------- */
  function h(x) { return String(x === undefined || x === null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jetzt() { return Date.now() + S.versatz; }
  function ich() { return S.wer ? IS.person(S.db, S.wer) : null; }
  function koord() { return IS.istKoord(ich()); }
  function admin() { return IS.istAdmin(ich()); }
  function vorname(p) { return p ? p.name.split(' ')[0] : ''; }
  function initialen(p) { return p ? p.name.split(' ').map(function (x) { return x.charAt(0); }).slice(0, 2).join('') : '?'; }
  function telLink(t) { return 'tel:' + String(t || '').replace(/[^\d+]/g, ''); }
  function waNummer(t) { var n = String(t || '').replace(/[^\d+]/g, ''); if (n.indexOf('+') === 0) n = n.slice(1); else if (n.indexOf('00') === 0) n = n.slice(2); else if (n.indexOf('0') === 0) n = '43' + n.slice(1); return n; }
  function waLink(tel, txt) { return 'https://wa.me/' + (tel ? waNummer(tel) : '') + '?text=' + encodeURIComponent(txt); }
  function mapsLink(a) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a); }
  function basisUrl() { return location.href.split('#')[0].split('?')[0]; }
  function persLink(p) { return basisUrl() + '#/k/' + p.token; }
  function sortiert(liste) { return liste.slice().sort(function (a, b) { return IS.startMs(a) - IS.startMs(b); }); }
  function kommende() { var j = jetzt(); return sortiert(S.db.termine.filter(function (t) { return IS.endeMs(t) >= j && t.status !== 'abgesagt'; })); }
  function meine() { return kommende().filter(function (t) { return IS.dabei(t, S.wer); }); }
  function relativ(ms) {
    var d = ms - jetzt(), std = Math.round(Math.abs(d) / IS.STUNDE);
    if (Math.abs(d) < IS.STUNDE) return d > 0 ? 'in unter 1 Std' : 'gerade eben';
    if (std < 36) return d > 0 ? 'in ' + std + ' Std' : 'vor ' + std + ' Std';
    var tg = Math.round(Math.abs(d) / IS.TAG);
    return d > 0 ? 'in ' + tg + ' Tagen' : 'vor ' + tg + ' Tagen';
  }
  function tageBis(t) {
    var heute = IS.lokalMs(IS.datumVon(jetzt()), '12:00'), tag = IS.lokalMs(t.datum, '12:00'), n = Math.round((tag - heute) / IS.TAG);
    return n === 0 ? 'Heute' : n === 1 ? 'Morgen' : n === -1 ? 'Gestern' : n > 0 ? 'in ' + n + ' Tagen' : 'vor ' + (-n) + ' Tagen';
  }

  var IK = {
    haus: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    kalender: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14.5c2.3 0 4 1.5 4.5 4"/>',
    mehr: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    liste: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    auto: '<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3h-3v-1H6v1H3z"/><circle cx="7.5" cy="13" r=".8"/><circle cx="16.5" cy="13" r=".8"/>',
    schule: '<path d="M3 9l9-5 9 5-9 5z"/><path d="M7 11.5V16c1.5 1.3 3 2 5 2s3.5-.7 5-2v-4.5"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    tel: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
    ort: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    glocke: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
    material: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
    projekt: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l2 2 3-3M7 15l2 2 3-3M14 10h4M14 16h4"/>',
    nachricht: '<path d="M4 5h16v11H9l-5 4z"/>',
    zahnrad: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    zurueck: '<path d="M15 5l-7 7 7 7"/>',
    uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5h.01"/>',
    stift: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    protokoll: '<path d="M12 8v4l2.5 1.5"/><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5"/><path d="M3.5 4v4.5H8"/>',
    stern: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    handy: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
    suche: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    sonne: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
    mond: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    hoch: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    runter: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    auge: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    muell: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    kopie: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    idee: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    statistik: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    abwesend: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9.5 13.5l5 5M14.5 13.5l-5 5"/>',
    euro: '<path d="M17.5 6.6A7 7 0 1 0 17.5 17.4M4 10h10M4 14h10"/>',
    tabelle: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/>',
    lenkrad: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M3.5 10.5h6.5M14 10.5h6.5M12 14v7"/>'
  };
  function ik(n, k) { return '<svg class="ik' + (k ? ' ' + k : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IK[n] || '') + '</svg>'; }

  /* ---------- Speicher & Aktionen ---------- */
  function laden() {
    try { var x = JSON.parse(localStorage.getItem(SPEICHER) || 'null'); if (x && x.db && x.db.version === 2) { S.db = x.db; S.versatz = x.versatz || 0; S.wer = x.wer || null; } } catch (e) { /* leer */ }
    if (!S.db) neuStart();
  }
  function speichern() { try { localStorage.setItem(SPEICHER, JSON.stringify({ db: S.db, versatz: S.versatz, wer: S.wer })); } catch (e) { /* Speicher voll oder gesperrt */ } }
  function neuStart() { S.versatz = 0; S.db = DEMO.beispiel(Date.now()); S.wer = 'flo'; S.db.einstellungen.appUrl = basisUrl(); speichern(); }

  // Server-Schnittstelle
  function api(pfad, daten, opt) {
    opt = opt || {};
    var kopf = {};
    if (TOKEN) kopf.Authorization = TOKEN;
    var init = { method: daten !== undefined ? 'POST' : 'GET', headers: kopf };
    if (daten instanceof FormData) init.body = daten;
    else if (daten !== undefined) { kopf['Content-Type'] = 'application/json'; init.body = JSON.stringify(daten); }
    return fetch(pfad, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok) return j;
        if (r.status === 401 && TOKEN && !opt.still) { abmeldenLokal(); }
        var e = new Error(j.nachricht || j.message || 'Keine Verbindung zum Server.'); e.status = r.status; throw e;
      });
    }, function () { throw new Error('Keine Verbindung. Bitte Internet prüfen.'); });
  }
  function uebernehme(d) {
    if (!d) return;
    S.db = d;
    if (d.ich) S.wer = d.ich;
    if (d.jetzt) S.versatz = d.jetzt - Date.now();
  }
  function abmeldenLokal() {
    TOKEN = null; S.wer = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* egal */ }
    S.db = leereDb(); render();
  }
  function leereDb() { var d = IS.neueDb(); d.einstellungen.koordTel = S.status.koordTel || ''; return d; }
  function datenLaden() {
    return api('/api/is/daten').then(function (d) { uebernehme(d); render(); });
  }

  // Führt eine Aktion aus (Demo: im Browser, sonst am Server). Liefert ein Promise mit dem Ergebnis oder null.
  function tun(aktion, daten, erfolg) {
    if (DEMO_MODUS) {
      try {
        var r = IS.ausfuehren(S.db, aktion, daten || {}, { wer: S.wer, jetzt: jetzt() });
        S.db = r.db; speichern();
        versandHinweis(r.neu);
        if (erfolg) toast(erfolg, 'ok');
        render();
        return Promise.resolve(r.ergebnis || {});
      } catch (e) {
        if (!e.fachlich) console.error(e);
        toast(e.message || 'Das hat nicht geklappt.', 'fehler');
        return Promise.resolve(null);
      }
    }
    return api('/api/is/aktion', { aktion: aktion, daten: daten || {} }).then(function (r) {
      uebernehme(r.daten);
      if (erfolg) toast(erfolg, 'ok');
      render();
      return r.ergebnis || {};
    }, function (e) { toast(e.message, 'fehler'); return null; });
  }
  function versandHinweis(neu) {
    if (!DEMO_MODUS || !neu || !neu.length) return;
    var namen = [];
    neu.forEach(function (n) { var p = IS.person(S.db, n.an); if (p && namen.indexOf(vorname(p)) < 0) namen.push(vorname(p)); });
    setTimeout(function () {
      toast(neu.length + (neu.length === 1 ? ' Mitteilung' : ' Mitteilungen') + ' verschickt (Handy + E-Mail) an ' + namen.slice(0, 4).join(', ') + (namen.length > 4 ? ' +' + (namen.length - 4) : ''), 'info', 4200);
    }, 350);
  }

  /* ---------- Rückmeldungen und Dialoge ---------- */
  function toast(txt, art, dauer) {
    var box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    var el = document.createElement('div');
    el.className = 'toast ' + (art || '');
    el.textContent = txt;
    box.appendChild(el);
    setTimeout(function () { el.classList.add('weg'); setTimeout(function () { el.remove(); }, 300); }, dauer || 2800);
  }
  var offenerDialog = null;
  function dialog(titel, inhalt, opt) {
    schliessen();
    var el = document.createElement('div');
    el.className = 'dlg-hg';
    el.innerHTML = '<div class="dlg' + (opt && opt.breit ? ' breit' : '') + '" role="dialog" aria-modal="true" aria-label="' + h(titel) + '"><div class="dlg-kopf"><h2>' + h(titel) +
      '</h2><button class="icon-btn" data-a="dlg-zu" aria-label="Schließen">' + ik('x') + '</button></div><div class="dlg-inhalt">' + inhalt + '</div></div>';
    document.body.appendChild(el);
    offenerDialog = el;
    el.addEventListener('mousedown', function (e) { if (e.target === el) schliessen(); });
    var f = el.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select');
    if (f && window.innerWidth > 700) setTimeout(function () { f.focus(); }, 50);
    return el;
  }
  function schliessen() { if (offenerDialog) { offenerDialog.remove(); offenerDialog = null; } }
  function frage(titel, txt, ok, gefaehrlich, mitGrund) {
    return new Promise(function (aufloesen) {
      var el = dialog(titel, '<p class="leise">' + h(txt) + '</p>' + (mitGrund ? '<label class="feld"><span>Grund (optional)</span><textarea id="frage-grund" rows="2"></textarea></label>' : '') +
        '<div class="knoepfe"><button class="btn" data-a="dlg-zu">Abbrechen</button><button class="btn ' + (gefaehrlich ? 'rot' : 'blau') + '" id="frage-ok">' + h(ok) + '</button></div>');
      el.querySelector('#frage-ok').onclick = function () { var g = mitGrund ? el.querySelector('#frage-grund').value : true; schliessen(); aufloesen(g === '' ? true : g); };
      var alt = schliessen;
      el.querySelectorAll('[data-a=dlg-zu]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); alt(); aufloesen(false); }; });
    });
  }
  function kopieren(txt) {
    function fallback() { var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Kopiert', 'ok'); } catch (e) { toast('Bitte manuell kopieren', 'fehler'); } ta.remove(); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast('Kopiert', 'ok'); }, fallback); else fallback();
  }
  // Neues Fenster/Tab; nur wenn der Browser das blockiert, in diesem Tab öffnen.
  // (Mit dem Fenster-Merkmal 'noopener' liefert window.open immer null – dann wurde die App zusätzlich umgeleitet.)
  function oeffne(url) { var w = window.open(url, '_blank'); if (w) { try { w.opener = null; } catch (e) { /* egal */ } } else location.href = url; }

  /* ---------- Routen ---------- */
  function route() { var r = (location.hash || '').replace(/^#\/?/, '').split('/'); return { name: r[0] || '', id: r[1] || '' }; }
  function geh(ziel) { if (location.hash === '#/' + ziel) render(); else location.hash = '#/' + ziel; }

  /* ---------- Bausteine ---------- */
  function pill(t) {
    var j = jetzt(), ph = IS.phase(t, j), b = IS.besetzung(t);
    if (ph === 'abgesagt') return '<span class="pill grau">Abgesagt</span>';
    if (ph === 'vorbei') return '<span class="pill grau">Vorbei</span>';
    if (b.frei === 0) return '<span class="pill gruen">Besetzt</span>';
    var frei = b.frei === 1 ? '1 Platz frei' : b.frei + ' Plätze frei';
    if (ph === 'vorrecht') return '<span class="pill lila">Vorrecht · ' + frei + '</span>';
    return '<span class="pill ' + (b.anzahl ? 'gelb' : 'rot') + '">' + frei + '</span>';
  }
  function datumBlock(t) {
    var d = new Date(IS.lokalMs(t.datum, '12:00'));
    return '<div class="dblock"><span class="wt">' + IS.WTAG[d.getDay()] + '</span><span class="tg">' + d.getDate() + '</span><span class="mo">' + IS.MONAT[d.getMonth()].slice(0, 3) + '</span></div>';
  }
  function plaetze(t) {
    var out = '';
    t.teilnehmer.forEach(function (x) { var n = IS.name(S.db, x.personId); out += '<span class="av' + (x.personId === S.wer ? ' ich' : '') + '" title="' + h(n) + '">' + h(initialen({ name: n })) + '</span>'; });
    for (var i = t.teilnehmer.length; i < t.bedarf; i++) out += '<span class="av frei" title="frei"></span>';
    return '<span class="avs">' + out + '</span>';
  }
  function autoText(t) {
    if (t.auto === 'kein') return '';
    var f = t.fahrerId && IS.person(S.db, t.fahrerId);
    return '<span class="meta-i">' + ik('auto') + h(IS.AUTOS[t.auto]) + (f ? ' · ' + h(f.id === S.wer ? 'du fährst' : vorname(f) + ' fährt') : '') + '</span>';
  }
  function zusageKnopf(t, gross) {
    if (!S.wer || IS.dabei(t, S.wer)) return '';
    var ok = IS.darfZusagen(S.db, t, ich(), jetzt());
    if (ok.ja) return '<button class="btn blau' + (gross ? ' gross' : '') + '" data-a="zusagen" data-id="' + t.id + '">' + ik('check') + 'Ich mache mit</button>';
    if (IS.phase(t, jetzt()) === 'vorrecht' && !ich().vorrecht && IS.besetzung(t).frei > 0) return '<span class="hinweis-klein">' + ik('uhr') + 'Für alle offen ab ' + h(IS.wannText(t.vorrechtBis)) + '</span>';
    return '';
  }
  function terminKarte(t, opt) {
    opt = opt || {};
    var b = '';
    if (opt.zusage) b = zusageKnopf(t);
    return '<article class="karte termin' + (t.status === 'abgesagt' ? ' abgesagt' : '') + (opt.fremd ? ' fremd' : '') + '">' +
      '<a class="termin-link" href="#/t/' + t.id + '">' + datumBlock(t) +
      '<div class="termin-text"><div class="termin-kopf"><h3>' + h(IS.workshopName(S.db, t)) + '</h3>' + pill(t) + '</div>' +
      '<div class="meta"><span class="meta-i">' + ik('uhr') + h(t.beginn + '–' + t.ende) + '</span><span class="meta-i">' + ik('schule') + h(IS.schuleName(S.db, t)) + (t.klasse ? ' · ' + h(t.klasse) : '') + '</span>' + autoText(t) + '</div>' +
      '<div class="termin-fuss">' + plaetze(t) + '<span class="leise klein">' + (S.wer && !IS.dabei(t, S.wer) && IS.abwesend(S.db, S.wer, t.datum) ? '<span class="tag warn">Du bist abwesend</span> ' : '') + h(tageBis(t)) + '</span></div></div></a>' +
      (b ? '<div class="termin-aktion">' + b + '</div>' : '') + '</article>';
  }
  function leer(icon, titel, txt) { return '<div class="leer">' + ik(icon) + '<strong>' + h(titel) + '</strong>' + (txt ? '<span>' + h(txt) + '</span>' : '') + '</div>'; }

  /* ---------- Ansichten ---------- */
  var V = {};

  V.termine = function () {
    var j = jetzt(), liste = kommende().filter(function (t) { return IS.besetzung(t).frei > 0 && !IS.dabei(t, S.wer); });
    var jetztFrei = liste.filter(function (t) { return IS.darfZusagen(S.db, t, ich(), j).ja; });
    var spaeter = liste.filter(function (t) { return jetztFrei.indexOf(t) < 0; });
    var html = '<p class="einleitung">' + (jetztFrei.length ? 'Tippe auf <strong>Ich mache mit</strong>, um einen Termin zu übernehmen. Wer zuerst zusagt, ist dabei.' : 'Gerade gibt es keine offenen Termine für dich. Du bekommst eine Mitteilung, sobald ein neuer Termin frei wird.') + '</p>';
    html += jetztFrei.map(function (t) { return terminKarte(t, { zusage: true }); }).join('');
    if (spaeter.length) html += '<h2 class="abschnitt">Bald verfügbar</h2>' + spaeter.map(function (t) { return terminKarte(t, { zusage: true }); }).join('');
    if (!liste.length) html += leer('check', 'Alles besetzt', 'Alle kommenden Termine sind vergeben.');
    return { titel: 'Offene Termine', html: html };
  };

  V.meine = function () {
    var m = meine(), j = jetzt();
    var vorbei = sortiert(S.db.termine.filter(function (t) { return IS.endeMs(t) < j && IS.dabei(t, S.wer) && t.status !== 'abgesagt'; })).reverse().slice(0, 5);
    var hn = IS.honorarnoten(S.db, S.wer, IS.datumVon(j).slice(0, 7), j), tagNr = +IS.datumVon(j).slice(8, 10);
    var html = hn.length && tagNr >= 15 ? '<a class="info-band link" href="#/honorar">' + ik('euro') + '<span><strong>Honorarnote ' + h(hn[0].monatText) + '</strong><br><span class="leise klein">' + stdText(hn.reduce(function (a, n) { return a + n.stunden; }, 0)) + ' · ' + geldText(hn.reduce(function (a, n) { return a + n.gesamt; }, 0)) + (hn.length > 1 ? ' · 2 Noten (inkl. Marketing)' : '') + ' – bis 28. abgeben</span></span><span class="pfeil">›</span></a>' : '';
    html += m.length ? m.map(einsatzKarte).join('') : leer('kalender', 'Noch keine Einsätze', 'Unter „Offene Termine" kannst du dich eintragen.') + '<div class="mitte"><a class="btn blau" href="#/termine">Offene Termine ansehen</a></div>';
    if (vorbei.length) html += '<details class="vorbei"><summary>Vergangene Einsätze (' + vorbei.length + ')</summary>' + vorbei.map(function (t) { return terminKarte(t); }).join('') + '</details>';
    return { titel: 'Meine Einsätze', html: html };
  };
  function einsatzKarte(t) {
    var f = t.fahrerId && IS.person(S.db, t.fahrerId), kollegen = t.teilnehmer.filter(function (x) { return x.personId !== S.wer; }).map(function (x) { return IS.name(S.db, x.personId); });
    var fahrer = '';
    if (t.auto !== 'kein') fahrer = '<div class="zeile">' + ik('auto') + '<span><strong>' + h(IS.AUTOS[t.auto]) + '</strong> · ' + (f ? (f.id === S.wer ? 'Du fährst' : h(f.name) + ' fährt') : '<span class="warn-text">Fahrer noch offen</span>') + '</span>' +
      (!f ? '<button class="btn klein" data-a="ich-fahre" data-id="' + t.id + '">' + ik('lenkrad') + 'Ich fahre</button>' : '') + '</div>';
    var lead = t.leadId && IS.person(S.db, t.leadId);
    if (lead) fahrer = '<div class="zeile">' + ik('stern') + '<span>Lead: <strong>' + h(lead.id === S.wer ? 'du' : lead.name) + '</strong></span></div>' + fahrer;
    if (t.packliste) fahrer += '<div class="zeile">' + ik('material') + '<span class="klein">' + h(t.packliste) + '</span></div>';
    return '<article class="karte einsatz"><a class="einsatz-kopf" href="#/t/' + t.id + '">' + datumBlock(t) + '<div><span class="bald">' + h(tageBis(t)) + '</span><h3>' + h(IS.workshopName(S.db, t)) + '</h3><span class="leise">' + h(t.beginn + '–' + t.ende) + ' · ' + h(IS.schuleName(S.db, t)) + (t.klasse ? ' · ' + h(t.klasse) : '') + '</span></div></a>' +
      '<div class="einsatz-info">' +
      (t.treffpunkt ? '<div class="zeile">' + ik('uhr') + '<span>Treffpunkt: ' + h(t.treffpunkt) + '</span></div>' : '') +
      '<div class="zeile">' + ik('team') + '<span>' + (kollegen.length ? 'Mit ' + h(kollegen.join(', ')) : 'Noch niemand sonst') + (IS.besetzung(t).frei ? ' <span class="warn-text">· ' + IS.besetzung(t).frei + ' Platz frei</span>' : '') + '</span></div>' + fahrer +
      (t.adresse ? '<a class="zeile link" href="' + mapsLink(t.adresse) + '" target="_blank" rel="noopener">' + ik('ort') + '<span>' + h(t.adresse) + '</span></a>' : '') +
      (t.kontaktName ? '<div class="zeile">' + ik('person') + '<span>' + h(t.kontaktName) + '</span>' + (t.kontaktTel ? '<a class="btn klein" href="' + telLink(t.kontaktTel) + '">' + ik('tel') + 'Anrufen</a>' : '') + '</div>' : '') +
      '</div></article>';
  }

  V.t = function (r) {
    var t = IS.finde(S.db.termine, r.id);
    if (!t) return { titel: 'Termin', zurueck: true, html: leer('warn', 'Termin nicht gefunden', 'Vielleicht wurde er gelöscht.') };
    var j = jetzt(), ph = IS.phase(t, j), b = IS.besetzung(t), k = koord(), istDabei = IS.dabei(t, S.wer);
    var html = '<section class="karte detail-kopf">' + datumBlock(t) + '<div><h2>' + h(IS.workshopName(S.db, t)) + '</h2>' + (t.variante ? '<p class="leise klein">Schwerpunkt: ' + h(t.variante) + '</p>' : '') + '<p>' + h(IS.datumLang(t.datum)) + ' · ' + h(t.beginn + '–' + t.ende) + '</p>' + pill(t) + '</div></section>';

    // Hauptaktion
    if (ph === 'vorrecht') html += '<div class="info-band lila">' + ik('stern') + '<span>Vorrecht der Koordination bis <strong>' + h(IS.wannText(t.vorrechtBis)) + '</strong> (' + h(relativ(t.vorrechtBis)) + '). Danach bekommen alle automatisch eine Mitteilung.</span>' + (k ? '<button class="btn klein" data-a="freigeben" data-id="' + t.id + '">Jetzt für alle öffnen</button>' : '') + '</div>';
    if (ph === 'abgesagt') html += '<div class="info-band grau">' + ik('x') + '<span>Dieser Termin ist abgesagt.</span></div>';
    var zk = zusageKnopf(t, true);
    if (zk) html += '<div class="haupt-aktion">' + zk + '</div>';
    if (istDabei && ph !== 'vorbei' && ph !== 'abgesagt') html += '<div class="info-band gruen">' + ik('check') + '<span><strong>Du bist dabei.</strong> Du bekommst ' + S.db.einstellungen.erinnerungTage + ' Tage vorher und am Vortag eine Erinnerung.</span></div>';

    // Team
    html += '<section class="karte"><div class="karte-kopf"><h3>Team</h3><span class="leise">' + b.anzahl + ' von ' + b.bedarf + '</span></div><ul class="personen">';
    t.teilnehmer.forEach(function (x) {
      var p = IS.person(S.db, x.personId) || { name: IS.name(S.db, x.personId) };
      html += '<li><span class="av' + (x.personId === S.wer ? ' ich' : '') + '">' + h(initialen(p)) + '</span><span class="pname">' + h(p.name) + (x.personId === S.wer ? ' (du)' : '') + (t.leadId === x.personId ? ' <span class="tag lead">' + ik('stern') + 'Lead</span>' : '') + (t.fahrerId === x.personId ? ' <span class="tag">' + ik('lenkrad') + 'Fahrer</span>' : '') + '</span>' +
        (k && ph !== 'vorbei' ? '<button class="icon-btn" data-a="austragen" data-id="' + t.id + '" data-p="' + x.personId + '" aria-label="' + h(p ? p.name : '') + ' austragen">' + ik('x') + '</button>' : '') + '</li>';
    });
    for (var i = b.anzahl; i < b.bedarf; i++) html += '<li class="frei"><span class="av frei"></span><span class="pname leise">Platz frei</span></li>';
    html += '</ul>';
    if (k && ph !== 'vorbei' && ph !== 'abgesagt' && b.frei > 0) {
      var opts = IS.istKoord(ich()) ? S.db.personen.filter(function (p) { return p.aktiv !== false && !IS.dabei(t, p.id); }).map(function (p) { return '<option value="' + p.id + '">' + h(p.name) + (IS.abwesend(S.db, p.id, t.datum) ? ' (abwesend)' : '') + '</option>'; }).join('') : '';
      html += '<div class="eintragen"><select id="eintragen-wer" aria-label="Person eintragen"><option value="">Person eintragen …</option>' + opts + '</select><button class="btn" data-a="eintragen" data-id="' + t.id + '">Eintragen</button></div><p class="leise klein">Für mündliche Zusagen. Die Person bekommt eine Mitteilung.</p>';
    }
    if (t.teilnehmer.length && ph !== 'vorbei' && ph !== 'abgesagt') {
      if (k) html += '<label class="feld kompakt"><span>Lead (Leitung des Workshops)</span><select data-a="lead-wahl" data-id="' + t.id + '"><option value="">– offen –</option>' + t.teilnehmer.map(function (x) { var p = IS.person(S.db, x.personId); return '<option value="' + x.personId + '"' + (t.leadId === x.personId ? ' selected' : '') + '>' + h(p ? p.name : IS.name(S.db, x.personId)) + '</option>'; }).join('') + '</select></label>';
      else if (istDabei && !t.leadId) html += '<button class="btn klein" data-a="ich-lead" data-id="' + t.id + '">' + ik('stern') + 'Ich übernehme die Leitung</button>';
    }
    if (istDabei && ph !== 'vorbei' && ph !== 'abgesagt') html += '<button class="btn link-btn rot-text" data-a="abmelden" data-id="' + t.id + '">Ich kann doch nicht</button>';
    html += '</section>';

    // Auto
    if (t.auto !== 'kein') {
      var f = t.fahrerId && IS.person(S.db, t.fahrerId);
      html += '<section class="karte"><div class="karte-kopf"><h3>Auto</h3></div><div class="zeile">' + ik('auto') + '<span><strong>' + h(IS.AUTOS[t.auto]) + '</strong>' + (t.autoVon ? ' · reserviert ' + h(t.autoVon + '–' + (t.autoBis || '')) : '') + '<br>' + (f ? 'Fahrer: ' + h(f.name) : '<span class="warn-text">Fahrer noch offen</span>') + '</span></div>';
      if (k && t.teilnehmer.length && ph !== 'vorbei') html += '<label class="feld kompakt"><span>Fahrer festlegen</span><select data-a="fahrer-wahl" data-id="' + t.id + '"><option value="">– offen –</option>' + t.teilnehmer.map(function (x) { var p = IS.person(S.db, x.personId); return '<option value="' + x.personId + '"' + (t.fahrerId === x.personId ? ' selected' : '') + '>' + h(p ? p.name : IS.name(S.db, x.personId)) + '</option>'; }).join('') + '</select></label>';
      else if (istDabei && !f) html += '<button class="btn" data-a="ich-fahre" data-id="' + t.id + '">' + ik('lenkrad') + 'Ich fahre</button>';
      else if (istDabei && f && f.id === S.wer) html += '<button class="btn link-btn" data-a="nicht-fahren" data-id="' + t.id + '">Doch nicht fahren</button>';
      html += '</section>';
    }

    // Schule
    html += '<section class="karte"><div class="karte-kopf"><h3>Schule</h3></div><div class="zeile">' + ik('schule') + '<span><strong>' + h(IS.schuleName(S.db, t)) + '</strong>' + (t.ort ? ' · ' + h(t.ort) : '') + (t.klasse || t.schueler ? '<br>' + [t.klasse ? 'Klasse/Gruppe: ' + h(t.klasse) : '', t.schueler ? h(t.schueler) + ' Schüler*innen' : ''].filter(Boolean).join(' · ') : '') + (t.thema ? '<br>Thema: ' + h(t.thema) : '') + '</span></div>' +
      (t.adresse ? '<a class="zeile link" href="' + mapsLink(t.adresse) + '" target="_blank" rel="noopener">' + ik('ort') + '<span>' + h(t.adresse) + '<br><span class="klein">In Karten öffnen</span></span></a>' : '') +
      (t.kontaktName ? '<div class="zeile">' + ik('person') + '<span>' + h(t.kontaktName) + '<br><span class="leise klein">Ansprechperson</span></span>' + (t.kontaktTel ? '<a class="btn klein" href="' + telLink(t.kontaktTel) + '">' + ik('tel') + 'Anrufen</a>' : '') + (t.kontaktMail ? '<a class="btn klein" href="mailto:' + h(t.kontaktMail) + '">' + ik('mail') + 'Mail</a>' : '') + '</div>' : '') +
      (t.treffpunkt ? '<div class="zeile">' + ik('uhr') + '<span>Treffpunkt: ' + h(t.treffpunkt) + '</span></div>' : '') +
      (t.notiz ? '<div class="notiz">' + h(t.notiz) + '</div>' : '') + '</section>';

    var wsInfo = IS.finde(S.db.workshops, t.workshopId);
    if (t.ablauf && t.ablauf.length) {
      var zp = IS.ablaufZeiten(t), auf = t.aufbau || 0, startMs = IS.lokalMs('2000-01-01', t.beginn);
      html += '<section class="karte"><div class="karte-kopf"><h3>Ablauf</h3><span class="leise klein">' + h(t.beginn + '–' + t.ende) + '</span></div><ol class="zeitplan">' +
        (auf ? '<li class="rand"><span class="zp-zeit">' + IS.zeitVon(startMs - auf * 60000) + '</span><span>Aufbau & Technik-Check</span><span class="zp-dauer">' + auf + ' Min.</span></li>' : '') +
        zp.map(function (z) { return '<li class="' + (z.pause ? 'pause' : '') + '"><span class="zp-zeit">' + z.von + '</span><span>' + h(z.titel) + '</span><span class="zp-dauer">' + z.dauer + ' Min.</span></li>'; }).join('') +
        '<li class="rand"><span class="zp-zeit">' + (zp.length ? zp[zp.length - 1].bis : t.ende) + '</span><span>Ende · Abbau</span><span class="zp-dauer"></span></li></ol>' +
        (wsInfo && wsInfo.beschreibung ? '<p class="leise klein ws-hinweis">' + h(wsInfo.beschreibung) + '</p>' : '') + '</section>';
    }
    if (t.packliste) html += '<section class="karte"><div class="karte-kopf"><h3>Packliste</h3></div><div class="notiz blau-notiz">' + h(t.packliste) + '</div></section>';
    // Material zum Workshop
    var mat = t.workshopId ? S.db.material.filter(function (m) { return (m.workshopIds || []).indexOf(t.workshopId) >= 0; }) : [];
    if (mat.length) html += '<h2 class="abschnitt">Material</h2><div class="karte liste">' + mat.map(materialZeile).join('') + '</div>';

    // Koordination
    if (k) {
      var wa = S.db.whatsapp.filter(function (w) { return w.terminId === t.id && !w.erledigt; })[0];
      html += '<section class="karte"><div class="karte-kopf"><h3>Koordination</h3></div><div class="knopf-raster">' +
        '<a class="btn" href="#/bearbeiten/' + t.id + '">' + ik('stift') + 'Bearbeiten</a>' +
        '<button class="btn" data-a="duplizieren" data-id="' + t.id + '">' + ik('kopie') + 'Duplizieren</button>' +
        (ph === 'offen' && b.frei > 0 ? '<button class="btn" data-a="wa-termin" data-id="' + t.id + '">' + ik('wa') + 'In WhatsApp-Gruppe teilen</button>' : '') +
        (ph === 'abgesagt' ? '<button class="btn" data-a="reaktivieren" data-id="' + t.id + '">Wieder aktivieren</button><button class="btn rot-text" data-a="loeschen" data-id="' + t.id + '">Löschen</button>' :
          ph !== 'vorbei' ? '<button class="btn rot-text" data-a="absagen" data-id="' + t.id + '">Termin absagen</button>' : '<button class="btn rot-text" data-a="loeschen" data-id="' + t.id + '">Löschen</button>') +
        '</div>' + (wa ? waKarte(wa, true) : '');
      var log = S.db.protokoll.filter(function (p) { return p.terminId === t.id; }).slice(-8).reverse();
      if (log.length) html += '<details class="log"><summary>Verlauf</summary><ul>' + log.map(function (l) { return '<li><span class="leise klein">' + h(IS.wannText(l.zeit)) + '</span> ' + h(l.text) + '</li>'; }).join('') + '</ul></details>';
      html += '</section>';
    }
    return { titel: 'Termin', zurueck: true, html: html };
  };

  function dateiTyp(n) {
    var e = (String(n || '').split('.').pop() || '').toLowerCase();
    if (e === 'pdf') return ['pdf', 'PDF'];
    if (/^(png|jpe?g|gif|webp|heic|svg)$/.test(e)) return ['bild', e.slice(0, 4)];
    if (/^(docx?|odt|rtf|pages)$/.test(e)) return ['doc', 'DOC'];
    if (/^(xlsx?|ods|csv|numbers)$/.test(e)) return ['tab', 'XLS'];
    if (/^(pptx?|odp|key)$/.test(e)) return ['ppt', 'PPT'];
    return ['', (e || '?').slice(0, 4)];
  }
  function groesseText(b) { return !b ? '' : b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + ' KB' : (b / 1e6).toFixed(1).replace('.', ',') + ' MB'; }
  function materialZeile(m) {
    var n = (m.dateien || []).length, letzte = 0;
    (m.dateien || []).forEach(function (d) { (d.versionen || []).forEach(function (v) { if (v.zeit > letzte) letzte = v.zeit; }); if (d.zeit > letzte) letzte = d.zeit; });
    return '<a class="listen-zeile" href="#/material/' + m.id + '"><span class="av eckig">' + ik('material') + '</span><span class="lz-text"><strong>' + h(m.name) + '</strong><span class="leise klein">' +
      (m.kategorie ? h(m.kategorie) + ' · ' : '') + (n ? n + (n === 1 ? ' Datei' : ' Dateien') : 'Noch keine Datei') + (letzte ? ' · geändert ' + h(IS.datumKurz(IS.datumVon(letzte))) : '') + '</span></span><span class="pfeil">›</span></a>';
  }
  function waKarte(w, kompakt) {
    var t = w.terminId && IS.finde(S.db.termine, w.terminId);
    var art = { offen: 'Neuer Termin', ersatz: 'Ersatz gesucht', nachfassen: 'Noch nicht besetzt', nachricht: 'Nachricht an alle' }[w.art] || 'Nachricht';
    return '<div class="wa-karte"><div class="wa-kopf">' + ik('wa') + '<span><strong>WhatsApp-Gruppennachricht bereit</strong><br><span class="klein leise">' + h(art) + (t && !kompakt ? ' · ' + h(IS.terminTitel(S.db, t)) : '') + '</span></span></div>' +
      '<pre class="wa-text">' + h(w.text) + '</pre><div class="knoepfe links"><button class="btn gruen" data-a="wa-senden" data-id="' + w.id + '">' + ik('wa') + 'In WhatsApp öffnen</button><button class="btn link-btn" data-a="wa-erledigt" data-id="' + w.id + '">Schon gesendet</button></div></div>';
  }

  V.start = function () {
    if (!koord()) return V.termine();
    var j = jetzt(), p = ich(), k = kommende();
    var todo = '', wa = '';
    S.db.whatsapp.filter(function (w) { return !w.erledigt; }).forEach(function (w) { wa += waKarte(w); });
    k.forEach(function (t) {
      var b = IS.besetzung(t), tage = (IS.startMs(t) - j) / IS.TAG;
      if (b.frei > 0 && tage <= S.db.einstellungen.nachfassTage && IS.phase(t, j) !== 'vorrecht')
        todo += aufgabeZeile('warn', 'rot', 'Noch ' + b.frei + (b.frei === 1 ? ' Person' : ' Personen') + ' gesucht', IS.terminTitel(S.db, t) + ' · ' + tageBis(t), t.id);
      if (t.auto !== 'kein' && !t.fahrerId && b.anzahl > 0 && tage <= 14)
        todo += aufgabeZeile('auto', 'gelb', 'Fahrer fehlt', IS.terminTitel(S.db, t) + ' · ' + tageBis(t), t.id);
      if (IS.phase(t, j) === 'vorrecht' && p.vorrecht && !IS.dabei(t, p.id) && b.frei > 0)
        todo += aufgabeZeile('stern', 'lila', 'Dein Vorrecht · noch ' + relativ(t.vorrechtBis).replace('in ', ''), IS.terminTitel(S.db, t) + ' · ' + IS.datumKurz(t.datum), t.id);
    });
    var std = new Date(j).getHours(), gruss = std < 11 ? 'Guten Morgen' : std < 18 ? 'Hallo' : 'Guten Abend';
    var monat = k.filter(function (t) { return IS.startMs(t) - j < 30 * IS.TAG; });
    var offenePlaetze = monat.reduce(function (a, t) { return a + IS.besetzung(t).frei; }, 0);
    var besetzt = monat.filter(function (t) { return IS.besetzung(t).frei === 0; }).length;
    var html = '<p class="gruss">' + gruss + ', ' + h(vorname(p)) + '</p><p class="gruss-unter">' + h(IS.datumLang(IS.datumVon(j))) + '</p>';
    html += '<div class="kennzahlen"><div><b>' + monat.length + '</b><span>Termine in 30 Tagen</span></div><div><b>' + besetzt + '</b><span>davon voll besetzt</span></div><div><b>' + offenePlaetze + '</b><span>offene Plätze</span></div><div><b>' + (S.db.ideen || []).filter(function (i) { return i.status !== 'erledigt'; }).length + '</b><span>offene Ideen</span></div></div>';
    html += '<h2 class="abschnitt">Zu erledigen</h2>' + wa + (todo ? '<div class="karte todo-liste">' + todo + '</div>' : (wa ? '' : '<div class="karte ruhig">' + ik('check') + ' Nichts zu tun.</div>'));
    var bald = k.filter(function (t) { return IS.startMs(t) - j < 21 * IS.TAG; });
    html += '<div class="abschnitt-zeile"><h2 class="abschnitt">Nächste 3 Wochen</h2><a href="#/kalender" class="klein">Alle Termine</a></div>' + (bald.length ? bald.map(function (t) { return terminKarte(t, { zusage: true }); }).join('') : leer('kalender', 'Keine Termine', ''));
    var m = meine().slice(0, 3);
    if (m.length) html += '<h2 class="abschnitt">Meine nächsten Einsätze</h2>' + m.map(einsatzKarte).join('');
    return { titel: 'Übersicht', html: html, fab: true };
  };
  function aufgabeZeile(icon, farbe, titel, txt, tid) {
    return '<a class="aufgabe ' + farbe + '" href="#/t/' + tid + '">' + ik(icon) + '<span><strong>' + h(titel) + '</strong><br><span class="leise klein">' + h(txt) + '</span></span><span class="pfeil">›</span></a>';
  }

  V.kalender = function () {
    var j = jetzt(), heute = IS.datumVon(j), m = S.ui.monat || heute.slice(0, 7), y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1;
    var gewaehlt = S.ui.tag && S.ui.tag.slice(0, 7) === m ? S.ui.tag : (heute.slice(0, 7) === m ? heute : m + '-01');
    var erster = new Date(y, mo, 1), versatz = (erster.getDay() + 6) % 7, tage = new Date(y, mo + 1, 0).getDate(), k = koord();
    // Team: eigene Einsätze hervorgehoben, alle anderen ausgegraut
    function karteKal(t) { return terminKarte(t, { zusage: true, fremd: !k && !IS.dabei(t, S.wer) }); }
    var html = '<div class="kal-leiste"><button class="icon-btn" data-a="monat" data-d="-1" aria-label="Voriger Monat">' + ik('zurueck') + '</button><h2>' + IS.MONAT[mo] + ' ' + y + '</h2><button class="icon-btn spiegel" data-a="monat" data-d="1" aria-label="Nächster Monat">' + ik('zurueck') + '</button>' +
      '<div class="umschalter">' + [['monat', 'Monat'], ['liste', 'Liste'], ['tabelle', 'Tabelle']].filter(function (v) { return koord() || v[0] !== 'tabelle'; }).map(function (v) { return '<button class="' + ((S.ui.kalAnsicht || 'monat') === v[0] ? 'an' : '') + '" data-a="kal-ansicht" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>' +
      (koord() ? '<button class="btn klein excel-btn" data-a="export" data-m="' + m + '" title="Als Excel-Tabelle herunterladen">' + ik('tabelle') + '<span>Excel</span></button>' : '') + '</div>';
    if (S.ui.kalAnsicht === 'liste') {
      var alle = sortiert(S.db.termine.filter(function (t) { return t.datum.slice(0, 7) === m; }));
      return { titel: koord() ? 'Termine' : 'Kalender', html: html + (alle.length ? alle.map(karteKal).join('') : leer('kalender', 'Keine Termine in diesem Monat', '')), fab: true };
    }
    if (S.ui.kalAnsicht === 'tabelle' && koord()) return { titel: 'Termine', html: html + terminTabelle(m), fab: true, breit: true };
    html += '<div class="karte kal"><div class="kal-kopf">' + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="kal-raster">';
    for (var i = 0; i < versatz; i++) html += '<span class="kal-tag aus"></span>';
    for (var d = 1; d <= tage; d++) {
      var ds = m + '-' + (d < 10 ? '0' : '') + d, ts = S.db.termine.filter(function (t) { return t.datum === ds; });
      var punkte = ts.map(function (t) {
        var b = IS.besetzung(t), ph = IS.phase(t, j);
        if (!k) return '<i class="p ' + (IS.dabei(t, S.wer) && t.status !== 'abgesagt' ? 'ich' : 'grau') + '"></i>';
        return '<i class="p ' + (ph === 'abgesagt' || ph === 'vorbei' ? 'grau' : b.frei === 0 ? 'gruen' : ph === 'vorrecht' ? 'lila' : b.anzahl ? 'gelb' : 'rot') + '"></i>';
      }).join('');
      html += '<button class="kal-tag' + (ds === heute ? ' heute' : '') + (ds === gewaehlt ? ' gewaehlt' : '') + '" data-a="kal-tag" data-d="' + ds + '"><span>' + d + '</span><span class="punkte">' + punkte + '</span></button>';
    }
    html += '</div><div class="legende">' + (k ? '<span><i class="p rot"></i>offen</span><span><i class="p gelb"></i>teilweise</span><span><i class="p gruen"></i>besetzt</span><span><i class="p lila"></i>Vorrecht</span>' : '<span><i class="p ich"></i>deine Einsätze</span><span><i class="p grau"></i>andere Termine</span>') + '</div></div>';
    var amTag = sortiert(S.db.termine.filter(function (t) { return t.datum === gewaehlt; }));
    html += '<h2 class="abschnitt">' + h(IS.datumLang(gewaehlt)) + '</h2>' + (amTag.length ? amTag.map(karteKal).join('') : '<p class="leise">Keine Termine.' + (koord() ? ' <a href="#/neu" data-a="neu-am" data-d="' + gewaehlt + '">Termin anlegen</a>' : '') + '</p>');
    return { titel: k ? 'Termine' : 'Kalender', html: html, fab: true };
  };

  function statusText(t) {
    var ph = IS.phase(t, jetzt()), b = IS.besetzung(t);
    if (ph === 'abgesagt') return 'abgesagt'; if (b.frei === 0) return 'besetzt';
    return ph === 'vorrecht' ? 'vorrecht' : 'offen';
  }
  function terminTabelle(m) {
    var f = S.ui.tabFilter || {}, sort = S.ui.tabSort || 'datum', ab = S.ui.tabAb ? -1 : 1, q = (f.q || '').toLowerCase();
    var zeilen = S.db.termine.filter(function (t) { return t.datum.slice(0, 7) === m; }).map(function (t) {
      var team = t.teilnehmer.map(function (x) { return IS.name(S.db, x.personId) + (t.leadId === x.personId ? ' (Lead)' : ''); }).join(', ');
      return { t: t, datum: t.datum + t.beginn, workshop: IS.workshopName(S.db, t) + (t.thema ? ' – ' + t.thema : ''), schule: IS.schuleName(S.db, t) + (t.klasse ? ' (' + t.klasse + ')' : ''),
        ort: t.ort || '', team: team, fahrer: t.auto === 'kein' ? '' : IS.AUTOS[t.auto] + ' · ' + (t.fahrerId ? IS.name(S.db, t.fahrerId) : 'Fahrer offen'), status: statusText(t), schueler: t.schueler || '' };
    }).filter(function (z) {
      if (f.status && z.status !== f.status) return false;
      return !q || (z.workshop + ' ' + z.schule + ' ' + z.ort + ' ' + z.team).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return (a[sort] > b[sort] ? 1 : a[sort] < b[sort] ? -1 : 0) * ab; });
    function kopf(k, txt) { return '<th><button data-a="tab-sort" data-v="' + k + '">' + txt + (sort === k ? (ab > 0 ? ' ↑' : ' ↓') : '') + '</button></th>'; }
    var html = '<div class="filter-leiste"><input type="search" placeholder="Filtern nach Schule, Workshop, Person …" value="' + h(f.q || '') + '" data-a="tab-q" aria-label="Filtern">' +
      '<select data-a="tab-status" aria-label="Status"><option value="">Alle Status</option>' + [['offen', 'Offen'], ['vorrecht', 'Vorrecht'], ['besetzt', 'Besetzt'], ['abgesagt', 'Abgesagt']].map(function (o) { return '<option value="' + o[0] + '"' + (f.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';
    html += '<div class="tabelle-rahmen"><table class="tab"><thead><tr>' + kopf('datum', 'Datum') + '<th>Zeit</th>' + kopf('workshop', 'Workshop') + kopf('schule', 'Schule') + kopf('ort', 'Ort') + kopf('team', 'Team') + '<th>Auto</th>' + kopf('schueler', 'Schüler') + kopf('status', 'Status') + '</tr></thead><tbody>';
    html += zeilen.length ? zeilen.map(function (z) {
      return '<tr data-a="tab-zeile" data-id="' + z.t.id + '" class="' + (z.status === 'abgesagt' ? 'abgesagt' : '') + '"><td class="nowrap">' + h(IS.datumKurz(z.t.datum)) + '</td><td class="nowrap">' + h(z.t.beginn + '–' + z.t.ende) + '</td><td>' + h(z.workshop) + '</td><td>' + h(z.schule) + '</td><td>' + h(z.ort) + '</td><td>' + h(z.team || '–') + '</td><td>' + h(z.fahrer || '–') + '</td><td>' + h(z.schueler) + '</td><td class="nowrap">' + pill(z.t) + '</td></tr>';
    }).join('') : '<tr><td colspan="9" class="leise">Keine Termine für diese Auswahl.</td></tr>';
    return html + '</tbody></table></div><p class="leise klein">' + zeilen.length + (zeilen.length === 1 ? ' Termin' : ' Termine') + ' · Spaltenkopf antippen zum Sortieren</p>';
  }

  /* Termin anlegen / bearbeiten */
  V.neu = function () { return terminForm(null); };
  V.bearbeiten = function (r) { return terminForm(IS.finde(S.db.termine, r.id)); };
  function terminForm(t) {
    if (!koord()) return { titel: 'Kein Zugriff', html: leer('warn', 'Nur für die Koordination', '') };
    var neu = !t, w0 = S.db.workshops[0], vorlage = neu && S.ui.vorlage;
    t = t || vorlage || { datum: S.ui.neuDatum || IS.datumVon(jetzt() + 14 * IS.TAG), beginn: '08:00', ende: '', bedarf: w0 ? w0.bedarf : 2, auto: 'fh', workshopId: '', schuleId: '' };
    var frei = !neu || !!vorlage;
    var html = (vorlage ? '<div class="info-band">' + ik(vorlage.ideeId ? 'idee' : 'kopie') + '<span>' + (vorlage.ideeId ? 'Aus der Idee „' + h(vorlage.ideeTitel) + '“. Die Idee wird nach dem Anlegen als erledigt markiert.' : 'Kopie eines bestehenden Termins. Datum und Klasse anpassen, das Team wird nicht übernommen.') + '</span></div>' : '') +
      (neu && IS.fehlendeVorlagen(S.db).length ? '<div class="info-band">' + ik('stern') + '<span><strong>Eure Workshops aus den Folien fehlen noch in der Auswahl</strong><br><span class="leise klein">Einmal übernehmen, dann stehen sie hier mit Ablauf und Packliste zur Wahl.</span></span><button type="button" class="btn blau klein" data-a="vorlagen-uebernehmen">Übernehmen</button></div>' : '') +
      '<form class="karte formular" data-f="termin">' + (neu ? '' : '<input type="hidden" name="id" value="' + t.id + '">') + (vorlage && vorlage.ideeId ? '<input type="hidden" name="ideeId" value="' + h(vorlage.ideeId) + '">' : '') +
      '<label class="feld"><span>Workshop</span><select name="workshopId" data-a="ws-wahl"><option value="">Bitte wählen …</option>' +
      S.db.workshops.map(function (w) { return '<option value="' + w.id + '"' + (t.workshopId === w.id ? ' selected' : '') + '>' + h(w.name) + '</option>'; }).join('') +
      '<option value="_frei"' + (frei && !t.workshopId ? ' selected' : '') + '>Anderer Workshop …</option></select></label>' +
      '<label class="feld' + (frei && !t.workshopId ? '' : ' versteckt') + '" id="ws-frei"><span>Name des Workshops</span><input name="workshopText" value="' + h(t.workshopText || '') + '"></label>' +
      schwerpunktFeld(IS.finde(S.db.workshops, t.workshopId), t.variante) +
      '<label class="feld"><span>Schule</span><select name="schuleId" data-a="schule-wahl"><option value="">Bitte wählen …</option>' +
      S.db.schulen.map(function (s) { return '<option value="' + s.id + '"' + (t.schuleId === s.id ? ' selected' : '') + '>' + h(s.name) + '</option>'; }).join('') +
      '<option value="_frei"' + (frei && !t.schuleId ? ' selected' : '') + '>Andere Schule …</option></select></label>' +
      '<label class="feld' + (frei && !t.schuleId ? '' : ' versteckt') + '" id="schule-frei"><span>Name der Schule</span><input name="schuleText" value="' + h(t.schuleText || '') + '"></label>' +
      '<div class="reihe"><label class="feld"><span>Ort</span><input name="ort" value="' + h(t.ort || '') + '" placeholder="z. B. Graz"></label>' +
      '<label class="feld"><span>Schüleranzahl</span><input name="schueler" inputmode="numeric" value="' + h(t.schueler || '') + '" placeholder="z. B. 22"></label></div>' +
      '<label class="feld"><span>Thema / Schwerpunkt (optional)</span><input name="thema" value="' + h(t.thema || '') + '" placeholder="z. B. Junior Company Ideenfindung"></label>' +
      '<div class="reihe"><label class="feld"><span>Datum</span><input type="date" name="datum" required value="' + h(t.datum) + '"></label>' +
      '<label class="feld"><span>Beginn</span><input type="time" name="beginn" required value="' + h(t.beginn) + '"></label>' +
      '<label class="feld"><span>Ende</span><input type="time" name="ende" required value="' + h(t.ende) + '"></label></div>' +
      '<div class="reihe"><label class="feld"><span>Klasse / Gruppe</span><input name="klasse" value="' + h(t.klasse || '') + '" placeholder="z. B. 3B"></label>' +
      '<label class="feld schmal"><span>Personen</span><div class="stepper"><button type="button" data-a="step" data-d="-1" aria-label="Weniger">−</button><input name="bedarf" inputmode="numeric" value="' + h(t.bedarf) + '"><button type="button" data-a="step" data-d="1" aria-label="Mehr">+</button></div></label></div>' +
      '<fieldset class="feld"><legend>Auto</legend><div class="segment">' + ['fh', 'miet', 'eigen', 'kein'].map(function (a) { return '<label><input type="radio" name="auto" data-a="auto-wahl" value="' + a + '"' + (t.auto === a ? ' checked' : '') + '><span>' + IS.AUTOS[a].replace(' Auto', '').replace('Eigenes', 'Eigenes') + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<div class="reihe' + (t.auto === 'kein' ? ' versteckt' : '') + '" id="auto-zeit"><label class="feld"><span>Auto reserviert von</span><input type="time" name="autoVon" value="' + h(t.autoVon || '') + '"></label><label class="feld"><span>bis</span><input type="time" name="autoBis" value="' + h(t.autoBis || '') + '"></label></div>' +
      '<label class="feld"><span>Treffpunkt (optional)</span><input name="treffpunkt" value="' + h(t.treffpunkt || '') + '" placeholder="z. B. 7:45 Büro"></label>' +
      '<details class="unterteil"' + (neu ? '' : ' open') + '><summary>Adresse und Ansprechperson</summary>' +
      '<label class="feld"><span>Adresse</span><input name="adresse" value="' + h(t.adresse || '') + '"></label>' +
      '<label class="feld"><span>Ansprechperson</span><input name="kontaktName" value="' + h(t.kontaktName || '') + '"></label>' +
      '<div class="reihe"><label class="feld"><span>Telefon</span><input name="kontaktTel" type="tel" value="' + h(t.kontaktTel || '') + '"></label><label class="feld"><span>E-Mail</span><input name="kontaktMail" type="email" value="' + h(t.kontaktMail || '') + '"></label></div>' +
      '<label class="feld"><span>Bundesland (außerhalb der Steiermark = Marketing-Kostenstelle)</span>' + bundeslandSelect('bundesland', t.bundesland || '', 'Automatisch (Schule/Postleitzahl)') + '</label>' +
      '<p class="leise klein">Wird beim Auswählen der Schule automatisch ausgefüllt.</p></details>' +
      ablaufFeld(t, neu) +
      '<label class="feld"><span>Material / Packliste</span><textarea name="packliste" rows="2" placeholder="Wird vom Workshop vorgeschlagen">' + h(t.packliste || '') + '</textarea></label>' +
      '<label class="feld"><span>Notiz fürs Team (optional)</span><textarea name="notiz" rows="2">' + h(t.notiz || '') + '</textarea></label>' +
      (neu ? '<label class="check"><input type="checkbox" name="sofortFrei"><span><strong>Sofort für alle öffnen</strong><br><span class="leise klein">Ohne ' + S.db.einstellungen.vorrechtStunden + ' Stunden Vorrecht der Koordination</span></span></label>' : '') +
      '<div class="knoepfe klebe"><a class="btn" href="' + (neu ? '#/start' : '#/t/' + t.id) + '">Abbrechen</a><button class="btn blau" type="submit">' + (neu ? 'Termin anlegen' : 'Speichern') + '</button></div></form>';
    return { titel: neu ? 'Neuer Termin' : 'Termin bearbeiten', zurueck: true, html: html };
  }

  function schwerpunktOptionen(w, wahl) {
    var l = IS.schwerpunkte(w), da = l.some(function (x) { return x.name === wahl; });
    return l.map(function (x, i) { var sel = da ? x.name === wahl : i === 0; return '<option value="' + h(x.name) + '"' + (sel ? ' selected' : '') + '>' + h(x.name || 'Standard') + '</option>'; }).join('');
  }
  function schwerpunktFeld(w, wahl) {
    var opt = schwerpunktOptionen(w, wahl);
    return '<label class="feld' + (opt ? '' : ' versteckt') + '" id="ws-schwerpunkt"><span>Schwerpunkt</span><select name="variante" data-a="schwerpunkt-wahl">' + opt + '</select></label>';
  }
  function ablaufZeileHtml(x) {
    return '<div class="ablauf-zeile' + (x.pause ? ' pause' : '') + '" data-fest="' + (x.fest ? 1 : 0) + '"><span class="ab-zeit"></span>' +
      '<input class="ab-dauer" inputmode="numeric" value="' + h(x.dauer) + '" aria-label="Minuten"><span class="ab-min">Min.</span>' +
      '<input class="ab-titel" value="' + h(x.titel) + '" aria-label="Phase"><button type="button" class="icon-btn" data-a="ablauf-weg" aria-label="Phase entfernen">' + ik('x') + '</button></div>';
  }
  function ablaufFeld(t, neu) {
    var wsT = IS.finde(S.db.workshops, t.workshopId), vT = t.variante || ((IS.schwerpunkte(wsT)[0] || {}).name || '');
    var liste = t.ablauf && t.ablauf.length ? t.ablauf : (t.beginn && t.ende ? IS.ablaufVorschlag(wsT, t.beginn, t.ende, vT) : []);
    var auto = !(t.ablauf && t.ablauf.length) || (neu && !t.id && !(S.ui.vorlage && S.ui.vorlage.ablauf));
    return '<details class="unterteil ablauf-feld" open><summary>Ablauf / Zeitplan <span class="leise klein" id="ablauf-summe"></span></summary>' +
      '<p class="leise klein">Vorschlag passend zu Workshop und Dauer. Minuten oder Bezeichnung ändern, Phasen hinzufügen oder entfernen – die Uhrzeiten rechnen sich mit.</p>' +
      '<div class="reihe"><label class="feld schmal"><span>Aufbau vorher (Min.)</span><input name="aufbau" inputmode="numeric" value="' + h(t.aufbau != null ? t.aufbau : 30) + '"></label></div>' +
      '<div id="ablauf-liste" data-auto="' + (auto ? 1 : 0) + '">' + (liste.length ? liste.map(ablaufZeileHtml).join('') : '<p class="leise klein ablauf-leer">Workshop und Uhrzeit wählen, dann erscheint ein Vorschlag.</p>') + '</div>' +
      '<div class="knoepfe links"><button type="button" class="btn klein" data-a="ablauf-zeile">' + ik('plus') + 'Phase</button><button type="button" class="btn klein" data-a="ablauf-vorschlag">Vorschlag neu berechnen</button></div></details>';
  }
  function ablaufMinuten(f) { return f.beginn.value && f.ende.value ? (IS.lokalMs('2000-01-01', f.ende.value) - IS.lokalMs('2000-01-01', f.beginn.value)) / 60000 : 0; }
  // Uhrzeiten und Summe im Editor aktualisieren
  function ablaufAktualisieren(f) {
    var liste = f.querySelector('#ablauf-liste'); if (!liste) return;
    var t = f.beginn.value ? IS.lokalMs('2000-01-01', f.beginn.value) : null, summe = 0;
    liste.querySelectorAll('.ablauf-zeile').forEach(function (z) {
      var d = Math.max(0, parseInt(z.querySelector('.ab-dauer').value, 10) || 0);
      z.classList.toggle('pause', /^pause\b/i.test(z.querySelector('.ab-titel').value.trim()));
      z.querySelector('.ab-zeit').textContent = t !== null ? IS.zeitVon(t + summe * 60000) : '';
      summe += d;
    });
    var soll = ablaufMinuten(f), el = f.querySelector('#ablauf-summe');
    if (el) { el.textContent = summe ? '· ' + summe + (soll ? ' von ' + soll : '') + ' Min.' : ''; el.classList.toggle('warn-text', !!soll && summe !== soll); }
  }
  function ablaufNeu(f) {
    var liste = f.querySelector('#ablauf-liste'); if (!liste) return;
    var w = IS.finde(S.db.workshops, f.workshopId.value), min = ablaufMinuten(f);
    if (!min) return;
    liste.innerHTML = IS.ablaufVorschlag(w, f.beginn.value, f.ende.value, f.variante ? f.variante.value : '').map(ablaufZeileHtml).join('');
    liste.dataset.auto = '1';
    ablaufAktualisieren(f);
  }

  V.team = function () {
    if (!koord()) return V.mehr();
    var personen = S.db.personen.slice().sort(function (a, b) { return (b.aktiv !== false) - (a.aktiv !== false) || (IS.istKoord(b) - IS.istKoord(a)) || a.name.localeCompare(b.name); });
    var rollen = { admin: 'Admin', koordination: 'Koordination', team: 'Team' };
    var html = '<div class="abschnitt-zeile"><p class="einleitung">Jede Person bekommt einmal ihren persönlichen Link. Danach bleibt das Handy angemeldet.</p><button class="btn blau" data-a="person-neu">' + ik('plus') + 'Person</button></div><div class="karte liste">';
    personen.forEach(function (p) {
      var n = kommende().filter(function (t) { return IS.dabei(t, p.id); }).length;
      html += '<a class="listen-zeile' + (p.aktiv === false ? ' inaktiv' : '') + '" href="#/person/' + p.id + '"><span class="av">' + h(initialen(p)) + '</span><span class="lz-text"><strong>' + h(p.name) + (abwesendText(p.id) ? ' <span class="tag warn">' + h(abwesendText(p.id)) + '</span>' : '') + '</strong><span class="leise klein">' + rollen[p.rolle] + (p.vorrecht ? ' · Vorrecht' : '') + (p.aktiv === false ? ' · deaktiviert' : ' · ' + n + (n === 1 ? ' Einsatz' : ' Einsätze')) + '</span></span>' +
        '<span class="kanaele" title="Benachrichtigungen">' + '<span class="' + (p.push ? 'an' : 'aus') + '" title="Handy-Mitteilungen ' + (p.push ? 'aktiv' : 'nicht aktiviert') + '">' + ik('handy') + '</span><span class="' + (p.email ? 'an' : 'aus') + '" title="E-Mail ' + (p.email ? 'vorhanden' : 'fehlt') + '">' + ik('mail') + '</span></span><span class="pfeil">›</span></a>';
    });
    html += '</div><p class="leise klein">' + ik('handy', 'mini') + ' Handy-Mitteilungen aktiv · ' + ik('mail', 'mini') + ' E-Mail-Adresse vorhanden. Grau = fehlt, dann kommen Erinnerungen nur über den anderen Weg.</p>';
    return { titel: 'Team', html: html };
  };

  V.person = function (r) {
    var p = IS.person(S.db, r.id);
    if (!p || !koord()) return { titel: 'Person', zurueck: true, html: leer('warn', 'Nicht gefunden', '') };
    var darf = admin() || p.rolle !== 'admin';
    var link = darf && p.token ? persLink(p) : '';
    var html = '<section class="karte detail-kopf person-kopf"><span class="av gross">' + h(initialen(p)) + '</span><div><h2>' + h(p.name) + '</h2><p class="leise">' + h(p.tel || 'keine Nummer') + ' · ' + h(p.email || 'keine E-Mail') + '</p></div></section>';
    if (link) html += '<section class="karte"><div class="karte-kopf"><h3>Persönlicher Link</h3></div><p class="leise">Einmal schicken. ' + h(vorname(p)) + ' tippt darauf, und das Handy bleibt angemeldet. Der Link läuft nicht ab.</p>' +
      '<div class="link-box">' + h(link) + '</div><div class="knopf-raster">' +
      (p.tel ? '<button class="btn gruen" data-a="link-wa" data-id="' + p.id + '">' + ik('wa') + 'Per WhatsApp schicken</button>' : '') +
      '<button class="btn" data-a="link-kopieren" data-id="' + p.id + '">' + ik('link') + 'Link kopieren</button>' +
      (DEMO_MODUS ? '<button class="btn" data-a="link-demo" data-id="' + p.id + '">' + ik('handy') + 'Demo: als ' + h(vorname(p)) + ' öffnen</button>' : '') +
      '<button class="btn rot-text" data-a="link-neu" data-id="' + p.id + '">Neuen Link erzeugen</button></div><p class="leise klein">„Neuen Link erzeugen" macht den alten Link ungültig, zum Beispiel wenn ein Handy verloren ging.</p></section>';
    if (darf) html += '<section class="karte"><div class="karte-kopf"><h3>Daten</h3></div>' + personFormular(p) + '</section>';
    var abw = (S.db.abwesenheiten || []).filter(function (a) { return a.personId === p.id && a.bis >= IS.datumVon(jetzt()); });
    if (abw.length) html += '<section class="karte"><div class="karte-kopf"><h3>Abwesenheiten</h3><a class="klein" href="#/abwesenheiten">Verwalten</a></div>' + abw.map(function (a) { return '<div class="zeile">' + ik('abwesend') + '<span>' + h(IS.datumKurz(a.von)) + (a.bis !== a.von ? ' – ' + h(IS.datumKurz(a.bis)) : '') + (a.notiz ? ' · ' + h(a.notiz) : '') + '</span></div>'; }).join('') + '</section>';
    var einsaetze = kommende().filter(function (t) { return IS.dabei(t, p.id); });
    html += '<section class="karte"><div class="karte-kopf"><h3>Kommende Einsätze</h3></div>' + (einsaetze.length ? einsaetze.map(function (t) { return '<a class="zeile link" href="#/t/' + t.id + '">' + ik('kalender') + '<span>' + h(IS.datumKurz(t.datum)) + ' · ' + h(IS.terminTitel(S.db, t)) + '</span></a>'; }).join('') : '<p class="leise">Keine.</p>') + '</section>';
    if (darf && p.id !== S.wer) html += '<div class="knoepfe links"><button class="btn rot-text" data-a="person-loeschen" data-id="' + p.id + '">' + ik('muell') + 'Person löschen</button></div>';
    return { titel: 'Person', zurueck: true, html: html };
  };
  function personFormular(p) {
    p = p || { rolle: 'team', aktiv: true };
    return '<form class="formular" data-f="person">' + (p.id ? '<input type="hidden" name="id" value="' + p.id + '">' : '') +
      '<label class="feld"><span>Name</span><input name="name" required value="' + h(p.name || '') + '"></label>' +
      '<div class="reihe"><label class="feld"><span>Handynummer (für WhatsApp)</span><input name="tel" type="tel" value="' + h(p.tel || '') + '" placeholder="+43 …"></label>' +
      '<label class="feld"><span>E-Mail (für Erinnerungen)</span><input name="email" type="email" value="' + h(p.email || '') + '"></label></div>' +
      '<label class="feld"><span>Stundensatz Honorarnote (€, leer = Standard ' + h(String(S.db.einstellungen.honorarSatz || '').replace('.', ',')) + ')</span><input name="honorarSatz" inputmode="decimal" value="' + h(p.honorarSatz ? String(p.honorarSatz).replace('.', ',') : '') + '"></label>' +
      '<label class="feld"><span>Rolle</span><select name="rolle"><option value="team"' + (p.rolle === 'team' ? ' selected' : '') + '>Team</option><option value="koordination"' + (p.rolle === 'koordination' ? ' selected' : '') + '>Koordination</option>' + (admin() ? '<option value="admin"' + (p.rolle === 'admin' ? ' selected' : '') + '>Admin</option>' : '') + '</select></label>' +
      '<label class="check"><input type="checkbox" name="vorrecht"' + (p.vorrecht ? ' checked' : '') + '><span><strong>Vorrecht bei neuen Terminen</strong><br><span class="leise klein">Darf sich in den ersten ' + S.db.einstellungen.vorrechtStunden + ' Stunden eintragen</span></span></label>' +
      (p.id ? '<label class="check"><input type="checkbox" name="aktiv"' + (p.aktiv !== false ? ' checked' : '') + '><span><strong>Aktiv</strong><br><span class="leise klein">Deaktivierte Personen können sich nicht mehr anmelden</span></span></label>' : '') +
      '<div class="knoepfe"><button class="btn blau" type="submit">' + (p.id ? 'Speichern' : 'Person anlegen') + '</button></div></form>';
  }

  V.listen = function () {
    if (!koord()) return V.mehr();
    var reiter = S.ui.listenReiter || 'schulen';
    var html = '<div class="umschalter breit"><button class="' + (reiter === 'schulen' ? 'an' : '') + '" data-a="reiter" data-v="schulen">Schulen</button><button class="' + (reiter === 'workshops' ? 'an' : '') + '" data-a="reiter" data-v="workshops">Workshops</button></div>';
    if (reiter === 'schulen') {
      html += '<div class="abschnitt-zeile"><p class="einleitung">Beim Anlegen eines Termins werden Adresse und Ansprechperson übernommen.</p><button class="btn blau" data-a="schule-neu">' + ik('plus') + 'Schule</button></div><div class="karte liste">' +
        (S.db.schulen.length ? S.db.schulen.map(function (s) { return '<button class="listen-zeile" data-a="schule-edit" data-id="' + s.id + '"><span class="av eckig">' + ik('schule') + '</span><span class="lz-text"><strong>' + h(s.name) + '</strong><span class="leise klein">' + h(s.kontaktName || 'Keine Ansprechperson') + (s.adresse ? ' · ' + h(s.adresse) : '') + '</span></span><span class="pfeil">›</span></button>'; }).join('') : '<p class="leise pad">Noch keine Schulen.</p>') + '</div>';
    } else {
      var fehlt = IS.fehlendeVorlagen(S.db);
      html += '<div class="abschnitt-zeile"><p class="einleitung">Dauer, Personenzahl, Ablauf und Packliste werden beim neuen Termin vorgeschlagen.</p><button class="btn blau" data-a="workshop-neu">' + ik('plus') + 'Workshop</button></div>' +
        (fehlt.length ? '<div class="info-band">' + ik('stern') + '<span><strong>' + (fehlt.length === IS.WORKSHOP_VORLAGEN.length ? 'Eure Workshops aus den Folien übernehmen?' : fehlt.length + (fehlt.length === 1 ? ' Workshop' : ' Workshops') + ' aus den Folien noch nicht in der Liste') + '</strong><br><span class="leise klein">' + h(fehlt.map(function (v) { return v.name; }).join(', ')) + ' – jeweils mit Ablauf und Packliste. Bestehende Workshops bleiben unverändert.</span></span><button class="btn blau klein" data-a="vorlagen-uebernehmen">Übernehmen</button></div>' : '') +
        '<div class="karte liste">' +
        (S.db.workshops.length ? S.db.workshops.map(function (w) { return '<button class="listen-zeile" data-a="workshop-edit" data-id="' + w.id + '"><span class="av eckig">' + ik('stern') + '</span><span class="lz-text"><strong>' + h(w.name) + '</strong><span class="leise klein">' + Math.round(w.dauer / 6) / 10 + ' Std · ' + w.bedarf + ' Personen' + (w.varianten && w.varianten.length ? ' · ' + IS.schwerpunkte(w).length + ' Schwerpunkte' : (w.ablauf && w.ablauf.length ? ' · ' + w.ablauf.length + ' Phasen' : '')) + '</span></span><span class="pfeil">›</span></button>'; }).join('') : '<p class="leise pad">Noch keine Workshops.</p>') + '</div>';
    }
    return { titel: 'Schulen & Workshops', zurueck: true, html: html };
  };

  V.projekte = function () {
    var k = koord(), liste = S.db.projekte.slice().sort(function (a, b) { return (a.status === 'aktiv' ? 0 : 1) - (b.status === 'aktiv' ? 0 : 1); });
    var meineAufg = [];
    S.db.projekte.forEach(function (p) { p.aufgaben.forEach(function (a) { if (a.zustaendig === S.wer && !a.erledigt) meineAufg.push({ p: p, a: a }); }); });
    var html = k ? '<div class="abschnitt-zeile"><span></span><button class="btn blau" data-a="projekt-neu">' + ik('plus') + 'Projekt</button></div>' : '';
    if (meineAufg.length) html += '<h2 class="abschnitt">Meine offenen Aufgaben</h2><div class="karte liste">' + meineAufg.map(function (x) { return aufgabeCheck(x.p, x.a, true); }).join('') + '</div>';
    html += '<h2 class="abschnitt">Projekte</h2>' + (liste.length ? liste.map(function (p) {
      var fertig = p.aufgaben.filter(function (a) { return a.erledigt; }).length, n = p.aufgaben.length;
      return '<a class="karte projekt' + (p.status !== 'aktiv' ? ' inaktiv' : '') + '" href="#/projekt/' + p.id + '"><div class="karte-kopf"><h3>' + h(p.name) + '</h3>' + (p.status !== 'aktiv' ? '<span class="pill grau">Abgeschlossen</span>' : '') + '</div>' +
        (p.stand || p.bezirk ? '<p class="klein"><strong>' + h(p.stand || '') + '</strong>' + (p.bezirk ? ' · ' + h(p.bezirk) : '') + '</p>' : '') +
        (p.beschreibung ? '<p class="leise klein">' + h(p.beschreibung) + '</p>' : '') + '<div class="fortschritt"><i style="width:' + (n ? Math.round(fertig / n * 100) : 0) + '%"></i></div><span class="leise klein">' + fertig + ' von ' + n + ' Aufgaben erledigt</span></a>';
    }).join('') : leer('projekt', 'Noch keine Projekte', ''));
    return { titel: 'Projekte', zurueck: true, html: html };
  };
  function aufgabeCheck(p, a, mitProjekt) {
    var z = a.zustaendig && IS.person(S.db, a.zustaendig), darf = koord() || a.zustaendig === S.wer;
    var ueber = a.faellig && !a.erledigt && a.faellig < IS.datumVon(jetzt());
    return '<div class="aufgabe-zeile' + (a.erledigt ? ' erledigt' : '') + '"><button class="haken" ' + (darf ? 'data-a="aufgabe-haken" data-p="' + p.id + '" data-id="' + a.id + '"' : 'disabled') + ' aria-label="' + (a.erledigt ? 'Als offen markieren' : 'Als erledigt markieren') + '">' + (a.erledigt ? ik('check') : '') + '</button>' +
      '<span class="lz-text"><strong>' + h(a.titel) + '</strong><span class="leise klein">' + (mitProjekt ? h(p.name) + ' · ' : '') + (z ? h(z.name) : 'Niemand zuständig') + (a.faellig ? ' · <span class="' + (ueber ? 'warn-text' : '') + '">bis ' + h(IS.datumKurz(a.faellig)) + '</span>' : '') + '</span></span>' +
      (koord() && !mitProjekt ? '<button class="icon-btn" data-a="aufgabe-edit" data-p="' + p.id + '" data-id="' + a.id + '" aria-label="Bearbeiten">' + ik('stift') + '</button>' : '') + '</div>';
  }
  V.projekt = function (r) {
    var p = IS.finde(S.db.projekte, r.id);
    if (!p) return { titel: 'Projekt', zurueck: true, html: leer('warn', 'Nicht gefunden', '') };
    var offen = p.aufgaben.filter(function (a) { return !a.erledigt; }), fertig = p.aufgaben.filter(function (a) { return a.erledigt; });
    var html = '<section class="karte"><div class="karte-kopf"><h2>' + h(p.name) + '</h2>' + (koord() ? '<button class="icon-btn" data-a="projekt-edit" data-id="' + p.id + '" aria-label="Projekt bearbeiten">' + ik('stift') + '</button>' : '') + '</div>' + (p.beschreibung ? '<p class="leise">' + h(p.beschreibung) + '</p>' : '') +
      (p.stand || p.bezirk || (p.verantwortlich || []).length ? '<p class="klein">' + [p.stand ? 'Stand: <strong>' + h(p.stand) + '</strong>' : '', p.bezirk ? 'Bezirk: ' + h(p.bezirk) : '', (p.verantwortlich || []).length ? 'Verantwortung: ' + h(p.verantwortlich.map(function (id) { var x = IS.person(S.db, id); return x ? x.name : ''; }).filter(Boolean).join(', ')) : ''].filter(Boolean).join(' · ') + '</p>' : '') + '</section>';
    html += '<div class="abschnitt-zeile"><h2 class="abschnitt">Aufgaben</h2>' + (koord() ? '<button class="btn" data-a="aufgabe-neu" data-p="' + p.id + '">' + ik('plus') + 'Aufgabe</button>' : '') + '</div>';
    html += '<div class="karte liste">' + (offen.length ? offen.map(function (a) { return aufgabeCheck(p, a); }).join('') : '<p class="leise pad">Keine offenen Aufgaben.</p>') + '</div>';
    if (fertig.length) html += '<details class="vorbei"><summary>Erledigt (' + fertig.length + ')</summary><div class="karte liste">' + fertig.map(function (a) { return aufgabeCheck(p, a); }).join('') + '</div></details>';
    return { titel: 'Projekt', zurueck: true, html: html };
  };

  var KATEGORIEN = ['Präsentationen', 'Arbeitsblätter', 'Methoden', 'Organisation'];
  function kategorien() { var k = KATEGORIEN.slice(); S.db.material.forEach(function (m) { if (m.kategorie && k.indexOf(m.kategorie) < 0) k.push(m.kategorie); }); return k; }
  V.material = function (r) {
    if (r.id) return materialDetail(r.id);
    var q = (S.ui.suche || '').toLowerCase(), ws = S.ui.matWs || '', kat = S.ui.matKat || '';
    var liste = S.db.material.filter(function (m) {
      return (!q || (m.name + ' ' + m.beschreibung + ' ' + (m.dateien || []).map(function (d) { return d.name; }).join(' ')).toLowerCase().indexOf(q) >= 0) &&
        (!ws || (m.workshopIds || []).indexOf(ws) >= 0) && (!kat || m.kategorie === kat);
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    var vorhanden = kategorien().filter(function (k) { return S.db.material.some(function (m) { return m.kategorie === k; }); });
    var html = '<div class="such-leiste"><input type="search" placeholder="Material oder Datei suchen …" value="' + h(S.ui.suche || '') + '" data-a="suche-material" aria-label="Material suchen"><select data-a="mat-ws" aria-label="Nach Workshop filtern"><option value="">Alle Workshops</option>' + S.db.workshops.map(function (w) { return '<option value="' + w.id + '"' + (ws === w.id ? ' selected' : '') + '>' + h(w.name) + '</option>'; }).join('') + '</select>' +
      (koord() ? '<button class="btn blau" data-a="material-neu">' + ik('plus') + 'Material</button>' : '') + '</div>';
    if (vorhanden.length) html += '<div class="kategorie-chips"><button class="chip-btn' + (!kat ? ' an' : '') + '" data-a="mat-kat" data-v="">Alle</button>' + vorhanden.map(function (k) { return '<button class="chip-btn' + (kat === k ? ' an' : '') + '" data-a="mat-kat" data-v="' + h(k) + '">' + h(k) + '</button>'; }).join('') + '</div>';
    if (!liste.length) return { titel: 'Material', html: html + '<div class="karte">' + leer('material', 'Nichts gefunden', koord() ? 'Lege Material an und zieh Dateien hinein.' : '') + '</div>' };
    var gruppen = {};
    liste.forEach(function (m) { var k = m.kategorie || 'Ohne Kategorie'; (gruppen[k] = gruppen[k] || []).push(m); });
    Object.keys(gruppen).sort(function (a, b) { return (a === 'Ohne Kategorie') - (b === 'Ohne Kategorie') || a.localeCompare(b); }).forEach(function (k) {
      html += '<h2 class="abschnitt">' + h(k) + '</h2><div class="karte liste">' + gruppen[k].map(materialZeile).join('') + '</div>';
    });
    return { titel: 'Material', html: html };
  };
  function materialDetail(id) {
    var m = IS.finde(S.db.material, id), k = koord();
    if (!m) return { titel: 'Material', zurueck: true, html: leer('warn', 'Nicht gefunden', '') };
    var ws = (m.workshopIds || []).map(function (w) { var x = IS.finde(S.db.workshops, w); return x ? x.name : ''; }).filter(Boolean);
    var html = '<section class="karte"><div class="karte-kopf"><h2>' + h(m.name) + '</h2>' + (k ? '<button class="icon-btn" data-a="material-edit" data-id="' + m.id + '" aria-label="Bearbeiten">' + ik('stift') + '</button>' : '') + '</div>' +
      (m.kategorie ? '<span class="tag">' + h(m.kategorie) + '</span> ' : '') + (ws.length ? '<span class="leise klein">Für ' + h(ws.join(', ')) + '</span>' : '') +
      (m.beschreibung ? '<p class="leise" style="margin-top:8px">' + h(m.beschreibung) + '</p>' : '') + '</section>';
    html += '<h2 class="abschnitt">Dateien</h2><div class="karte liste">';
    var dateien = m.dateien || [];
    html += dateien.length ? dateien.map(function (d) {
      var v = (d.versionen || [])[d.versionen.length - 1], typ = d.link ? ['', 'LINK'] : dateiTyp(d.name), vorschau = !d.link && (typ[0] === 'pdf' || typ[0] === 'bild');
      var info = d.link ? 'Link · ' + h(d.link.replace(/^https?:\/\//, '').slice(0, 50)) : (v ? 'Version ' + v.nr + (v.groesse ? ' · ' + groesseText(v.groesse) : '') + ' · ' + h(IS.datumKurz(IS.datumVon(v.zeit))) + ' · ' + h(v.wer || '') : '');
      var zeile = '<div class="datei-zeile"><span class="datei-typ ' + typ[0] + '">' + h(typ[1]) + '</span><span class="lz-text"><strong>' + h(d.name) + '</strong><span class="leise klein">' + info + (v && v.notiz ? ' · ' + h(v.notiz) : '') + '</span></span>' +
        (vorschau ? '<button class="icon-btn" data-a="datei-vorschau" data-id="' + m.id + '" data-d="' + d.id + '" title="Vorschau" aria-label="Vorschau">' + ik('auge') + '</button>' : '') +
        '<button class="icon-btn" data-a="datei-laden" data-id="' + m.id + '" data-d="' + d.id + '" title="' + (d.link ? 'Öffnen' : 'Herunterladen') + '" aria-label="' + (d.link ? 'Öffnen' : 'Herunterladen') + '">' + ik(d.link ? 'link' : 'runter') + '</button>' +
        (d.versionen && d.versionen.length > 1 ? '<button class="btn klein" data-a="datei-versionen" data-d="' + d.id + '">' + d.versionen.length + ' Versionen</button>' : '') +
        (k ? '<button class="icon-btn" data-a="datei-loeschen" data-id="' + m.id + '" data-d="' + d.id + '" title="Löschen" aria-label="Löschen">' + ik('muell') + '</button>' : '') + '</div>';
      if (S.ui.offeneVersionen === d.id) zeile += '<div class="versionen">' + d.versionen.slice().reverse().map(function (x) { return '<div><span>Version ' + x.nr + ' · ' + h(IS.datumKurz(IS.datumVon(x.zeit))) + ' · ' + h(x.wer || '') + (x.notiz ? ' · ' + h(x.notiz) : '') + '</span><button class="btn link-btn klein" data-a="datei-laden" data-id="' + m.id + '" data-d="' + d.id + '" data-v="' + x.nr + '">Laden</button></div>'; }).join('') + '</div>';
      return zeile;
    }).join('') : '<p class="leise pad">Noch keine Dateien.</p>';
    html += '</div>';
    if (k) html += '<label class="ablage" data-material="' + m.id + '"><input type="file" multiple data-a="datei-wahl" data-id="' + m.id + '">' + ik('hoch') + '<span><strong>Dateien hierher ziehen</strong> oder klicken zum Auswählen</span><span class="klein">Gleicher Dateiname = neue Version · bis 50 MB je Datei</span></label>' +
      '<div class="knoepfe links"><button class="btn" data-a="link-hinzu" data-id="' + m.id + '">' + ik('link') + 'Link hinzufügen</button></div>';
    return { titel: 'Material', zurueck: true, html: html };
  }

  /* ---------- Ideen ---------- */
  V.ideen = function () {
    if (!koord()) return V.mehr();
    var offen = (S.db.ideen || []).filter(function (i) { return i.status !== 'erledigt'; }), fertig = (S.db.ideen || []).filter(function (i) { return i.status === 'erledigt'; });
    function zeile(i) {
      var t = i.terminId && IS.finde(S.db.termine, i.terminId);
      return '<div class="listen-zeile"><span class="av eckig">' + ik('idee') + '</span><span class="lz-text"><strong>' + h(i.titel) + '</strong><span class="leise klein">' + [i.ort, i.auto ? 'Auto: ' + i.auto : '', i.zusatz].filter(Boolean).map(h).join(' · ') + (t ? ' · <a href="#/t/' + t.id + '">Termin ' + h(IS.datumKurz(t.datum)) + '</a>' : '') + '</span></span>' +
        (i.status !== 'erledigt' ? '<button class="btn klein" data-a="idee-termin" data-id="' + i.id + '">' + ik('plus') + 'Termin</button>' : '') + '<button class="icon-btn" data-a="idee-edit" data-id="' + i.id + '" aria-label="Bearbeiten">' + ik('stift') + '</button></div>';
    }
    var html = '<div class="abschnitt-zeile"><p class="einleitung">Anfragen und Pläne ohne festes Datum. Mit „Termin“ wird daraus ein Termin. Offene Ideen stehen auch im Excel-Export.</p><button class="btn blau" data-a="idee-neu">' + ik('plus') + 'Idee</button></div>';
    html += '<div class="karte liste">' + (offen.length ? offen.map(zeile).join('') : leer('idee', 'Keine offenen Ideen', '')) + '</div>';
    if (fertig.length) html += '<details class="vorbei"><summary>Erledigt (' + fertig.length + ')</summary><div class="karte liste">' + fertig.map(zeile).join('') + '</div></details>';
    return { titel: 'Ideen', html: html };
  };
  function ideeFormular(i) {
    return '<form class="formular" data-f="idee">' + (i.id ? '<input type="hidden" name="id" value="' + i.id + '">' : '') +
      '<label class="feld"><span>Worum geht es?</span><input name="titel" required value="' + h(i.titel || '') + '" placeholder="z. B. Hackathon HTL Weiz"></label>' +
      '<div class="reihe"><label class="feld"><span>Ort</span><input name="ort" value="' + h(i.ort || '') + '"></label><label class="feld schmal"><span>Auto</span><select name="auto">' + ['', 'JA', 'NEIN'].map(function (a) { return '<option value="' + a + '"' + ((i.auto || '') === a ? ' selected' : '') + '>' + (a || 'offen') + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="feld"><span>Zusatzinfo / nächster Schritt</span><textarea name="zusatz" rows="2">' + h(i.zusatz || '') + '</textarea></label>' +
      (i.id ? '<label class="check"><input type="checkbox" name="erledigt"' + (i.status === 'erledigt' ? ' checked' : '') + '><span>Erledigt</span></label>' : '') +
      '<div class="knoepfe">' + (i.id ? '<button type="button" class="btn rot-text" data-a="idee-loeschen" data-id="' + i.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">Speichern</button></div></form>';
  }

  /* ---------- Statistik ---------- */
  V.statistik = function () {
    if (!koord()) return V.mehr();
    var j = jetzt(), heute = IS.datumVon(j), y = +heute.slice(0, 4), sj = +heute.slice(5, 7) >= 9 ? y : y - 1, z = S.ui.statZeit || 'sj';
    var bereiche = { sj: [sj + '-09-01', (sj + 1) + '-08-31', 'Schuljahr ' + sj + '/' + String(sj + 1).slice(2)], sjv: [(sj - 1) + '-09-01', sj + '-08-31', 'Schuljahr ' + (sj - 1) + '/' + String(sj).slice(2)], jahr: [y + '-01-01', y + '-12-31', 'Jahr ' + y], alle: ['0000', '9999', 'Gesamt'] };
    var b = bereiche[z], ts = S.db.termine.filter(function (t) { return t.datum >= b[0] && t.datum <= b[1]; });
    var aktiv = ts.filter(function (t) { return t.status !== 'abgesagt'; }), vorbei = aktiv.filter(function (t) { return t.datum < heute; });
    var schueler = vorbei.reduce(function (a, t) { var n = parseInt(t.schueler, 10); return a + (n > 0 ? n : 0); }, 0);
    var schulen = {}; aktiv.forEach(function (t) { schulen[IS.schuleName(S.db, t)] = 1; });
    var pro = {};
    aktiv.forEach(function (t) {
      t.teilnehmer.forEach(function (x) { var e = pro[x.personId] = pro[x.personId] || { n: 0, lead: 0, fahrer: 0, kommend: 0 }; e.n++; if (t.leadId === x.personId) e.lead++; if (t.fahrerId === x.personId) e.fahrer++; if (t.datum >= heute) e.kommend++; });
    });
    var ids = Object.keys(pro).sort(function (a, c) { return pro[c].n - pro[a].n; }), max = ids.length ? pro[ids[0]].n : 1;
    var html = '<div class="kal-leiste"><div class="umschalter" style="margin-left:0">' + [['sj', 'Dieses Schuljahr'], ['sjv', 'Letztes'], ['jahr', 'Kalenderjahr'], ['alle', 'Gesamt']].map(function (o) { return '<button class="' + (z === o[0] ? 'an' : '') + '" data-a="stat-zeit" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
    html += '<div class="kennzahlen"><div><b>' + aktiv.length + '</b><span>Workshops (' + vorbei.length + ' durchgeführt)</span></div><div><b>' + Object.keys(schulen).length + '</b><span>Schulen</span></div><div><b>' + schueler + '</b><span>Schüler*innen erreicht</span></div><div><b>' + (ts.length - aktiv.length) + '</b><span>abgesagt</span></div></div>';
    html += '<h2 class="abschnitt">Einsätze pro Person · ' + h(b[2]) + '</h2><div class="tabelle-rahmen"><table class="tab" style="min-width:560px"><thead><tr><th>Person</th><th>Einsätze</th><th>davon kommend</th><th>Lead</th><th>Gefahren</th></tr></thead><tbody>' +
      (ids.length ? ids.map(function (id) { var e = pro[id]; return '<tr><td>' + h(IS.name(S.db, id)) + '</td><td><span class="balken"><i style="width:' + Math.round(e.n / max * 120) + 'px"></i>' + e.n + '</span></td><td>' + e.kommend + '</td><td>' + e.lead + '</td><td>' + e.fahrer + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="leise">Keine Einsätze in diesem Zeitraum.</td></tr>') + '</tbody></table></div>';
    var nachWs = {}; aktiv.forEach(function (t) { var n = IS.workshopName(S.db, t); nachWs[n] = (nachWs[n] || 0) + 1; });
    var wsIds = Object.keys(nachWs).sort(function (a, c) { return nachWs[c] - nachWs[a]; });
    if (wsIds.length) html += '<h2 class="abschnitt">Nach Workshop</h2><div class="karte liste">' + wsIds.map(function (n) { return '<div class="listen-zeile"><span class="lz-text">' + h(n) + '</span><strong>' + nachWs[n] + '</strong></div>'; }).join('') + '</div>';
    return { titel: 'Statistik', html: html, breit: true };
  };

  /* ---------- Abwesenheiten ---------- */
  V.abwesenheiten = function () {
    var k = koord(), heute = IS.datumVon(jetzt());
    var liste = (S.db.abwesenheiten || []).filter(function (a) { return a.bis >= heute && (k || a.personId === S.wer); }).sort(function (a, b) { return a.von < b.von ? -1 : 1; });
    var html = '<p class="einleitung">Trag ein, wann du nicht kannst. Für diese Tage bekommst du keine Anfragen, und die Koordination sieht es beim Planen.</p>';
    html += '<form class="karte formular" data-f="abwesenheit">' + (k ? '<label class="feld"><span>Person</span><select name="personId">' + S.db.personen.filter(function (p) { return p.aktiv !== false; }).map(function (p) { return '<option value="' + p.id + '"' + (p.id === S.wer ? ' selected' : '') + '>' + h(p.name) + '</option>'; }).join('') + '</select></label>' : '') +
      '<div class="reihe"><label class="feld"><span>Von</span><input type="date" name="von" required value="' + heute + '"></label><label class="feld"><span>Bis</span><input type="date" name="bis" required value="' + heute + '"></label></div>' +
      '<label class="feld"><span>Notiz (optional)</span><input name="notiz" placeholder="z. B. Urlaub, Prüfungszeit"></label><div class="knoepfe"><button class="btn blau" type="submit">Eintragen</button></div></form>';
    html += '<h2 class="abschnitt">' + (k ? 'Aktuelle und kommende Abwesenheiten' : 'Deine Abwesenheiten') + '</h2><div class="karte liste">' +
      (liste.length ? liste.map(function (a) { return '<div class="listen-zeile"><span class="av eckig">' + ik('abwesend') + '</span><span class="lz-text"><strong>' + (k ? h(IS.name(S.db, a.personId)) + ' · ' : '') + h(IS.datumKurz(a.von)) + (a.bis !== a.von ? ' – ' + h(IS.datumKurz(a.bis)) : '') + '</strong>' + (a.notiz ? '<span class="leise klein">' + h(a.notiz) + '</span>' : '') + '</span><button class="icon-btn" data-a="abw-loeschen" data-id="' + a.id + '" aria-label="Löschen">' + ik('muell') + '</button></div>'; }).join('') : '<p class="leise pad">Keine Einträge.</p>') + '</div>';
    return { titel: 'Abwesenheiten', zurueck: true, html: html };
  };
  function abwesendText(pid) {
    var heute = IS.datumVon(jetzt()), grenze = IS.datumVon(jetzt() + 14 * IS.TAG);
    var a = (S.db.abwesenheiten || []).filter(function (x) { return x.personId === pid && x.bis >= heute && x.von <= grenze; }).sort(function (x, y) { return x.von < y.von ? -1 : 1; })[0];
    if (!a) return '';
    return a.von <= heute ? 'abwesend bis ' + IS.datumKurz(a.bis) : 'abwesend ab ' + IS.datumKurz(a.von);
  }

  /* ---------- Suche ---------- */
  function suchTreffer(q) {
    q = q.trim().toLowerCase();
    if (q.length < 2) return '<div class="such-leer">Mindestens 2 Zeichen eingeben – Termine, Schulen, Personen, Material, Projekte.</div>';
    function passt(x) { return String(x || '').toLowerCase().indexOf(q) >= 0; }
    var gruppen = [], k = koord();
    var ts = sortiert(S.db.termine.filter(function (t) { return passt(IS.workshopName(S.db, t)) || passt(IS.schuleName(S.db, t)) || passt(t.ort) || passt(t.thema) || passt(t.klasse) || t.teilnehmer.some(function (x) { return passt(IS.name(S.db, x.personId)); }); })).reverse().slice(0, 8);
    if (ts.length) gruppen.push(['Termine', ts.map(function (t) { return ['#/t/' + t.id, 'kalender', IS.workshopName(S.db, t) + ' – ' + IS.schuleName(S.db, t), IS.datumKurz(t.datum)]; })]);
    if (k) { var ps = S.db.personen.filter(function (p) { return passt(p.name) || passt(p.email); }).slice(0, 6); if (ps.length) gruppen.push(['Personen', ps.map(function (p) { return ['#/person/' + p.id, 'person', p.name, p.rolle === 'team' ? 'Team' : p.rolle === 'admin' ? 'Admin' : 'Koordination']; })]); }
    var sch = S.db.schulen.filter(function (x) { return passt(x.name) || passt(x.ort) || passt(x.kontaktName); }).slice(0, 5);
    if (sch.length && k) gruppen.push(['Schulen', sch.map(function (x) { return ['#/listen', 'schule', x.name, x.ort || '']; })]);
    var mt = S.db.material.filter(function (m) { return passt(m.name) || passt(m.kategorie) || (m.dateien || []).some(function (d) { return passt(d.name); }); }).slice(0, 5);
    if (mt.length) gruppen.push(['Material', mt.map(function (m) { return ['#/material/' + m.id, 'material', m.name, m.kategorie || '']; })]);
    var pr = S.db.projekte.filter(function (x) { return passt(x.name) || x.aufgaben.some(function (a) { return passt(a.titel); }); }).slice(0, 4);
    if (pr.length) gruppen.push(['Projekte', pr.map(function (x) { return ['#/projekt/' + x.id, 'projekt', x.name, x.stand || '']; })]);
    if (k) { var id = (S.db.ideen || []).filter(function (x) { return passt(x.titel) || passt(x.ort) || passt(x.zusatz); }).slice(0, 4); if (id.length) gruppen.push(['Ideen', id.map(function (x) { return ['#/ideen', 'idee', x.titel, x.ort || '']; })]); }
    if (!gruppen.length) return '<div class="such-leer">Nichts gefunden für „' + h(q) + '“.</div>';
    return gruppen.map(function (g) { return '<div class="such-gruppe">' + g[0] + '</div>' + g[1].map(function (x) { return '<a class="such-treffer" href="' + x[0] + '">' + ik(x[1]) + '<span>' + h(x[2]) + '</span><small>' + h(x[3]) + '</small></a>'; }).join(''); }).join('');
  }
  var suchEl = null;
  function sucheSchliessen() { if (suchEl) { suchEl.remove(); suchEl = null; } }
  function sucheOeffnen() {
    if (!S.wer || suchEl) return;
    suchEl = document.createElement('div');
    suchEl.className = 'such-hg';
    suchEl.innerHTML = '<div class="such-box" role="dialog" aria-label="Suche"><input type="search" placeholder="Suchen …" aria-label="Suchen" autocomplete="off"><div class="such-ergebnisse">' + suchTreffer('') + '</div></div>';
    document.body.appendChild(suchEl);
    var inp = suchEl.querySelector('input'), erg = suchEl.querySelector('.such-ergebnisse');
    inp.addEventListener('input', function () { erg.innerHTML = suchTreffer(inp.value); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var a = erg.querySelector('.such-treffer'); if (a) { location.hash = a.getAttribute('href'); sucheSchliessen(); } } });
    suchEl.addEventListener('mousedown', function (e) { if (e.target === suchEl) sucheSchliessen(); });
    suchEl.addEventListener('click', function (e) { if (e.target.closest('.such-treffer')) setTimeout(sucheSchliessen, 0); });
    setTimeout(function () { inp.focus(); }, 20);
  }

  /* ---------- Hell / Dunkel ---------- */
  var THEME_KEY = 'is2-theme';
  function themeWert() { try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) { return 'auto'; } }
  function themeAnwenden() {
    var w = themeWert(), r = document.documentElement;
    if (w === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', w);
    var dunkel = w === 'dark' || (w === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', dunkel ? '#18191B' : '#FFFFFF');
  }
  function themeWahl() {
    var w = themeWert();
    return '<div class="theme-wahl" role="group" aria-label="Darstellung">' + [['auto', 'monitor', 'Wie Gerät'], ['light', 'sonne', 'Hell'], ['dark', 'mond', 'Dunkel']].map(function (x) { return '<button data-a="theme" data-v="' + x[0] + '" class="' + (w === x[0] ? 'an' : '') + '" title="' + x[2] + '" aria-label="' + x[2] + '">' + ik(x[1]) + '</button>'; }).join('') + '</div>';
  }

  V.nachrichten = function () {
    var k = koord(), html = '';
    if (k) {
      html += '<form class="karte formular" data-f="nachricht"><label class="feld"><span>Nachricht an alle</span><textarea name="text" rows="3" placeholder="z. B. Teamtreffen am Freitag um 16 Uhr im Büro"></textarea></label>' +
        '<label class="check"><input type="checkbox" name="whatsapp" checked><span>Auch als WhatsApp-Gruppennachricht vorbereiten</span></label><div class="knoepfe"><button class="btn blau" type="submit">Senden</button></div><p class="leise klein">Geht als Handy-Mitteilung und E-Mail an alle aktiven Personen.</p></form>';
      var wa = S.db.whatsapp.filter(function (w) { return !w.erledigt; });
      if (wa.length) html += '<h2 class="abschnitt">WhatsApp bereit zum Senden</h2>' + wa.map(function (w) { return waKarte(w); }).join('');
    }
    var n = S.db.nachrichten.slice().reverse();
    html += '<h2 class="abschnitt">Pinnwand</h2>' + (n.length ? n.map(function (x) { var p = IS.person(S.db, x.von); return '<article class="karte nachricht"><div class="n-kopf"><span class="av">' + h(initialen(p)) + '</span><strong>' + h(p ? p.name : '') + '</strong><span class="leise klein">' + h(relativ(x.zeit)) + '</span></div><p>' + h(x.text) + '</p></article>'; }).join('') : leer('nachricht', 'Noch keine Nachrichten', ''));
    if (admin()) {
      var vers = S.db.mitteilungen.slice(-30).reverse();
      html += '<details class="vorbei"><summary>Versandprotokoll (Handy + E-Mail)</summary><div class="karte liste">' + vers.map(function (m) { var p = IS.person(S.db, m.an); return '<div class="listen-zeile"><span class="lz-text"><strong>' + h(m.titel) + '</strong><span class="leise klein">an ' + h(p ? p.name : '?') + ' · ' + h(IS.wannText(m.zeit)) + ' · Handy: ' + h(m.push) + ' · Mail: ' + h(m.mail) + '</span></span></div>'; }).join('') + '</div></details>';
    }
    return { titel: 'Nachrichten', zurueck: true, html: html };
  };

  V.mitteilungen = function () {
    var liste = S.db.mitteilungen.filter(function (m) { return m.an === S.wer; }).slice().reverse();
    var html = liste.length ? '<div class="karte liste">' + liste.map(function (m) {
      return '<a class="listen-zeile mitteilung' + (m.gelesen ? '' : ' neu') + '" href="' + (m.terminId ? '#/t/' + m.terminId : m.art === 'honorar' ? '#/honorar' : '#/nachrichten') + '"><span class="av eckig">' + ik(m.art === 'honorar' ? 'euro' : m.art === 'warnung' ? 'warn' : m.art === 'nachricht' ? 'nachricht' : m.art === 'erinnerung' ? 'uhr' : 'glocke') + '</span><span class="lz-text"><strong>' + h(m.titel) + '</strong><span class="klein mt-text">' + h(m.text) + '</span><span class="leise klein">' + h(relativ(m.zeit)) + '</span></span></a>';
    }).join('') + '</div>' : leer('glocke', 'Keine Mitteilungen', 'Hier landen Erinnerungen und neue Termine.');
    if (liste.some(function (m) { return !m.gelesen; })) setTimeout(function () {
      if (DEMO_MODUS) { var r = IS.ausfuehren(S.db, 'mitteilung.gelesen', {}, { wer: S.wer, jetzt: jetzt() }); S.db = r.db; speichern(); zeichneGlocke(); }
      else api('/api/is/aktion', { aktion: 'mitteilung.gelesen', daten: {} }).then(function (x) { uebernehme(x.daten); zeichneGlocke(); }, function () { /* egal */ });
    }, 1200);
    return { titel: 'Mitteilungen', zurueck: true, html: html };
  };

  V.protokoll = function () {
    if (!koord()) return V.mehr();
    var l = S.db.protokoll.slice(-80).reverse();
    return { titel: 'Protokoll', zurueck: true, html: '<div class="karte liste">' + l.map(function (x) { var t = x.terminId && IS.finde(S.db.termine, x.terminId); return '<div class="listen-zeile"><span class="lz-text"><strong>' + h(x.text) + '</strong><span class="leise klein">' + h(IS.wannText(x.zeit)) + ' · ' + h(x.wer) + (t ? ' · <a href="#/t/' + t.id + '">' + h(IS.terminTitel(S.db, t)) + '</a>' : '') + '</span></span></div>'; }).join('') + '</div>' };
  };

  V.mehr = function () {
    var k = koord(), unge = S.db.mitteilungen.filter(function (m) { return m.an === S.wer && !m.gelesen; }).length;
    function z(href, icon, titel, txt, badge) { return '<a class="listen-zeile" href="' + href + '"><span class="av eckig">' + ik(icon) + '</span><span class="lz-text"><strong>' + titel + '</strong>' + (txt ? '<span class="leise klein">' + txt + '</span>' : '') + '</span>' + (badge ? '<span class="zahl">' + badge + '</span>' : '') + '<span class="pfeil">›</span></a>'; }
    var html = '<div class="karte liste">' +
      (k ? z('#/termine', 'liste', 'Offene Termine', 'Bei denen du mitmachen kannst') + z('#/meine', 'kalender', 'Meine Einsätze', '') : '') +
      z('#/mitteilungen', 'glocke', 'Mitteilungen', '', unge) +
      z('#/abwesenheiten', 'abwesend', 'Abwesenheiten', 'Wann du nicht kannst') +
      z('#/honorar', 'euro', 'Honorarnote', 'Abrechnung des Monats als PDF') +
      (k ? '' : z('#/projekte', 'projekt', 'Projekte & Aufgaben', '') + z('#/nachrichten', 'nachricht', 'Nachrichten', 'Pinnwand der Koordination')) + '</div>';
    if (k) html += '<h2 class="abschnitt">Koordination</h2><div class="karte liste">' +
      z('#/material', 'material', 'Material', 'Dateien und Links zu den Workshops') + z('#/projekte', 'projekt', 'Projekte & Aufgaben', '') +
      z('#/ideen', 'idee', 'Ideen', 'Anfragen ohne festes Datum') + z('#/statistik', 'statistik', 'Statistik', 'Einsätze pro Person') +
      z('#/nachrichten', 'nachricht', 'Nachrichten', 'An alle schreiben, Pinnwand') +
      '<button class="listen-zeile" data-a="export"><span class="av eckig">' + ik('tabelle') + '</span><span class="lz-text"><strong>Excel-Export</strong><span class="leise klein">Termine eines Monats als Tabelle</span></span><span class="pfeil">›</span></button>' +
      z('#/listen', 'schule', 'Schulen & Workshops', 'Listen für neue Termine') + z('#/protokoll', 'protokoll', 'Protokoll', 'Wer hat wann was gemacht') + '</div>';
    html += '<div class="karte liste" style="margin-top:12px">' + z('#/einstellungen', 'zahnrad', 'Einstellungen', admin() ? 'Konto, Automatik' : 'Konto, Mitteilungen') + '<div class="listen-zeile"><span class="lz-text"><strong>Darstellung</strong></span>' + themeWahl() + '</div></div>';
    return { titel: 'Mehr', html: html };
  };


  /* ---------- Honorarnote ---------- */
  function monatPlus(mo, n) { var y = +mo.slice(0, 4), m = +mo.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + (m < 9 ? '0' : '') + (m + 1); }
  function geldText(x) { x = Math.round((+x || 0) * 100) / 100; return (x === Math.round(x) ? String(x) : x.toFixed(2).replace('.', ',')) + ' €'; }
  function stdText(x) { return String(Math.round((+x || 0) * 100) / 100).replace('.', ',') + ' Std.'; }
  function honorarDateiname(n, mehrere) {
    var nach = String(n.name || '').trim().split(/\s+/).pop() || 'Person';
    return 'Honorarnote-' + IS.MONAT[+n.monat.slice(5, 7) - 1] + (mehrere ? '-' + n.monat.slice(0, 4) : '') + '-' + nach + (n.gruppe === 'marketing' ? '-Marketing' : '') + '.pdf';
  }
  function pdfLaden(noten, name) {
    if (!noten.length) { toast('Keine Einsätze in diesem Monat.', 'info'); return; }
    try {
      var bytes = HONORAR_PDF.erstellen(noten, S.ui.honorarDatum || IS.datumVon(jetzt()));
      var blob = new Blob([bytes], { type: 'application/pdf' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      toast('PDF erstellt: ' + name + (DEMO_MODUS ? ' (in der Claude-Vorschau sind Downloads gesperrt – am Server klappt es)' : ''), 'ok', 4500);
    } catch (e) { console.error(e); toast('PDF fehlgeschlagen: ' + e.message, 'fehler'); }
  }
  function honorarMonat(r) { return /^\d{4}-\d{2}$/.test(r.id || '') ? r.id : (S.ui.honorarMonat || IS.datumVon(jetzt()).slice(0, 7)); }
  function honorarWer() { var p = koord() && S.ui.honorarPerson && IS.person(S.db, S.ui.honorarPerson); return p ? p.id : S.wer; }
  V.honorar = function (r) {
    var mo = honorarMonat(r), k = koord(), pid = honorarWer(), p = IS.person(S.db, pid), e = S.db.einstellungen, j = jetzt();
    S.ui.honorarMonat = mo;
    var noten = IS.honorarnoten(S.db, pid, mo, j), heute = IS.datumVon(j);
    var html = '<div class="abschnitt-zeile honorar-kopf"><div class="monat-wahl"><a class="icon-btn" href="#/honorar/' + monatPlus(mo, -1) + '" aria-label="Vormonat">' + ik('zurueck') + '</a><strong>' + h(monatsName(mo)) + '</strong><a class="icon-btn spiegel" href="#/honorar/' + monatPlus(mo, 1) + '" aria-label="Nächster Monat">' + ik('zurueck') + '</a></div>' +
      (k ? '<label class="feld kompakt"><span class="sr">Person</span><select data-a="honorar-person">' + S.db.personen.filter(function (x) { return x.aktiv !== false; }).map(function (x) {
        var n = IS.honorarZeilen(S.db, x.id, mo).length; return '<option value="' + x.id + '"' + (x.id === pid ? ' selected' : '') + '>' + h(x.name) + (n ? ' · ' + n : '') + '</option>'; }).join('') + '</select></label>' : '') + '</div>';
    var geplant = noten.reduce(function (a, n) { return a + n.geplant; }, 0);
    html += '<p class="einleitung">Abgabe bis <strong>28. ' + h(monatsName(mo)) + '</strong>. Alles außerhalb der ' + h(e.honorarHeimat || 'Steiermark') + ' kommt auf eine eigene Note mit der Marketing-Kostenstelle ' + h(e.honorarKostenstelleMarketing || '') + '.' +
      (geplant ? ' ' + geplant + (geplant === 1 ? ' Einsatz liegt' : ' Einsätze liegen') + ' noch in der Zukunft und ' + (geplant === 1 ? 'ist' : 'sind') + ' schon eingerechnet.' : '') + '</p>';
    if (!noten.length) html += leer('euro', 'Keine Einsätze im ' + monatsName(mo), (p && p.id !== S.wer ? p.name + ' ist' : 'Du bist') + ' in diesem Monat bei keinem Termin eingetragen. Andere Leistungen (z. B. Innoday) kannst du unten ergänzen.');
    noten.forEach(function (n) {
      html += '<section class="karte honorar-note"><div class="karte-kopf"><h3>' + h(n.titel) + '</h3><span class="pill grau">Kostenstelle ' + h(n.kostenstelle || '–') + '</span></div>' +
        '<div class="tabelle-rahmen"><table class="tab honorar-tab"><thead><tr><th>Datum</th><th>Leistung</th><th>von</th><th>bis</th><th class="rechts">Stunden</th><th></th></tr></thead><tbody>' +
        n.zeilen.map(function (z) {
          var d = 'data-art="' + z.art + '" data-id="' + z.id + '"';
          return '<tr' + (z.geplant ? ' class="geplant"' : '') + '><td class="nowrap">' + h(IS.datumKurz(z.datum)) + (z.geplant ? '<br><span class="leise klein">geplant</span>' : '') + '</td>' +
            '<td><input class="hz" data-a="hz-feld" data-k="leistung" ' + d + ' value="' + h(z.leistung) + '" aria-label="Leistung"></td>' +
            '<td><input class="hz zeit" type="time" data-a="hz-feld" data-k="von" ' + d + ' value="' + h(z.von) + '" aria-label="von"></td>' +
            '<td><input class="hz zeit" type="time" data-a="hz-feld" data-k="bis" ' + d + ' value="' + h(z.bis) + '" aria-label="bis"></td>' +
            '<td class="rechts std">' + h(String(z.stunden).replace('.', ',')) + '</td><td class="rechts nowrap">' +
            (z.art === 'termin' ? (z.geaendert ? '<button class="icon-btn" data-a="hz-zurueck" data-id="' + z.id + '" title="Vorschlag wiederherstellen" aria-label="Vorschlag wiederherstellen">' + ik('protokoll') + '</button>' : '') + '<a class="icon-btn" href="#/t/' + z.id + '" aria-label="Termin öffnen">' + ik('link') + '</a>'
              : '<button class="icon-btn" data-a="hz-weg" data-id="' + z.id + '" aria-label="Eintrag löschen">' + ik('muell') + '</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="honorar-summe"><div><span>Stunden gesamt</span><b>' + stdText(n.stunden) + '</b></div><div><span>Stundensatz</span><b>' + geldText(n.satz) + '</b></div><div><span>Summe</span><b>' + geldText(n.summe) + '</b></div>' +
        '<label><span>km-Geld (€)</span><input class="hz-betrag" inputmode="decimal" data-a="hz-note" data-g="' + n.gruppe + '" data-k="km" value="' + (n.km ? String(n.km).replace('.', ',') : '') + '" placeholder="–"></label>' +
        '<label><span>Nächtigung (€)</span><input class="hz-betrag" inputmode="decimal" data-a="hz-note" data-g="' + n.gruppe + '" data-k="naechtigung" value="' + (n.naechtigung ? String(n.naechtigung).replace('.', ',') : '') + '" placeholder="–"></label>' +
        '<div class="gesamt"><span>Gesamt</span><b>' + geldText(n.gesamt) + '</b></div></div>' +
        '<p class="leise klein">Anmerkung: ' + h(n.anmerkung) + '</p>' +
        '<div class="knoepfe links"><button class="btn blau" data-a="hz-pdf" data-g="' + n.gruppe + '">' + ik('runter') + 'PDF herunterladen</button></div></section>';
    });
    html += '<div class="knoepfe links honorar-aktionen"><button class="btn" data-a="hz-extra">' + ik('plus') + 'Andere Leistung (z. B. Innoday)</button>' +
      (noten.length > 1 ? '<button class="btn" data-a="hz-pdf" data-g="">' + ik('runter') + 'Beide Noten in einer PDF</button>' : '') +
      '<label class="feld kompakt inline"><span>Graz, am</span><input type="date" data-a="hz-datum" value="' + h(S.ui.honorarDatum || heute) + '"></label></div>';
    html += '<p class="leise klein">Vorschlag für von/bis: inklusive Fahrt, also ab Auto-Reservierung bzw. ab Aufbau bis Auto-Rückgabe bzw. Workshop-Ende. Änderungen gelten nur für deine Abrechnung. Das PDF ist eure Original-Vorlage mit Logo, nur ohne Unterschrift – die kommt auf den Ausdruck bzw. digital dazu.</p>';
    if (k) {
      var alle = S.db.personen.filter(function (x) { return x.aktiv !== false; }).map(function (x) { return { p: x, n: IS.honorarnoten(S.db, x.id, mo, j) }; }).filter(function (x) { return x.n.length; });
      html += '<h2 class="abschnitt">Alle im ' + h(monatsName(mo)) + '</h2>';
      html += alle.length ? '<div class="karte liste">' + alle.map(function (x) {
        var st = 0, su = 0, m = 0; x.n.forEach(function (n) { st += n.stunden; su += n.gesamt; if (n.gruppe === 'marketing') m += n.stunden; });
        return '<button class="listen-zeile" data-a="honorar-zu" data-id="' + x.p.id + '"><span class="av">' + h(initialen(x.p)) + '</span><span class="lz-text"><strong>' + h(x.p.name) + '</strong><span class="leise klein">' + stdText(st) + (m ? ' · davon ' + stdText(m) + ' Marketing' : '') + ' · ' + geldText(su) + '</span></span><span class="pfeil">›</span></button>';
      }).join('') + '</div><div class="knoepfe links"><button class="btn blau" data-a="hz-alle">' + ik('runter') + 'Alle Honorarnoten als eine PDF</button></div>' : '<p class="leise">Niemand ist in diesem Monat eingetragen.</p>';
      html += '<details class="unterteil karte"><summary>Einstellungen Honorarnote</summary><form class="formular" data-f="honorar-einst">' +
        '<div class="reihe"><label class="feld"><span>Stundensatz (€)</span><input name="satz" inputmode="decimal" value="' + h(String(e.honorarSatz).replace('.', ',')) + '"></label><label class="feld"><span>Erinnerung am (Tag im Monat, 0 = aus)</span><input name="erinnerungTag" inputmode="numeric" value="' + h(e.honorarErinnerungTag) + '"></label></div>' +
        '<div class="reihe"><label class="feld"><span>Kostenstelle ' + h(e.honorarHeimat || 'Steiermark') + '</span><input name="kostenstelle" value="' + h(e.honorarKostenstelle || '') + '"></label><label class="feld"><span>Kostenstelle Marketing (außerhalb)</span><input name="kostenstelleMarketing" value="' + h(e.honorarKostenstelleMarketing || '') + '"></label></div>' +
        '<label class="feld"><span>Verantwortliche STR/Stabstelle</span><input name="stelle" value="' + h(e.honorarStelle || '') + '"></label>' +
        '<p class="leise klein">Ein anderer Stundensatz für einzelne Personen: im Team bei der Person eintragen.</p><div class="knoepfe"><button class="btn blau" type="submit">Speichern</button></div></form></details>';
    }
    return { titel: 'Honorarnote', zurueck: true, html: html };
  };
  function honorarExtraFormular() {
    var mo = S.ui.honorarMonat || IS.datumVon(jetzt()).slice(0, 7), heute = IS.datumVon(jetzt());
    return '<form class="formular" data-f="honorar-extra"><label class="feld"><span>Was? (erscheint als Leistung)</span><input name="leistung" required placeholder="z. B. Innoday, Messe, Vorbereitung"></label>' +
      '<div class="reihe"><label class="feld"><span>Datum</span><input type="date" name="datum" required value="' + (heute.slice(0, 7) === mo ? heute : mo + '-01') + '"></label><label class="feld"><span>von</span><input type="time" name="von" required value="08:00"></label><label class="feld"><span>bis</span><input type="time" name="bis" required value="12:00"></label></div>' +
      '<label class="feld"><span>Bundesland</span><select name="bundesland">' + IS.BUNDESLAENDER.map(function (b) { return '<option' + (b === (S.db.einstellungen.honorarHeimat || 'Steiermark') ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></label>' +
      '<div class="knoepfe"><button class="btn blau" type="submit">Hinzufügen</button></div></form>';
  }
  function bundeslandSelect(name, wert, leerText) {
    return '<select name="' + name + '"><option value="">' + h(leerText) + '</option>' + IS.BUNDESLAENDER.map(function (b) { return '<option' + (b === wert ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select>';
  }

  V.einstellungen = function () {
    var p = ich(), e = S.db.einstellungen;
    var html = '<section class="karte"><div class="karte-kopf"><h3>Darstellung</h3>' + themeWahl() + '</div><p class="leise klein" style="margin:0">„Wie Gerät“ folgt der Einstellung deines Handys oder PCs.</p></section>' +
      '<section class="karte"><div class="karte-kopf"><h3>Mitteilungen</h3></div>' +
      '<div class="zeile">' + ik('handy') + '<span><strong>Aufs Handy</strong><br><span class="leise klein">' + (pushHierAktiv() ? 'Aktiv auf diesem Gerät' : 'Auf diesem Gerät noch nicht aktiviert') + '</span></span>' + (pushHierAktiv() ? '<span class="pill gruen">' + ik('check') + 'An</span>' : '<button class="btn blau klein" data-a="push-an">Aktivieren</button>') + '</div>' +
      '<div class="zeile">' + ik('mail') + '<span><strong>Per E-Mail</strong><br><span class="leise klein">' + (p.email ? 'An ' + h(p.email) : 'Keine E-Mail-Adresse eingetragen') + '</span></span></div>' +
      '<form class="formular" data-f="konto"><label class="feld"><span>E-Mail für Erinnerungen</span><input name="email" type="email" value="' + h(p.email || '') + '"></label><label class="feld"><span>Handynummer</span><input name="tel" type="tel" value="' + h(p.tel || '') + '"></label><div class="knoepfe"><button class="btn" type="submit">Speichern</button></div></form></section>';
    html += '<section class="karte"><div class="karte-kopf"><h3>App auf dem Startbildschirm</h3></div><p class="leise"><strong>iPhone:</strong> In Safari unten auf Teilen tippen, dann „Zum Home-Bildschirm".<br><strong>Android:</strong> In Chrome oben rechts ⋮, dann „App installieren".</p><p class="leise klein">Auf dem iPhone funktionieren Handy-Mitteilungen nur, wenn die App so installiert ist. Tipp: Öffne dafür deinen persönlichen Link nochmal und lege die App direkt von dieser Seite ab – dann bist du in der App sofort angemeldet.</p></section>';
    if (koord() && !DEMO_MODUS) html += '<section class="karte"><div class="karte-kopf"><h3>Passwort für den PC</h3></div><p class="leise">' + (p.passwortGesetzt ? 'Du hast ein Passwort. Hier kannst du es ändern.' : 'Damit kannst du dich am PC unter „Mit Passwort anmelden" mit deiner E-Mail-Adresse anmelden.') + '</p>' +
      '<form class="formular" data-f="passwort"><div class="reihe"><label class="feld"><span>Neues Passwort</span><input name="passwort" type="password" autocomplete="new-password" minlength="8" required></label><label class="feld"><span>Nochmal</span><input name="passwort2" type="password" autocomplete="new-password" minlength="8" required></label></div><div class="knoepfe"><button class="btn" type="submit">Passwort speichern</button></div></form></section>';
    if (admin()) html += '<section class="karte"><div class="karte-kopf"><h3>Automatik</h3></div><form class="formular" data-f="einstellungen">' +
      '<div class="reihe"><label class="feld"><span>Vorrecht Koordination (Stunden)</span><input name="vorrechtStunden" inputmode="numeric" value="' + e.vorrechtStunden + '"></label><label class="feld"><span>Nochmal an alle (Tage vorher)</span><input name="nachfassTage" inputmode="numeric" value="' + e.nachfassTage + '"></label></div>' +
      '<div class="reihe"><label class="feld"><span>Warnung an Koordination (Tage vorher)</span><input name="warnTage" inputmode="numeric" value="' + e.warnTage + '"></label><label class="feld"><span>Erste Erinnerung (Tage vorher)</span><input name="erinnerungTage" inputmode="numeric" value="' + e.erinnerungTage + '"></label></div>' +
      '<div class="reihe"><label class="feld"><span>Erinnerung am Vortag um</span><input name="vortagUhrzeit" type="time" value="' + e.vortagUhrzeit + '"></label><label class="feld"><span>Nummer für „Koordination anschreiben"</span><input name="koordTel" type="tel" value="' + h(e.koordTel) + '"></label></div>' +
      '<div class="knoepfe"><button class="btn blau" type="submit">Speichern</button></div></form></section>';
    html += '<section class="karte"><div class="karte-kopf"><h3>Dieses Gerät</h3></div><p class="leise">Angemeldet als ' + h(p.name) + '.</p><button class="btn rot-text" data-a="trennen">Handy abmelden</button></section>';
    return { titel: 'Einstellungen', zurueck: true, html: html };
  };

  // Persönlicher Link: verbindet das Gerät
  V.k = function (r) {
    if (!DEMO_MODUS) {
      persoenlichesManifest(r.id);
      if (S.ui.verbunden === r.id && S.wer) return V.willkommen();
      if (S.ui.verbinde !== r.id) {
        S.ui.verbinde = r.id;
        api('/api/is/verbinden', { token: r.id }).then(function (x) {
          // Adresse bleibt der persönliche Link: so übernimmt auch „Zum Home-Bildschirm“ den Link
          TOKEN = x.token; try { localStorage.setItem(TOKEN_KEY, TOKEN); } catch (e) { /* egal */ }
          datenLaden().then(function () { S.ui.verbunden = r.id; render(); });
        }, function (e) { S.ui.linkFehler = e.message; render(); });
      }
      if (S.ui.linkFehler) return { titel: 'Link ungültig', ohneNav: true, html: nichtVerbunden('Dieser Link funktioniert nicht', S.ui.linkFehler) };
      return { titel: '', ohneNav: true, html: '<div class="willkommen"><div class="logo-gross">IS</div><h1>Einen Moment …</h1><p>Dein Handy wird verbunden.</p></div>' };
    }
    var p = S.db.personen.filter(function (x) { return x.token && x.token === r.id && x.aktiv !== false; })[0];
    if (!p) return { titel: 'Link ungültig', html: nichtVerbunden('Dieser Link ist nicht mehr gültig', 'Vielleicht wurde ein neuer Link erstellt. Frag die Koordination nach deinem aktuellen Link.'), ohneNav: true };
    S.wer = p.id; speichern();
    setTimeout(function () { history.replaceState(null, '', '#/willkommen'); }, 0);
    return V.willkommen();
  };
  V.willkommen = function () {
    var p = ich();
    if (!p) return V.termine();
    var html = '<div class="willkommen"><div class="logo-gross">IS</div><h1>Willkommen, ' + h(vorname(p)) + '</h1><p>Dein Handy ist jetzt mit der InnoSchool-Einsatzplanung verbunden. Du musst dich nie wieder anmelden.</p>' +
      '<ol class="schritte"><li><strong>App auf den Startbildschirm legen – am besten gleich hier</strong><span>iPhone (in Safari): unten Teilen → „Zum Home-Bildschirm". Android (in Chrome): ⋮ → „App installieren".</span></li>' +
      '<li><strong>Mitteilungen erlauben</strong><span>So bekommst du neue Termine und Erinnerungen sofort.</span>' + (pushHierAktiv() ? '<span class="pill gruen">' + ik('check') + 'Erledigt</span>' : '<button class="btn blau" data-a="push-an">Mitteilungen erlauben</button>') + '</li>' +
      '<li><strong>Termine übernehmen</strong><span>Unter „Offene Termine" auf <em>Ich mache mit</em> tippen. Fertig.</span></li></ol>' +
      '<a class="btn blau gross" href="#/' + (IS.istKoord(p) ? 'start' : 'termine') + '">Los geht\'s</a><p class="leise klein">Bitte den Link nicht weiterleiten, er gehört nur dir.</p></div>';
    return { titel: '', html: html, ohneNav: true };
  };
  function nichtVerbunden(titel, txt) {
    var tel = (S.db && S.db.einstellungen.koordTel) || S.status.koordTel;
    return '<div class="willkommen"><div class="logo-gross">IS</div><h1>' + h(titel) + '</h1><p>' + h(txt) + '</p>' +
      (tel ? '<a class="btn gruen gross" href="' + waLink(tel, 'Hallo! Bitte schick mir meinen persönlichen Link für die InnoSchool-Einsatzplanung. Danke!') + '" target="_blank" rel="noopener">' + ik('wa') + 'Koordination per WhatsApp anschreiben</a>' : '') +
      '<p class="leise klein">Hast du deinen persönlichen Link schon? Dann öffne ihn einfach nochmal auf diesem Handy.</p>' +
      (DEMO_MODUS ? '' : '<p class="klein"><a href="#/login">Koordination/Admin: mit Passwort anmelden</a></p>') + '</div>';
  }
  V.login = function () {
    return { titel: '', ohneNav: true, html: '<div class="willkommen"><div class="logo-gross">IS</div><h1>Anmelden</h1><p>Für Koordination und Admin. Teammitglieder brauchen kein Passwort, sie öffnen ihren persönlichen Link.</p>' +
      '<form class="karte formular links-text" data-f="login"><label class="feld"><span>E-Mail</span><input name="email" type="email" autocomplete="username" required></label><label class="feld"><span>Passwort</span><input name="passwort" type="password" autocomplete="current-password" required></label>' +
      '<button class="btn blau gross" type="submit">Anmelden</button></form><p class="leise klein">Passwort vergessen? Der Admin kann es am Server mit <code>sudo bash scripts/passwort.sh</code> neu setzen.</p></div>' };
  };
  function persoenlichesManifest(token) {
    var l = document.querySelector('link[rel=manifest]');
    if (l && /^[A-Za-z0-9]{20,40}$/.test(token)) l.href = '/api/is/manifest/' + token + '.webmanifest';
  }
  function alsAppGestartet() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function angemeldet(token, ziel) {
    TOKEN = token;
    try { localStorage.setItem(TOKEN_KEY, token); } catch (e) { /* egal */ }
    S.ui = {};
    datenLaden().then(function () {
      var p = IS.person(S.db, S.db.ich);
      S.wer = S.db.ich;
      history.replaceState(null, '', '#/' + (ziel || (IS.istKoord(p) ? 'start' : 'termine')));
      render();
    }, function (e) { toast(e.message, 'fehler'); });
  }

  /* ---------- Layout ---------- */
  function todoAnzahl() {
    var j = jetzt();
    return S.db.whatsapp.filter(function (w) { return !w.erledigt; }).length + kommende().filter(function (t) { var b = IS.besetzung(t), tg = (IS.startMs(t) - j) / IS.TAG; return (b.frei > 0 && tg <= S.db.einstellungen.nachfassTage && IS.phase(t, j) !== 'vorrecht') || (t.auto !== 'kein' && !t.fahrerId && b.anzahl > 0 && tg <= 14); }).length;
  }
  function navUnten() {
    if (koord()) return [['start', 'haus', 'Übersicht', todoAnzahl()], ['kalender', 'kalender', 'Termine'], ['neu', 'plus', 'Neu', 0, true], ['team', 'team', 'Team'], ['mehr', 'mehr', 'Mehr']];
    var offen = kommende().filter(function (t) { return IS.darfZusagen(S.db, t, ich(), jetzt()).ja; }).length;
    return [['termine', 'liste', 'Offen', offen], ['meine', 'check', 'Meine'], ['kalender', 'kalender', 'Kalender'], ['material', 'material', 'Material'], ['mehr', 'mehr', 'Mehr']];
  }
  function navSeite() {
    var unge = S.db.mitteilungen.filter(function (m) { return m.an === S.wer && !m.gelesen; }).length;
    if (koord()) return [['start', 'haus', 'Übersicht', todoAnzahl()], ['kalender', 'kalender', 'Termine'], ['team', 'team', 'Team'], ['material', 'material', 'Material'], ['projekte', 'projekt', 'Projekte'], ['ideen', 'idee', 'Ideen'], ['statistik', 'statistik', 'Statistik'], ['honorar', 'euro', 'Honorarnote'], ['nachrichten', 'nachricht', 'Nachrichten'],
      '-', ['termine', 'liste', 'Offene Termine'], ['meine', 'kalender', 'Meine Einsätze'], ['abwesenheiten', 'abwesend', 'Abwesenheiten'], ['mitteilungen', 'glocke', 'Mitteilungen', unge], ['listen', 'schule', 'Schulen & Workshops'], ['protokoll', 'protokoll', 'Protokoll'], ['einstellungen', 'zahnrad', 'Einstellungen']];
    var offen = kommende().filter(function (t) { return IS.darfZusagen(S.db, t, ich(), jetzt()).ja; }).length;
    return [['termine', 'liste', 'Offene Termine', offen], ['meine', 'check', 'Meine Einsätze'], ['kalender', 'kalender', 'Kalender'], ['material', 'material', 'Material'], ['projekte', 'projekt', 'Projekte'], ['nachrichten', 'nachricht', 'Nachrichten'], ['abwesenheiten', 'abwesend', 'Abwesenheiten'], ['honorar', 'euro', 'Honorarnote'],
      '-', ['mitteilungen', 'glocke', 'Mitteilungen', unge], ['einstellungen', 'zahnrad', 'Einstellungen']];
  }
  function aktivSeite(n) { return { t: '', bearbeiten: 'kalender', neu: '', person: 'team', projekt: 'projekte' }.hasOwnProperty(n) ? { t: '', bearbeiten: 'kalender', neu: '', person: 'team', projekt: 'projekte' }[n] : n; }
  function aktivUnten(n) {
    if (koord()) return { start: 'start', kalender: 'kalender', bearbeiten: 'kalender', neu: 'neu', team: 'team', person: 'team', t: '' }[n] !== undefined ? { start: 'start', kalender: 'kalender', bearbeiten: 'kalender', neu: 'neu', team: 'team', person: 'team', t: '' }[n] : 'mehr';
    var m = { termine: 'termine', meine: 'meine', kalender: 'kalender', material: 'material', t: '' };
    return m[n] !== undefined ? m[n] : 'mehr';
  }
  function navHtml(punkte, aktiv) {
    return punkte.map(function (n) {
      if (n === '-') return '<div class="nav-trenner"></div>';
      return '<a href="#/' + n[0] + '" class="nav-p' + (n[4] ? ' nav-plus' : '') + (aktiv === n[0] ? ' an' : '') + '"' + (aktiv === n[0] ? ' aria-current="page"' : '') + '>' + ik(n[1]) + '<span>' + n[2] + '</span>' + (n[3] ? '<b class="punkt">' + n[3] + '</b>' : '') + '</a>';
    }).join('');
  }

  function demoLeiste() {
    if (!DEMO_MODUS) return '';
    var opts = S.db.personen.filter(function (p) { return p.aktiv !== false; }).map(function (p) { return '<option value="' + p.id + '"' + (p.id === S.wer ? ' selected' : '') + '>' + h(p.name) + (IS.istAdmin(p) ? ' (Admin)' : IS.istKoord(p) ? ' (Koordination)' : '') + '</option>'; }).join('');
    return '<div class="demo"><span class="demo-marke">Demo</span><label><span class="demo-lang">Ansicht als</span><select data-a="demo-wer" aria-label="Ansicht als">' + opts + '<option value=""' + (!S.wer ? ' selected' : '') + '>– Handy nicht verbunden –</option></select></label>' +
      '<span class="demo-zeit" title="Simulierte Uhrzeit">' + ik('uhr') + h(IS.wannText(jetzt())) + '</span><button data-a="demo-zeit" data-d="1">+1 Std</button><button data-a="demo-zeit" data-d="24">+1 Tag</button><button data-a="demo-reset" title="Beispieldaten neu laden">↺</button></div>';
  }
  function zeichneGlocke() {
    var b = document.querySelector('.glocke-zahl'), n = S.db.mitteilungen.filter(function (m) { return m.an === S.wer && !m.gelesen; }).length;
    if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
  }

  function render() {
    var r = route();
    if (!r.name || r.name === 'k' && !r.id) { geh(S.wer ? (koord() ? 'start' : 'termine') : 'termine'); return; }
    var ansicht;
    if (r.name === 'k') ansicht = V.k(r);
    else if (r.name === 'login' && !S.wer) ansicht = V.login();
    else if (!S.wer) ansicht = { titel: '', ohneNav: true, html: nichtVerbunden(r.name === 't' ? 'Dieses Handy ist noch nicht verbunden' : 'Willkommen bei InnoSchool', r.name === 't' ? 'Um dich für diesen Termin einzutragen, öffne zuerst deinen persönlichen Link. Den bekommst du von der Koordination.' : 'Öffne deinen persönlichen Link, den du von der Koordination bekommen hast. Danach bleibt dein Handy angemeldet.') };
    else ansicht = (V[r.name] || V[koord() ? 'start' : 'termine'])(r);
    var unge = S.wer ? S.db.mitteilungen.filter(function (m) { return m.an === S.wer && !m.gelesen; }).length : 0;
    var p = ich();
    $app.innerHTML = demoLeiste() + '<div class="rahmen' + (ansicht.ohneNav ? ' ohne-nav' : '') + '">' +
      (ansicht.ohneNav ? '' : '<aside class="seite"><div class="marke"><span class="logo">IS</span><span>InnoSchool<small>Einsatzplanung</small></span></div>' +
        '<button class="suche-knopf" data-a="suche">' + ik('suche') + '<span>Suchen</span><kbd>' + (/Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Strg') + ' K</kbd></button>' +
        (koord() ? '<a class="btn blau" href="#/neu" style="width:100%;margin-bottom:12px">' + ik('plus') + 'Neuer Termin</a>' : '') +
        '<nav class="nav" aria-label="Hauptnavigation">' + navHtml(navSeite(), aktivSeite(r.name)) + '</nav>' +
        '<div class="seite-fuss">' + themeWahl() + (p ? '<div class="wer"><span class="av">' + h(initialen(p)) + '</span><span>' + h(p.name) + '<small>' + (IS.istAdmin(p) ? 'Admin' : IS.istKoord(p) ? 'Koordination' : 'Team') + '</small></span></div>' : '') + '</div></aside>') +
      '<main class="haupt">' + (ansicht.ohneNav ? '' : '<header class="kopf">' + (ansicht.zurueck ? '<button class="icon-btn" data-a="zurueck" aria-label="Zurück">' + ik('zurueck') + '</button>' : '<span class="logo klein-logo">IS</span>') + '<h1>' + h(ansicht.titel) + '</h1>' +
        '<button class="icon-btn" data-a="suche" aria-label="Suchen">' + ik('suche') + '</button><a class="icon-btn glocke" href="#/mitteilungen" aria-label="Mitteilungen">' + ik('glocke') + '<b class="glocke-zahl"' + (unge ? '' : ' style="display:none"') + '>' + unge + '</b></a></header>') +
      '<div class="inhalt' + (ansicht.breit ? ' breit' : '') + '">' + ansicht.html + '</div></main></div>' +
      (ansicht.ohneNav ? '' : '<nav class="unten" aria-label="Navigation">' + navHtml(navUnten(), aktivUnten(r.name)) + '</nav>');
    document.title = (ansicht.titel ? ansicht.titel + ' · ' : '') + 'InnoSchool';
    var tf = document.querySelector('form[data-f=termin]'); if (tf) ablaufAktualisieren(tf);
  }

  /* ---------- Klicks ---------- */
  var A = {};
  A['dlg-zu'] = schliessen;
  A.zurueck = function () { if (history.length > 1) history.back(); else geh(koord() ? 'start' : 'termine'); };
  A.zusagen = function (el) { tun('termin.zusagen', { id: el.dataset.id }).then(function (r) { if (r) toast(r.besetzt ? 'Du bist dabei. Der Termin ist jetzt voll besetzt.' : 'Du bist dabei.', 'ok'); }); };
  A.abmelden = function (el) {
    var t = IS.finde(S.db.termine, el.dataset.id), kurz = IS.startMs(t) - jetzt() < 3 * IS.TAG;
    frage('Abmelden?', (kurz ? 'Der Termin ist schon bald. ' : '') + 'Die Koordination bekommt sofort Bescheid' + (kurz ? ' und es wird automatisch Ersatz gesucht.' : '.'), 'Abmelden', true, true).then(function (g) { if (g) tun('termin.abmelden', { id: t.id, grund: g === true ? '' : g }, 'Abgemeldet'); });
  };
  A['ich-fahre'] = function (el) { tun('termin.fahrer', { id: el.dataset.id, personId: S.wer }, 'Danke! Du bist als Fahrer eingetragen.'); };
  A['ich-lead'] = function (el) { tun('termin.lead', { id: el.dataset.id, personId: S.wer }, 'Du hast die Leitung übernommen.'); };
  A['nicht-fahren'] = function (el) { tun('termin.fahrer', { id: el.dataset.id, personId: null }, 'Ausgetragen'); };
  A.freigeben = function (el) { frage('Für alle öffnen?', 'Alle Teammitglieder bekommen jetzt eine Mitteilung. Danach gilt: wer zuerst zusagt.', 'Jetzt öffnen').then(function (ok) { if (ok) tun('termin.freigeben', { id: el.dataset.id }, 'Für alle geöffnet'); }); };
  A.eintragen = function (el) { var pid = document.getElementById('eintragen-wer').value; if (!pid) { toast('Bitte eine Person wählen', 'fehler'); return; } tun('termin.eintragen', { id: el.dataset.id, personId: pid }, 'Eingetragen'); };
  A.austragen = function (el) { var p = IS.person(S.db, el.dataset.p); frage(p.name + ' austragen?', p.name + ' und die Koordination bekommen eine Mitteilung.', 'Austragen', true).then(function (ok) { if (ok) tun('termin.austragen', { id: el.dataset.id, personId: el.dataset.p }, 'Ausgetragen'); }); };
  A.absagen = function (el) { frage('Termin absagen?', 'Alle Eingetragenen bekommen eine Mitteilung.', 'Absagen', true, true).then(function (g) { if (g) tun('termin.absagen', { id: el.dataset.id, grund: g === true ? '' : g }, 'Termin abgesagt'); }); };
  A.reaktivieren = function (el) { tun('termin.reaktivieren', { id: el.dataset.id }, 'Wieder aktiv'); };
  A.loeschen = function (el) { frage('Endgültig löschen?', 'Der Termin wird entfernt. Das lässt sich nicht rückgängig machen.', 'Löschen', true).then(function (ok) { if (ok) tun('termin.loeschen', { id: el.dataset.id }, 'Gelöscht').then(function (r) { if (r) geh('kalender'); }); }); };
  A['wa-termin'] = function (el) { var t = IS.finde(S.db.termine, el.dataset.id); oeffne(waLink('', 'Termin\n\n' + IS.terminKurz(S.db, t) + '\n\nWer Zeit hat: ' + basisUrl() + '#/t/' + t.id)); };
  A['wa-senden'] = function (el) {
    var w = IS.finde(S.db.whatsapp, el.dataset.id);
    oeffne(waLink('', w.text));
    setTimeout(function () { frage('Gesendet?', 'Hast du die Nachricht in der WhatsApp-Gruppe abgeschickt?', 'Ja, gesendet').then(function (ok) { if (ok) tun('whatsapp.erledigt', { id: w.id }, 'Erledigt'); }); }, 600);
  };
  A['wa-erledigt'] = function (el) { tun('whatsapp.erledigt', { id: el.dataset.id }, 'Erledigt'); };
  A.monat = function (el) { var m = S.ui.monat || IS.datumVon(jetzt()).slice(0, 7), d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + (+el.dataset.d), 1); S.ui.monat = d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1); S.ui.tag = null; render(); };
  A['kal-tag'] = function (el) { S.ui.tag = el.dataset.d; render(); };
  A['kal-ansicht'] = function (el) { S.ui.kalAnsicht = el.dataset.v; render(); };
  A['tab-sort'] = function (el) { if (S.ui.tabSort === el.dataset.v) S.ui.tabAb = !S.ui.tabAb; else { S.ui.tabSort = el.dataset.v; S.ui.tabAb = false; } render(); };
  A['tab-zeile'] = function (el) { geh('t/' + el.dataset.id); };
  A['ablauf-vorschlag'] = function (el) { var f = el.closest('form'); if (!ablaufMinuten(f)) { toast('Bitte zuerst Beginn und Ende eintragen.', 'info'); return; } ablaufNeu(f); };
  A['ablauf-zeile'] = function (el) {
    var f = el.closest('form'), liste = f.querySelector('#ablauf-liste'), leer = liste.querySelector('.ablauf-leer'); if (leer) leer.remove();
    liste.insertAdjacentHTML('beforeend', ablaufZeileHtml({ titel: '', dauer: 15 })); liste.dataset.auto = '0';
    ablaufAktualisieren(f); var neu = liste.lastElementChild.querySelector('.ab-titel'); if (neu) neu.focus();
  };
  A['ablauf-weg'] = function (el) { var f = el.closest('form'); el.closest('.ablauf-zeile').remove(); f.querySelector('#ablauf-liste').dataset.auto = '0'; ablaufAktualisieren(f); };
  A['neu-am'] = function (el) { S.ui.neuDatum = el.dataset.d; };
  A.step = function (el) { var i = el.parentNode.querySelector('input'); i.value = Math.max(1, Math.min(10, (parseInt(i.value, 10) || 2) + (+el.dataset.d))); };
  A.reiter = function (el) { S.ui.listenReiter = el.dataset.v; render(); };
  A['person-neu'] = function () { dialog('Neue Person', personFormular(null)); };
  A['link-wa'] = function (el) { var p = IS.person(S.db, el.dataset.id); oeffne(waLink(p.tel, 'Hallo ' + vorname(p) + ',\n\ndas ist dein persönlicher Zugang zur InnoSchool-Einsatzplanung:\n' + persLink(p) + '\n\nEinmal antippen, dann bleibt dein Handy angemeldet. Am besten gleich zum Startbildschirm hinzufügen und Mitteilungen erlauben.\nBitte nicht weiterleiten.')); };
  A['link-kopieren'] = function (el) { kopieren(persLink(IS.person(S.db, el.dataset.id))); };
  A['link-demo'] = function (el) { var p = IS.person(S.db, el.dataset.id); location.hash = '#/k/' + p.token; };
  A['link-neu'] = function (el) { frage('Neuen Link erzeugen?', 'Der alte Link funktioniert dann nicht mehr. Auf Geräten, die schon verbunden sind, muss der neue Link einmal geöffnet werden.', 'Neuen Link erzeugen', true).then(function (ok) { if (ok) tun('person.neuerLink', { id: el.dataset.id }, 'Neuer Link erstellt. Jetzt verschicken.'); }); };
  A['schule-neu'] = function () { dialog('Neue Schule', schuleFormular({})); };
  A['schule-edit'] = function (el) { dialog('Schule bearbeiten', schuleFormular(IS.finde(S.db.schulen, el.dataset.id))); };
  A['honorar-zu'] = function (el) { S.ui.honorarPerson = el.dataset.id; render(); window.scrollTo(0, 0); };
  A['hz-zurueck'] = function (el) { tun('honorar.zeile', { personId: honorarWer(), terminId: el.dataset.id, zuruecksetzen: true }, 'Vorschlag wiederhergestellt'); };
  A['hz-weg'] = function (el) { frage('Eintrag löschen?', '', 'Löschen', true).then(function (ok) { if (ok) tun('honorar.extraLoeschen', { id: el.dataset.id }, 'Gelöscht'); }); };
  A['hz-extra'] = function () { dialog('Andere Leistung', honorarExtraFormular()); };
  A['hz-pdf'] = function (el) {
    var noten = IS.honorarnoten(S.db, honorarWer(), S.ui.honorarMonat, jetzt()).filter(function (n) { return !el.dataset.g || n.gruppe === el.dataset.g; });
    if (!noten.length) return;
    pdfLaden(noten, el.dataset.g ? honorarDateiname(noten[0]) : honorarDateiname(noten[0]).replace('.pdf', '-alle.pdf'));
  };
  A['hz-alle'] = function () {
    var mo = S.ui.honorarMonat, noten = [];
    S.db.personen.forEach(function (x) { if (x.aktiv !== false) noten = noten.concat(IS.honorarnoten(S.db, x.id, mo, jetzt())); });
    pdfLaden(noten, 'Honorarnoten-' + IS.MONAT[+mo.slice(5, 7) - 1] + '-' + mo.slice(0, 4) + '.pdf');
  };
  A['vorlagen-uebernehmen'] = function () { tun('workshop.vorlagen', {}).then(function (r) { if (r && r.neu) toast(r.neu === 1 ? '1 Workshop übernommen' : r.neu + ' Workshops übernommen', 'ok'); }); };
  A['workshop-neu'] = function () { dialog('Neuer Workshop', workshopFormular({ dauer: 180, bedarf: 2 })); };
  A['workshop-edit'] = function (el) { dialog('Workshop bearbeiten', workshopFormular(IS.finde(S.db.workshops, el.dataset.id))); };
  A['listen-loeschen'] = function (el) { var art = el.dataset.v; frage('Löschen?', 'Bestehende Termine behalten den Namen.', 'Löschen', true).then(function (ok) { if (ok) tun(art + '.loeschen', { id: el.dataset.id }, 'Gelöscht').then(function (r) { if (r) schliessen(); }); }); };
  A['projekt-neu'] = function () { dialog('Neues Projekt', projektFormular({})); };
  A['projekt-edit'] = function (el) { dialog('Projekt bearbeiten', projektFormular(IS.finde(S.db.projekte, el.dataset.id))); };
  A['aufgabe-neu'] = function (el) { dialog('Neue Aufgabe', aufgabeFormular(el.dataset.p, {})); };
  A['aufgabe-edit'] = function (el) { var p = IS.finde(S.db.projekte, el.dataset.p); dialog('Aufgabe bearbeiten', aufgabeFormular(p.id, IS.finde(p.aufgaben, el.dataset.id))); };
  A['aufgabe-haken'] = function (el) { var p = IS.finde(S.db.projekte, el.dataset.p), a = IS.finde(p.aufgaben, el.dataset.id); tun('aufgabe.erledigt', { projektId: p.id, id: a.id, erledigt: !a.erledigt }); };
  A['aufgabe-loeschen'] = function (el) { tun('aufgabe.loeschen', { projektId: el.dataset.p, id: el.dataset.id }, 'Gelöscht').then(function (r) { if (r) schliessen(); }); };
  A['projekt-loeschen'] = function (el) { frage('Projekt löschen?', 'Alle Aufgaben werden mitgelöscht.', 'Löschen', true).then(function (ok) { if (ok) tun('projekt.loeschen', { id: el.dataset.id }, 'Gelöscht').then(function (r) { if (r) { schliessen(); geh('projekte'); } }); }); };
  A['material-neu'] = function () { S.ui.warteschlange = []; dialog('Neues Material', materialFormular({})); };
  A['material-edit'] = function (el) { dialog('Material bearbeiten', materialFormular(IS.finde(S.db.material, el.dataset.id))); };
  A['material-loeschen'] = function (el) { frage('Material löschen?', 'Das Material und alle Dateien werden entfernt.', 'Löschen', true).then(function (ok) { if (ok) tun('material.loeschen', { id: el.dataset.id }, 'Gelöscht').then(function (r) { if (r) { schliessen(); geh('material'); } }); }); };
  A['ws-entfernen'] = function (el) { (S.ui.warteschlange || []).splice(+el.dataset.i, 1); warteschlangeZeigen(); };
  A['datei-versionen'] = function (el) { S.ui.offeneVersionen = S.ui.offeneVersionen === el.dataset.d ? null : el.dataset.d; render(); };
  A['datei-loeschen'] = function (el) { var x = dateiVersion(el.dataset.id, el.dataset.d); frage('Datei löschen?', '„' + x.d.name + '“ wird mit allen Versionen entfernt.', 'Löschen', true).then(function (ok) { if (ok) tun('material.dateiLoeschen', { id: el.dataset.id, dateiId: el.dataset.d }, 'Gelöscht'); }); };
  A['link-hinzu'] = function (el) { dialog('Link hinzufügen', '<form class="formular" data-f="link"><input type="hidden" name="id" value="' + el.dataset.id + '"><label class="feld"><span>Adresse</span><input name="link" type="url" required placeholder="https://…"></label><label class="feld"><span>Bezeichnung (optional)</span><input name="titel" placeholder="z. B. Google-Drive-Ordner"></label><div class="knoepfe"><button class="btn blau" type="submit">Hinzufügen</button></div></form>'); };
  A['datei-laden'] = function (el) {
    var x = dateiVersion(el.dataset.id, el.dataset.d, el.dataset.v); if (!x) return;
    dateiUrl(x, true).then(function (url) {
      if (x.d.link) { oeffne(url); return; }
      var a = document.createElement('a'); a.href = url; a.download = x.d.name; document.body.appendChild(a); a.click(); a.remove();
    }, function (e) { toast(e.message, 'info', 3500); });
  };
  A['datei-vorschau'] = function (el) {
    var x = dateiVersion(el.dataset.id, el.dataset.d); if (!x) return;
    var typ = dateiTyp(x.d.name)[0];
    dateiUrl(x, false).then(function (url) {
      if (typ === 'pdf' && window.innerWidth < 700) { oeffne(url); return; }
      dialog(x.d.name, typ === 'bild' ? '<img class="vorschau-bild" src="' + h(url) + '" alt="' + h(x.d.name) + '">' : '<iframe class="vorschau-pdf" src="' + h(url) + '" title="' + h(x.d.name) + '"></iframe>', { breit: true });
    }, function (e) { toast(e.message, 'info', 3500); });
  };
  /* Ideen, Duplizieren, Abwesenheiten, Person löschen, Statistik, Suche, Darstellung */
  A['idee-neu'] = function () { dialog('Neue Idee', ideeFormular({})); };
  A['idee-edit'] = function (el) { dialog('Idee bearbeiten', ideeFormular(IS.finde(S.db.ideen, el.dataset.id))); };
  A['idee-loeschen'] = function (el) { frage('Idee löschen?', 'Die Idee wird entfernt.', 'Löschen', true).then(function (ok) { if (ok) tun('idee.loeschen', { id: el.dataset.id }, 'Gelöscht').then(zuWenn); }); };
  A['idee-termin'] = function (el) {
    var i = IS.finde(S.db.ideen, el.dataset.id);
    var sch = S.db.schulen.filter(function (x) { return i.titel.toLowerCase().indexOf(x.name.toLowerCase()) >= 0; })[0];
    S.ui.vorlage = { ideeId: i.id, ideeTitel: i.titel, datum: IS.datumVon(jetzt() + 14 * IS.TAG), beginn: '08:00', ende: '', bedarf: 2, auto: i.auto === 'NEIN' ? 'kein' : 'fh', workshopId: '', schuleId: sch ? sch.id : '', schuleText: sch ? '' : i.titel,
      ort: i.ort || (sch && sch.ort) || '', adresse: sch ? sch.adresse : '', kontaktName: sch ? sch.kontaktName : '', kontaktTel: sch ? sch.kontaktTel : '', kontaktMail: sch ? sch.kontaktMail : '', notiz: i.zusatz || '' };
    geh('neu');
  };
  A.duplizieren = function (el) {
    var t = IS.finde(S.db.termine, el.dataset.id), v = JSON.parse(JSON.stringify(t));
    ['id', 'teilnehmer', 'fahrerId', 'leadId', 'status', 'erinnert', 'gewarnt', 'nachgefasst', 'geoeffnetGemeldet', 'vorrechtBis', 'erstellt'].forEach(function (k) { delete v[k]; });
    v.klasse = ''; v.schueler = '';
    S.ui.vorlage = v; geh('neu');
  };
  A['abw-loeschen'] = function (el) { tun('abwesenheit.loeschen', { id: el.dataset.id }, 'Gelöscht'); };
  A['person-loeschen'] = function (el) {
    var p = IS.person(S.db, el.dataset.id), kommend = IS.kommendeEinsaetze(S.db, p.id, jetzt());
    function loeschen(aus) { tun('person.loeschen', { id: p.id, austragen: aus }, p.name + ' wurde gelöscht').then(function (r) { if (r) { schliessen(); geh('team'); } }); }
    if (!kommend.length) { frage(p.name + ' löschen?', 'Persönlicher Link und Anmeldung werden sofort ungültig. In vergangenen Terminen bleibt der Name stehen. Das lässt sich nicht rückgängig machen.', 'Löschen', true).then(function (ok) { if (ok) loeschen(false); }); return; }
    var d = dialog(p.name + ' löschen?', '<p>' + h(vorname(p)) + ' ist noch bei ' + kommend.length + (kommend.length === 1 ? ' kommendem Termin' : ' kommenden Terminen') + ' eingetragen:</p><div class="karte liste">' +
      kommend.map(function (t) { return '<div class="listen-zeile"><span class="lz-text"><strong>' + h(IS.terminTitel(S.db, t)) + '</strong><span class="leise klein">' + h(IS.datumLang(t.datum)) + '</span></span></div>'; }).join('') + '</div>' +
      '<p class="leise klein">Beim Löschen wird ' + h(vorname(p)) + ' dort ausgetragen. Die Koordination bekommt Bescheid, und bei kurzfristigen Terminen startet automatisch die Ersatzsuche.</p>' +
      '<div class="knoepfe"><button class="btn" data-a="dlg-zu">Abbrechen</button><button class="btn rot" id="loeschen-ok">Austragen und löschen</button></div>');
    d.querySelector('#loeschen-ok').onclick = function () { loeschen(true); };
  };
  A['stat-zeit'] = function (el) { S.ui.statZeit = el.dataset.v; render(); };
  A['mat-kat'] = function (el) { S.ui.matKat = el.dataset.v; render(); };
  A.suche = function () { sucheOeffnen(); };
  A.theme = function (el) { try { localStorage.setItem(THEME_KEY, el.dataset.v); } catch (e) { /* egal */ } themeAnwenden(); render(); };
  function b64zuBytes(b) { var p = '='.repeat((4 - b.length % 4) % 4), r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; }
  function pushMoeglich() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function pushHierAktiv() { return DEMO_MODUS ? !!(ich() && ich().push) : pushMoeglich() && Notification.permission === 'granted' && !!(ich() && ich().push); }
  function monatsName(mo) { return IS.MONAT[+mo.slice(5, 7) - 1] + ' ' + mo.slice(0, 4); }
  function plusMonate(mo, n) { var d = new Date(+mo.slice(0, 4), +mo.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1); }
  A.export = function (el) {
    var heute = IS.datumVon(jetzt()).slice(0, 7), start = (el && el.dataset.m) || heute;
    var monate = IS.monateZwischen(plusMonate(heute, -24), plusMonate(heute, 24));
    var opt = function (sel) { return monate.map(function (m) { return '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + monatsName(m) + '</option>'; }).join(''); };
    var sj = +heute.slice(5, 7) >= 9 ? +heute.slice(0, 4) : +heute.slice(0, 4) - 1;
    dialog('Excel-Export', '<form class="formular" data-f="export"><p class="leise">Alle Termine im Layout eurer Tabelle „Workshop Termine“ – mit Ort, Auto, Fahrer*in, Personen (Lead), Thema, Schüleranzahl und Packliste.</p>' +
      '<div class="chips export-schnell"><button type="button" class="chip-btn" data-a="export-zeit" data-von="' + heute + '" data-bis="' + heute + '">Dieser Monat</button><button type="button" class="chip-btn" data-a="export-zeit" data-von="' + plusMonate(heute, 1) + '" data-bis="' + plusMonate(heute, 1) + '">Nächster Monat</button><button type="button" class="chip-btn" data-a="export-zeit" data-von="' + sj + '-09" data-bis="' + (sj + 1) + '-08">Schuljahr ' + sj + '/' + String(sj + 1).slice(2) + '</button></div>' +
      '<div class="reihe"><label class="feld"><span>Von</span><select name="von">' + opt(start) + '</select></label><label class="feld"><span>Bis</span><select name="bis">' + opt(start) + '</select></label></div>' +
      '<label class="check"><input type="checkbox" name="abgesagte" checked><span>Abgesagte Termine mitnehmen (rot markiert)</span></label>' +
      '<label class="check"><input type="checkbox" name="initiativen" checked><span>Blatt „Initiativen“ aus den Projekten</span></label>' +
      '<div class="knoepfe"><button class="btn blau" type="submit">' + ik('tabelle') + 'Excel herunterladen</button></div></form>');
  };
  A['export-zeit'] = function (el) { var f = el.closest('form'); f.von.value = el.dataset.von; f.bis.value = el.dataset.bis; };
  var exportFormular = function (d) {
    if (d.bis < d.von) { var t = d.von; d.von = d.bis; d.bis = t; }
    try {
      var daten = IS.exportDaten(S.db, d.von, d.bis, { abgesagte: d.abgesagte });
      var anzahl = daten.monate.reduce(function (a, m) { return a + m.zeilen.length; }, 0);
      var heute = IS.datumVon(jetzt()).split('-').reverse().join('.');
      var zr = d.von === d.bis ? monatsName(d.von) : monatsName(d.von) + ' – ' + monatsName(d.bis);
      var bytes = XLSX_EXPORT.erstellen(daten, { info: 'Export vom ' + heute + ' · ' + zr + ' · ' + anzahl + (anzahl === 1 ? ' Termin' : ' Termine'), initiativen: d.initiativen });
      var name = 'InnoSchool_Workshops_' + d.von + (d.bis !== d.von ? '_bis_' + d.bis : '') + '.xlsx';
      var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      schliessen();
      toast('Excel erstellt: ' + anzahl + (anzahl === 1 ? ' Termin' : ' Termine') + (DEMO_MODUS ? ' (in der Claude-Vorschau sind Downloads gesperrt – am Server klappt es)' : ''), 'ok', 4500);
    } catch (e) { console.error(e); toast('Export fehlgeschlagen: ' + e.message, 'fehler'); }
  };
  A['push-an'] = function () {
    if (DEMO_MODUS) { tun('person.einstellungen', { push: true }, 'Mitteilungen aktiviert'); return; }
    if (!S.status.vapid) { toast('Handy-Mitteilungen sind am Server noch nicht eingerichtet. Erinnerungen kommen per E-Mail.', 'info', 4500); return; }
    if (!pushMoeglich()) {
      dialog('Mitteilungen aufs Handy', '<p>Auf dem iPhone geht das nur, wenn die App auf dem Home-Bildschirm liegt:</p><ol class="liste-num"><li>In Safari unten auf <strong>Teilen</strong> tippen.</li><li><strong>Zum Home-Bildschirm</strong> wählen.</li><li>Die App über das neue Symbol öffnen und hier nochmal auf <strong>Mitteilungen erlauben</strong> tippen.</li></ol><p class="leise klein">Bis dahin bekommst du alles per E-Mail.</p><div class="knoepfe"><button class="btn blau" data-a="dlg-zu">Verstanden</button></div>');
      return;
    }
    Notification.requestPermission().then(function (erlaubt) {
      if (erlaubt !== 'granted') { toast('Mitteilungen wurden nicht erlaubt. Du bekommst Erinnerungen per E-Mail.', 'info', 4500); return null; }
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription().then(function (sub) { return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64zuBytes(S.status.vapid) }); });
      }).then(function (sub) { return api('/api/is/push', { abo: sub.toJSON() }); }).then(function (r) { uebernehme(r.daten); render(); toast('Mitteilungen sind aktiviert.', 'ok'); });
    }).catch(function (e) { toast('Hat nicht geklappt: ' + e.message, 'fehler', 4500); });
  };
  A.trennen = function () { frage('Gerät abmelden?', 'Danach brauchst du deinen persönlichen Link (oder dein Passwort), um dich wieder anzumelden.', 'Abmelden', true).then(function (ok) { if (!ok) return; if (DEMO_MODUS) { S.wer = null; speichern(); geh('termine'); } else { abmeldenLokal(); geh('termine'); } }); };
  A['demo-zeit'] = function (el) {
    S.versatz += (+el.dataset.d) * IS.STUNDE;
    var r = IS.zeitlauf(S.db, jetzt());
    S.db = r.db; speichern(); render();
    if (r.neu.length) versandHinweis(r.neu); else toast('⏩ ' + IS.wannText(jetzt()) + ' – keine automatischen Mitteilungen fällig', 'info');
  };
  A['demo-reset'] = function () { frage('Demo zurücksetzen?', 'Alle Änderungen gehen verloren und die Beispieldaten werden neu geladen.', 'Zurücksetzen', true).then(function (ok) { if (ok) { neuStart(); S.ui = {}; geh('start'); toast('Beispieldaten neu geladen', 'ok'); } }); };

  function schuleFormular(s) {
    return '<form class="formular" data-f="schule">' + (s.id ? '<input type="hidden" name="id" value="' + s.id + '">' : '') +
      '<label class="feld"><span>Name</span><input name="name" required value="' + h(s.name || '') + '"></label><div class="reihe"><label class="feld"><span>Adresse</span><input name="adresse" value="' + h(s.adresse || '') + '"></label><label class="feld schmal"><span>Ort</span><input name="ort" value="' + h(s.ort || '') + '"></label></div>' +
      '<label class="feld"><span>Bundesland (für die Honorarnote)</span>' + bundeslandSelect('bundesland', s.bundesland || '', 'Aus der Postleitzahl' + (IS.bundeslandAusPlz(s.adresse) ? ': ' + IS.bundeslandAusPlz(s.adresse) : '')) + '</label>' +
      '<label class="feld"><span>Ansprechperson</span><input name="kontaktName" value="' + h(s.kontaktName || '') + '"></label><div class="reihe"><label class="feld"><span>Telefon</span><input name="kontaktTel" type="tel" value="' + h(s.kontaktTel || '') + '"></label><label class="feld"><span>E-Mail</span><input name="kontaktMail" type="email" value="' + h(s.kontaktMail || '') + '"></label></div>' +
      '<label class="feld"><span>Notiz</span><textarea name="notiz" rows="2">' + h(s.notiz || '') + '</textarea></label><div class="knoepfe">' + (s.id ? '<button type="button" class="btn rot-text" data-a="listen-loeschen" data-v="schule" data-id="' + s.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">Speichern</button></div></form>';
  }
  function workshopFormular(w) {
    return '<form class="formular" data-f="workshop">' + (w.id ? '<input type="hidden" name="id" value="' + w.id + '">' : '') +
      '<label class="feld"><span>Name</span><input name="name" required value="' + h(w.name || '') + '"></label><div class="reihe"><label class="feld"><span>Dauer (Minuten)</span><input name="dauer" inputmode="numeric" value="' + h(w.dauer) + '"></label><label class="feld"><span>Personen</span><input name="bedarf" inputmode="numeric" value="' + h(w.bedarf) + '"></label></div>' +
      '<label class="feld"><span>Ablauf – eine Zeile pro Phase: Minuten und Bezeichnung</span><textarea name="ablaufText" rows="' + (w.varianten && w.varianten.length ? 16 : 10) + '" placeholder="10 Begrüßung&#10;20 Input&#10;40 Gruppenarbeit&#10;15 Pause&#10;40 Umsetzung&#10;10 Feedback">' + h(IS.workshopAblaufAlsText(w)) + '</textarea></label>' +
      '<p class="leise klein" style="margin-top:-6px">Wird bei neuen Terminen an die tatsächliche Dauer angepasst. Begrüßung, Pausen und Abschluss bleiben gleich lang. Mehrere Schwerpunkte: jeweils eine Zeile <strong># Name</strong> darüber, dann kann man beim Termin wählen. Leer lassen = allgemeiner Vorschlag.</p>' +
      '<label class="feld"><span>Packliste (wird bei neuen Terminen vorgeschlagen)</span><textarea name="packliste" rows="3">' + h(w.packliste || '') + '</textarea></label>' +
      '<label class="feld"><span>Beschreibung</span><textarea name="beschreibung" rows="2">' + h(w.beschreibung || '') + '</textarea></label><div class="knoepfe">' + (w.id ? '<button type="button" class="btn rot-text" data-a="listen-loeschen" data-v="workshop" data-id="' + w.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">Speichern</button></div></form>';
  }
  function projektFormular(p) {
    return '<form class="formular" data-f="projekt">' + (p.id ? '<input type="hidden" name="id" value="' + p.id + '">' : '') +
      '<label class="feld"><span>Name</span><input name="name" required value="' + h(p.name || '') + '"></label><label class="feld"><span>Beschreibung</span><textarea name="beschreibung" rows="3">' + h(p.beschreibung || '') + '</textarea></label>' +
      '<div class="reihe"><label class="feld"><span>Stand</span><input name="stand" list="stand-vorschlaege" value="' + h(p.stand || '') + '" placeholder="z. B. Alignments on-going"></label><label class="feld"><span>Bezirk / Region</span><input name="bezirk" value="' + h(p.bezirk || '') + '"></label></div>' +
      '<datalist id="stand-vorschlaege"><option value="noch nicht gestartet"><option value="Konzept in Erarbeitung"><option value="Alignments on-going"><option value="laufend"><option value="Kurz vor Abschluss"></datalist>' +
      '<fieldset class="feld"><legend>Verantwortung</legend><div class="chips">' + S.db.personen.filter(function (x) { return x.aktiv !== false; }).map(function (x) { return '<label><input type="checkbox" name="v_' + x.id + '"' + ((p.verantwortlich || []).indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + h(x.name) + '</span></label>'; }).join('') + '</div></fieldset>' +
      (p.id ? '<label class="check"><input type="checkbox" name="abgeschlossen"' + (p.status === 'abgeschlossen' ? ' checked' : '') + '><span>Abgeschlossen</span></label>' : '') +
      '<div class="knoepfe">' + (p.id ? '<button type="button" class="btn rot-text" data-a="projekt-loeschen" data-id="' + p.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">Speichern</button></div></form>';
  }
  function aufgabeFormular(pid, a) {
    return '<form class="formular" data-f="aufgabe"><input type="hidden" name="projektId" value="' + pid + '">' + (a.id ? '<input type="hidden" name="id" value="' + a.id + '">' : '') +
      '<label class="feld"><span>Aufgabe</span><input name="titel" required value="' + h(a.titel || '') + '"></label><div class="reihe"><label class="feld"><span>Zuständig</span><select name="zustaendig"><option value="">– niemand –</option>' +
      S.db.personen.filter(function (p) { return p.aktiv !== false; }).map(function (p) { return '<option value="' + p.id + '"' + (a.zustaendig === p.id ? ' selected' : '') + '>' + h(p.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="feld"><span>Fällig am</span><input type="date" name="faellig" value="' + h(a.faellig || '') + '"></label></div><div class="knoepfe">' + (a.id ? '<button type="button" class="btn rot-text" data-a="aufgabe-loeschen" data-p="' + pid + '" data-id="' + a.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">Speichern</button></div></form>';
  }
  function materialFormular(m) {
    return '<form class="formular" data-f="material">' + (m.id ? '<input type="hidden" name="id" value="' + m.id + '">' : '') +
      '<div class="reihe"><label class="feld"><span>Name</span><input name="name" required value="' + h(m.name || '') + '" placeholder="z. B. KI-Workshop"></label>' +
      '<label class="feld schmal" style="flex-basis:190px"><span>Kategorie</span><input name="kategorie" list="kat-liste" value="' + h(m.kategorie || '') + '"></label></div>' +
      '<datalist id="kat-liste">' + kategorien().map(function (k) { return '<option value="' + h(k) + '">'; }).join('') + '</datalist>' +
      '<label class="feld"><span>Beschreibung (optional)</span><textarea name="beschreibung" rows="2">' + h(m.beschreibung || '') + '</textarea></label>' +
      '<fieldset class="feld"><legend>Gehört zu Workshop</legend><div class="chips">' + S.db.workshops.map(function (w) { return '<label><input type="checkbox" name="ws_' + w.id + '"' + ((m.workshopIds || []).indexOf(w.id) >= 0 ? ' checked' : '') + '><span>' + h(w.name) + '</span></label>'; }).join('') + '</div></fieldset>' +
      (m.id ? '' : '<label class="ablage" data-warteschlange="1"><input type="file" multiple data-a="datei-wahl">' + ik('hoch') + '<span><strong>Dateien hierher ziehen</strong> oder klicken</span><span class="klein">Folien, Arbeitsblätter, PDFs, Bilder …</span></label><ul class="warteschlange" id="warteschlange"></ul>') +
      '<div class="knoepfe">' + (m.id ? '<button type="button" class="btn rot-text" data-a="material-loeschen" data-id="' + m.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">' + (m.id ? 'Speichern' : 'Anlegen') + '</button></div></form>';
  }
  function warteschlangeZeigen() {
    var ul = document.getElementById('warteschlange'); if (!ul) return;
    ul.innerHTML = (S.ui.warteschlange || []).map(function (f, i) { return '<li><span>' + h(f.name) + '</span><span>' + groesseText(f.size) + ' <button type="button" class="btn link-btn klein" data-a="ws-entfernen" data-i="' + i + '">entfernen</button></span></li>'; }).join('');
  }
  // Dateien hochladen: Demo speichert kleine Dateien im Browser, am Server landen sie in der Datenbank
  function hochladen(materialId, dateien) {
    dateien = Array.prototype.slice.call(dateien || []).filter(function (f) { return f && f.size >= 0; });
    if (!dateien.length) return Promise.resolve(null);
    var zuGross = dateien.filter(function (f) { return f.size > 50 * 1024 * 1024; });
    if (zuGross.length) { toast('Zu groß (max. 50 MB): ' + zuGross.map(function (f) { return f.name; }).join(', '), 'fehler', 4500); dateien = dateien.filter(function (f) { return zuGross.indexOf(f) < 0; }); if (!dateien.length) return Promise.resolve(null); }
    toast(dateien.length === 1 ? 'Wird hochgeladen …' : dateien.length + ' Dateien werden hochgeladen …', 'info');
    if (!DEMO_MODUS) {
      var fd = new FormData(); dateien.forEach(function (f) { fd.append('datei', f); }); fd.append('id', materialId);
      return api('/api/is/upload', fd).then(function (r) { uebernehme(r.daten); toast(dateien.length === 1 ? 'Datei gespeichert' : dateien.length + ' Dateien gespeichert', 'ok'); render(); return true; }, function (e) { toast(e.message, 'fehler'); return null; });
    }
    var kette = Promise.resolve();
    dateien.forEach(function (f) {
      kette = kette.then(function () {
        return new Promise(function (fertig) {
          if (f.size > 1500000) { fertig(null); return; }
          var fr = new FileReader(); fr.onload = function () { fertig(fr.result); }; fr.onerror = function () { fertig(null); }; fr.readAsDataURL(f);
        }).then(function (inhalt) { return tun('material.datei', { id: materialId, datei: f.name, inhalt: inhalt, groesse: f.size, typ: f.type }); });
      });
    });
    return kette.then(function () { toast('Gespeichert' + (dateien.some(function (f) { return f.size > 1500000; }) ? ' (in der Demo werden große Dateien nur mit Namen gespeichert)' : ''), 'ok'); return true; });
  }
  function dateiVersion(mid, did, nr) {
    var m = IS.finde(S.db.material, mid), d = m && IS.finde(m.dateien || [], did);
    if (!d) return null;
    var v = nr ? (d.versionen || []).filter(function (x) { return String(x.nr) === String(nr); })[0] : (d.versionen || [])[d.versionen.length - 1];
    return { m: m, d: d, v: v };
  }
  function dateiUrl(x, herunterladen) {
    if (x.d.link) return Promise.resolve(x.d.link);
    if (!x.v) return Promise.reject(new Error('Keine Version vorhanden.'));
    if (DEMO_MODUS || !x.v.dateiId) return x.v.inhalt ? Promise.resolve(x.v.inhalt) : Promise.reject(new Error('Beispieldatei in der Demo – am Server wird die echte Datei geöffnet.'));
    return api('/api/files/token', {}).then(function (r) { return '/api/files/dateien/' + encodeURIComponent(x.v.dateiId) + '/' + encodeURIComponent(x.v.dateiPfad) + '?token=' + encodeURIComponent(r.token) + (herunterladen ? '&download=1' : ''); });
  }

  /* ---------- Formulare ---------- */
  function formDaten(f) {
    var o = {};
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else if (el.type !== 'file') o[el.name] = el.value;
    });
    return o;
  }
  var F = {};
  F.export = function (d) { exportFormular(d); };
  F.termin = function (d, f) {
    var zeilen = f ? f.querySelectorAll('.ablauf-zeile') : [];
    if (f && f.querySelector('#ablauf-liste')) d.ablauf = Array.prototype.map.call(zeilen, function (z) { return { titel: z.querySelector('.ab-titel').value, dauer: z.querySelector('.ab-dauer').value, fest: z.dataset.fest === '1' }; });
    if (d.workshopId === '_frei') d.workshopId = ''; else d.workshopText = '';
    if (d.schuleId === '_frei') d.schuleId = ''; else d.schuleText = '';
    tun('termin.speichern', d, d.id ? 'Gespeichert' : (d.sofortFrei ? 'Termin angelegt und für alle geöffnet' : 'Termin angelegt. Vorrecht läuft ' + S.db.einstellungen.vorrechtStunden + ' Stunden.'))
      .then(function (r) { if (r) { S.ui.neuDatum = null; S.ui.vorlage = null; geh('t/' + r.id); } });
  };
  F.person = function (d) {
    var neu = !d.id;
    tun('person.speichern', d, neu ? 'Person angelegt' : 'Gespeichert').then(function (r) { if (r) { schliessen(); if (neu) geh('person/' + r.id); } });
  };
  function zuWenn(r) { if (r) schliessen(); }
  F.schule = function (d) { tun('schule.speichern', d, 'Gespeichert').then(zuWenn); };
  F['honorar-extra'] = function (d) { d.personId = honorarWer(); tun('honorar.extra', d, 'Hinzugefügt').then(function (r) { if (r) schliessen(); }); };
  F['honorar-einst'] = function (d) { tun('honorar.einstellungen', d, 'Gespeichert'); };
  F.workshop = function (d) { tun('workshop.speichern', d, 'Gespeichert').then(zuWenn); };
  F.projekt = function (d) { d.status = d.abgeschlossen ? 'abgeschlossen' : 'aktiv'; d.verantwortlich = S.db.personen.filter(function (x) { return d['v_' + x.id]; }).map(function (x) { return x.id; }); tun('projekt.speichern', d, 'Gespeichert').then(function (r) { if (r) { schliessen(); if (!d.id) geh('projekt/' + r.id); } }); };
  F.aufgabe = function (d) { tun('aufgabe.speichern', d, 'Gespeichert').then(zuWenn); };
  F.material = function (d) {
    d.workshopIds = S.db.workshops.filter(function (w) { return d['ws_' + w.id]; }).map(function (w) { return w.id; });
    var neu = !d.id, warte = (S.ui.warteschlange || []).slice();
    tun('material.speichern', d, neu ? 'Material angelegt' : 'Gespeichert').then(function (r) {
      if (!r) return;
      schliessen(); S.ui.warteschlange = [];
      if (neu) { geh('material/' + r.id); if (warte.length) hochladen(r.id, warte); }
    });
  };
  F.link = function (d) { tun('material.datei', { id: d.id, link: d.link, titel: d.titel }, 'Link hinzugefügt').then(zuWenn); };
  F.idee = function (d) { d.status = d.erledigt ? 'erledigt' : 'offen'; tun('idee.speichern', d, 'Gespeichert').then(zuWenn); };
  F.abwesenheit = function (d, f) {
    tun('abwesenheit.speichern', d, 'Eingetragen').then(function (r) { if (r && r.kollision) toast('Achtung: An diesen Tagen ' + (r.kollision === 1 ? 'gibt es einen Einsatz' : 'gibt es ' + r.kollision + ' Einsätze') + '. Die Koordination wurde informiert – bitte dort abmelden.', 'fehler', 6000); });
  };
  F.nachricht = function (d, f) { tun('nachricht.anAlle', d, 'Nachricht verschickt').then(function (r) { if (r) f.reset(); }); };
  F.login = function (d) {
    api('/api/is/anmelden', { email: d.email, passwort: d.passwort }).then(function (r) { angemeldet(r.token); }, function (e) { toast(e.message, 'fehler'); });
  };
  F.passwort = function (d, f) {
    if (d.passwort !== d.passwort2) { toast('Die beiden Passwörter sind nicht gleich.', 'fehler'); return; }
    api('/api/is/passwort', { passwort: d.passwort }).then(function (r) { TOKEN = r.token; try { localStorage.setItem(TOKEN_KEY, TOKEN); } catch (e) { /* egal */ } uebernehme(r.daten); f.reset(); toast('Passwort gespeichert. Du kannst dich jetzt am PC mit E-Mail und Passwort anmelden.', 'ok', 4500); render(); }, function (e) { toast(e.message, 'fehler'); });
  };
  F.konto = function (d) { tun('person.einstellungen', d, 'Gespeichert'); };
  F.einstellungen = function (d) { tun('einstellungen.speichern', d, 'Gespeichert'); };

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]');
    if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    var fn = A[el.dataset.a];
    if (!fn) return;
    if (el.tagName === 'A' && el.dataset.a !== 'neu-am') e.preventDefault();
    fn(el, e);
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-f]');
    if (!f) return;
    e.preventDefault();
    var fn = F[f.dataset.f];
    if (fn) fn(formDaten(f), f);
  });
  document.addEventListener('change', function (e) {
    var el = e.target, a = el.dataset && el.dataset.a;
    if (a === 'demo-wer') { S.wer = el.value || null; speichern(); S.ui = {}; geh(S.wer ? (koord() ? 'start' : 'termine') : 'termine'); return; }
    if (a === 'fahrer-wahl') { tun('termin.fahrer', { id: el.dataset.id, personId: el.value || null }, el.value ? 'Fahrer festgelegt' : 'Fahrer entfernt'); return; }
    if (a === 'mat-ws') { S.ui.matWs = el.value; render(); return; }
    if (a === 'honorar-person') { S.ui.honorarPerson = el.value; render(); return; }
    if (a === 'hz-datum') { S.ui.honorarDatum = el.value; return; }
    if (a === 'hz-feld') {
      var hd = { personId: honorarWer() }; hd[el.dataset.k] = el.value;
      if (el.dataset.art === 'termin') { hd.terminId = el.dataset.id; tun('honorar.zeile', hd); }
      else {
        var ex = IS.finde(S.db.honorarExtra, el.dataset.id); if (!ex) return;
        var neu = { id: ex.id, personId: ex.personId, datum: ex.datum, leistung: ex.leistung, von: ex.von, bis: ex.bis, bundesland: ex.bundesland }; neu[el.dataset.k] = el.value;
        tun('honorar.extra', neu);
      }
      return;
    }
    if (a === 'hz-note') { var nd = { personId: honorarWer(), monat: S.ui.honorarMonat, gruppe: el.dataset.g }; nd[el.dataset.k] = el.value; tun('honorar.note', nd); return; }
    if (a === 'tab-status') { S.ui.tabFilter = S.ui.tabFilter || {}; S.ui.tabFilter.status = el.value; render(); return; }
    if (a === 'datei-wahl') {
      var dateien = Array.prototype.slice.call(el.files || []);
      if (el.dataset.id) { hochladen(el.dataset.id, dateien); el.value = ''; }
      else { S.ui.warteschlange = (S.ui.warteschlange || []).concat(dateien); warteschlangeZeigen(); el.value = ''; }
      return;
    }
    if (a === 'ws-wahl') {
      var f = el.form; document.getElementById('ws-frei').classList.toggle('versteckt', el.value !== '_frei');
      var w = IS.finde(S.db.workshops, el.value);
      if (w) {
        f.bedarf.value = w.bedarf;
        if (!f.packliste.value || f.packliste.dataset.auto === '1') { f.packliste.value = w.packliste || ''; f.packliste.dataset.auto = '1'; }
        if (f.beginn.value) { var ende = IS.lokalMs('2000-01-01', f.beginn.value) + w.dauer * 60000; f.ende.value = IS.zeitVon(ende); }
      }
      var sp = document.getElementById('ws-schwerpunkt'), spOpt = schwerpunktOptionen(w, '');
      f.variante.innerHTML = spOpt; sp.classList.toggle('versteckt', !spOpt);
      var alw = f.querySelector('#ablauf-liste'); if (alw && alw.dataset.auto === '1') ablaufNeu(f);
      return;
    }
    if (a === 'schwerpunkt-wahl') {
      // bewusst gewählt: Ablauf immer neu vorschlagen
      if (ablaufMinuten(el.form)) ablaufNeu(el.form);
      return;
    }
    if (a === 'schule-wahl') {
      var fo = el.form; document.getElementById('schule-frei').classList.toggle('versteckt', el.value !== '_frei');
      var s = IS.finde(S.db.schulen, el.value);
      if (s) { fo.ort.value = s.ort || ''; fo.adresse.value = s.adresse || ''; fo.kontaktName.value = s.kontaktName || ''; fo.kontaktTel.value = s.kontaktTel || ''; fo.kontaktMail.value = s.kontaktMail || ''; }
      return;
    }
    if (a === 'auto-wahl') { document.getElementById('auto-zeit').classList.toggle('versteckt', el.value === 'kein'); return; }
    if (a === 'lead-wahl') { tun('termin.lead', { id: el.dataset.id, personId: el.value || null }, el.value ? 'Lead festgelegt' : 'Lead entfernt'); return; }
    if (el.name === 'beginn' && el.form && el.form.dataset.f === 'termin') {
      var wsel = IS.finde(S.db.workshops, el.form.workshopId.value);
      if (wsel && el.value) el.form.ende.value = IS.zeitVon(IS.lokalMs('2000-01-01', el.value) + wsel.dauer * 60000);
    }
    if (el.form && el.form.dataset.f === 'termin' && (el.name === 'beginn' || el.name === 'ende' || el.name === 'workshopId')) {
      var al = el.form.querySelector('#ablauf-liste');
      if (al && al.dataset.auto === '1') ablaufNeu(el.form); else ablaufAktualisieren(el.form);
    }
  });
  document.addEventListener('input', function (e) {
    if (e.target.classList && (e.target.classList.contains('ab-dauer') || e.target.classList.contains('ab-titel'))) {
      var fa = e.target.form; fa.querySelector('#ablauf-liste').dataset.auto = '0'; ablaufAktualisieren(fa); return;
    }
    var da = e.target.dataset && e.target.dataset.a;
    if (da === 'suche-material' || da === 'tab-q') {
      if (da === 'suche-material') S.ui.suche = e.target.value; else { S.ui.tabFilter = S.ui.tabFilter || {}; S.ui.tabFilter.q = e.target.value; }
      var pos = e.target.selectionStart; render();
      var neu = document.querySelector('[data-a=' + da + ']'); if (neu) { neu.focus(); try { neu.setSelectionRange(pos, pos); } catch (x) { /* egal */ } }
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (suchEl) sucheSchliessen(); else schliessen(); }
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); if (suchEl) sucheSchliessen(); else sucheOeffnen(); }
  });
  ['dragenter', 'dragover'].forEach(function (typ) {
    document.addEventListener(typ, function (e) { var z = e.target.closest && e.target.closest('.ablage'); if (z) { e.preventDefault(); z.classList.add('drueber'); } });
  });
  document.addEventListener('dragleave', function (e) { var z = e.target.closest && e.target.closest('.ablage'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('drueber'); });
  // Dateien, die daneben fallen gelassen werden, würde der Browser sonst öffnen und die App verlassen
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    var z = e.target.closest && e.target.closest('.ablage');
    if (!z) { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) e.preventDefault(); return; }
    e.preventDefault(); z.classList.remove('drueber');
    var dateien = Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || []);
    if (z.dataset.material) hochladen(z.dataset.material, dateien);
    else { S.ui.warteschlange = (S.ui.warteschlange || []).concat(dateien); warteschlangeZeigen(); }
  });
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); });
  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeAnwenden); } catch (e) { /* alter Browser */ } }
  themeAnwenden();
  window.addEventListener('hashchange', function () { schliessen(); sucheSchliessen(); if (route().name !== 'neu') S.ui.vorlage = null; render(); window.scrollTo(0, 0); });

  // Hintergrund: Demo → Automatik im Browser; Server → alle 60 Sekunden neue Daten holen
  function formOffen() { return offenerDialog || document.querySelector('.inhalt form[data-f=termin]') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)); }
  function auffrischen() {
    if (DEMO_MODUS || !S.wer || document.visibilityState === 'hidden') return;
    api('/api/is/daten', undefined, { still: true }).then(function (d) { uebernehme(d); if (!formOffen()) render(); else zeichneGlocke(); }, function () { /* später nochmal */ });
  }
  setInterval(function () {
    if (!DEMO_MODUS) { auffrischen(); return; }
    var r = IS.zeitlauf(S.db, jetzt()); if (r.neu.length) { S.db = r.db; speichern(); versandHinweis(r.neu); render(); }
  }, 60000);
  document.addEventListener('visibilitychange', auffrischen);

  function demoStart() {
    DEMO_MODUS = true;
    laden();
    var start = IS.zeitlauf(S.db, jetzt()); S.db = start.db; speichern();
    render();
  }
  function serverStart(st) {
    DEMO_MODUS = false; S.status = st; S.db = leereDb(); S.wer = null;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { /* ohne Mitteilungen weiter */ });
    try { TOKEN = localStorage.getItem(TOKEN_KEY); } catch (e) { TOKEN = null; }
    var r = route();
    // Persönlicher Link im Browser → verbinden (Begrüßung). Vom App-Symbol gestartet und schon angemeldet → direkt zur App.
    if (r.name === 'k' && r.id) {
      if (!(TOKEN && alsAppGestartet())) { TOKEN = null; render(); return; }
      persoenlichesManifest(r.id);
      history.replaceState(null, '', '#/');
    }
    if (!TOKEN) { render(); return; }
    // Anmeldung verlängern (bleibt so dauerhaft gültig) und Daten laden
    api('/api/is/erneuern', {}).then(function (x) {
      TOKEN = x.token; try { localStorage.setItem(TOKEN_KEY, TOKEN); } catch (e) { /* egal */ }
      return datenLaden().then(function () { S.wer = S.db.ich; render(); });
    }, function (e) { if (e.status !== 401) { toast(e.message, 'fehler'); } render(); });
  }
  fetch('api/is/status').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (st) {
    if (st && st.app === 'innoschool2') serverStart(st); else demoStart();
  });
})();
