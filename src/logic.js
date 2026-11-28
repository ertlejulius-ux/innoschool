/*
 * InnoSchool Einsatzplanung – gemeinsame Geschäftslogik
 *
 * Diese Datei läuft unverändert
 *   - im Browser (Demo-Modus der index.html) und
 *   - auf dem Server (PocketBase pb_hooks, goja).
 * Deshalb: kein DOM, keine Node-APIs, kein optional chaining, kein Objekt-Spread.
 *
 * Alle Daten liegen in einem Objekt `db` mit einer Map pro Typ (db.termine[id] = {...}).
 * Aktionen verändern db über eine kleine Transaktionshülle, die festhält, was sich
 * geändert hat, und geben Seiteneffekte (Mails, Logins, Dateirechte) zurück.
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';

  var TYPEN = ['personen', 'schulen', 'kontakte', 'formate', 'buchungen', 'termine', 'einsaetze',
    'ausschreibungen', 'einladungen', 'nachrichten', 'materialien', 'dateien', 'projekte',
    'aufgaben', 'protokoll', 'einstellungen'];

  var EINSATZ_STATUS = {
    eingeladen: 'eingeladen',
    zugeteilt: 'zugeteilt – wartet auf Zusage',
    interessiert: 'interessiert',
    kann_nicht: 'kann nicht',
    bestaetigt: 'bestätigt',
    nicht_beruecksichtigt: 'nicht berücksichtigt',
    zurueckgezogen: 'zurückgezogen'
  };
  var AKTIVE_EINSATZ_STATUS = ['eingeladen', 'zugeteilt', 'interessiert', 'bestaetigt'];

  var BESETZUNG = {
    nicht_ausgeschrieben: { text: 'noch nicht ausgeschrieben', symbol: '!' },
    offen: { text: 'offen', symbol: '○' },
    teilweise: { text: 'teilweise besetzt', symbol: '◐' },
    voll: { text: 'vollständig besetzt', symbol: '✓' },
    abgesagt: { text: 'abgesagt', symbol: '✕' }
  };

  var PROJEKT_STATUS = { idee: 'Idee', geplant: 'geplant', in_arbeit: 'in Arbeit', pausiert: 'pausiert', abgeschlossen: 'abgeschlossen' };

  var WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  var WOCHENTAGE_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  // ------------------------------------------------------------------
  // Fehler
  // ------------------------------------------------------------------
  function IsFehler(code, nachricht, details) {
    var e = new Error(nachricht);
    e.name = 'IsFehler';
    e.code = code;
    e.istFehler = true;
    e.details = details || null;
    return e;
  }
  function pruefe(bedingung, code, nachricht, details) {
    if (!bedingung) throw IsFehler(code, nachricht, details);
  }

  // ------------------------------------------------------------------
  // Kleine Helfer
  // ------------------------------------------------------------------
  function kopie(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function werte(map) { var a = []; for (var k in map) if (Object.prototype.hasOwnProperty.call(map, k)) a.push(map[k]); return a; }
  function zuweisen(ziel) {
    for (var i = 1; i < arguments.length; i++) {
      var q = arguments[i];
      if (!q) continue;
      for (var k in q) if (Object.prototype.hasOwnProperty.call(q, k)) ziel[k] = q[k];
    }
    return ziel;
  }
  function txt(v, max) {
    if (v === undefined || v === null) return '';
    var s = String(v).replace(/\r\n/g, '\n').trim();
    return max && s.length > max ? s.slice(0, max) : s;
  }
  function zahl(v, std) {
    var n = parseInt(v, 10);
    return isNaN(n) ? (std === undefined ? 0 : std) : n;
  }
  function liste(v) {
    if (!v) return [];
    if (Array.isArray(v)) return v.filter(function (x) { return x !== '' && x !== null && x !== undefined; }).map(String);
    return String(v).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function eindeutig(a) { var s = {}; var r = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; r.push(x); } }); return r; }
  function vorname(name) { return txt(name).split(/\s+/)[0] || ''; }
  // Echtes Kalenderdatum (lehnt z. B. 2026-02-31 ab, das sonst still auf den 3. März springen würde)
  function istDatum(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    var p = String(s).split('-');
    var j = parseInt(p[0], 10), m = parseInt(p[1], 10), t = parseInt(p[2], 10);
    var d = new Date(Date.UTC(j, m - 1, t));
    return d.getUTCFullYear() === j && d.getUTCMonth() === m - 1 && d.getUTCDate() === t;
  }
  function istZeit(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(s || ''); }
  function minuten(z) { var p = String(z || '0:0').split(':'); return zahl(p[0]) * 60 + zahl(p[1]); }
  function zeitAusMinuten(m) { m = ((m % 1440) + 1440) % 1440; var h = Math.floor(m / 60); var mi = m % 60; return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi; }
  function istEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s || ''); }

  // ------------------------------------------------------------------
  // Datum & Zeit (Europe/Vienna, ohne Intl, damit es auch im Server läuft)
  // ------------------------------------------------------------------
  function utcDatum(j, m, t) { return new Date(Date.UTC(j, m - 1, t)); }
  function letzterSonntag(j, m) {
    var d = utcDatum(j, m + 1, 0); // letzter Tag des Monats
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d;
  }
  // Sommerzeit: letzter Sonntag im März 01:00 UTC bis letzter Sonntag im Oktober 01:00 UTC
  function wienOffsetMinuten(date) {
    var j = date.getUTCFullYear();
    var beginn = letzterSonntag(j, 3); beginn.setUTCHours(1, 0, 0, 0);
    var ende = letzterSonntag(j, 10); ende.setUTCHours(1, 0, 0, 0);
    return (date >= beginn && date < ende) ? 120 : 60;
  }
  function wienJetzt(iso) {
    var d = iso ? new Date(iso) : new Date();
    var lokal = new Date(d.getTime() + wienOffsetMinuten(d) * 60000);
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return {
      datum: lokal.getUTCFullYear() + '-' + p(lokal.getUTCMonth() + 1) + '-' + p(lokal.getUTCDate()),
      zeit: p(lokal.getUTCHours()) + ':' + p(lokal.getUTCMinutes())
    };
  }
  function datumTeile(s) { var p = s.split('-'); return { j: zahl(p[0]), m: zahl(p[1]), t: zahl(p[2]) }; }
  function datumObj(s) { var p = datumTeile(s); return utcDatum(p.j, p.m, p.t); }
  function datumStr(d) {
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }
  function plusTage(s, n) { var d = datumObj(s); d.setUTCDate(d.getUTCDate() + n); return datumStr(d); }
  function tageZwischen(a, b) { return Math.round((datumObj(b) - datumObj(a)) / 86400000); }
  function wochentagIndex(s) { return datumObj(s).getUTCDay(); }
  function montagDerWoche(s) { var w = wochentagIndex(s); return plusTage(s, w === 0 ? -6 : 1 - w); }
  function fmtDatum(s, art) {
    if (!istDatum(s)) return '';
    var p = datumTeile(s);
    var tt = (p.t < 10 ? '0' : '') + p.t, mm = (p.m < 10 ? '0' : '') + p.m;
    var wt = WOCHENTAGE[wochentagIndex(s)];
    if (art === 'kurz') return wt + ' ' + tt + '.' + mm + '.';
    if (art === 'lang') return WOCHENTAGE_LANG[wochentagIndex(s)] + ', ' + tt + '.' + mm + '.' + p.j;
    if (art === 'zahl') return tt + '.' + mm + '.' + p.j;
    return wt + ' ' + tt + '.' + mm + '.' + p.j;
  }
  function fmtMonat(jahr, monat) { return MONATE[monat - 1] + ' ' + jahr; }
  function fmtZeitstempel(iso) {
    if (!iso) return '';
    var w = wienJetzt(iso);
    return fmtDatum(w.datum, 'zahl') + ' ' + w.zeit;
  }
  function ostersonntag(j) {
    var a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
    return datumStr(utcDatum(j, monat, tag));
  }
  // Gesetzliche Feiertage in Österreich
  function feiertage(j) {
    var o = ostersonntag(j);
    var f = {};
    f[j + '-01-01'] = 'Neujahr';
    f[j + '-01-06'] = 'Heilige Drei Könige';
    f[plusTage(o, 1)] = 'Ostermontag';
    f[j + '-05-01'] = 'Staatsfeiertag';
    f[plusTage(o, 39)] = 'Christi Himmelfahrt';
    f[plusTage(o, 50)] = 'Pfingstmontag';
    f[plusTage(o, 60)] = 'Fronleichnam';
    f[j + '-08-15'] = 'Mariä Himmelfahrt';
    f[j + '-10-26'] = 'Nationalfeiertag';
    f[j + '-11-01'] = 'Allerheiligen';
    f[j + '-12-08'] = 'Mariä Empfängnis';
    f[j + '-12-25'] = 'Christtag';
    f[j + '-12-26'] = 'Stefanitag';
    return f;
  }
  function feiertag(datum) { return feiertage(datumTeile(datum).j)[datum] || ''; }

  // ------------------------------------------------------------------
  // SHA-256 (für Token-Hashes; identisch in Browser und Server)
  // ------------------------------------------------------------------
  function utf8(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); }
      if (c < 0x80) out += String.fromCharCode(c);
      else if (c < 0x800) out += String.fromCharCode(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out += String.fromCharCode(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out += String.fromCharCode(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function sha256(ascii) {
    function rr(v, n) { return (v >>> n) | (v << (32 - n)); }
    var str = utf8(String(ascii));
    var K = [], H = [], prim = 2, i, j;
    var istZus = {};
    while (K.length < 64) {
      if (!istZus[prim]) {
        for (i = prim * prim; i < 313; i += prim) istZus[i] = true;
        if (H.length < 8) H.push((Math.pow(prim, 1 / 2) * 4294967296) | 0);
        K.push((Math.pow(prim, 1 / 3) * 4294967296) | 0);
      }
      prim++;
    }
    var bytes = [];
    for (i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i));
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
    var hash = H.slice(0);
    for (j = 0; j < bytes.length; j += 64) {
      var w = [];
      for (i = 0; i < 16; i++) w[i] = (bytes[j + 4 * i] << 24) | (bytes[j + 4 * i + 1] << 16) | (bytes[j + 4 * i + 2] << 8) | bytes[j + 4 * i + 3];
      for (i = 16; i < 64; i++) {
        var s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = hash[0], b = hash[1], c = hash[2], d = hash[3], e = hash[4], f = hash[5], g = hash[6], h = hash[7];
      for (i = 0; i < 64; i++) {
        var t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        var t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      hash[0] = (hash[0] + a) | 0; hash[1] = (hash[1] + b) | 0; hash[2] = (hash[2] + c) | 0; hash[3] = (hash[3] + d) | 0;
      hash[4] = (hash[4] + e) | 0; hash[5] = (hash[5] + f) | 0; hash[6] = (hash[6] + g) | 0; hash[7] = (hash[7] + h) | 0;
    }
    var out = '';
    for (i = 0; i < 8; i++) { var v = (hash[i] >>> 0).toString(16); out += ('00000000' + v).slice(-8); }
    return out;
  }

  // ------------------------------------------------------------------
  // Datenbasis
  // ------------------------------------------------------------------
  var STANDARD_VORLAGEN = {
    einladung: {
      betreff: 'Einsatzanfrage: {anzahl}',
      text: 'Hallo {vorname},\n\nfür diese Workshops suchen wir noch Verstärkung:\n{termine}\n\nBitte sag {frist}Bescheid, ob du kannst – ein Tipp genügt:\n{link}\n\nDanke!\n{absender}'
    },
    zuteilung: {
      betreff: 'Bitte bestätigen: Einsatz {datum}',
      text: 'Hallo {vorname},\n\nwir haben dich für folgenden Einsatz eingeplant:\n{termine}\n\nBitte bestätige kurz, ob das für dich passt:\n{link}\n\nDanke!\n{absender}'
    },
    erinnerung_antwort: {
      betreff: 'Erinnerung: Einsatzanfrage',
      text: 'Hallo {vorname},\n\nkurze Erinnerung – wir brauchen noch deine Antwort zu:\n{termine}\n\nEin Tipp genügt:\n{link}\n\nDanke!\n{absender}'
    },
    bestaetigung: {
      betreff: 'Bestätigt: Einsatz {datum}',
      text: 'Hallo {vorname},\n\ndein Einsatz ist bestätigt:\n{termine}\n\nTreffpunkt und Hinweise: {hinweise}\nAlle Details und Materialien: {appUrl}\n\nDanke!\n{absender}'
    },
    nicht_beruecksichtigt: {
      betreff: 'Danke für deine Meldung',
      text: 'Hallo {vorname},\n\ndanke für deine Meldung! Für diesen Termin ist das Team bereits vollständig:\n{termine}\n\nBeim nächsten Mal gerne wieder.\n{absender}'
    },
    aenderung: {
      betreff: 'Geändert: Workshop {datum}',
      text: 'Hallo {vorname},\n\nbeim folgenden Workshop hat sich etwas geändert:\n{termine}\n\nGeändert: {aenderungen}\n\nDetails: {appUrl}\n{absender}'
    },
    terminabsage: {
      betreff: 'Abgesagt: Workshop {datum}',
      text: 'Hallo {vorname},\n\nder folgende Workshop wurde abgesagt:\n{termine}\n\n{grund}\n\nDanke für dein Verständnis!\n{absender}'
    },
    erinnerung_einsatz: {
      betreff: 'Erinnerung: Einsatz {datum}',
      text: 'Hallo {vorname},\n\nkurze Erinnerung an deinen Einsatz:\n{termine}\n\nTreffpunkt und Hinweise: {hinweise}\nKontakt vor Ort: {kontakt}\nMaterialien und Details: {appUrl}\n\nViel Erfolg!\n{absender}'
    },
    rueckzug: {
      betreff: 'Rückzug: {person} – {datum}',
      text: '{person} hat den Einsatz zurückgezogen:\n{termine}\n\nDer Termin ist jetzt nicht mehr vollständig besetzt: {appUrl}'
    },
    sammelmail: {
      betreff: 'InnoSchool: {anzahl} Termine brauchen noch Personen',
      text: 'Guten Morgen,\n\nin den nächsten {tage} Tagen sind diese Termine noch nicht vollständig besetzt:\n{termine}\n\nZur Übersicht: {appUrl}'
    }
  };

  function leereDb() {
    var db = {};
    TYPEN.forEach(function (t) { db[t] = {}; });
    db.einstellungen.app = standardEinstellungen();
    return db;
  }
  function standardEinstellungen() {
    return {
      id: 'app', appName: 'InnoSchool', absender: 'Euer InnoSchool-Team', appUrl: '',
      erinnerungTage: 2, unbesetztTage: 14, sammelmail: true, erinnerungen: true,
      einladungTage: 14, vorlagen: kopie(STANDARD_VORLAGEN)
    };
  }
  function einstellungen(db) {
    var e = (db.einstellungen && db.einstellungen.app) || standardEinstellungen();
    if (!e.vorlagen) e.vorlagen = kopie(STANDARD_VORLAGEN);
    for (var k in STANDARD_VORLAGEN) if (!e.vorlagen[k]) e.vorlagen[k] = kopie(STANDARD_VORLAGEN[k]);
    return e;
  }

  // Transaktionshülle: hält fest, welche Einträge geändert wurden
  function hulle(db, ctx) {
    var geaendert = {};
    var effekte = [];
    return {
      db: db,
      ctx: ctx,
      effekte: effekte,
      geaendert: geaendert,
      jetzt: ctx.jetzt,
      neueId: function () { return ctx.neueId(); },
      put: function (typ, obj) {
        pruefe(db[typ], 'intern', 'Unbekannter Typ ' + typ);
        if (!obj.id) obj.id = ctx.neueId();
        db[typ][obj.id] = obj;
        geaendert[typ + ':' + obj.id] = { typ: typ, id: obj.id, op: 'put' };
        return obj;
      },
      del: function (typ, id) {
        if (db[typ] && db[typ][id]) {
          delete db[typ][id];
          geaendert[typ + ':' + id] = { typ: typ, id: id, op: 'del' };
        }
      },
      effekt: function (e) { effekte.push(e); },
      aenderungen: function () { return werte(geaendert); }
    };
  }

  // ------------------------------------------------------------------
  // Abgeleitete Werte
  // ------------------------------------------------------------------
  function einsaetzeZuTermin(db, terminId) {
    return werte(db.einsaetze).filter(function (e) { return e.termin === terminId; });
  }
  function einsatzVon(db, terminId, personId) {
    var gefunden = null;
    werte(db.einsaetze).forEach(function (e) { if (e.termin === terminId && e.person === personId) gefunden = e; });
    return gefunden;
  }
  function besetzungVon(db, termin) {
    var es = einsaetzeZuTermin(db, termin.id);
    var bestaetigt = es.filter(function (e) { return e.status === 'bestaetigt'; }).length;
    var angefragt = es.filter(function (e) { return e.status !== 'bestaetigt'; }).length;
    var benoetigt = Math.max(0, zahl(termin.benoetigt, 1));
    var status;
    if (termin.status === 'abgesagt') status = 'abgesagt';
    else if (bestaetigt >= benoetigt) status = 'voll';
    else if (bestaetigt >= 1) status = 'teilweise';
    else if (angefragt > 0) status = 'offen';
    else status = 'nicht_ausgeschrieben';
    return { bestaetigt: bestaetigt, benoetigt: benoetigt, fehlt: Math.max(0, benoetigt - bestaetigt), status: status };
  }
  function besetzungAktualisieren(T, terminId) {
    var t = T.db.termine[terminId];
    if (!t) return;
    var b = besetzungVon(T.db, t);
    if (t.besetzung !== b.status || t.bestaetigt !== b.bestaetigt) {
      t.besetzung = b.status;
      t.bestaetigt = b.bestaetigt;
      T.put('termine', t);
    }
  }
  function ueberschneidet(a, b) {
    return a.datum === b.datum && minuten(a.beginn) < minuten(b.ende) && minuten(b.beginn) < minuten(a.ende);
  }
  // Bestätigte Einsätze der Person, die sich zeitlich mit dem Termin überschneiden
  function konflikteFuer(db, personId, terminId) {
    var t = db.termine[terminId];
    if (!t) return [];
    var r = [];
    werte(db.einsaetze).forEach(function (e) {
      if (e.person !== personId || e.termin === terminId || e.status !== 'bestaetigt') return;
      var anderer = db.termine[e.termin];
      if (anderer && anderer.status !== 'abgesagt' && ueberschneidet(t, anderer)) r.push(anderer);
    });
    return r;
  }
  // Alle Doppelbuchungen (z. B. nach nachträglicher Zeitänderung)
  function alleKonflikte(db) {
    var proPerson = {};
    werte(db.einsaetze).forEach(function (e) {
      if (e.status !== 'bestaetigt') return;
      var t = db.termine[e.termin];
      if (!t || t.status === 'abgesagt') return;
      (proPerson[e.person] = proPerson[e.person] || []).push(t);
    });
    var r = [];
    for (var p in proPerson) {
      var ts = proPerson[p];
      for (var i = 0; i < ts.length; i++) for (var j = i + 1; j < ts.length; j++) {
        if (ueberschneidet(ts[i], ts[j])) r.push({ person: p, termine: [ts[i].id, ts[j].id] });
      }
    }
    return r;
  }
  function terminMaterialien(db, termin) {
    var f = db.formate[termin.format];
    return eindeutig(liste(f && f.materialien).concat(liste(termin.materialien))).filter(function (id) { return db.materialien[id]; });
  }
  function aktuelleDatei(db, materialId) {
    var beste = null;
    werte(db.dateien).forEach(function (d) { if (d.material === materialId && (!beste || zahl(d.version) > zahl(beste.version))) beste = d; });
    return beste;
  }
  function schuleVon(db, termin) {
    var b = db.buchungen[termin.buchung];
    return b ? db.schulen[b.schule] : null;
  }
  function terminTitel(db, t) {
    if (t.titel) return t.titel;
    var f = db.formate[t.format];
    var s = schuleVon(db, t);
    return (f ? f.name : 'Workshop') + (s ? ' · ' + s.name : '') + (t.klasse ? ' ' + t.klasse : '');
  }
  function terminZeile(db, t) {
    var f = db.formate[t.format];
    var s = schuleVon(db, t);
    return '• ' + fmtDatum(t.datum, 'kurz') + ', ' + t.beginn + '–' + t.ende + ' · ' + (f ? f.name : 'Workshop') +
      ' · ' + (s ? s.name : '') + (t.klasse ? ' ' + t.klasse : '') + (t.ort ? ' (' + t.ort + ')' : '');
  }

  // ------------------------------------------------------------------
  // Nachrichten
  // ------------------------------------------------------------------
  function linkFuer(db, ctx, pfad) {
    var basis = txt(ctx && ctx.appUrl) || txt(einstellungen(db).appUrl);
    basis = basis.replace(/\/+$/, '');
    return (basis || '') + '/#/' + pfad;
  }
  function fuelle(vorlage, werteMap) {
    return String(vorlage || '').replace(/\{(\w+)\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(werteMap, k) ? String(werteMap[k]) : m;
    });
  }
  // Erzeugt Betreff und Text aus einer Vorlage
  function nachrichtAusVorlage(db, schluessel, person, termine, extra, ctx, eigeneVorlage) {
    var e = einstellungen(db);
    var v = eigeneVorlage || e.vorlagen[schluessel] || STANDARD_VORLAGEN[schluessel];
    termine = termine || [];
    var erster = termine[0];
    var kontakt = '';
    if (erster && db.kontakte[erster.kontakt]) {
      var k = db.kontakte[erster.kontakt];
      kontakt = k.name + (k.telefon ? ', ' + k.telefon : '');
    }
    var w = zuweisen({
      vorname: person ? vorname(person.name) : '',
      person: person ? person.name : '',
      termine: termine.map(function (t) { return terminZeile(db, t); }).join('\n'),
      anzahl: termine.length === 1 ? '1 Workshop' : termine.length + ' Workshops',
      datum: erster ? fmtDatum(erster.datum, 'kurz') : '',
      hinweise: erster && erster.hinweise ? erster.hinweise : '–',
      kontakt: kontakt || '–',
      frist: '',
      link: '{link}',
      appUrl: linkFuer(db, ctx, 'start'),
      absender: e.absender || 'Euer InnoSchool-Team',
      aenderungen: '',
      grund: '',
      tage: e.unbesetztTage
    }, extra || {});
    if (w.frist && !/ $/.test(w.frist)) w.frist = w.frist + ' ';
    return { betreff: fuelle(v.betreff, w), text: fuelle(v.text, w) };
  }
  function waLink(telefon, text) {
    var ziffern = String(telefon || '').replace(/[^\d+]/g, '');
    if (ziffern.indexOf('+') === 0) ziffern = ziffern.slice(1);
    else if (ziffern.indexOf('00') === 0) ziffern = ziffern.slice(2);
    else if (ziffern.indexOf('0') === 0) ziffern = '43' + ziffern.slice(1);
    return 'https://wa.me/' + ziffern + '?text=' + encodeURIComponent(text || '');
  }

  // Legt eine Einladung (persönlicher Link) an und gibt den Rohtoken zurück.
  // In der Datenbank liegt nur der Hash.
  function neueEinladung(T, personId, terminIds, art, ausschreibungId, gueltigBis) {
    var token = T.ctx.zufall(32);
    var ein = T.put('einladungen', {
      id: T.neueId(), person: personId, termine: terminIds.slice(0), art: art,
      ausschreibung: ausschreibungId || '', tokenHash: sha256(token),
      erstellt: T.jetzt, gueltigBis: gueltigBis, geoeffnet: ''
    });
    return { einladung: ein, token: token };
  }
  function einladungGueltigBis(db, terminIds, jetzt) {
    var e = einstellungen(db);
    var heute = wienJetzt(jetzt).datum;
    var spaetestens = plusTage(heute, zahl(e.einladungTage, 14));
    var erster = null;
    terminIds.forEach(function (id) { var t = db.termine[id]; if (t && (!erster || t.datum < erster)) erster = t.datum; });
    // gültig bis Terminbeginn (Tag des ersten Termins), höchstens X Tage
    var bis = erster && erster < spaetestens ? erster : spaetestens;
    return bis;
  }

  // Legt eine Nachricht an. Bei E-Mail wird ein Versand-Effekt erzeugt, wenn senden=true.
  function nachrichtAnlegen(T, daten, senden) {
    var p = T.db.personen[daten.person];
    var n = T.put('nachrichten', {
      id: T.neueId(), person: daten.person, kanal: daten.kanal || (p && p.kanal) || 'email',
      anlass: daten.anlass, betreff: daten.betreff, text: daten.text, termin: daten.termin || '',
      termine: daten.termine || [], ausschreibung: daten.ausschreibung || '', einladung: daten.einladung || '',
      status: 'vorgemerkt', erstellt: T.jetzt, gesendet: '', fehler: '', erstelltVon: daten.erstelltVon || ''
    });
    var ergebnis = { nachricht: n.id, person: n.person, kanal: n.kanal, betreff: n.betreff, text: daten.textMitLink || n.text };
    if (n.kanal === 'whatsapp') {
      ergebnis.waLink = waLink(p && p.telefon, ergebnis.text);
    } else if (senden) {
      pruefe(p && istEmail(p.email), 'keine_email', 'Für ' + (p ? p.name : 'die Person') + ' ist keine gültige E-Mail-Adresse hinterlegt.');
      T.effekt({ typ: 'mail', nachricht: n.id, an: p.email, name: p.name, betreff: n.betreff, text: ergebnis.text });
    }
    return ergebnis;
  }

  function protokoll(T, aktion, objekt, objektId, text) {
    var actor = T.ctx.actor;
    T.put('protokoll', {
      id: T.neueId(), zeit: T.jetzt, person: actor && actor.person ? actor.person.id : '',
      personName: actor && actor.person ? actor.person.name : (actor && actor.system ? 'System' : ''),
      aktion: aktion, objekt: objekt, objektId: objektId || '', text: text || ''
    });
  }

  // ------------------------------------------------------------------
  // Rechte
  // ------------------------------------------------------------------
  function istOrg(actor) { return !!(actor && actor.person && actor.person.aktiv !== false && actor.person.rolle === 'organisation' && !actor.einladung); }
  function istSystem(actor) { return !!(actor && actor.system); }
  function nurOrg(actor) { pruefe(istOrg(actor) || istSystem(actor), 'verboten', 'Nur die Organisation darf das.'); }

  // ------------------------------------------------------------------
  // Besetzungs-Kern: Statuswechsel eines Einsatzes mit allen Prüfungen
  // ------------------------------------------------------------------
  function setzeEinsatzStatus(T, einsatz, neu, durch) {
    var db = T.db;
    var t = db.termine[einsatz.termin];
    pruefe(t, 'nicht_gefunden', 'Termin nicht gefunden.');
    pruefe(EINSATZ_STATUS[neu], 'ungueltig', 'Unbekannter Status.');
    if (neu === 'bestaetigt' && einsatz.status !== 'bestaetigt') {
      pruefe(t.status !== 'abgesagt', 'abgesagt', 'Der Termin ist abgesagt.');
      var b = besetzungVon(db, t);
      pruefe(b.bestaetigt < b.benoetigt, 'voll', 'Der Termin ist bereits vollständig besetzt (' + b.bestaetigt + ' von ' + b.benoetigt + ').');
      var k = konflikteFuer(db, einsatz.person, t.id);
      var p = db.personen[einsatz.person];
      pruefe(k.length === 0, 'konflikt', (p ? p.name : 'Die Person') + ' ist zur selben Zeit schon bestätigt: ' +
        k.map(function (x) { return terminTitel(db, x) + ', ' + fmtDatum(x.datum, 'kurz') + ' ' + x.beginn + '–' + x.ende; }).join('; '),
        { termine: k.map(function (x) { return x.id; }) });
    }
    var alt = einsatz.status;
    einsatz.status = neu;
    einsatz.aktualisiert = T.jetzt;
    einsatz.verlauf = (einsatz.verlauf || []).concat([{ zeit: T.jetzt, von: alt || '', nach: neu, durch: durch || '' }]);
    T.put('einsaetze', einsatz);
    besetzungAktualisieren(T, t.id);
    return einsatz;
  }

  function einsatzAnlegen(T, terminId, personId, status, quelle, ausschreibungId) {
    var vorhanden = einsatzVon(T.db, terminId, personId);
    if (vorhanden) return vorhanden;
    var e = T.put('einsaetze', {
      id: T.neueId(), termin: terminId, person: personId, status: status, quelle: quelle,
      ausschreibung: ausschreibungId || '', kommentar: '', erstellt: T.jetzt, aktualisiert: T.jetzt,
      verlauf: [{ zeit: T.jetzt, von: '', nach: status, durch: T.ctx.actor && T.ctx.actor.person ? T.ctx.actor.person.id : '' }],
      erinnert: ''
    });
    besetzungAktualisieren(T, terminId);
    return e;
  }

  // ------------------------------------------------------------------
  // Aktionen
  // ------------------------------------------------------------------
  var AKTIONEN = {};

  // --- Stammdaten -----------------------------------------------------
  AKTIONEN['schule.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var name = txt(p.name, 200);
    pruefe(name, 'pflicht', 'Bitte einen Namen für die Schule angeben.');
    var s = p.id ? T.db.schulen[p.id] : null;
    pruefe(!p.id || s, 'nicht_gefunden', 'Schule nicht gefunden.');
    s = zuweisen(s || { id: T.neueId(), erstellt: T.jetzt }, { name: name, typ: txt(p.typ, 60), adresse: txt(p.adresse, 300), notizen: txt(p.notizen, 4000) });
    T.put('schulen', s);
    protokoll(T, p.id ? 'geändert' : 'angelegt', 'Schule', s.id, s.name);
    return { id: s.id };
  };
  AKTIONEN['schule.loeschen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var hat = werte(T.db.buchungen).some(function (b) { return b.schule === p.id; });
    pruefe(!hat, 'in_verwendung', 'Die Schule hat Buchungen und kann nicht gelöscht werden.');
    werte(T.db.kontakte).forEach(function (k) { if (k.schule === p.id) T.del('kontakte', k.id); });
    T.del('schulen', p.id);
    protokoll(T, 'gelöscht', 'Schule', p.id, '');
    return { ok: true };
  };
  AKTIONEN['kontakt.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    pruefe(T.db.schulen[p.schule], 'pflicht', 'Bitte eine Schule wählen.');
    var name = txt(p.name, 200);
    pruefe(name, 'pflicht', 'Bitte einen Namen angeben.');
    pruefe(!p.email || istEmail(txt(p.email)), 'ungueltig', 'Die E-Mail-Adresse ist ungültig.');
    var k = p.id ? T.db.kontakte[p.id] : null;
    k = zuweisen(k || { id: T.neueId() }, { schule: p.schule, name: name, funktion: txt(p.funktion, 100), email: txt(p.email, 200), telefon: txt(p.telefon, 50) });
    T.put('kontakte', k);
    return { id: k.id };
  };
  AKTIONEN['kontakt.loeschen'] = function (T, p) { nurOrg(T.ctx.actor); T.del('kontakte', p.id); return { ok: true }; };

  AKTIONEN['format.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var name = txt(p.name, 200);
    pruefe(name, 'pflicht', 'Bitte einen Namen angeben.');
    var f = p.id ? T.db.formate[p.id] : null;
    f = zuweisen(f || { id: T.neueId() }, {
      name: name, dauerMin: Math.max(15, zahl(p.dauerMin, 180)), teamgroesse: Math.max(1, zahl(p.teamgroesse, 2)),
      beschreibung: txt(p.beschreibung, 4000), materialien: liste(p.materialien)
    });
    T.put('formate', f);
    return { id: f.id };
  };
  AKTIONEN['format.loeschen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var hat = werte(T.db.termine).some(function (t) { return t.format === p.id; });
    pruefe(!hat, 'in_verwendung', 'Das Format wird von Terminen verwendet.');
    T.del('formate', p.id);
    return { ok: true };
  };

  AKTIONEN['person.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var name = txt(p.name, 200);
    var email = txt(p.email, 200).toLowerCase();
    pruefe(name, 'pflicht', 'Bitte einen Namen angeben.');
    pruefe(istEmail(email), 'ungueltig', 'Bitte eine gültige E-Mail-Adresse angeben – sie dient zur Anmeldung.');
    var doppelt = werte(T.db.personen).some(function (x) { return x.email === email && x.id !== p.id; });
    pruefe(!doppelt, 'doppelt', 'Diese E-Mail-Adresse ist schon vergeben.');
    var rolle = p.rolle === 'organisation' ? 'organisation' : 'team';
    var alt = p.id ? T.db.personen[p.id] : null;
    pruefe(!p.id || alt, 'nicht_gefunden', 'Person nicht gefunden.');
    var aktiv = p.aktiv === false || p.aktiv === 'false' ? false : true;
    if (alt && alt.rolle === 'organisation' && (rolle !== 'organisation' || !aktiv)) {
      var andereOrg = werte(T.db.personen).filter(function (x) { return x.rolle === 'organisation' && x.aktiv !== false && x.id !== alt.id; });
      pruefe(andereOrg.length > 0, 'letzte_org', 'Es muss mindestens eine aktive Person mit Rolle Organisation geben.');
    }
    var kanal = p.kanal === 'whatsapp' ? 'whatsapp' : 'email';
    var telefon = txt(p.telefon, 50);
    if (kanal === 'whatsapp') pruefe(telefon, 'pflicht', 'Für WhatsApp wird eine Mobilnummer gebraucht.');
    var alteEmail = alt ? alt.email : '';
    var person = zuweisen(alt || { id: T.neueId(), erstellt: T.jetzt, icsToken: T.ctx.zufall(24) }, {
      name: name, email: email, telefon: telefon, rolle: rolle, kanal: kanal, aktiv: aktiv,
      formate: liste(p.formate), notiz: txt(p.notiz, 2000)
    });
    T.put('personen', person);
    if (!alt) T.effekt({ typ: 'login.anlegen', email: email, name: name, rolle: rolle, aktiv: aktiv });
    else T.effekt({ typ: 'login.aendern', alteEmail: alteEmail, email: email, name: name, rolle: rolle, aktiv: aktiv });
    protokoll(T, alt ? 'geändert' : 'angelegt', 'Person', person.id, person.name);
    return { id: person.id };
  };
  AKTIONEN['person.icsNeu'] = function (T, p) {
    var actor = T.ctx.actor;
    var id = p.id || (actor.person && actor.person.id);
    pruefe(istOrg(actor) || (actor.person && actor.person.id === id && !actor.einladung), 'verboten', 'Nicht erlaubt.');
    var person = T.db.personen[id];
    pruefe(person, 'nicht_gefunden', 'Person nicht gefunden.');
    person.icsToken = T.ctx.zufall(24);
    T.put('personen', person);
    return { icsToken: person.icsToken };
  };

  // --- Termine --------------------------------------------------------
  var RELEVANTE_FELDER = { datum: 'Datum', beginn: 'Beginn', ende: 'Ende', ort: 'Ort' };

  function terminFelder(T, p, basis) {
    var db = T.db;
    var t = basis || {};
    var datum = txt(p.datum !== undefined ? p.datum : t.datum);
    var beginn = txt(p.beginn !== undefined ? p.beginn : t.beginn);
    var ende = txt(p.ende !== undefined ? p.ende : t.ende);
    pruefe(istDatum(datum), 'pflicht', 'Bitte ein gültiges Datum angeben.');
    pruefe(istZeit(beginn) && istZeit(ende), 'pflicht', 'Bitte Beginn und Ende im Format HH:MM angeben.');
    pruefe(minuten(ende) > minuten(beginn), 'ungueltig', 'Das Ende muss nach dem Beginn liegen.');
    var format = p.format !== undefined ? p.format : t.format;
    pruefe(db.formate[format], 'pflicht', 'Bitte ein Workshopformat wählen.');
    var benoetigt = zahl(p.benoetigt !== undefined ? p.benoetigt : t.benoetigt, 0);
    pruefe(benoetigt >= 1 && benoetigt <= 20, 'pflicht', 'Bitte angeben, wie viele Teammitglieder benötigt werden (1–20).');
    function feld(name, max) { return txt(p[name] !== undefined ? p[name] : t[name], max); }
    var verantwortlich = p.verantwortlich !== undefined ? p.verantwortlich : t.verantwortlich;
    if (verantwortlich) pruefe(db.personen[verantwortlich], 'ungueltig', 'Verantwortliche Person nicht gefunden.');
    var kontakt = p.kontakt !== undefined ? p.kontakt : t.kontakt;
    if (kontakt) pruefe(db.kontakte[kontakt], 'ungueltig', 'Kontaktperson nicht gefunden.');
    var projekt = p.projekt !== undefined ? p.projekt : t.projekt;
    if (projekt) pruefe(db.projekte[projekt], 'ungueltig', 'Projekt nicht gefunden.');
    return {
      titel: feld('titel', 200), format: format, datum: datum, beginn: beginn, ende: ende,
      ort: feld('ort', 300), kontakt: kontakt || '', klasse: feld('klasse', 60),
      teilnehmende: p.teilnehmende !== undefined ? (txt(p.teilnehmende) === '' ? '' : zahl(p.teilnehmende)) : (t.teilnehmende === undefined ? '' : t.teilnehmende),
      benoetigt: benoetigt, hinweise: feld('hinweise', 2000), notizIntern: feld('notizIntern', 4000),
      verantwortlich: verantwortlich || '', projekt: projekt || '',
      materialien: p.materialien !== undefined ? liste(p.materialien).filter(function (id) { return db.materialien[id]; }) : liste(t.materialien)
    };
  }

  AKTIONEN['termin.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var db = T.db;
    var actor = T.ctx.actor;
    if (p.id) {
      var t = db.termine[p.id];
      pruefe(t, 'nicht_gefunden', 'Termin nicht gefunden.');
      // Schutz vor stillem Überschreiben bei gleichzeitiger Bearbeitung
      pruefe(p.version === undefined || zahl(p.version) === zahl(t.version), 'veraltet',
        'Dieser Termin wurde inzwischen von jemand anderem geändert. Bitte neu laden und die Änderungen prüfen.',
        { aktuell: kopie(t) });
      var neu = terminFelder(T, p, t);
      var aenderungen = [];
      for (var f in RELEVANTE_FELDER) {
        if (String(neu[f] || '') !== String(t[f] || '')) aenderungen.push(RELEVANTE_FELDER[f] + ': ' + (f === 'datum' ? fmtDatum(neu[f], 'kurz') : (neu[f] || '–')));
      }
      if (p.schule || p.buchungNotizen !== undefined) {
        var b = db.buchungen[t.buchung];
        if (b) {
          if (p.schule && db.schulen[p.schule]) b.schule = p.schule;
          if (p.buchungNotizen !== undefined) b.notizen = txt(p.buchungNotizen, 4000);
          T.put('buchungen', b);
        }
      }
      zuweisen(t, neu, { version: zahl(t.version) + 1, geaendert: T.jetzt, geaendertVon: actor.person ? actor.person.id : '' });
      T.put('termine', t);
      besetzungAktualisieren(T, t.id);
      var vorgemerkt = 0;
      if (aenderungen.length) {
        vorgemerkt = betroffeneVormerken(T, t, 'aenderung', { aenderungen: aenderungen.join(', ') });
      }
      protokoll(T, 'geändert', 'Termin', t.id, aenderungen.length ? aenderungen.join(', ') : 'Angaben aktualisiert');
      return { id: t.id, vorgemerkt: vorgemerkt, konflikte: alleKonflikte(db).filter(function (k) { return k.termine.indexOf(t.id) >= 0; }) };
    }
    // Neuer Termin (+ Buchung + weitere Termine der Reihe)
    var schule = db.schulen[p.schule];
    pruefe(schule, 'pflicht', 'Bitte eine Schule wählen.');
    var buchung = T.put('buchungen', {
      id: T.neueId(), schule: schule.id, kontakt: p.kontakt || '', verantwortlich: p.verantwortlich || (actor.person ? actor.person.id : ''),
      projekt: p.projekt || '', notizen: txt(p.buchungNotizen, 4000), erstellt: T.jetzt
    });
    var basis = terminFelder(T, p, null);
    if (!basis.ort) basis.ort = schule.adresse || '';
    if (!basis.verantwortlich) basis.verantwortlich = buchung.verantwortlich;
    var ids = [];
    var weitere = Array.isArray(p.weitere) ? p.weitere : [];
    pruefe(weitere.length <= 60, 'ungueltig', 'Eine Reihe kann höchstens 60 weitere Termine enthalten.');
    weitere.forEach(function (w) { pruefe(w && typeof w === 'object', 'ungueltig', 'Ungültiger Reihentermin.'); });
    var reihe = [{ datum: basis.datum, beginn: basis.beginn, ende: basis.ende, klasse: basis.klasse }].concat(weitere);
    reihe.forEach(function (r, i) {
      var felder = i === 0 ? basis : terminFelder(T, zuweisen({}, basis, { datum: r.datum, beginn: r.beginn || basis.beginn, ende: r.ende || basis.ende, klasse: r.klasse !== undefined ? r.klasse : basis.klasse }), null);
      if (i > 0 && !txt(p.titel)) felder.titel = '';
      var t2 = T.put('termine', zuweisen({ id: T.neueId(), buchung: buchung.id, status: 'geplant', version: 1, erstellt: T.jetzt, erstelltVon: actor.person ? actor.person.id : '', besetzung: 'nicht_ausgeschrieben', bestaetigt: 0 }, felder));
      ids.push(t2.id);
      protokoll(T, 'angelegt', 'Termin', t2.id, terminTitel(db, t2) + ', ' + fmtDatum(t2.datum, 'kurz'));
    });
    return { id: ids[0], ids: ids, buchung: buchung.id };
  };

  // Für alle Betroffenen eines Termins Benachrichtigungen vormerken (nicht senden)
  function betroffeneVormerken(T, t, anlass, extra) {
    var db = T.db;
    var n = 0;
    einsaetzeZuTermin(db, t.id).forEach(function (e) {
      if (['bestaetigt', 'zugeteilt', 'interessiert', 'eingeladen'].indexOf(e.status) < 0) return;
      var p = db.personen[e.person];
      if (!p || p.aktiv === false) return;
      // bereits vorgemerkte gleichartige Nachricht ersetzen
      werte(db.nachrichten).forEach(function (m) {
        if (m.termin === t.id && m.person === p.id && m.anlass === anlass && m.status === 'vorgemerkt') T.del('nachrichten', m.id);
      });
      var m = nachrichtAusVorlage(db, anlass, p, [t], extra, T.ctx);
      nachrichtAnlegen(T, { person: p.id, anlass: anlass, betreff: m.betreff, text: m.text, termin: t.id, termine: [t.id], erstelltVon: T.ctx.actor.person ? T.ctx.actor.person.id : '' }, false);
      n++;
    });
    return n;
  }

  AKTIONEN['termin.absagen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var t = T.db.termine[p.id];
    pruefe(t, 'nicht_gefunden', 'Termin nicht gefunden.');
    pruefe(t.status !== 'abgesagt', 'abgesagt', 'Der Termin ist bereits abgesagt.');
    t.status = 'abgesagt';
    t.absagegrund = txt(p.grund, 1000);
    t.version = zahl(t.version) + 1;
    t.geaendert = T.jetzt;
    T.put('termine', t);
    besetzungAktualisieren(T, t.id);
    var n = betroffeneVormerken(T, t, 'terminabsage', { grund: t.absagegrund });
    protokoll(T, 'abgesagt', 'Termin', t.id, t.absagegrund);
    return { id: t.id, vorgemerkt: n };
  };
  AKTIONEN['termin.reaktivieren'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var t = T.db.termine[p.id];
    pruefe(t && t.status === 'abgesagt', 'ungueltig', 'Der Termin ist nicht abgesagt.');
    t.status = 'geplant'; t.absagegrund = ''; t.version = zahl(t.version) + 1; t.geaendert = T.jetzt;
    T.put('termine', t);
    besetzungAktualisieren(T, t.id);
    protokoll(T, 'reaktiviert', 'Termin', t.id, '');
    return { id: t.id };
  };
  AKTIONEN['termin.loeschen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var t = T.db.termine[p.id];
    pruefe(t, 'nicht_gefunden', 'Termin nicht gefunden.');
    var bestaetigte = einsaetzeZuTermin(T.db, t.id).filter(function (e) { return e.status === 'bestaetigt'; }).length;
    pruefe(!bestaetigte || p.trotzdem, 'hat_bestaetigte', 'Der Termin hat bestätigte Personen. Bitte zuerst absagen oder bestätigen, dass trotzdem gelöscht werden soll.');
    einsaetzeZuTermin(T.db, t.id).forEach(function (e) { T.del('einsaetze', e.id); });
    werte(T.db.nachrichten).forEach(function (m) { if (m.termin === t.id && m.status === 'vorgemerkt') T.del('nachrichten', m.id); });
    var buchung = t.buchung;
    T.del('termine', t.id);
    var rest = werte(T.db.termine).some(function (x) { return x.buchung === buchung; });
    if (!rest) T.del('buchungen', buchung);
    protokoll(T, 'gelöscht', 'Termin', t.id, terminTitel(T.db, t) + ', ' + fmtDatum(t.datum, 'kurz'));
    return { ok: true };
  };

  // --- Besetzung ------------------------------------------------------
  // Direkte Zuteilung: Die Person muss anschließend zusagen (Entscheidung vom 28.11.2026).
  AKTIONEN['einsatz.zuteilen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var db = T.db;
    var t = db.termine[p.termin];
    pruefe(t, 'nicht_gefunden', 'Termin nicht gefunden.');
    pruefe(t.status !== 'abgesagt', 'abgesagt', 'Der Termin ist abgesagt.');
    var personen = liste(p.personen);
    pruefe(personen.length, 'pflicht', 'Bitte mindestens eine Person wählen.');
    var ergebnisse = [];
    personen.forEach(function (pid) {
      var person = db.personen[pid];
      pruefe(person && person.aktiv !== false, 'ungueltig', 'Person nicht gefunden oder inaktiv.');
      var e = einsatzVon(db, t.id, pid);
      if (e && e.status === 'bestaetigt') return;
      if (e) setzeEinsatzStatus(T, e, 'zugeteilt', T.ctx.actor.person.id);
      else e = einsatzAnlegen(T, t.id, pid, 'zugeteilt', 'zuteilung', '');
      e.quelle = 'zuteilung';
      T.put('einsaetze', e);
      var ein = neueEinladung(T, pid, [t.id], 'zuteilung', '', einladungGueltigBis(db, [t.id], T.jetzt));
      var link = linkFuer(db, T.ctx, 'e/' + ein.token);
      var m = nachrichtAusVorlage(db, 'zuteilung', person, [t], {}, T.ctx, p.vorlage && p.vorlage.text ? p.vorlage : null);
      var r = nachrichtAnlegen(T, {
        person: pid, kanal: (p.kanaele && p.kanaele[pid]) || person.kanal, anlass: 'zuteilung', betreff: m.betreff,
        text: m.text, textMitLink: m.text.split('{link}').join(link), termin: t.id, termine: [t.id], einladung: ein.einladung.id,
        erstelltVon: T.ctx.actor.person.id
      }, p.benachrichtigen !== false);
      r.link = link;
      r.einsatz = e.id;
      ergebnisse.push(r);
      protokoll(T, 'zugeteilt', 'Termin', t.id, person.name + ' (wartet auf Zusage)');
    });
    return { nachrichten: ergebnisse };
  };

  // Statuswechsel durch die Organisation
  AKTIONEN['einsatz.status'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var db = T.db;
    var e = db.einsaetze[p.id];
    pruefe(e, 'nicht_gefunden', 'Einsatz nicht gefunden.');
    var t = db.termine[e.termin];
    var person = db.personen[e.person];
    var erlaubt = {
      bestaetigt: ['interessiert', 'zugeteilt', 'kann_nicht', 'eingeladen', 'nicht_beruecksichtigt', 'zurueckgezogen'],
      nicht_beruecksichtigt: ['interessiert', 'eingeladen', 'zugeteilt', 'kann_nicht'],
      zurueckgezogen: ['bestaetigt', 'zugeteilt']
    };
    if (p.status === 'entfernen') {
      pruefe(e.status !== 'bestaetigt', 'ungueltig', 'Bestätigte Personen bitte zuerst „zurückziehen“.');
      T.del('einsaetze', e.id);
      besetzungAktualisieren(T, e.termin);
      protokoll(T, 'entfernt', 'Termin', e.termin, person ? person.name : '');
      return { ok: true };
    }
    pruefe(erlaubt[p.status] && erlaubt[p.status].indexOf(e.status) >= 0, 'ungueltig',
      'Von „' + EINSATZ_STATUS[e.status] + '“ nach „' + (EINSATZ_STATUS[p.status] || p.status) + '“ ist nicht möglich.');
    if (p.status === 'bestaetigt' && e.status === 'zugeteilt') {
      // Zuteilung braucht eine Zusage; die Organisation kann eine mündliche Zusage eintragen.
      pruefe(p.zusageErhalten, 'zusage_fehlt', 'Bei einer Zuteilung muss die Person zusagen. Wenn sie mündlich zugesagt hat, bitte „Zusage erhalten“ wählen.');
    }
    setzeEinsatzStatus(T, e, p.status, T.ctx.actor.person.id);
    var ergebnis = { id: e.id, status: e.status };
    if (p.benachrichtigen && person) {
      var anlass = p.status === 'bestaetigt' ? 'bestaetigung' : (p.status === 'nicht_beruecksichtigt' ? 'nicht_beruecksichtigt' : null);
      if (anlass) {
        var m = nachrichtAusVorlage(db, anlass, person, [t], {}, T.ctx);
        ergebnis.nachricht = nachrichtAnlegen(T, { person: person.id, anlass: anlass, betreff: m.betreff, text: m.text, termin: t.id, termine: [t.id], erstelltVon: T.ctx.actor.person.id }, true);
      }
    }
    protokoll(T, EINSATZ_STATUS[p.status], 'Termin', t.id, person ? person.name : '');
    return ergebnis;
  };

  // Erinnerung an offene Anfrage (neuer persönlicher Link)
  AKTIONEN['einsatz.erinnern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var db = T.db;
    var e = db.einsaetze[p.id];
    pruefe(e, 'nicht_gefunden', 'Einsatz nicht gefunden.');
    pruefe(['eingeladen', 'zugeteilt'].indexOf(e.status) >= 0, 'ungueltig', 'Erinnern geht nur bei offenen Anfragen.');
    var t = db.termine[e.termin];
    var person = db.personen[e.person];
    var ein = neueEinladung(T, person.id, [t.id], e.status === 'zugeteilt' ? 'zuteilung' : 'ausschreibung', e.ausschreibung, einladungGueltigBis(db, [t.id], T.jetzt));
    var link = linkFuer(db, T.ctx, 'e/' + ein.token);
    var m = nachrichtAusVorlage(db, 'erinnerung_antwort', person, [t], {}, T.ctx);
    var r = nachrichtAnlegen(T, { person: person.id, kanal: p.kanal || person.kanal, anlass: 'erinnerung_antwort', betreff: m.betreff, text: m.text, textMitLink: m.text.split('{link}').join(link), termin: t.id, termine: [t.id], einladung: ein.einladung.id, erstelltVon: T.ctx.actor.person.id }, true);
    r.link = link;
    return r;
  };

  AKTIONEN['ausschreibung.erstellen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var db = T.db;
    var termine = liste(p.termine).map(function (id) { return db.termine[id]; }).filter(Boolean);
    pruefe(termine.length, 'pflicht', 'Bitte mindestens einen Termin auswählen.');
    termine.forEach(function (t) { pruefe(t.status !== 'abgesagt', 'abgesagt', 'Ein ausgewählter Termin ist abgesagt: ' + terminTitel(db, t)); });
    termine.sort(function (a, b) { return (a.datum + a.beginn) < (b.datum + b.beginn) ? -1 : 1; });
    var personen = liste(p.personen).map(function (id) { return db.personen[id]; }).filter(function (x) { return x && x.aktiv !== false; });
    pruefe(personen.length, 'pflicht', 'Bitte mindestens eine Person als Empfänger wählen.');
    var frist = txt(p.frist);
    if (frist) pruefe(istDatum(frist), 'ungueltig', 'Die Antwortfrist ist kein gültiges Datum.');
    var vorlage = { betreff: txt(p.betreff, 300) || einstellungen(db).vorlagen.einladung.betreff, text: txt(p.text, 8000) || einstellungen(db).vorlagen.einladung.text };
    pruefe(vorlage.text.indexOf('{link}') >= 0, 'pflicht', 'Der Nachrichtentext muss den Platzhalter {link} enthalten.');
    var a = T.put('ausschreibungen', {
      id: T.neueId(), termine: termine.map(function (t) { return t.id; }), personen: personen.map(function (x) { return x.id; }),
      betreff: vorlage.betreff, text: vorlage.text, frist: frist, modus: p.modus === 'sofort' ? 'sofort' : 'interesse',
      erstelltVon: T.ctx.actor.person.id, erstellt: T.jetzt
    });
    var ergebnisse = [];
    personen.forEach(function (person) {
      var meine = [];
      termine.forEach(function (t) {
        var e = einsatzVon(db, t.id, person.id);
        if (e && e.status === 'bestaetigt') return; // schon fix dabei
        if (!e) e = einsatzAnlegen(T, t.id, person.id, 'eingeladen', 'ausschreibung', a.id);
        else if (['kann_nicht', 'nicht_beruecksichtigt', 'zurueckgezogen'].indexOf(e.status) >= 0) { setzeEinsatzStatus(T, e, 'eingeladen', T.ctx.actor.person.id); e.ausschreibung = a.id; T.put('einsaetze', e); }
        else if (!e.ausschreibung) { e.ausschreibung = a.id; T.put('einsaetze', e); }
        meine.push(t);
      });
      if (!meine.length) return;
      var meineIds = meine.map(function (t) { return t.id; });
      var ein = neueEinladung(T, person.id, meineIds, 'ausschreibung', a.id, einladungGueltigBis(db, meineIds, T.jetzt));
      var link = linkFuer(db, T.ctx, 'e/' + ein.token);
      var m = nachrichtAusVorlage(db, 'einladung', person, meine, { frist: frist ? 'bis ' + fmtDatum(frist, 'kurz') : '' }, T.ctx, vorlage);
      var kanal = (p.kanaele && p.kanaele[person.id]) || person.kanal || 'email';
      if (kanal === 'whatsapp' && !person.telefon) kanal = 'email';
      var r = nachrichtAnlegen(T, {
        person: person.id, kanal: kanal, anlass: 'einladung', betreff: m.betreff, text: m.text,
        textMitLink: m.text.split('{link}').join(link), termine: meine.map(function (t) { return t.id; }),
        termin: meine.length === 1 ? meine[0].id : '', ausschreibung: a.id, einladung: ein.einladung.id, erstelltVon: T.ctx.actor.person.id
      }, p.senden !== false);
      r.link = link;
      ergebnisse.push(r);
    });
    termine.forEach(function (t) { besetzungAktualisieren(T, t.id); });
    protokoll(T, 'ausgeschrieben', 'Ausschreibung', a.id, termine.length + ' Termin(e) an ' + ergebnisse.length + ' Person(en)');
    termine.forEach(function (t) { protokoll(T, 'ausgeschrieben', 'Termin', t.id, 'an ' + ergebnisse.length + ' Person(en)'); });
    return { id: a.id, nachrichten: ergebnisse, gruppenText: gruppenText(db, termine, frist, T.ctx) };
  };

  function gruppenText(db, termine, frist, ctx) {
    return 'Hallo zusammen,\n\nfür diese Workshops suchen wir noch Verstärkung:\n' +
      termine.map(function (t) { return terminZeile(db, t); }).join('\n') +
      '\n\nWer kann? Bitte in der App melden' + (frist ? ' (bis ' + fmtDatum(frist, 'kurz') + ')' : '') + ':\n' +
      linkFuer(db, ctx, 'offen') + '\n\nDanke!\n' + (einstellungen(db).absender || '');
  }

  // --- Nachrichten ----------------------------------------------------
  AKTIONEN['nachricht.senden'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var db = T.db;
    var r = [];
    liste(p.ids).forEach(function (id) {
      var n = db.nachrichten[id];
      if (!n || n.status !== 'vorgemerkt') return;
      var person = db.personen[n.person];
      var text = n.text;
      if (text.indexOf('{link}') >= 0) {
        // persönlicher Link wird frisch erzeugt (in der Datenbank liegt nie der Rohtoken)
        var alteEin = db.einladungen[n.einladung];
        var ein = neueEinladung(T, n.person, alteEin ? alteEin.termine : liste(n.termine), alteEin ? alteEin.art : 'ausschreibung', n.ausschreibung, einladungGueltigBis(db, alteEin ? alteEin.termine : liste(n.termine), T.jetzt));
        n.einladung = ein.einladung.id;
        text = text.split('{link}').join(linkFuer(db, T.ctx, 'e/' + ein.token));
      }
      if (n.kanal === 'whatsapp') {
        r.push({ nachricht: n.id, person: n.person, kanal: 'whatsapp', text: text, waLink: waLink(person && person.telefon, text) });
        T.put('nachrichten', n);
      } else {
        pruefe(person && istEmail(person.email), 'keine_email', 'Für ' + (person ? person.name : 'eine Person') + ' fehlt eine gültige E-Mail-Adresse.');
        T.put('nachrichten', n);
        T.effekt({ typ: 'mail', nachricht: n.id, an: person.email, name: person.name, betreff: n.betreff, text: text });
        r.push({ nachricht: n.id, person: n.person, kanal: 'email' });
      }
    });
    return { nachrichten: r };
  };
  AKTIONEN['nachricht.geteilt'] = function (T, p) {
    nurOrg(T.ctx.actor);
    liste(p.ids || p.id).forEach(function (id) {
      var n = T.db.nachrichten[id];
      if (!n) return;
      n.status = 'manuell_geteilt';
      n.gesendet = T.jetzt;
      T.put('nachrichten', n);
      var ein = T.db.einladungen[n.einladung];
      if (ein && !ein.geteilt) { ein.geteilt = T.jetzt; T.put('einladungen', ein); }
    });
    return { ok: true };
  };
  AKTIONEN['nachricht.verwerfen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    liste(p.ids).forEach(function (id) {
      var n = T.db.nachrichten[id];
      if (n && n.status === 'vorgemerkt') { n.status = 'verworfen'; T.put('nachrichten', n); }
    });
    return { ok: true };
  };
  // Nur der Server ruft das nach dem Versuch, eine Mail zu senden
  AKTIONEN['system.mailErgebnis'] = function (T, p) {
    pruefe(istSystem(T.ctx.actor), 'verboten', 'Nicht erlaubt.');
    var n = T.db.nachrichten[p.nachricht];
    if (!n) return { ok: false };
    n.status = p.ok ? 'gesendet' : 'fehlgeschlagen';
    n.gesendet = p.ok ? T.jetzt : '';
    n.fehler = p.ok ? '' : txt(p.fehler, 500);
    n.versuche = zahl(n.versuche) + 1;
    T.put('nachrichten', n);
    var ein = T.db.einladungen[n.einladung];
    if (p.ok && ein && !ein.versendet) { ein.versendet = T.jetzt; T.put('einladungen', ein); }
    return { ok: true };
  };

  // --- Team: antworten ------------------------------------------------
  function antwortVerarbeiten(T, person, terminId, antwort, kommentar, einladung) {
    var db = T.db;
    var t = db.termine[terminId];
    pruefe(t, 'nicht_gefunden', 'Termin nicht gefunden.');
    pruefe(t.status !== 'abgesagt', 'abgesagt', 'Dieser Workshop wurde abgesagt.');
    var heute = wienJetzt(T.jetzt).datum;
    pruefe(t.datum >= heute, 'vorbei', 'Dieser Termin liegt in der Vergangenheit.');
    if (einladung) pruefe(liste(einladung.termine).indexOf(terminId) >= 0, 'verboten', 'Dieser Termin gehört nicht zu deinem Link.');
    var e = einsatzVon(db, terminId, person.id);
    pruefe(e, 'verboten', 'Für diesen Termin liegt keine Anfrage an dich vor.');
    var modus = 'interesse';
    var a = db.ausschreibungen[e.ausschreibung];
    if (a && a.modus === 'sofort') modus = 'sofort';
    if (kommentar !== undefined) e.kommentar = txt(kommentar, 500);
    var vorher = e.status;
    if (antwort === 'ja') {
      if (e.status === 'bestaetigt') { T.put('einsaetze', e); return e; }
      if (e.status === 'zugeteilt' || modus === 'sofort') {
        setzeEinsatzStatus(T, e, 'bestaetigt', person.id);
      } else {
        var b = besetzungVon(db, t);
        pruefe(b.bestaetigt < b.benoetigt, 'voll', 'Dieser Workshop ist bereits vollständig besetzt – danke!');
        setzeEinsatzStatus(T, e, 'interessiert', person.id);
      }
    } else if (antwort === 'nein') {
      if (e.status === 'bestaetigt') {
        setzeEinsatzStatus(T, e, 'zurueckgezogen', person.id);
        // Hinweis an die verantwortliche Person
        var org = db.personen[t.verantwortlich];
        if (org && istEmail(org.email)) {
          var m = nachrichtAusVorlage(db, 'rueckzug', person, [t], {}, T.ctx);
          var n = T.put('nachrichten', {
            id: T.neueId(), person: org.id, kanal: 'email', anlass: 'rueckzug', betreff: m.betreff, text: m.text,
            termin: t.id, termine: [t.id], status: 'vorgemerkt', erstellt: T.jetzt, gesendet: '', fehler: '', erstelltVon: person.id
          });
          T.effekt({ typ: 'mail', nachricht: n.id, an: org.email, name: org.name, betreff: n.betreff, text: n.text });
        }
      } else {
        setzeEinsatzStatus(T, e, 'kann_nicht', person.id);
      }
    } else {
      throw IsFehler('ungueltig', 'Unbekannte Antwort.');
    }
    protokoll(T, 'Antwort: ' + EINSATZ_STATUS[e.status], 'Termin', t.id, person.name + (vorher !== e.status ? '' : '') + (e.kommentar ? ' – „' + e.kommentar + '“' : ''));
    return e;
  }

  AKTIONEN['team.antwort'] = function (T, p) {
    var actor = T.ctx.actor;
    pruefe(actor && actor.person && actor.person.aktiv !== false, 'verboten', 'Bitte anmelden.');
    var e = antwortVerarbeiten(T, actor.person, p.termin, p.antwort, p.kommentar, actor.einladung || null);
    return { id: e.id, status: e.status };
  };
  AKTIONEN['team.kommentar'] = function (T, p) {
    var actor = T.ctx.actor;
    pruefe(actor && actor.person, 'verboten', 'Bitte anmelden.');
    if (actor.einladung) pruefe(liste(actor.einladung.termine).indexOf(p.termin) >= 0, 'verboten', 'Nicht erlaubt.');
    var e = einsatzVon(T.db, p.termin, actor.person.id);
    pruefe(e, 'nicht_gefunden', 'Kein Einsatz gefunden.');
    e.kommentar = txt(p.kommentar, 500);
    T.put('einsaetze', e);
    return { ok: true };
  };

  // --- Materialien ----------------------------------------------------
  AKTIONEN['material.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var titel = txt(p.titel, 200);
    pruefe(titel, 'pflicht', 'Bitte einen Titel angeben.');
    var alt = p.id ? T.db.materialien[p.id] : null;
    pruefe(!p.id || alt, 'nicht_gefunden', 'Material nicht gefunden.');
    var team = p.team === true || p.team === 'true' || p.team === 'on';
    var warTeam = alt ? !!alt.team : null;
    var m = zuweisen(alt || { id: T.neueId(), erstellt: T.jetzt }, {
      titel: titel, beschreibung: txt(p.beschreibung, 2000), kategorie: txt(p.kategorie, 100),
      schlagwoerter: liste(p.schlagwoerter).map(function (s) { return txt(s, 40); }), team: team, geaendert: T.jetzt
    });
    T.put('materialien', m);
    if (p.formate !== undefined) {
      var sollFormate = liste(p.formate);
      werte(T.db.formate).forEach(function (f) {
        var hat = liste(f.materialien).indexOf(m.id) >= 0;
        var soll = sollFormate.indexOf(f.id) >= 0;
        if (hat !== soll) {
          f.materialien = soll ? liste(f.materialien).concat([m.id]) : liste(f.materialien).filter(function (x) { return x !== m.id; });
          T.put('formate', f);
        }
      });
    }
    if (warTeam === null || warTeam !== team) T.effekt({ typ: 'dateien.freigabe', material: m.id, team: team });
    protokoll(T, alt ? 'geändert' : 'angelegt', 'Material', m.id, m.titel);
    return { id: m.id };
  };
  AKTIONEN['material.loeschen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var m = T.db.materialien[p.id];
    pruefe(m, 'nicht_gefunden', 'Material nicht gefunden.');
    werte(T.db.formate).forEach(function (f) { if (liste(f.materialien).indexOf(m.id) >= 0) { f.materialien = liste(f.materialien).filter(function (x) { return x !== m.id; }); T.put('formate', f); } });
    werte(T.db.termine).forEach(function (t) { if (liste(t.materialien).indexOf(m.id) >= 0) { t.materialien = liste(t.materialien).filter(function (x) { return x !== m.id; }); T.put('termine', t); } });
    werte(T.db.projekte).forEach(function (pr) { if (liste(pr.materialien).indexOf(m.id) >= 0) { pr.materialien = liste(pr.materialien).filter(function (x) { return x !== m.id; }); T.put('projekte', pr); } });
    T.del('materialien', m.id);
    T.effekt({ typ: 'dateien.loeschen', material: m.id });
    protokoll(T, 'gelöscht', 'Material', m.id, m.titel);
    return { ok: true };
  };
  // Demo-Modus: Datei liegt im Browser (Server nutzt die Collection „dateien“)
  AKTIONEN['datei.hinzufuegen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    pruefe(T.ctx.demo, 'verboten', 'Nur im Demo-Modus.');
    var m = T.db.materialien[p.material];
    pruefe(m, 'nicht_gefunden', 'Material nicht gefunden.');
    var max = 0;
    werte(T.db.dateien).forEach(function (d) { if (d.material === m.id) max = Math.max(max, zahl(d.version)); });
    var d = T.put('dateien', { id: T.neueId(), material: m.id, version: max + 1, notiz: txt(p.notiz, 500), name: txt(p.name, 200), groesse: zahl(p.groesse), typ: txt(p.typ, 100), dataUrl: p.dataUrl || '', team: !!m.team, erstellt: T.jetzt });
    protokoll(T, 'neue Version', 'Material', m.id, m.titel + ' v' + d.version);
    return { id: d.id, version: d.version };
  };

  // --- Projekte & Aufgaben -------------------------------------------
  AKTIONEN['projekt.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var alt = p.id ? T.db.projekte[p.id] : null;
    pruefe(!p.id || alt, 'nicht_gefunden', 'Projekt nicht gefunden.');
    var name = txt(p.name !== undefined ? p.name : (alt && alt.name), 200);
    pruefe(name, 'pflicht', 'Bitte einen Projektnamen angeben.');
    var status = PROJEKT_STATUS[p.status] ? p.status : (alt ? alt.status : 'idee');
    var von = txt(p.von), bis = txt(p.bis);
    if (von) pruefe(istDatum(von), 'ungueltig', 'Ungültiges Startdatum.');
    if (bis) pruefe(istDatum(bis), 'ungueltig', 'Ungültiges Enddatum.');
    if (von && bis) pruefe(bis >= von, 'ungueltig', 'Das Ende liegt vor dem Beginn.');
    var pr = zuweisen(alt || { id: T.neueId(), erstellt: T.jetzt }, {
      name: name, beschreibung: txt(p.beschreibung !== undefined ? p.beschreibung : (alt && alt.beschreibung), 4000),
      verantwortlich: p.verantwortlich !== undefined ? p.verantwortlich : (alt ? alt.verantwortlich : ''),
      beteiligte: p.beteiligte !== undefined ? liste(p.beteiligte) : (alt ? alt.beteiligte : []),
      von: p.von !== undefined ? von : (alt ? alt.von : ''), bis: p.bis !== undefined ? bis : (alt ? alt.bis : ''),
      status: status, naechsteSchritte: txt(p.naechsteSchritte !== undefined ? p.naechsteSchritte : (alt && alt.naechsteSchritte), 4000),
      materialien: p.materialien !== undefined ? liste(p.materialien) : (alt ? liste(alt.materialien) : [])
    });
    T.put('projekte', pr);
    if (p.termine !== undefined) {
      var soll = liste(p.termine);
      werte(T.db.termine).forEach(function (t) {
        var ist = t.projekt === pr.id;
        var s = soll.indexOf(t.id) >= 0;
        if (ist !== s) { t.projekt = s ? pr.id : ''; T.put('termine', t); }
      });
    }
    protokoll(T, alt ? 'geändert' : 'angelegt', 'Projekt', pr.id, pr.name + ' (' + PROJEKT_STATUS[pr.status] + ')');
    return { id: pr.id };
  };
  AKTIONEN['projekt.loeschen'] = function (T, p) {
    nurOrg(T.ctx.actor);
    werte(T.db.aufgaben).forEach(function (a) { if (a.projekt === p.id) T.del('aufgaben', a.id); });
    werte(T.db.termine).forEach(function (t) { if (t.projekt === p.id) { t.projekt = ''; T.put('termine', t); } });
    T.del('projekte', p.id);
    protokoll(T, 'gelöscht', 'Projekt', p.id, '');
    return { ok: true };
  };
  AKTIONEN['aufgabe.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    pruefe(T.db.projekte[p.projekt], 'pflicht', 'Projekt nicht gefunden.');
    var titel = txt(p.titel, 300);
    pruefe(titel, 'pflicht', 'Bitte einen Titel angeben.');
    var faellig = txt(p.faellig);
    if (faellig) pruefe(istDatum(faellig), 'ungueltig', 'Ungültiges Fälligkeitsdatum.');
    var alt = p.id ? T.db.aufgaben[p.id] : null;
    var a = zuweisen(alt || { id: T.neueId(), erstellt: T.jetzt, kommentare: [], erledigt: false }, {
      projekt: p.projekt, titel: titel, zustaendig: p.zustaendig || '', faellig: faellig
    });
    if (p.erledigt !== undefined) a.erledigt = p.erledigt === true || p.erledigt === 'true';
    T.put('aufgaben', a);
    return { id: a.id };
  };
  AKTIONEN['aufgabe.loeschen'] = function (T, p) { nurOrg(T.ctx.actor); T.del('aufgaben', p.id); return { ok: true }; };
  AKTIONEN['aufgabe.erledigt'] = function (T, p) {
    var actor = T.ctx.actor;
    var a = T.db.aufgaben[p.id];
    pruefe(a, 'nicht_gefunden', 'Aufgabe nicht gefunden.');
    pruefe(istOrg(actor) || (actor.person && !actor.einladung && a.zustaendig === actor.person.id), 'verboten', 'Nur die zuständige Person oder die Organisation darf das.');
    a.erledigt = !!p.erledigt;
    a.erledigtAm = a.erledigt ? T.jetzt : '';
    T.put('aufgaben', a);
    return { ok: true };
  };
  AKTIONEN['aufgabe.kommentar'] = function (T, p) {
    var actor = T.ctx.actor;
    var a = T.db.aufgaben[p.id];
    pruefe(a, 'nicht_gefunden', 'Aufgabe nicht gefunden.');
    pruefe(istOrg(actor) || (actor.person && !actor.einladung && a.zustaendig === actor.person.id), 'verboten', 'Nicht erlaubt.');
    var text = txt(p.text, 1000);
    pruefe(text, 'pflicht', 'Bitte einen Text eingeben.');
    a.kommentare = (a.kommentare || []).concat([{ zeit: T.jetzt, person: actor.person.id, name: actor.person.name, text: text }]);
    T.put('aufgaben', a);
    return { ok: true };
  };

  AKTIONEN['einstellungen.speichern'] = function (T, p) {
    nurOrg(T.ctx.actor);
    var e = einstellungen(T.db);
    if (p.absender !== undefined) e.absender = txt(p.absender, 200);
    if (p.appName !== undefined) e.appName = txt(p.appName, 100) || 'InnoSchool';
    if (p.erinnerungTage !== undefined) e.erinnerungTage = Math.min(14, Math.max(0, zahl(p.erinnerungTage, 2)));
    if (p.unbesetztTage !== undefined) e.unbesetztTage = Math.min(60, Math.max(1, zahl(p.unbesetztTage, 14)));
    if (p.einladungTage !== undefined) e.einladungTage = Math.min(60, Math.max(1, zahl(p.einladungTage, 14)));
    if (p.sammelmail !== undefined) e.sammelmail = p.sammelmail === true || p.sammelmail === 'true';
    if (p.erinnerungen !== undefined) e.erinnerungen = p.erinnerungen === true || p.erinnerungen === 'true';
    if (p.vorlagen) {
      for (var k in p.vorlagen) {
        if (!STANDARD_VORLAGEN[k]) continue;
        var v = p.vorlagen[k] || {};
        e.vorlagen[k] = { betreff: txt(v.betreff, 300) || STANDARD_VORLAGEN[k].betreff, text: txt(v.text, 8000) || STANDARD_VORLAGEN[k].text };
      }
    }
    if (p.vorlageZuruecksetzen && STANDARD_VORLAGEN[p.vorlageZuruecksetzen]) e.vorlagen[p.vorlageZuruecksetzen] = kopie(STANDARD_VORLAGEN[p.vorlageZuruecksetzen]);
    e.id = 'app';
    T.put('einstellungen', e);
    return { ok: true };
  };

  // ------------------------------------------------------------------
  // Dispatcher
  // ------------------------------------------------------------------
  // ctx: { actor, jetzt (ISO), neueId(), zufall(n), appUrl, demo }
  // Namen, die jedes Objekt von Haus aus hat (constructor, toString, __proto__ …).
  // Sie dürfen weder als Aktion noch als Kennung oder Wert in den Nutzdaten vorkommen:
  // db.termine['constructor'] wäre sonst „vorhanden“ und Aktionen könnten interne Objekte liefern.
  var OBJEKT_NAMEN = Object.getOwnPropertyNames(Object.prototype);
  function pruefeNutzdaten(x, tiefe) {
    pruefe(tiefe <= 8, 'ungueltig', 'Die Eingabe ist zu stark verschachtelt.');
    if (typeof x === 'string') {
      pruefe(OBJEKT_NAMEN.indexOf(x) < 0, 'ungueltig', 'Ungültige Eingabe.');
    } else if (x && typeof x === 'object') {
      for (var k in x) {
        if (!Object.prototype.hasOwnProperty.call(x, k)) continue;
        pruefe(k !== '__proto__', 'ungueltig', 'Ungültige Eingabe.');
        pruefeNutzdaten(x[k], tiefe + 1);
      }
    }
  }

  function ausfuehren(db, aktion, nutzdaten, ctx) {
    var fn = Object.prototype.hasOwnProperty.call(AKTIONEN, aktion) ? AKTIONEN[aktion] : null;
    pruefe(typeof fn === 'function', 'unbekannt', 'Unbekannte Aktion.');
    pruefeNutzdaten(nutzdaten, 0);
    var T = hulle(db, ctx);
    var ergebnis = fn(T, nutzdaten || {});
    return { ergebnis: ergebnis || {}, effekte: T.effekte, aenderungen: T.aenderungen() };
  }

  // ------------------------------------------------------------------
  // Sichten (was jemand sehen darf)
  // ------------------------------------------------------------------
  function ohneGeheimnisse(db) {
    var k = kopie(db);
    for (var id in k.einladungen) { delete k.einladungen[id].tokenHash; }
    for (var pid in k.personen) { delete k.personen[pid].icsToken; }
    delete k.demoTokens;
    return k;
  }

  function terminFuerTeam(db, t, personId, mitDetails) {
    var s = schuleVon(db, t);
    var f = db.formate[t.format];
    var b = besetzungVon(db, t);
    var v = {
      id: t.id, titel: terminTitel(db, t), format: t.format, formatName: f ? f.name : '', datum: t.datum, beginn: t.beginn, ende: t.ende,
      ort: t.ort, schule: s ? s.name : '', klasse: t.klasse, teilnehmende: t.teilnehmende, benoetigt: b.benoetigt,
      bestaetigt: b.bestaetigt, frei: Math.max(0, b.benoetigt - b.bestaetigt), besetzung: b.status, status: t.status,
      hinweise: t.hinweise || ''
    };
    if (mitDetails) {
      var k = db.kontakte[t.kontakt];
      v.kontakt = k ? { name: k.name, funktion: k.funktion, telefon: k.telefon, email: k.email } : null;
      v.adresse = (s && s.adresse) || '';
      v.kollegen = einsaetzeZuTermin(db, t.id).filter(function (e) { return e.status === 'bestaetigt' && e.person !== personId; })
        .map(function (e) { var p = db.personen[e.person]; return p ? vorname(p.name) : ''; }).filter(Boolean);
      v.materialien = terminMaterialien(db, t).filter(function (id) { return db.materialien[id] && db.materialien[id].team; });
    }
    return v;
  }

  function zustand(db, actor, ctx) {
    ctx = ctx || {};
    if (istOrg(actor)) {
      var k = ohneGeheimnisse(db);
      k.rolle = 'organisation';
      k.ich = actor.person.id;
      k.konflikte = alleKonflikte(db);
      k.version = VERSION;
      k.meinIcsToken = actor.person.icsToken || '';
      return k;
    }
    pruefe(actor && actor.person && actor.person.aktiv !== false, 'verboten', 'Kein Zugriff.');
    var ich = actor.person;
    var heute = wienJetzt(ctx.jetzt).datum;
    var r = {
      rolle: 'team', version: VERSION, ich: ich.id,
      personen: {}, termine: {}, einsaetze: {}, ausschreibungen: {}, formate: {}, materialien: {}, dateien: {},
      projekte: {}, aufgaben: {}, einstellungen: { app: { appName: einstellungen(db).appName } }
    };
    r.personen[ich.id] = { id: ich.id, name: ich.name, email: ich.email, telefon: ich.telefon, rolle: ich.rolle, kanal: ich.kanal, aktiv: ich.aktiv, formate: ich.formate };
    werte(db.einsaetze).forEach(function (e) {
      if (e.person !== ich.id) return;
      var t = db.termine[e.termin];
      if (!t) return;
      r.einsaetze[e.id] = { id: e.id, termin: e.termin, person: e.person, status: e.status, kommentar: e.kommentar, ausschreibung: e.ausschreibung, quelle: e.quelle };
      r.termine[t.id] = terminFuerTeam(db, t, ich.id, e.status === 'bestaetigt');
      var a = db.ausschreibungen[e.ausschreibung];
      if (a) r.ausschreibungen[a.id] = { id: a.id, frist: a.frist, modus: a.modus };
    });
    werte(db.formate).forEach(function (f) { r.formate[f.id] = { id: f.id, name: f.name, dauerMin: f.dauerMin }; });
    werte(db.materialien).forEach(function (m) {
      if (!m.team) return;
      r.materialien[m.id] = { id: m.id, titel: m.titel, beschreibung: m.beschreibung, kategorie: m.kategorie, schlagwoerter: m.schlagwoerter, team: true };
    });
    werte(db.formate).forEach(function (f) { if (r.formate[f.id]) r.formate[f.id].materialien = liste(f.materialien).filter(function (id) { return r.materialien[id]; }); });
    werte(db.dateien).forEach(function (d) { if (r.materialien[d.material]) r.dateien[d.id] = zuweisen({}, d); });
    werte(db.projekte).forEach(function (pr) {
      if (pr.verantwortlich !== ich.id && liste(pr.beteiligte).indexOf(ich.id) < 0) return;
      r.projekte[pr.id] = { id: pr.id, name: pr.name, beschreibung: pr.beschreibung, status: pr.status, von: pr.von, bis: pr.bis, naechsteSchritte: pr.naechsteSchritte };
    });
    werte(db.aufgaben).forEach(function (a) {
      if (a.zustaendig !== ich.id) return;
      r.aufgaben[a.id] = kopie(a);
      var pr = db.projekte[a.projekt];
      r.aufgaben[a.id].projektName = pr ? pr.name : '';
    });
    r.heute = heute;
    r.meinIcsToken = ich.icsToken || '';
    return r;
  }

  // Ansicht über persönlichen Link (ohne Anmeldung)
  function einladungFinden(db, token, jetzt) {
    if (!token || String(token).length < 16) return null;
    var h = sha256(String(token));
    var gefunden = null;
    werte(db.einladungen).forEach(function (e) { if (e.tokenHash === h) gefunden = e; });
    if (!gefunden) return null;
    var heute = wienJetzt(jetzt).datum;
    if (gefunden.gueltigBis && gefunden.gueltigBis < heute) return { abgelaufen: true, einladung: gefunden };
    var p = db.personen[gefunden.person];
    if (!p || p.aktiv === false) return null;
    return { einladung: gefunden, person: p };
  }
  function einladungAnsicht(db, token, ctx) {
    var f = einladungFinden(db, token, ctx.jetzt);
    pruefe(f, 'link_ungueltig', 'Dieser Link ist ungültig oder wurde ersetzt. Bitte melde dich bei der Organisation oder in der App an.');
    pruefe(!f.abgelaufen, 'link_abgelaufen', 'Dieser Link ist abgelaufen. Du kannst dich in der App anmelden, um offene Workshops zu sehen.');
    var e = f.einladung;
    var a = db.ausschreibungen[e.ausschreibung];
    var absender = a ? db.personen[a.erstelltVon] : null;
    var heute = wienJetzt(ctx.jetzt).datum;
    var termine = liste(e.termine).map(function (id) { return db.termine[id]; }).filter(Boolean).map(function (t) {
      var v = terminFuerTeam(db, t, f.person.id, false);
      var mein = einsatzVon(db, t.id, f.person.id);
      v.meinStatus = mein ? mein.status : '';
      v.kommentar = mein ? mein.kommentar : '';
      v.vorbei = t.datum < heute;
      return v;
    });
    termine.sort(function (x, y) { return (x.datum + x.beginn) < (y.datum + y.beginn) ? -1 : 1; });
    return {
      art: e.art, vorname: vorname(f.person.name), frist: a ? a.frist : '', modus: a ? a.modus : 'interesse',
      absender: absender ? vorname(absender.name) : (einstellungen(db).absender || ''), termine: termine,
      appName: einstellungen(db).appName
    };
  }
  function einladungGeoeffnet(T, token) {
    var f = einladungFinden(T.db, token, T.jetzt);
    if (f && f.einladung && !f.abgelaufen && !f.einladung.geoeffnet) {
      f.einladung.geoeffnet = T.jetzt;
      T.put('einladungen', f.einladung);
    }
  }
  function actorAusEinladung(db, token, jetzt) {
    var f = einladungFinden(db, token, jetzt);
    pruefe(f && !f.abgelaufen, 'link_ungueltig', 'Dieser Link ist ungültig oder abgelaufen.');
    return { person: f.person, einladung: f.einladung };
  }

  // ------------------------------------------------------------------
  // Tägliche Automatisierung (Erinnerungen, Sammelmail)
  // ------------------------------------------------------------------
  function taeglich(db, ctx) {
    var T = hulle(db, ctx);
    var e = einstellungen(db);
    var heute = wienJetzt(T.jetzt).datum;
    var erinnert = 0, sammel = 0;
    if (e.erinnerungen !== false && zahl(e.erinnerungTage, 2) > 0) {
      var ziel = plusTage(heute, zahl(e.erinnerungTage, 2));
      werte(db.einsaetze).forEach(function (es) {
        if (es.status !== 'bestaetigt' || es.erinnert) return;
        var t = db.termine[es.termin];
        if (!t || t.status === 'abgesagt' || t.datum > ziel || t.datum < heute) return;
        var p = db.personen[es.person];
        if (!p || p.aktiv === false || !istEmail(p.email)) return;
        var m = nachrichtAusVorlage(db, 'erinnerung_einsatz', p, [t], {}, T.ctx);
        var n = T.put('nachrichten', { id: T.neueId(), person: p.id, kanal: 'email', anlass: 'erinnerung_einsatz', betreff: m.betreff, text: m.text, termin: t.id, termine: [t.id], status: 'vorgemerkt', erstellt: T.jetzt, gesendet: '', fehler: '', erstelltVon: '' });
        T.effekt({ typ: 'mail', nachricht: n.id, an: p.email, name: p.name, betreff: n.betreff, text: n.text });
        es.erinnert = T.jetzt;
        T.put('einsaetze', es);
        erinnert++;
      });
    }
    if (e.sammelmail !== false) {
      var bis = plusTage(heute, zahl(e.unbesetztTage, 14));
      var offen = werte(db.termine).filter(function (t) { return t.status !== 'abgesagt' && t.datum >= heute && t.datum <= bis && besetzungVon(db, t).fehlt > 0; })
        .sort(function (a, b) { return (a.datum + a.beginn) < (b.datum + b.beginn) ? -1 : 1; });
      if (offen.length) {
        werte(db.personen).forEach(function (p) {
          if (p.rolle !== 'organisation' || p.aktiv === false || !istEmail(p.email)) return;
          var m = nachrichtAusVorlage(db, 'sammelmail', p, offen, { anzahl: String(offen.length), tage: String(zahl(e.unbesetztTage, 14)) }, T.ctx);
          m.text = m.text.split('\n').map(function (z) {
            var tr = null;
            offen.forEach(function (t) { if (z === terminZeile(db, t)) tr = t; });
            if (!tr) return z;
            var b = besetzungVon(db, tr);
            return z + ' – ' + b.bestaetigt + '/' + b.benoetigt;
          }).join('\n');
          var n = T.put('nachrichten', { id: T.neueId(), person: p.id, kanal: 'email', anlass: 'sammelmail', betreff: m.betreff, text: m.text, termin: '', termine: offen.map(function (t) { return t.id; }), status: 'vorgemerkt', erstellt: T.jetzt, gesendet: '', fehler: '', erstelltVon: '' });
          T.effekt({ typ: 'mail', nachricht: n.id, an: p.email, name: p.name, betreff: n.betreff, text: n.text });
          sammel++;
        });
      }
    }
    // alte Einladungen aufräumen (länger als 60 Tage abgelaufen)
    werte(db.einladungen).forEach(function (ein) {
      if (ein.gueltigBis && tageZwischen(ein.gueltigBis, heute) > 60) T.del('einladungen', ein.id);
    });
    // Verlauf begrenzen: Protokoll und Nachrichten nach 400 Tagen entfernen.
    // Das hält die App schnell (jede Anfrage lädt alle Einträge) und dient der Datensparsamkeit.
    var grenze = plusTage(heute, -400);
    werte(db.protokoll).forEach(function (x) { if (x.zeit && String(x.zeit).slice(0, 10) < grenze) T.del('protokoll', x.id); });
    werte(db.nachrichten).forEach(function (x) { if (x.erstellt && String(x.erstellt).slice(0, 10) < grenze) T.del('nachrichten', x.id); });
    return { ergebnis: { erinnert: erinnert, sammelmails: sammel }, effekte: T.effekte, aenderungen: T.aenderungen() };
  }

  // ------------------------------------------------------------------
  // Kalender-Abo (iCalendar) für eine Person
  // ------------------------------------------------------------------
  function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function icsFuer(db, personId, jetzt) {
    var zeilen = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//InnoSchool//Einsatzplanung//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:InnoSchool Einsätze', 'X-WR-TIMEZONE:Europe/Vienna',
      'BEGIN:VTIMEZONE', 'TZID:Europe/Vienna',
      'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
      'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
      'END:VTIMEZONE'];
    var stempel = String(jetzt || new Date().toISOString()).replace(/[-:]/g, '').replace(/\.\d+/, '');
    werte(db.einsaetze).forEach(function (e) {
      if (e.person !== personId || e.status !== 'bestaetigt') return;
      var t = db.termine[e.termin];
      if (!t) return;
      var s = schuleVon(db, t);
      var d = t.datum.replace(/-/g, '');
      zeilen.push('BEGIN:VEVENT', 'UID:' + e.id + '@innoschool', 'DTSTAMP:' + stempel,
        'DTSTART;TZID=Europe/Vienna:' + d + 'T' + t.beginn.replace(':', '') + '00',
        'DTEND;TZID=Europe/Vienna:' + d + 'T' + t.ende.replace(':', '') + '00',
        'SUMMARY:' + icsEscape(terminTitel(db, t)),
        'LOCATION:' + icsEscape(t.ort || (s && s.adresse) || ''),
        'DESCRIPTION:' + icsEscape((t.hinweise || '') + (t.klasse ? '\nKlasse: ' + t.klasse : '')),
        'STATUS:' + (t.status === 'abgesagt' ? 'CANCELLED' : 'CONFIRMED'),
        'END:VEVENT');
    });
    zeilen.push('END:VCALENDAR');
    return zeilen.map(function (z) {
      // Zeilen auf 75 Oktette falten (vereinfacht nach Zeichen)
      var out = [];
      while (z.length > 74) { out.push(z.slice(0, 74)); z = ' ' + z.slice(74); }
      out.push(z);
      return out.join('\r\n');
    }).join('\r\n') + '\r\n';
  }
  function personNachIcsToken(db, token) {
    if (!token || String(token).length < 16) return null;
    var r = null;
    werte(db.personen).forEach(function (p) { if (p.icsToken && p.icsToken === token && p.aktiv !== false) r = p; });
    return r;
  }

  // ------------------------------------------------------------------
  // Ersteinrichtung & Demo-Daten
  // ------------------------------------------------------------------
  function ersteinrichtung(db, p, ctx) {
    var hatOrg = werte(db.personen).some(function (x) { return x.rolle === 'organisation'; });
    pruefe(!hatOrg, 'schon_eingerichtet', 'Die Anwendung ist bereits eingerichtet.');
    var T = hulle(db, ctx);
    var name = txt(p.name, 200), email = txt(p.email, 200).toLowerCase();
    pruefe(name && istEmail(email), 'pflicht', 'Bitte Name und gültige E-Mail-Adresse angeben.');
    var person = T.put('personen', { id: T.neueId(), name: name, email: email, telefon: '', rolle: 'organisation', kanal: 'email', aktiv: true, formate: [], notiz: '', erstellt: T.jetzt, icsToken: ctx.zufall(24) });
    var e = einstellungen(db);
    if (p.appUrl) e.appUrl = txt(p.appUrl, 300);
    T.put('einstellungen', e);
    if (!werte(db.formate).length) {
      T.put('formate', { id: T.neueId(), name: 'KI verstehen statt nur benutzen', dauerMin: 200, teamgroesse: 2, beschreibung: '3–4 Unterrichtseinheiten, Oberstufe', materialien: [] });
    }
    return { ergebnis: { id: person.id }, effekte: T.effekte, aenderungen: T.aenderungen() };
  }

  function demoDaten(heute, ctx) {
    var db = leereDb();
    var T = hulle(db, ctx);
    function id() { return ctx.neueId(); }
    // Beispieldaten beginnen am nächsten Montag (heute, falls Montag), damit sie in der Zukunft liegen
    var montag = montagDerWoche(heute);
    if (montag < heute) montag = plusTage(montag, 7);
    function tag(n) { return plusTage(montag, n); }
    var P = {};
    [['anna', 'Anna Berger', 'anna@innoschool.example', '+43 660 1000001', 'organisation', 'email'],
      ['markus', 'Markus Huber', 'markus@innoschool.example', '+43 660 1000002', 'organisation', 'email'],
      ['lea', 'Lea Wagner', 'lea@innoschool.example', '+43 660 1000003', 'team', 'email'],
      ['jonas', 'Jonas Gruber', 'jonas@innoschool.example', '+43 660 1000004', 'team', 'email'],
      ['mira', 'Mira Steiner', 'mira@innoschool.example', '+43 660 1000005', 'team', 'email'],
      ['tobias', 'Tobias Reiter', 'tobias@innoschool.example', '+43 660 1000006', 'team', 'whatsapp'],
      ['sara', 'Sara Brunner', 'sara@innoschool.example', '+43 660 1000007', 'team', 'whatsapp'],
      ['fabian', 'Felix Kern', 'felix@innoschool.example', '+43 660 1000008', 'team', 'email']
    ].forEach(function (r) {
      P[r[0]] = T.put('personen', { id: id(), name: r[1], email: r[2], telefon: r[3], rolle: r[4], kanal: r[5], aktiv: true, formate: [], notiz: '', erstellt: T.jetzt, icsToken: ctx.zufall(24) });
    });
    var F = {};
    F.ki = T.put('formate', { id: id(), name: 'KI verstehen statt nur benutzen', dauerMin: 200, teamgroesse: 2, beschreibung: 'Oberstufe, 3–4 Unterrichtseinheiten, viele Live-Demos.', materialien: [] });
    F.ideen = T.put('formate', { id: id(), name: 'Ideen-Sprint', dauerMin: 150, teamgroesse: 2, beschreibung: 'Von der Idee zum ersten Prototyp in einem Vormittag.', materialien: [] });
    F.bm = T.put('formate', { id: id(), name: 'Business-Model-Workshop', dauerMin: 180, teamgroesse: 2, beschreibung: 'Geschäftsmodelle mit dem Business Model Canvas entwickeln.', materialien: [] });
    P.lea.formate = [F.ki.id, F.ideen.id]; P.jonas.formate = [F.ki.id, F.bm.id]; P.mira.formate = [F.ki.id, F.ideen.id, F.bm.id];
    P.tobias.formate = [F.ideen.id]; P.sara.formate = [F.bm.id]; P.fabian.formate = [F.ki.id];
    var S = {};
    [['lind', 'BG Lindenhof', 'AHS', 'Lindenhofstraße 3, 8010 Graz'], ['htl', 'HTL Am Kanal', 'BHS', 'Kanalweg 20, 8020 Graz'],
      ['borg', 'BORG Sonnenhang', 'AHS', 'Sonnenhangweg 12, 8020 Graz'], ['ms', 'MS Birkengasse', 'MS', 'Birkengasse 5, 8051 Graz'],
      ['hlw', 'HLW Am Teich', 'BHS', 'Teichstraße 8, 8045 Graz']].forEach(function (r) {
      S[r[0]] = T.put('schulen', { id: id(), name: r[1], typ: r[2], adresse: r[3], notizen: '', erstellt: T.jetzt });
    });
    var K = {};
    K.lind = T.put('kontakte', { id: id(), schule: S.lind.id, name: 'Mag. Eva Huber', funktion: 'Informatik', email: 'eva.huber@schule.example', telefon: '+43 316 000001' });
    K.htl = T.put('kontakte', { id: id(), schule: S.htl.id, name: 'DI Peter Lang', funktion: 'Abteilungsvorstand', email: 'p.lang@schule.example', telefon: '+43 316 000002' });
    K.borg = T.put('kontakte', { id: id(), schule: S.borg.id, name: 'Mag. Petra Lehner', funktion: 'Klassenvorständin 6A', email: 'p.lehner@schule.example', telefon: '+43 316 000003' });
    K.ms = T.put('kontakte', { id: id(), schule: S.ms.id, name: 'Martin Koch, BEd', funktion: 'Direktor', email: 'direktion@schule.example', telefon: '+43 316 000004' });
    K.hlw = T.put('kontakte', { id: id(), schule: S.hlw.id, name: 'Mag. Julia Fuchs', funktion: 'Entrepreneurship', email: 'j.fuchs@schule.example', telefon: '+43 316 000005' });
    var M = {};
    M.kiFolien = T.put('materialien', { id: id(), titel: 'Folien KI verstehen', beschreibung: 'Hauptfoliensatz mit Live-Demo-Ablauf.', kategorie: 'KI verstehen statt nur benutzen', schlagwoerter: ['Präsentation', 'KI'], team: true, erstellt: T.jetzt });
    M.kiAblauf = T.put('materialien', { id: id(), titel: 'Ablaufplan KI-Workshop (4 UE)', beschreibung: 'Minutenplan mit Pausen und Varianten für 3 UE.', kategorie: 'KI verstehen statt nur benutzen', schlagwoerter: ['Ablaufplan'], team: true, erstellt: T.jetzt });
    M.bmCanvas = T.put('materialien', { id: id(), titel: 'Arbeitsblatt Business Model Canvas', beschreibung: 'A3-Vorlage zum Ausdrucken.', kategorie: 'Business-Model-Workshop', schlagwoerter: ['Arbeitsblatt', 'Canvas'], team: true, erstellt: T.jetzt });
    M.ideenKarten = T.put('materialien', { id: id(), titel: 'Ideenkarten Ideen-Sprint', beschreibung: 'Kartenset für die Ideenphase.', kategorie: 'Ideen-Sprint', schlagwoerter: ['Arbeitsblatt', 'Kreativität'], team: true, erstellt: T.jetzt });
    M.kalkulation = T.put('materialien', { id: id(), titel: 'Interne Kalkulation Workshops', beschreibung: 'Nur für die Organisation.', kategorie: 'Organisation', schlagwoerter: ['intern'], team: false, erstellt: T.jetzt });
    F.ki.materialien = [M.kiFolien.id, M.kiAblauf.id]; F.bm.materialien = [M.bmCanvas.id]; F.ideen.materialien = [M.ideenKarten.id];
    [M.kiFolien, M.kiAblauf, M.bmCanvas, M.ideenKarten, M.kalkulation].forEach(function (m, i) {
      var inhalt = 'Demo-Datei: ' + m.titel + '\n\nIm Echtbetrieb liegt hier die hochgeladene Datei.';
      T.put('dateien', { id: id(), material: m.id, version: i === 0 ? 4 : 1, notiz: i === 0 ? 'Neue Demo-Folien' : '', name: m.titel.replace(/[^\wäöüÄÖÜß-]+/g, '-') + '.txt', groesse: inhalt.length, typ: 'text/plain', dataUrl: 'data:text/plain;charset=utf-8,' + encodeURIComponent(inhalt), team: m.team, erstellt: T.jetzt });
    });
    var PR = {};
    PR.pilot = T.put('projekte', { id: id(), name: 'Pilotreihe KI-Workshops', beschreibung: 'Erste Reihe an fünf Grazer Schulen, danach Auswertung.', verantwortlich: P.anna.id, beteiligte: [P.fabian.id, P.lea.id], von: tag(-14), bis: tag(60), status: 'in_arbeit', naechsteSchritte: 'Feedbackbogen fertigstellen, Termine für Februar anfragen.', materialien: [M.kiAblauf.id], erstellt: T.jetzt });
    PR.partner = T.put('projekte', { id: id(), name: 'Schulpartnerschaften 2027', beschreibung: 'Feste Partnerschulen mit zwei Workshops pro Jahr.', verantwortlich: P.markus.id, beteiligte: [P.mira.id], von: tag(30), bis: tag(200), status: 'geplant', naechsteSchritte: 'Liste der Wunschschulen abstimmen.', materialien: [], erstellt: T.jetzt });
    PR.idee = T.put('projekte', { id: id(), name: 'Workshop für Lehrkräfte', beschreibung: 'KI-Grundlagen als Fortbildung.', verantwortlich: P.anna.id, beteiligte: [], von: '', bis: '', status: 'idee', naechsteSchritte: '', materialien: [], erstellt: T.jetzt });
    T.put('aufgaben', { id: id(), projekt: PR.pilot.id, titel: 'Feedbackbögen auswerten', zustaendig: P.lea.id, faellig: tag(4), erledigt: false, kommentare: [], erstellt: T.jetzt });
    T.put('aufgaben', { id: id(), projekt: PR.pilot.id, titel: 'Feedbackbogen fertigstellen', zustaendig: P.fabian.id, faellig: tag(3), erledigt: false, kommentare: [], erstellt: T.jetzt });
    T.put('aufgaben', { id: id(), projekt: PR.partner.id, titel: 'Schulliste abstimmen', zustaendig: P.markus.id, faellig: tag(11), erledigt: false, kommentare: [], erstellt: T.jetzt });

    function termin(schule, kontakt, format, d, beginn, ende, klasse, benoetigt, teil, extra) {
      var b = T.put('buchungen', { id: id(), schule: schule.id, kontakt: kontakt.id, verantwortlich: P.anna.id, projekt: format === F.ki ? PR.pilot.id : '', notizen: '', erstellt: T.jetzt });
      return T.put('termine', zuweisen({
        id: id(), buchung: b.id, titel: '', format: format.id, datum: d, beginn: beginn, ende: ende, ort: schule.adresse, kontakt: kontakt.id,
        klasse: klasse, teilnehmende: teil, benoetigt: benoetigt, hinweise: 'Treffpunkt 20 Minuten vorher im Sekretariat.', notizIntern: '',
        verantwortlich: P.anna.id, projekt: format === F.ki ? PR.pilot.id : '', materialien: [], status: 'geplant', version: 1, erstellt: T.jetzt,
        besetzung: 'nicht_ausgeschrieben', bestaetigt: 0
      }, extra || {}));
    }
    function setze(t, person, status, quelle, kommentar) {
      var e = einsatzAnlegen(T, t.id, person.id, status, quelle || 'ausschreibung', '');
      if (kommentar) { e.kommentar = kommentar; T.put('einsaetze', e); }
      return e;
    }
    var t1 = termin(S.lind, K.lind, F.ki, tag(1), '08:00', '11:20', '7B', 2, 23);
    setze(t1, P.lea, 'bestaetigt'); setze(t1, P.fabian, 'bestaetigt');
    var t2 = termin(S.htl, K.htl, F.ideen, tag(2), '09:00', '12:00', '4AHIT', 2, 26);
    setze(t2, P.fabian, 'bestaetigt'); setze(t2, P.tobias, 'eingeladen');
    var t3 = termin(S.borg, K.borg, F.bm, tag(3), '10:00', '13:00', '6A', 2, 24, { hinweise: 'Treffpunkt 09:40 im Sekretariat. Beamer mit HDMI vorhanden.' });
    setze(t3, P.lea, 'interessiert', 'ausschreibung', 'Kann ab 9:30 dort sein.'); setze(t3, P.jonas, 'interessiert');
    setze(t3, P.mira, 'eingeladen'); setze(t3, P.tobias, 'eingeladen'); setze(t3, P.sara, 'kann_nicht', 'ausschreibung', 'Habe an dem Tag eine Prüfung.');
    var t3b = termin(S.htl, K.htl, F.ki, tag(3), '11:30', '14:30', '3AHIT', 2, 25);
    setze(t3b, P.jonas, 'bestaetigt'); setze(t3b, P.tobias, 'bestaetigt');
    termin(S.ms, K.ms, F.ideen, tag(4), '08:00', '10:30', '4B', 1, 21);
    var t5 = termin(S.hlw, K.hlw, F.ki, tag(7), '09:00', '12:20', '3AK', 2, 28);
    setze(t5, P.mira, 'bestaetigt'); setze(t5, P.fabian, 'bestaetigt');
    var t6 = termin(S.lind, K.lind, F.ki, tag(9), '08:00', '11:20', '7C', 2, 22);
    setze(t6, P.lea, 'bestaetigt'); setze(t6, P.mira, 'zurueckgezogen');
    var t7 = termin(S.htl, K.htl, F.ideen, tag(10), '09:00', '12:00', '4BHIT', 2, 27);
    setze(t7, P.mira, 'zugeteilt', 'zuteilung');
    termin(S.ms, K.ms, F.ideen, tag(11), '08:00', '10:30', '3B', 1, 19, { status: 'abgesagt', absagegrund: 'Schulveranstaltung verschoben.', besetzung: 'abgesagt' });
    termin(S.borg, K.borg, F.bm, tag(14), '10:00', '13:00', '7A', 2, 24);
    var t10 = termin(S.hlw, K.hlw, F.ideen, tag(15), '09:00', '11:30', '4AK', 2, 25);
    setze(t10, P.lea, 'bestaetigt'); setze(t10, P.tobias, 'bestaetigt');
    var t11 = termin(S.lind, K.lind, F.ki, tag(16), '08:00', '11:20', '8A', 2, 20);
    setze(t11, P.jonas, 'bestaetigt'); setze(t11, P.fabian, 'bestaetigt');
    var t12 = termin(S.borg, K.borg, F.bm, tag(18), '10:00', '13:00', '6B', 2, 23);
    setze(t12, P.sara, 'bestaetigt');
    termin(S.htl, K.htl, F.ki, tag(21), '09:00', '12:20', '5AHIT', 2, 26);
    // vergangener Termin
    var tv = termin(S.hlw, K.hlw, F.bm, tag(-5), '09:00', '12:00', '5AK', 2, 24);
    setze(tv, P.jonas, 'bestaetigt'); setze(tv, P.sara, 'bestaetigt');
    werte(db.termine).forEach(function (t) { besetzungAktualisieren(T, t.id); });
    var e = einstellungen(db);
    e.absender = 'Anna';
    T.put('einstellungen', e);
    T.put('protokoll', { id: id(), zeit: T.jetzt, person: P.anna.id, personName: P.anna.name, aktion: 'angelegt', objekt: 'Demo', objektId: '', text: 'Demo-Daten erzeugt' });
    return db;
  }

  var L = {
    VERSION: VERSION, TYPEN: TYPEN, EINSATZ_STATUS: EINSATZ_STATUS, AKTIVE_EINSATZ_STATUS: AKTIVE_EINSATZ_STATUS,
    BESETZUNG: BESETZUNG, PROJEKT_STATUS: PROJEKT_STATUS, MONATE: MONATE, WOCHENTAGE: WOCHENTAGE, WOCHENTAGE_LANG: WOCHENTAGE_LANG,
    STANDARD_VORLAGEN: STANDARD_VORLAGEN, AKTIONEN: AKTIONEN,
    IsFehler: IsFehler, kopie: kopie, werte: werte, zuweisen: zuweisen, liste: liste, vorname: vorname, istEmail: istEmail,
    istDatum: istDatum, istZeit: istZeit, minuten: minuten, zeitAusMinuten: zeitAusMinuten,
    wienJetzt: wienJetzt, plusTage: plusTage, tageZwischen: tageZwischen, wochentagIndex: wochentagIndex, montagDerWoche: montagDerWoche,
    fmtDatum: fmtDatum, fmtMonat: fmtMonat, fmtZeitstempel: fmtZeitstempel, feiertage: feiertage, feiertag: feiertag, ostersonntag: ostersonntag,
    sha256: sha256, leereDb: leereDb, einstellungen: einstellungen, standardEinstellungen: standardEinstellungen,
    besetzungVon: besetzungVon, konflikteFuer: konflikteFuer, alleKonflikte: alleKonflikte, einsatzVon: einsatzVon,
    einsaetzeZuTermin: einsaetzeZuTermin, terminMaterialien: terminMaterialien, aktuelleDatei: aktuelleDatei, schuleVon: schuleVon,
    terminTitel: terminTitel, terminZeile: terminZeile, nachrichtAusVorlage: nachrichtAusVorlage, waLink: waLink, gruppenText: gruppenText,
    ausfuehren: ausfuehren, zustand: zustand, einladungAnsicht: einladungAnsicht, einladungGeoeffnet: function (db, token, ctx) {
      var T = hulle(db, ctx); einladungGeoeffnet(T, token); return { effekte: T.effekte, aenderungen: T.aenderungen() };
    },
    actorAusEinladung: actorAusEinladung, taeglich: taeglich, icsFuer: icsFuer, personNachIcsToken: personNachIcsToken,
    ersteinrichtung: ersteinrichtung, demoDaten: demoDaten, istOrg: istOrg, linkFuer: linkFuer
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else root.ISLogic = L;
})(this);
