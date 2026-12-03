/* InnoSchool – Excel-Export (.xlsx) ohne Fremdbibliothek.
   Baut das Layout der bisherigen Tabelle „Workshop Termine“ nach (Kopfzeile, Monats-Trennzeilen, ABGESAGT in Rot)
   und ein zweites Blatt „Initiativen“ aus den Projekten. Läuft im Browser und in Node (für Tests). */
var XLSX_EXPORT = (function () {
  'use strict';

  /* ---------- ZIP (ohne Kompression) ---------- */
  var CRC = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    return new Uint8Array(Buffer.from(s, 'utf8'));
  }
  function zip(dateien) {
    var teile = [], zentral = [], pos = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    dateien.forEach(function (d) {
      var name = utf8(d.name), daten = utf8(d.inhalt), crc = crc32(daten);
      var kopf = [].concat(u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(daten.length), u32(daten.length), u16(name.length), u16(0));
      teile.push(new Uint8Array(kopf), name, daten);
      zentral.push({ kopf: [].concat(u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0x21), u32(crc), u32(daten.length), u32(daten.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(pos)), name: name });
      pos += kopf.length + name.length + daten.length;
    });
    var start = pos, groesse = 0;
    zentral.forEach(function (z) { teile.push(new Uint8Array(z.kopf), z.name); groesse += z.kopf.length + z.name.length; });
    teile.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(zentral.length), u16(zentral.length), u32(groesse), u32(start), u16(0))));
    var gesamt = teile.reduce(function (a, b) { return a + b.length; }, 0), out = new Uint8Array(gesamt), o = 0;
    teile.forEach(function (t) { out.set(t, o); o += t.length; });
    return out;
  }

  /* ---------- Tabellen-XML ---------- */
  function x(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function spalte(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function zelle(c, r, wert, stil) {
    var ref = spalte(c) + r;
    if (wert === null || wert === undefined || wert === '') return '<c r="' + ref + '" s="' + stil + '"/>';
    if (typeof wert === 'number') return '<c r="' + ref + '" s="' + stil + '"><v>' + wert + '</v></c>';
    return '<c r="' + ref + '" s="' + stil + '" t="inlineStr"><is><t xml:space="preserve">' + x(wert) + '</t></is></c>';
  }
  function datumSeriell(d) { var t = d.split('-'); return Date.UTC(+t[0], +t[1] - 1, +t[2]) / 86400000 + 25569; }
  function hoehe(werte, breiten) {
    // Zeilenhöhe grob schätzen: Zeilenumbrüche + umgebrochene Länge je Spalte
    var zeilen = 1;
    werte.forEach(function (w, i) {
      if (typeof w !== 'string' || !breiten[i]) return;
      var z = 0; w.split('\n').forEach(function (teil) { z += Math.max(1, Math.ceil(teil.length / (breiten[i] * 1.05))); });
      zeilen = Math.max(zeilen, z);
    });
    return Math.max(39.95, zeilen * 15 + 9);
  }

  var STIL = { titel: 1, unter: 2, kopf: 3, kopfL: 4, kopfR: 5, monat: 6, datum: 7, abgesagt: 8, zelle: 9, zelleR: 10, leer: 11, text: 12, textFett: 13, zelleL: 14 };
  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="6">' +
      '<font><sz val="11"/><color theme="1"/><name val="Aptos Narrow"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color theme="1"/><name val="Aptos Narrow"/><family val="2"/></font>' +
      '<font><b/><sz val="18"/><color theme="1"/><name val="Aptos Narrow"/><family val="2"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFF0000"/><name val="Aptos Narrow"/><family val="2"/></font>' +
      '<font><b/><sz val="16"/><color rgb="FF145F82"/><name val="Aptos Narrow"/><family val="2"/></font>' +
      '<font><i/><sz val="10"/><color rgb="FF7F7F7F"/><name val="Aptos Narrow"/><family val="2"/></font>' +
    '</fonts>' +
    '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFD0DFE6"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFAEAEAE"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="8">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>' +
      '<border><left style="medium"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>' +
      '<border><left style="thin"><color auto="1"/></left><right style="medium"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>' +
      '<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="medium"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border>' +
      '<border><left style="medium"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="medium"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border>' +
      '<border><left style="thin"><color auto="1"/></left><right style="medium"><color auto="1"/></right><top style="medium"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border>' +
      '<border><left style="medium"><color auto="1"/></left><right style="medium"><color auto="1"/></right><top style="medium"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="15">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="5" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="6" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="3" borderId="7" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="14" fontId="1" fillId="2" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>' +
    '</cellXfs><cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function blatt(zeilenXml, spalten, merges, extras) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView workbookViewId="0" zoomScale="90" zoomScaleNormal="90">' + (extras.fixiert ? '<pane ySplit="' + extras.fixiert + '" topLeftCell="A' + (extras.fixiert + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="B' + (extras.fixiert + 1) + '" sqref="B' + (extras.fixiert + 1) + '"/>' : '') + '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/>' +
      '<cols>' + spalten.map(function (b, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + b + '" customWidth="1"/>'; }).join('') + '</cols>' +
      '<sheetData>' + zeilenXml + '</sheetData>' +
      (extras.filter ? '<autoFilter ref="' + extras.filter + '"/>' : '') +
      (merges.length ? '<mergeCells count="' + merges.length + '">' + merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
      '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
      '</worksheet>';
  }
  function zeile(r, zellen, hoeheWert) { return '<row r="' + r + '"' + (hoeheWert ? ' ht="' + hoeheWert.toFixed(2) + '" customHeight="1"' : '') + '>' + zellen.join('') + '</row>'; }

  function terminBlatt(daten, info) {
    var spalten = [9.14, 18.83, 17.08, 36.59, 17.08, 16.5, 22, 26, 45.7, 36.59, 13.4, 39.8, 4, 40, 18, 10, 40];
    var kopf = ['Datum Workshop', 'Uhrzeit Workshop', 'Schule', 'Ort', 'Auto JA/NEIN', 'Uhrzeit bei Autoreservierung', 'Eingetragene*r Autofahrer*in', 'Personen', 'Thema', 'Schüleranzahl', 'Material Packliste'];
    var Z = {}, merges = [], r = 1;
    function setze(nr, zellen, ht) { Z[nr] = { zellen: zellen, ht: ht }; }
    setze(r++, [zelle(1, 1, 'InnoSchool – Workshop Termine', STIL.titel)], 30);
    setze(r++, [zelle(1, 2, info, STIL.unter)], 20);
    var kopfZeile = r;
    setze(r, kopf.map(function (k, i) { return zelle(i + 1, r, k, i === 0 ? STIL.kopfL : i === kopf.length - 1 ? STIL.kopfR : STIL.kopf); }), 39.95); r++;
    daten.monate.forEach(function (m) {
      var mz = [zelle(1, r, ' ' + m.titel, STIL.monat)];
      for (var c = 2; c <= 11; c++) mz.push(zelle(c, r, '', STIL.monat));
      setze(r, mz, 24); merges.push('B' + r + ':L' + r); r++;
      if (!m.zeilen.length) {
        var lz = [zelle(1, r, '', STIL.leer), zelle(2, r, '', STIL.leer), zelle(3, r, 'Keine Workshops in diesem Monat', STIL.leer)];
        for (var c2 = 4; c2 <= 11; c2++) lz.push(zelle(c2, r, '', c2 === 11 ? STIL.zelleR : STIL.leer));
        setze(r++, lz, 24);
        return;
      }
      m.zeilen.forEach(function (z) {
        var werte = [z.abgesagt ? z.datum.split('-').reverse().join('.') + '\nABGESAGT' : datumSeriell(z.datum), z.uhrzeit, z.schule, z.ort, z.auto, z.autoZeit, z.fahrer, z.personen, z.thema,
          /^\d+$/.test(z.schueler) ? +z.schueler : z.schueler, z.packliste];
        setze(r, werte.map(function (w, i) { return zelle(i + 1, r, w, i === 0 ? (z.abgesagt ? STIL.abgesagt : STIL.datum) : i === werte.length - 1 ? STIL.zelleR : STIL.zelle); }), hoehe(werte, spalten.slice(1)));
        r++;
      });
    });
    var letzte = r - 1;
    // Rechts daneben wie in der bisherigen Tabelle: Geplant/Ideen
    var ideen = daten.ideen || [];
    if (ideen.length) {
      var ik = ['Geplant/Ideen', 'Ort', 'Auto', 'Zusatzinfo'];
      Z[kopfZeile].zellen = Z[kopfZeile].zellen.concat(ik.map(function (k, i) { return zelle(13 + i, kopfZeile, k, i === 0 ? STIL.kopfL : i === 3 ? STIL.kopfR : STIL.kopf); }));
      ideen.forEach(function (idee, n) {
        var nr = kopfZeile + 1 + n, w = [idee.titel, idee.ort, idee.auto, idee.zusatz];
        var zellen = w.map(function (x, i) { return zelle(13 + i, nr, x, i === 3 ? STIL.zelleR : STIL.zelle); });
        if (Z[nr]) {
          if (merges.indexOf('B' + nr + ':L' + nr) >= 0) { /* Monatszeile: Ideen trotzdem daneben */ }
          Z[nr].zellen = Z[nr].zellen.concat(zellen);
          Z[nr].ht = Math.max(Z[nr].ht || 0, hoehe(w, spalten.slice(13)));
        } else Z[nr] = { zellen: zellen, ht: hoehe(w, spalten.slice(13)) };
      });
    }
    var xml = Object.keys(Z).map(Number).sort(function (a, b) { return a - b; }).map(function (nr) { return zeile(nr, Z[nr].zellen, Z[nr].ht); }).join('');
    return blatt(xml, spalten, merges, { fixiert: kopfZeile, filter: 'B' + kopfZeile + ':L' + letzte });
  }

  function initiativenBlatt(liste) {
    var spalten = [3, 46, 26, 60, 34, 42, 22];
    var kopf = ['Initiative', 'Status', 'Beschreibung', 'Verantwortung', 'Next Step', 'Bezirk'];
    var xml = zeile(1, [zelle(1, 1, 'Initiativen', STIL.titel)], 30), r = 2;
    xml += zeile(r, kopf.map(function (k, i) { return zelle(i + 1, r, k, i === 0 ? STIL.kopfL : i === kopf.length - 1 ? STIL.kopfR : STIL.kopf); }), 30); r++;
    liste.forEach(function (p) {
      var werte = [p.name, p.stand, p.beschreibung, p.verantwortung, p.naechster, p.bezirk];
      xml += zeile(r, werte.map(function (w, i) { return zelle(i + 1, r, w, i === 0 ? STIL.textFett : STIL.text); }), hoehe(werte, spalten.slice(1))); r++;
    });
    if (!liste.length) xml += zeile(r, [zelle(1, r, 'Noch keine Projekte angelegt', STIL.unter)]);
    return blatt(xml, spalten, [], { fixiert: 2 });
  }

  // daten = IS.exportDaten(...); opt = { info, initiativen }
  function erstellen(daten, opt) {
    opt = opt || {};
    var blaetter = [{ name: 'Workshop Termine', xml: terminBlatt(daten, opt.info || '') }];
    if (opt.initiativen !== false) blaetter.push({ name: 'Initiativen', xml: initiativenBlatt(daten.initiativen || []) });
    var dateien = [
      { name: '[Content_Types].xml', inhalt: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        blaetter.map(function (b, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { name: '_rels/.rels', inhalt: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { name: 'docProps/core.xml', inhalt: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>InnoSchool Workshop Termine</dc:title><dc:creator>InnoSchool Einsatzplanung</dc:creator></cp:coreProperties>' },
      { name: 'xl/workbook.xml', inhalt: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' +
        blaetter.map(function (b, i) { return '<sheet name="' + x(b.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
        '<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">' + "'Workshop Termine'!" + (blaetter[0].xml.match(/autoFilter ref="([^"]+)"/) || [0, 'B3:L3'])[1].replace(/([A-Z]+)(\d+)/g, '$$$1$$$2') + '</definedName></definedNames></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', inhalt: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        blaetter.map(function (b, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (blaetter.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', inhalt: STYLES }
    ];
    blaetter.forEach(function (b, i) { dateien.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', inhalt: b.xml }); });
    return zip(dateien);
  }
  return { erstellen: erstellen };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = XLSX_EXPORT;
