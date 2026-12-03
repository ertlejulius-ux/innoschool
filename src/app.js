/* InnoSchool Einsatzplanung v2 – Oberfläche */
(function () {
  'use strict';
  var $app = document.getElementById('app');
  var DEMO_MODUS = true;   // wird beim Start auf false gesetzt, wenn ein InnoSchool-Server antwortet
  var SPEICHER = 'is2-demo', TOKEN_KEY = 'is2-token';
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
      toast('📱 ' + neu.length + (neu.length === 1 ? ' Mitteilung' : ' Mitteilungen') + ' verschickt (Handy + E-Mail) an ' + namen.slice(0, 4).join(', ') + (namen.length > 4 ? ' +' + (namen.length - 4) : ''), 'info', 4200);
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
  function oeffne(url) { var w = window.open(url, '_blank', 'noopener'); if (!w) location.href = url; }

  /* ---------- Routen ---------- */
  function route() { var r = (location.hash || '').replace(/^#\/?/, '').split('/'); return { name: r[0] || '', id: r[1] || '' }; }
  function geh(ziel) { if (location.hash === '#/' + ziel) render(); else location.hash = '#/' + ziel; }

  /* ---------- Bausteine ---------- */
  function pill(t) {
    var j = jetzt(), ph = IS.phase(t, j), b = IS.besetzung(t);
    if (ph === 'abgesagt') return '<span class="pill grau">Abgesagt</span>';
    if (ph === 'vorbei') return '<span class="pill grau">Vorbei</span>';
    if (b.frei === 0) return '<span class="pill gruen">' + ik('check') + 'Besetzt</span>';
    var frei = b.frei === 1 ? 'Noch 1 Platz' : 'Noch ' + b.frei + ' Plätze';
    if (ph === 'vorrecht') return '<span class="pill lila">' + ik('stern') + 'Vorrecht · ' + frei + '</span>';
    return '<span class="pill ' + (b.anzahl ? 'gelb' : 'rot') + '">' + frei + '</span>';
  }
  function datumBlock(t) {
    var d = new Date(IS.lokalMs(t.datum, '12:00'));
    return '<div class="dblock"><span class="wt">' + IS.WTAG[d.getDay()] + '</span><span class="tg">' + d.getDate() + '</span><span class="mo">' + IS.MONAT[d.getMonth()].slice(0, 3) + '</span></div>';
  }
  function plaetze(t) {
    var out = '';
    t.teilnehmer.forEach(function (x) { var p = IS.person(S.db, x.personId); out += '<span class="av' + (x.personId === S.wer ? ' ich' : '') + '" title="' + h(p ? p.name : '') + '">' + h(initialen(p)) + '</span>'; });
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
    return '<article class="karte termin' + (t.status === 'abgesagt' ? ' abgesagt' : '') + '">' +
      '<a class="termin-link" href="#/t/' + t.id + '">' + datumBlock(t) +
      '<div class="termin-text"><div class="termin-kopf"><h3>' + h(IS.workshopName(S.db, t)) + '</h3>' + pill(t) + '</div>' +
      '<div class="meta"><span class="meta-i">' + ik('uhr') + h(t.beginn + '–' + t.ende) + '</span><span class="meta-i">' + ik('schule') + h(IS.schuleName(S.db, t)) + (t.klasse ? ' · ' + h(t.klasse) : '') + '</span>' + autoText(t) + '</div>' +
      '<div class="termin-fuss">' + plaetze(t) + '<span class="leise klein">' + h(tageBis(t)) + '</span></div></div></a>' +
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
    var html = m.length ? m.map(einsatzKarte).join('') : leer('kalender', 'Noch keine Einsätze', 'Unter „Offene Termine" kannst du dich eintragen.') + '<div class="mitte"><a class="btn blau" href="#/termine">Offene Termine ansehen</a></div>';
    if (vorbei.length) html += '<details class="vorbei"><summary>Vergangene Einsätze (' + vorbei.length + ')</summary>' + vorbei.map(function (t) { return terminKarte(t); }).join('') + '</details>';
    return { titel: 'Meine Einsätze', html: html };
  };
  function einsatzKarte(t) {
    var f = t.fahrerId && IS.person(S.db, t.fahrerId), kollegen = t.teilnehmer.filter(function (x) { return x.personId !== S.wer; }).map(function (x) { var p = IS.person(S.db, x.personId); return p ? p.name : ''; });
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
    var html = '<section class="karte detail-kopf">' + datumBlock(t) + '<div><h2>' + h(IS.workshopName(S.db, t)) + '</h2><p>' + h(IS.datumLang(t.datum)) + ' · ' + h(t.beginn + '–' + t.ende) + '</p>' + pill(t) + '</div></section>';

    // Hauptaktion
    if (ph === 'vorrecht') html += '<div class="info-band lila">' + ik('stern') + '<span>Vorrecht der Koordination bis <strong>' + h(IS.wannText(t.vorrechtBis)) + '</strong> (' + h(relativ(t.vorrechtBis)) + '). Danach bekommen alle automatisch eine Mitteilung.</span>' + (k ? '<button class="btn klein" data-a="freigeben" data-id="' + t.id + '">Jetzt für alle öffnen</button>' : '') + '</div>';
    if (ph === 'abgesagt') html += '<div class="info-band grau">' + ik('x') + '<span>Dieser Termin ist abgesagt.</span></div>';
    var zk = zusageKnopf(t, true);
    if (zk) html += '<div class="haupt-aktion">' + zk + '</div>';
    if (istDabei && ph !== 'vorbei' && ph !== 'abgesagt') html += '<div class="info-band gruen">' + ik('check') + '<span><strong>Du bist dabei.</strong> Du bekommst ' + S.db.einstellungen.erinnerungTage + ' Tage vorher und am Vortag eine Erinnerung.</span></div>';

    // Team
    html += '<section class="karte"><div class="karte-kopf"><h3>Team</h3><span class="leise">' + b.anzahl + ' von ' + b.bedarf + '</span></div><ul class="personen">';
    t.teilnehmer.forEach(function (x) {
      var p = IS.person(S.db, x.personId);
      html += '<li><span class="av' + (x.personId === S.wer ? ' ich' : '') + '">' + h(initialen(p)) + '</span><span class="pname">' + h(p ? p.name : 'Unbekannt') + (x.personId === S.wer ? ' (du)' : '') + (t.leadId === x.personId ? ' <span class="tag lead">' + ik('stern') + 'Lead</span>' : '') + (t.fahrerId === x.personId ? ' <span class="tag">' + ik('lenkrad') + 'Fahrer</span>' : '') + '</span>' +
        (k && ph !== 'vorbei' ? '<button class="icon-btn" data-a="austragen" data-id="' + t.id + '" data-p="' + x.personId + '" aria-label="' + h(p ? p.name : '') + ' austragen">' + ik('x') + '</button>' : '') + '</li>';
    });
    for (var i = b.anzahl; i < b.bedarf; i++) html += '<li class="frei"><span class="av frei"></span><span class="pname leise">Platz frei</span></li>';
    html += '</ul>';
    if (k && ph !== 'vorbei' && ph !== 'abgesagt' && b.frei > 0) {
      var opts = IS.istKoord(ich()) ? S.db.personen.filter(function (p) { return p.aktiv !== false && !IS.dabei(t, p.id); }).map(function (p) { return '<option value="' + p.id + '">' + h(p.name) + '</option>'; }).join('') : '';
      html += '<div class="eintragen"><select id="eintragen-wer" aria-label="Person eintragen"><option value="">Person eintragen …</option>' + opts + '</select><button class="btn" data-a="eintragen" data-id="' + t.id + '">Eintragen</button></div><p class="leise klein">Für mündliche Zusagen. Die Person bekommt eine Mitteilung.</p>';
    }
    if (t.teilnehmer.length && ph !== 'vorbei' && ph !== 'abgesagt') {
      if (k) html += '<label class="feld kompakt"><span>Lead (Leitung des Workshops)</span><select data-a="lead-wahl" data-id="' + t.id + '"><option value="">– offen –</option>' + t.teilnehmer.map(function (x) { var p = IS.person(S.db, x.personId); return '<option value="' + x.personId + '"' + (t.leadId === x.personId ? ' selected' : '') + '>' + h(p ? p.name : '') + '</option>'; }).join('') + '</select></label>';
      else if (istDabei && !t.leadId) html += '<button class="btn klein" data-a="ich-lead" data-id="' + t.id + '">' + ik('stern') + 'Ich übernehme die Leitung</button>';
    }
    if (istDabei && ph !== 'vorbei' && ph !== 'abgesagt') html += '<button class="btn link-btn rot-text" data-a="abmelden" data-id="' + t.id + '">Ich kann doch nicht</button>';
    html += '</section>';

    // Auto
    if (t.auto !== 'kein') {
      var f = t.fahrerId && IS.person(S.db, t.fahrerId);
      html += '<section class="karte"><div class="karte-kopf"><h3>Auto</h3></div><div class="zeile">' + ik('auto') + '<span><strong>' + h(IS.AUTOS[t.auto]) + '</strong>' + (t.autoVon ? ' · reserviert ' + h(t.autoVon + '–' + (t.autoBis || '')) : '') + '<br>' + (f ? 'Fahrer: ' + h(f.name) : '<span class="warn-text">Fahrer noch offen</span>') + '</span></div>';
      if (k && t.teilnehmer.length && ph !== 'vorbei') html += '<label class="feld kompakt"><span>Fahrer festlegen</span><select data-a="fahrer-wahl" data-id="' + t.id + '"><option value="">– offen –</option>' + t.teilnehmer.map(function (x) { var p = IS.person(S.db, x.personId); return '<option value="' + x.personId + '"' + (t.fahrerId === x.personId ? ' selected' : '') + '>' + h(p.name) + '</option>'; }).join('') + '</select></label>';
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

    if (t.packliste) html += '<section class="karte"><div class="karte-kopf"><h3>Packliste</h3></div><div class="notiz blau-notiz">' + h(t.packliste) + '</div></section>';
    // Material zum Workshop
    var mat = t.workshopId ? S.db.material.filter(function (m) { return (m.workshopIds || []).indexOf(t.workshopId) >= 0; }) : [];
    if (mat.length) html += '<section class="karte"><div class="karte-kopf"><h3>Material</h3></div>' + mat.map(materialZeile).join('') + '</section>';

    // Koordination
    if (k) {
      var wa = S.db.whatsapp.filter(function (w) { return w.terminId === t.id && !w.erledigt; })[0];
      html += '<section class="karte"><div class="karte-kopf"><h3>Koordination</h3></div><div class="knopf-raster">' +
        '<a class="btn" href="#/bearbeiten/' + t.id + '">' + ik('stift') + 'Bearbeiten</a>' +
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

  function materialZeile(m) {
    var v = m.versionen[m.versionen.length - 1];
    return '<a class="zeile link" href="#/material/' + m.id + '">' + ik('material') + '<span><strong>' + h(m.name) + '</strong><br><span class="leise klein">' + (v ? 'Version ' + v.nr + ' · ' + h(IS.datumKurz(IS.datumVon(v.zeit))) : 'Noch keine Datei') + '</span></span></a>';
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
    var todo = '';
    S.db.whatsapp.filter(function (w) { return !w.erledigt; }).forEach(function (w) { todo += waKarte(w); });
    k.forEach(function (t) {
      var b = IS.besetzung(t), tage = (IS.startMs(t) - j) / IS.TAG;
      if (b.frei > 0 && tage <= S.db.einstellungen.nachfassTage && IS.phase(t, j) !== 'vorrecht')
        todo += aufgabeZeile('warn', 'rot', 'Noch ' + b.frei + (b.frei === 1 ? ' Person' : ' Personen') + ' gesucht', IS.terminTitel(S.db, t) + ' · ' + tageBis(t), t.id);
      if (t.auto !== 'kein' && !t.fahrerId && b.anzahl > 0 && tage <= 14)
        todo += aufgabeZeile('auto', 'gelb', 'Fahrer fehlt', IS.terminTitel(S.db, t) + ' · ' + tageBis(t), t.id);
      if (IS.phase(t, j) === 'vorrecht' && p.vorrecht && !IS.dabei(t, p.id) && b.frei > 0)
        todo += aufgabeZeile('stern', 'lila', 'Dein Vorrecht · noch ' + relativ(t.vorrechtBis).replace('in ', ''), IS.terminTitel(S.db, t) + ' · ' + IS.datumKurz(t.datum), t.id);
    });
    var html = '<p class="gruss">Hallo ' + h(vorname(p)) + ' 👋</p>';
    html += '<h2 class="abschnitt">Zu erledigen</h2>' + (todo || '<div class="karte ruhig">' + ik('check') + ' Nichts zu tun. Alles läuft.</div>');
    var bald = k.filter(function (t) { return IS.startMs(t) - j < 21 * IS.TAG; });
    html += '<div class="abschnitt-zeile"><h2 class="abschnitt">Nächste 3 Wochen</h2><a href="#/kalender" class="klein">Kalender</a></div>' + (bald.length ? bald.map(function (t) { return terminKarte(t, { zusage: true }); }).join('') : leer('kalender', 'Keine Termine', ''));
    var m = meine().slice(0, 3);
    if (m.length) html += '<h2 class="abschnitt">Meine nächsten Einsätze</h2>' + m.map(einsatzKarte).join('');
    return { titel: 'Übersicht', html: html, fab: true };
  };
  function aufgabeZeile(icon, farbe, titel, txt, tid) {
    return '<a class="karte aufgabe ' + farbe + '" href="#/t/' + tid + '">' + ik(icon) + '<span><strong>' + h(titel) + '</strong><br><span class="leise klein">' + h(txt) + '</span></span><span class="pfeil">›</span></a>';
  }

  V.kalender = function () {
    var j = jetzt(), heute = IS.datumVon(j), m = S.ui.monat || heute.slice(0, 7), y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1;
    var gewaehlt = S.ui.tag && S.ui.tag.slice(0, 7) === m ? S.ui.tag : (heute.slice(0, 7) === m ? heute : m + '-01');
    var erster = new Date(y, mo, 1), versatz = (erster.getDay() + 6) % 7, tage = new Date(y, mo + 1, 0).getDate();
    var html = '<div class="kal-leiste"><button class="icon-btn" data-a="monat" data-d="-1" aria-label="Voriger Monat">' + ik('zurueck') + '</button><h2>' + IS.MONAT[mo] + ' ' + y + '</h2><button class="icon-btn spiegel" data-a="monat" data-d="1" aria-label="Nächster Monat">' + ik('zurueck') + '</button>' +
      '<div class="umschalter"><button class="' + (S.ui.kalListe ? '' : 'an') + '" data-a="kal-ansicht" data-v="">Monat</button><button class="' + (S.ui.kalListe ? 'an' : '') + '" data-a="kal-ansicht" data-v="1">Liste</button></div>' +
      (koord() ? '<button class="btn klein excel-btn" data-a="export" data-m="' + m + '" title="Als Excel-Tabelle herunterladen">' + ik('tabelle') + '<span>Excel</span></button>' : '') + '</div>';
    if (S.ui.kalListe) {
      var alle = sortiert(S.db.termine.filter(function (t) { return t.datum.slice(0, 7) === m; }));
      return { titel: 'Kalender', html: html + (alle.length ? alle.map(function (t) { return terminKarte(t, { zusage: true }); }).join('') : leer('kalender', 'Keine Termine in diesem Monat', '')), fab: true };
    }
    html += '<div class="karte kal"><div class="kal-kopf">' + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="kal-raster">';
    for (var i = 0; i < versatz; i++) html += '<span class="kal-tag aus"></span>';
    for (var d = 1; d <= tage; d++) {
      var ds = m + '-' + (d < 10 ? '0' : '') + d, ts = S.db.termine.filter(function (t) { return t.datum === ds; });
      var punkte = ts.map(function (t) { var b = IS.besetzung(t), ph = IS.phase(t, j); return '<i class="p ' + (ph === 'abgesagt' || ph === 'vorbei' ? 'grau' : b.frei === 0 ? 'gruen' : ph === 'vorrecht' ? 'lila' : b.anzahl ? 'gelb' : 'rot') + '"></i>'; }).join('');
      html += '<button class="kal-tag' + (ds === heute ? ' heute' : '') + (ds === gewaehlt ? ' gewaehlt' : '') + '" data-a="kal-tag" data-d="' + ds + '"><span>' + d + '</span><span class="punkte">' + punkte + '</span></button>';
    }
    html += '</div><div class="legende"><span><i class="p rot"></i>offen</span><span><i class="p gelb"></i>teilweise</span><span><i class="p gruen"></i>besetzt</span><span><i class="p lila"></i>Vorrecht</span></div></div>';
    var amTag = sortiert(S.db.termine.filter(function (t) { return t.datum === gewaehlt; }));
    html += '<h2 class="abschnitt">' + h(IS.datumLang(gewaehlt)) + '</h2>' + (amTag.length ? amTag.map(function (t) { return terminKarte(t, { zusage: true }); }).join('') : '<p class="leise">Keine Termine.' + (koord() ? ' <a href="#/neu" data-a="neu-am" data-d="' + gewaehlt + '">Termin anlegen</a>' : '') + '</p>');
    return { titel: 'Kalender', html: html, fab: true };
  };

  /* Termin anlegen / bearbeiten */
  V.neu = function () { return terminForm(null); };
  V.bearbeiten = function (r) { return terminForm(IS.finde(S.db.termine, r.id)); };
  function terminForm(t) {
    if (!koord()) return { titel: 'Kein Zugriff', html: leer('warn', 'Nur für die Koordination', '') };
    var neu = !t, w0 = S.db.workshops[0];
    t = t || { datum: S.ui.neuDatum || IS.datumVon(jetzt() + 14 * IS.TAG), beginn: '08:00', ende: '', bedarf: w0 ? w0.bedarf : 2, auto: 'fh', workshopId: '', schuleId: '' };
    var html = '<form class="karte formular" data-f="termin">' + (neu ? '' : '<input type="hidden" name="id" value="' + t.id + '">') +
      '<label class="feld"><span>Workshop</span><select name="workshopId" data-a="ws-wahl"><option value="">Bitte wählen …</option>' +
      S.db.workshops.map(function (w) { return '<option value="' + w.id + '"' + (t.workshopId === w.id ? ' selected' : '') + '>' + h(w.name) + '</option>'; }).join('') +
      '<option value="_frei"' + (!neu && !t.workshopId ? ' selected' : '') + '>Anderer Workshop …</option></select></label>' +
      '<label class="feld' + (!neu && !t.workshopId ? '' : ' versteckt') + '" id="ws-frei"><span>Name des Workshops</span><input name="workshopText" value="' + h(t.workshopText || '') + '"></label>' +
      '<label class="feld"><span>Schule</span><select name="schuleId" data-a="schule-wahl"><option value="">Bitte wählen …</option>' +
      S.db.schulen.map(function (s) { return '<option value="' + s.id + '"' + (t.schuleId === s.id ? ' selected' : '') + '>' + h(s.name) + '</option>'; }).join('') +
      '<option value="_frei"' + (!neu && !t.schuleId ? ' selected' : '') + '>Andere Schule …</option></select></label>' +
      '<label class="feld' + (!neu && !t.schuleId ? '' : ' versteckt') + '" id="schule-frei"><span>Name der Schule</span><input name="schuleText" value="' + h(t.schuleText || '') + '"></label>' +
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
      '<p class="leise klein">Wird beim Auswählen der Schule automatisch ausgefüllt.</p></details>' +
      '<label class="feld"><span>Material / Packliste</span><textarea name="packliste" rows="2" placeholder="Wird vom Workshop vorgeschlagen">' + h(t.packliste || '') + '</textarea></label>' +
      '<label class="feld"><span>Notiz fürs Team (optional)</span><textarea name="notiz" rows="2">' + h(t.notiz || '') + '</textarea></label>' +
      (neu ? '<label class="check"><input type="checkbox" name="sofortFrei"><span><strong>Sofort für alle öffnen</strong><br><span class="leise klein">Ohne ' + S.db.einstellungen.vorrechtStunden + ' Stunden Vorrecht der Koordination</span></span></label>' : '') +
      '<div class="knoepfe klebe"><a class="btn" href="' + (neu ? '#/start' : '#/t/' + t.id) + '">Abbrechen</a><button class="btn blau" type="submit">' + (neu ? 'Termin anlegen' : 'Speichern') + '</button></div></form>';
    return { titel: neu ? 'Neuer Termin' : 'Termin bearbeiten', zurueck: true, html: html };
  }

  V.team = function () {
    if (!koord()) return V.mehr();
    var personen = S.db.personen.slice().sort(function (a, b) { return (b.aktiv !== false) - (a.aktiv !== false) || (IS.istKoord(b) - IS.istKoord(a)) || a.name.localeCompare(b.name); });
    var rollen = { admin: 'Admin', koordination: 'Koordination', team: 'Team' };
    var html = '<div class="abschnitt-zeile"><p class="einleitung">Jede Person bekommt einmal ihren persönlichen Link. Danach bleibt das Handy angemeldet.</p><button class="btn blau" data-a="person-neu">' + ik('plus') + 'Person</button></div><div class="karte liste">';
    personen.forEach(function (p) {
      var n = kommende().filter(function (t) { return IS.dabei(t, p.id); }).length;
      html += '<a class="listen-zeile' + (p.aktiv === false ? ' inaktiv' : '') + '" href="#/person/' + p.id + '"><span class="av">' + h(initialen(p)) + '</span><span class="lz-text"><strong>' + h(p.name) + '</strong><span class="leise klein">' + rollen[p.rolle] + (p.vorrecht ? ' · Vorrecht' : '') + (p.aktiv === false ? ' · deaktiviert' : ' · ' + n + (n === 1 ? ' Einsatz' : ' Einsätze')) + '</span></span>' +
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
    var einsaetze = kommende().filter(function (t) { return IS.dabei(t, p.id); });
    html += '<section class="karte"><div class="karte-kopf"><h3>Kommende Einsätze</h3></div>' + (einsaetze.length ? einsaetze.map(function (t) { return '<a class="zeile link" href="#/t/' + t.id + '">' + ik('kalender') + '<span>' + h(IS.datumKurz(t.datum)) + ' · ' + h(IS.terminTitel(S.db, t)) + '</span></a>'; }).join('') : '<p class="leise">Keine.</p>') + '</section>';
    return { titel: 'Person', zurueck: true, html: html };
  };
  function personFormular(p) {
    p = p || { rolle: 'team', aktiv: true };
    return '<form class="formular" data-f="person">' + (p.id ? '<input type="hidden" name="id" value="' + p.id + '">' : '') +
      '<label class="feld"><span>Name</span><input name="name" required value="' + h(p.name || '') + '"></label>' +
      '<div class="reihe"><label class="feld"><span>Handynummer (für WhatsApp)</span><input name="tel" type="tel" value="' + h(p.tel || '') + '" placeholder="+43 …"></label>' +
      '<label class="feld"><span>E-Mail (für Erinnerungen)</span><input name="email" type="email" value="' + h(p.email || '') + '"></label></div>' +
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
      html += '<div class="abschnitt-zeile"><p class="einleitung">Dauer und Personenzahl werden beim neuen Termin vorgeschlagen.</p><button class="btn blau" data-a="workshop-neu">' + ik('plus') + 'Workshop</button></div><div class="karte liste">' +
        (S.db.workshops.length ? S.db.workshops.map(function (w) { return '<button class="listen-zeile" data-a="workshop-edit" data-id="' + w.id + '"><span class="av eckig">' + ik('stern') + '</span><span class="lz-text"><strong>' + h(w.name) + '</strong><span class="leise klein">' + Math.round(w.dauer / 6) / 10 + ' Std · ' + w.bedarf + ' Personen</span></span><span class="pfeil">›</span></button>'; }).join('') : '<p class="leise pad">Noch keine Workshops.</p>') + '</div>';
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

  V.material = function (r) {
    if (r.id) return materialDetail(r.id);
    var q = (S.ui.suche || '').toLowerCase(), ws = S.ui.matWs || '';
    var liste = S.db.material.filter(function (m) { return (!q || (m.name + ' ' + m.beschreibung).toLowerCase().indexOf(q) >= 0) && (!ws || (m.workshopIds || []).indexOf(ws) >= 0); });
    var html = '<div class="such-leiste"><input type="search" placeholder="Material suchen …" value="' + h(S.ui.suche || '') + '" data-a="suche" aria-label="Material suchen"><select data-a="mat-ws" aria-label="Nach Workshop filtern"><option value="">Alle Workshops</option>' + S.db.workshops.map(function (w) { return '<option value="' + w.id + '"' + (ws === w.id ? ' selected' : '') + '>' + h(w.name) + '</option>'; }).join('') + '</select>' +
      (koord() ? '<button class="btn blau" data-a="material-neu">' + ik('plus') + 'Material</button>' : '') + '</div>';
    html += '<div class="karte liste">' + (liste.length ? liste.map(materialZeile).join('') : '<p class="leise pad">Nichts gefunden.</p>') + '</div>';
    return { titel: 'Material', zurueck: koord(), html: html };
  };
  function materialDetail(id) {
    var m = IS.finde(S.db.material, id);
    if (!m) return { titel: 'Material', zurueck: true, html: leer('warn', 'Nicht gefunden', '') };
    var ws = (m.workshopIds || []).map(function (w) { var x = IS.finde(S.db.workshops, w); return x ? x.name : ''; }).filter(Boolean);
    var vs = m.versionen.slice().reverse();
    var html = '<section class="karte"><div class="karte-kopf"><h2>' + h(m.name) + '</h2>' + (koord() ? '<button class="icon-btn" data-a="material-edit" data-id="' + m.id + '" aria-label="Bearbeiten">' + ik('stift') + '</button>' : '') + '</div>' +
      (m.beschreibung ? '<p class="leise">' + h(m.beschreibung) + '</p>' : '') + (ws.length ? '<p class="klein">Für: ' + h(ws.join(', ')) + '</p>' : '') + '</section>';
    html += '<div class="abschnitt-zeile"><h2 class="abschnitt">Versionen</h2>' + (koord() ? '<button class="btn" data-a="version-neu" data-id="' + m.id + '">' + ik('plus') + 'Neue Version</button>' : '') + '</div><div class="karte liste">';
    html += vs.length ? vs.map(function (v, i) {
      return '<div class="listen-zeile' + (i ? ' alt' : '') + '"><span class="av eckig">v' + v.nr + '</span><span class="lz-text"><strong>' + h(v.datei || v.link) + (i === 0 ? ' <span class="pill blau">Aktuell</span>' : '') + '</strong><span class="leise klein">' + h(IS.datumKurz(IS.datumVon(v.zeit))) + ' · ' + h(v.wer) + (v.notiz ? ' · ' + h(v.notiz) : '') + '</span></span>' +
        '<button class="btn klein" data-a="version-oeffnen" data-id="' + m.id + '" data-v="' + v.nr + '">Öffnen</button></div>';
    }).join('') : '<p class="leise pad">Noch keine Version.</p>';
    return { titel: 'Material', zurueck: true, html: html + '</div>' };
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
      return '<a class="listen-zeile mitteilung' + (m.gelesen ? '' : ' neu') + '" href="' + (m.terminId ? '#/t/' + m.terminId : '#/nachrichten') + '"><span class="av eckig">' + ik(m.art === 'warnung' ? 'warn' : m.art === 'nachricht' ? 'nachricht' : m.art === 'erinnerung' ? 'uhr' : 'glocke') + '</span><span class="lz-text"><strong>' + h(m.titel) + '</strong><span class="klein mt-text">' + h(m.text) + '</span><span class="leise klein">' + h(relativ(m.zeit)) + '</span></span></a>';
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
      (k ? z('#/termine', 'liste', 'Offene Termine', 'Termine, bei denen du mitmachen kannst') + z('#/meine', 'kalender', 'Meine Einsätze', '') : '') +
      z('#/mitteilungen', 'glocke', 'Mitteilungen', '', unge) +
      z('#/nachrichten', 'nachricht', 'Nachrichten', k ? 'An alle schreiben, Pinnwand' : 'Pinnwand der Koordination') +
      z('#/projekte', 'projekt', 'Projekte & Aufgaben', '') +
      (k ? '' : z('#/material', 'material', 'Material', '')) +
      (k ? z('#/material', 'material', 'Material', 'Bibliothek mit Versionen') + '<button class="listen-zeile" data-a="export"><span class="av eckig">' + ik('tabelle') + '</span><span class="lz-text"><strong>Excel-Export</strong><span class="leise klein">Termine eines Monats als Tabelle</span></span><span class="pfeil">›</span></button>' + z('#/listen', 'schule', 'Schulen & Workshops', 'Listen für neue Termine') + z('#/protokoll', 'protokoll', 'Protokoll', 'Wer hat wann was gemacht') : '') +
      z('#/einstellungen', 'zahnrad', 'Einstellungen', admin() ? 'Konto, Automatik' : 'Konto, Mitteilungen') + '</div>';
    return { titel: 'Mehr', html: html };
  };

  V.einstellungen = function () {
    var p = ich(), e = S.db.einstellungen;
    var html = '<section class="karte"><div class="karte-kopf"><h3>Mitteilungen</h3></div>' +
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
    var html = '<div class="willkommen"><div class="logo-gross">IS</div><h1>Hallo ' + h(vorname(p)) + '! 👋</h1><p>Dein Handy ist jetzt mit der InnoSchool-Einsatzplanung verbunden. Du musst dich nie wieder anmelden.</p>' +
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
  function navPunkte() {
    var k = koord(), j = jetzt();
    if (k) {
      var todo = S.db.whatsapp.filter(function (w) { return !w.erledigt; }).length + kommende().filter(function (t) { var b = IS.besetzung(t), tg = (IS.startMs(t) - j) / IS.TAG; return (b.frei > 0 && tg <= S.db.einstellungen.nachfassTage && IS.phase(t, j) !== 'vorrecht') || (t.auto !== 'kein' && !t.fahrerId && b.anzahl > 0 && tg <= 14); }).length;
      return [['start', 'haus', 'Übersicht', todo], ['kalender', 'kalender', 'Kalender'], ['neu', 'plus', 'Neu', 0, true], ['team', 'team', 'Team'], ['mehr', 'mehr', 'Mehr']];
    }
    var offen = kommende().filter(function (t) { return IS.darfZusagen(S.db, t, ich(), j).ja; }).length;
    return [['termine', 'liste', 'Offen', offen], ['meine', 'kalender', 'Meine'], ['material', 'material', 'Material'], ['mehr', 'mehr', 'Mehr']];
  }
  var ZUGEHOERIG = { t: null, bearbeiten: 'kalender', person: 'team', listen: 'mehr', projekte: 'mehr', projekt: 'mehr', nachrichten: 'mehr', mitteilungen: 'mehr', protokoll: 'mehr', einstellungen: 'mehr' };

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
    var aktiv = ZUGEHOERIG.hasOwnProperty(r.name) ? ZUGEHOERIG[r.name] : r.name;
    if (r.name === 'material' && koord()) aktiv = 'mehr';
    if ((r.name === 'termine' || r.name === 'meine') && koord()) aktiv = 'mehr';
    var unge = S.wer ? S.db.mitteilungen.filter(function (m) { return m.an === S.wer && !m.gelesen; }).length : 0;
    var nav = '';
    if (!ansicht.ohneNav) {
      nav = navPunkte().map(function (n) { return '<a href="#/' + n[0] + '" class="nav-p' + (n[4] ? ' nav-plus' : '') + (aktiv === n[0] ? ' an' : '') + '"' + (aktiv === n[0] ? ' aria-current="page"' : '') + '>' + ik(n[1]) + '<span>' + n[2] + '</span>' + (n[3] ? '<b class="punkt">' + n[3] + '</b>' : '') + '</a>'; }).join('');
    }
    var p = ich();
    $app.innerHTML = demoLeiste() + '<div class="rahmen' + (ansicht.ohneNav ? ' ohne-nav' : '') + '">' +
      (ansicht.ohneNav ? '' : '<aside class="seite"><div class="marke"><span class="logo">IS</span><span>InnoSchool<small>Einsatzplanung</small></span></div><nav class="nav" aria-label="Hauptnavigation">' + nav + '</nav>' + (p ? '<div class="wer"><span class="av">' + h(initialen(p)) + '</span><span>' + h(p.name) + '<small>' + (IS.istAdmin(p) ? 'Admin' : IS.istKoord(p) ? 'Koordination' : 'Team') + '</small></span></div>' : '') + '</aside>') +
      '<main class="haupt">' + (ansicht.ohneNav ? '' : '<header class="kopf">' + (ansicht.zurueck ? '<button class="icon-btn" data-a="zurueck" aria-label="Zurück">' + ik('zurueck') + '</button>' : '<span class="logo klein-logo">IS</span>') + '<h1>' + h(ansicht.titel) + '</h1><a class="icon-btn glocke" href="#/mitteilungen" aria-label="Mitteilungen">' + ik('glocke') + '<b class="glocke-zahl"' + (unge ? '' : ' style="display:none"') + '>' + unge + '</b></a></header>') +
      '<div class="inhalt">' + ansicht.html + '</div></main></div>' +
      (ansicht.ohneNav ? '' : '<nav class="unten" aria-label="Navigation">' + nav + '</nav>');
    document.title = (ansicht.titel ? ansicht.titel + ' · ' : '') + 'InnoSchool';
  }

  /* ---------- Klicks ---------- */
  var A = {};
  A['dlg-zu'] = schliessen;
  A.zurueck = function () { if (history.length > 1) history.back(); else geh(koord() ? 'start' : 'termine'); };
  A.zusagen = function (el) { tun('termin.zusagen', { id: el.dataset.id }).then(function (r) { if (r) toast(r.besetzt ? 'Du bist dabei! Der Termin ist jetzt voll besetzt.' : 'Du bist dabei! 🎉', 'ok'); }); };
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
  A['wa-termin'] = function (el) { var t = IS.finde(S.db.termine, el.dataset.id); oeffne(waLink('', '📣 Termin\n\n' + IS.terminKurz(S.db, t) + '\n\nWer Zeit hat: ' + basisUrl() + '#/t/' + t.id)); };
  A['wa-senden'] = function (el) {
    var w = IS.finde(S.db.whatsapp, el.dataset.id);
    oeffne(waLink('', w.text));
    setTimeout(function () { frage('Gesendet?', 'Hast du die Nachricht in der WhatsApp-Gruppe abgeschickt?', 'Ja, gesendet').then(function (ok) { if (ok) tun('whatsapp.erledigt', { id: w.id }, 'Erledigt'); }); }, 600);
  };
  A['wa-erledigt'] = function (el) { tun('whatsapp.erledigt', { id: el.dataset.id }, 'Erledigt'); };
  A.monat = function (el) { var m = S.ui.monat || IS.datumVon(jetzt()).slice(0, 7), d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + (+el.dataset.d), 1); S.ui.monat = d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1); S.ui.tag = null; render(); };
  A['kal-tag'] = function (el) { S.ui.tag = el.dataset.d; render(); };
  A['kal-ansicht'] = function (el) { S.ui.kalListe = !!el.dataset.v; render(); };
  A['neu-am'] = function (el) { S.ui.neuDatum = el.dataset.d; };
  A.step = function (el) { var i = el.parentNode.querySelector('input'); i.value = Math.max(1, Math.min(10, (parseInt(i.value, 10) || 2) + (+el.dataset.d))); };
  A.reiter = function (el) { S.ui.listenReiter = el.dataset.v; render(); };
  A['person-neu'] = function () { dialog('Neue Person', personFormular(null)); };
  A['link-wa'] = function (el) { var p = IS.person(S.db, el.dataset.id); oeffne(waLink(p.tel, 'Hallo ' + vorname(p) + '! 👋\n\nDas ist dein persönlicher Zugang zur InnoSchool-Einsatzplanung:\n' + persLink(p) + '\n\nEinmal antippen, dann bleibt dein Handy angemeldet. Am besten gleich zum Startbildschirm hinzufügen und Mitteilungen erlauben.\nBitte nicht weiterleiten.')); };
  A['link-kopieren'] = function (el) { kopieren(persLink(IS.person(S.db, el.dataset.id))); };
  A['link-demo'] = function (el) { var p = IS.person(S.db, el.dataset.id); location.hash = '#/k/' + p.token; };
  A['link-neu'] = function (el) { frage('Neuen Link erzeugen?', 'Der alte Link funktioniert dann nicht mehr. Auf Geräten, die schon verbunden sind, muss der neue Link einmal geöffnet werden.', 'Neuen Link erzeugen', true).then(function (ok) { if (ok) tun('person.neuerLink', { id: el.dataset.id }, 'Neuer Link erstellt. Jetzt verschicken.'); }); };
  A['schule-neu'] = function () { dialog('Neue Schule', schuleFormular({})); };
  A['schule-edit'] = function (el) { dialog('Schule bearbeiten', schuleFormular(IS.finde(S.db.schulen, el.dataset.id))); };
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
  A['material-neu'] = function () { dialog('Neues Material', materialFormular({})); };
  A['material-edit'] = function (el) { dialog('Material bearbeiten', materialFormular(IS.finde(S.db.material, el.dataset.id))); };
  A['material-loeschen'] = function (el) { frage('Material löschen?', 'Alle Versionen werden entfernt.', 'Löschen', true).then(function (ok) { if (ok) tun('material.loeschen', { id: el.dataset.id }, 'Gelöscht').then(function (r) { if (r) { schliessen(); geh('material'); } }); }); };
  A['version-neu'] = function (el) {
    dialog('Neue Version', '<form class="formular" data-f="version"><input type="hidden" name="id" value="' + el.dataset.id + '"><label class="feld"><span>Datei</span><input type="file" name="datei"></label><p class="leise klein mitte">oder</p><label class="feld"><span>Link (z. B. Google Drive)</span><input name="link" type="url" placeholder="https://"></label><label class="feld"><span>Was ist neu? (optional)</span><input name="notiz"></label><div class="knoepfe"><button class="btn blau" type="submit">Hochladen</button></div></form>');
  };
  A['version-oeffnen'] = function (el) {
    var m = IS.finde(S.db.material, el.dataset.id), v = IS.finde(m.versionen.map(function (x) { x.id = String(x.nr); return x; }), el.dataset.v);
    if (v.link) oeffne(v.link);
    else if (v.dateiId && !DEMO_MODUS) {
      var w = window.open('', '_blank');
      api('/api/files/token', {}).then(function (r) {
        var url = '/api/files/dateien/' + encodeURIComponent(v.dateiId) + '/' + encodeURIComponent(v.dateiPfad) + '?token=' + encodeURIComponent(r.token);
        if (w) w.location.href = url; else location.href = url;
      }, function (e) { if (w) w.close(); toast(e.message, 'fehler'); });
    }
    else if (v.inhalt) { var a = document.createElement('a'); a.href = v.inhalt; a.download = v.datei; document.body.appendChild(a); a.click(); a.remove(); }
    else toast('Beispieldatei in der Demo – im echten Programm wird sie hier geöffnet.', 'info', 3500);
  };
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
      }).then(function (sub) { return api('/api/is/push', { abo: sub.toJSON() }); }).then(function (r) { uebernehme(r.daten); render(); toast('Mitteilungen sind an 🎉', 'ok'); });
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
      '<label class="feld"><span>Ansprechperson</span><input name="kontaktName" value="' + h(s.kontaktName || '') + '"></label><div class="reihe"><label class="feld"><span>Telefon</span><input name="kontaktTel" type="tel" value="' + h(s.kontaktTel || '') + '"></label><label class="feld"><span>E-Mail</span><input name="kontaktMail" type="email" value="' + h(s.kontaktMail || '') + '"></label></div>' +
      '<label class="feld"><span>Notiz</span><textarea name="notiz" rows="2">' + h(s.notiz || '') + '</textarea></label><div class="knoepfe">' + (s.id ? '<button type="button" class="btn rot-text" data-a="listen-loeschen" data-v="schule" data-id="' + s.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">Speichern</button></div></form>';
  }
  function workshopFormular(w) {
    return '<form class="formular" data-f="workshop">' + (w.id ? '<input type="hidden" name="id" value="' + w.id + '">' : '') +
      '<label class="feld"><span>Name</span><input name="name" required value="' + h(w.name || '') + '"></label><div class="reihe"><label class="feld"><span>Dauer (Minuten)</span><input name="dauer" inputmode="numeric" value="' + h(w.dauer) + '"></label><label class="feld"><span>Personen</span><input name="bedarf" inputmode="numeric" value="' + h(w.bedarf) + '"></label></div>' +
      '<label class="feld"><span>Packliste (wird bei neuen Terminen vorgeschlagen)</span><textarea name="packliste" rows="2">' + h(w.packliste || '') + '</textarea></label>' +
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
      '<label class="feld"><span>Name</span><input name="name" required value="' + h(m.name || '') + '"></label><label class="feld"><span>Beschreibung</span><textarea name="beschreibung" rows="2">' + h(m.beschreibung || '') + '</textarea></label>' +
      '<fieldset class="feld"><legend>Gehört zu Workshop</legend><div class="chips">' + S.db.workshops.map(function (w) { return '<label><input type="checkbox" name="ws_' + w.id + '"' + ((m.workshopIds || []).indexOf(w.id) >= 0 ? ' checked' : '') + '><span>' + h(w.name) + '</span></label>'; }).join('') + '</div></fieldset>' +
      (m.id ? '' : '<p class="leise klein">Die Datei fügst du danach als erste Version hinzu.</p>') +
      '<div class="knoepfe">' + (m.id ? '<button type="button" class="btn rot-text" data-a="material-loeschen" data-id="' + m.id + '">Löschen</button>' : '') + '<button class="btn blau" type="submit">Speichern</button></div></form>';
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
  F.termin = function (d) {
    if (d.workshopId === '_frei') d.workshopId = ''; else d.workshopText = '';
    if (d.schuleId === '_frei') d.schuleId = ''; else d.schuleText = '';
    tun('termin.speichern', d, d.id ? 'Gespeichert' : (d.sofortFrei ? 'Termin angelegt und für alle geöffnet' : 'Termin angelegt. Vorrecht läuft ' + S.db.einstellungen.vorrechtStunden + ' Stunden.'))
      .then(function (r) { if (r) { S.ui.neuDatum = null; geh('t/' + r.id); } });
  };
  F.person = function (d) {
    var neu = !d.id;
    tun('person.speichern', d, neu ? 'Person angelegt' : 'Gespeichert').then(function (r) { if (r) { schliessen(); if (neu) geh('person/' + r.id); } });
  };
  function zuWenn(r) { if (r) schliessen(); }
  F.schule = function (d) { tun('schule.speichern', d, 'Gespeichert').then(zuWenn); };
  F.workshop = function (d) { tun('workshop.speichern', d, 'Gespeichert').then(zuWenn); };
  F.projekt = function (d) { d.status = d.abgeschlossen ? 'abgeschlossen' : 'aktiv'; d.verantwortlich = S.db.personen.filter(function (x) { return d['v_' + x.id]; }).map(function (x) { return x.id; }); tun('projekt.speichern', d, 'Gespeichert').then(function (r) { if (r) { schliessen(); if (!d.id) geh('projekt/' + r.id); } }); };
  F.aufgabe = function (d) { tun('aufgabe.speichern', d, 'Gespeichert').then(zuWenn); };
  F.material = function (d) {
    d.workshopIds = S.db.workshops.filter(function (w) { return d['ws_' + w.id]; }).map(function (w) { return w.id; });
    tun('material.speichern', d, 'Gespeichert').then(function (r) { if (r) { schliessen(); if (!d.id) geh('material/' + r.id); } });
  };
  F.version = function (d, f) {
    var datei = f.querySelector('input[type=file]').files[0];
    if (!DEMO_MODUS && datei) {
      var fd = new FormData(); fd.append('datei', datei); fd.append('id', d.id); fd.append('notiz', d.notiz || '');
      toast('Wird hochgeladen …', 'info');
      api('/api/is/upload', fd).then(function (r) { uebernehme(r.daten); schliessen(); toast('Neue Version gespeichert', 'ok'); render(); }, function (e) { toast(e.message, 'fehler'); });
      return;
    }
    function weiter(inhalt) { d.datei = datei ? datei.name : ''; d.inhalt = inhalt || null; tun('material.version', d, 'Neue Version gespeichert').then(zuWenn); }
    if (datei && datei.size < 1500000) { var fr = new FileReader(); fr.onload = function () { weiter(fr.result); }; fr.readAsDataURL(datei); }
    else { if (datei) toast('In der Demo werden nur kleine Dateien gespeichert – am Server geht alles.', 'info'); weiter(null); }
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
    if (a === 'ws-wahl') {
      var f = el.form; document.getElementById('ws-frei').classList.toggle('versteckt', el.value !== '_frei');
      var w = IS.finde(S.db.workshops, el.value);
      if (w) {
        f.bedarf.value = w.bedarf;
        if (!f.packliste.value || f.packliste.dataset.auto === '1') { f.packliste.value = w.packliste || ''; f.packliste.dataset.auto = '1'; }
        if (f.beginn.value) { var ende = IS.lokalMs('2000-01-01', f.beginn.value) + w.dauer * 60000; f.ende.value = IS.zeitVon(ende); }
      }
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
  });
  document.addEventListener('input', function (e) {
    if (e.target.dataset && e.target.dataset.a === 'suche') {
      S.ui.suche = e.target.value;
      var pos = e.target.selectionStart; render();
      var neu = document.querySelector('[data-a=suche]'); if (neu) { neu.focus(); try { neu.setSelectionRange(pos, pos); } catch (x) { /* egal */ } }
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') schliessen(); });
  window.addEventListener('hashchange', function () { schliessen(); render(); window.scrollTo(0, 0); });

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
