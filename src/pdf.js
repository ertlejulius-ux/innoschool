/* Honorarnote als PDF – Nachbau des Formulars „Abrechnung für fallweise Beschäftigte" (FH CAMPUS 02).
   Ohne Bibliotheken: Standardschrift Helvetica (WinAnsi), läuft im Browser und in Node. */
var HONORAR_PDF = (function () {
  'use strict';
  var W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,761,556,761,222,556,333,1000,556,556,333,1000,667,333,1000,761,611,761,761,222,222,333,333,350,556,1000,333,1000,500,333,944,761,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500]; // Helvetica-Breiten für Zeichen 32–255 (WinAnsi), je 1000 Einheiten
  var CP = { 8364: 128, 8218: 130, 8222: 132, 8230: 133, 8211: 150, 8212: 151, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149 };
  function code(c) { return c < 128 || (c >= 160 && c < 256) ? c : (CP[c] || 63); }
  function breite(s, gr) { var w = 0; s = String(s); for (var i = 0; i < s.length; i++) { var c = code(s.charCodeAt(i)); w += c >= 32 && c <= 255 ? W[c - 32] : 556; } return w * gr / 1000; }
  function kuerzen(s, gr, max) { s = String(s || ''); if (breite(s, gr) <= max) return s; while (s.length > 1 && breite(s + '…', gr) > max) s = s.slice(0, -1); return s.replace(/\s+$/, '') + '…'; }
  function pdfText(s) {
    var o = '(';
    s = String(s);
    for (var i = 0; i < s.length; i++) {
      var b = code(s.charCodeAt(i));
      if (b === 40 || b === 41 || b === 92) o += '\\' + String.fromCharCode(b);
      else if (b < 32 || b > 126) o += '\\' + ('00' + b.toString(8)).slice(-3);
      else o += String.fromCharCode(b);
    }
    return o + ')';
  }
  function zahl(x, geld) {
    x = Math.round((+x || 0) * 100) / 100;
    if (x === Math.round(x)) return String(x);
    return geld ? x.toFixed(2).replace('.', ',') : String(x).replace('.', ',');
  }
  function datumKurz(d) { return d.slice(8, 10) + '.' + d.slice(5, 7) + '.'; }
  function datumLang(d) { return d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4); }
  function zeitKurz(z) { return z ? String(+z.slice(0, 2)) + ':' + z.slice(3, 5) : ''; }

  // Eine Seite (eine Note); zeilen: höchstens 14
  function seite(n, zeilen, datum) {
    var o = [];
    function t(f, gr, x, y, s) { o.push('BT /' + f + ' ' + gr + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td ' + pdfText(s) + ' Tj ET'); }
    function rechts(f, gr, xr, y, s) { t(f, gr, xr - breite(s, gr), y, s); }
    function linie(x1, y1, x2, y2) { o.push(x1 + ' ' + y1.toFixed(2) + ' m ' + x2 + ' ' + y2.toFixed(2) + ' l S'); }
    // Kopf mit Logo
    o.push('0.7 w 0 G 0 g 386 770 140 38 re S 490 770 m 490 808 l S');
    t('F3', 20, 393, 783, 'CAMPUS'); t('F2', 5, 469, 778, 'GRAZ');
    o.push('523 789 m 523 797.2843 516.2843 804 508 804 c 499.7157 804 493 797.2843 493 789 c 493 780.7157 499.7157 774 508 774 c 516.2843 774 523 780.7157 523 789 c f');
    o.push('0.964706 0.945098 0.603922 rg'); t('F2', 15, 498, 781, '02'); o.push('0 g');
    t('F1', 5.4, 386, 759, 'F A C H H O C H S C H U L E   D E R   W I R T S C H A F T');
    t('F2', 17, 137, 714, 'Abrechnung für fallweise Beschäftigte');
    t('F1', 10, 48, 681, 'Abrechnungsmonat:'); o.push('[1.2 2.2] 0 d'); linie(139, 679, 261, 679); t('F1', 10, 147, 684, n.monatText);
    t('F1', 8, 48, 666, '(Abgabe spätestens bis zum 28. des jeweiligen Monats, eventuelle Resttage sind vorläufig abzuschätzen)');
    t('F1', 10, 48, 632, 'Name Beschäftigte/r:'); linie(143, 630, 510, 630); t('F1', 10, 147, 635, n.name);
    t('F1', 9.5, 48, 604, 'Gemäß dem Rahmenvertrag für fallweise Beschäftigte wurden im o.a. Abrechnungsmonat folgende');
    t('F1', 9.5, 48, 591, 'Leistungen erbracht:');
    // Tabelle
    var anz = Math.max(4, zeilen.length), rh = anz <= 7 ? 24 : Math.max(12, 171 / anz), unten = 556 - anz * rh;
    o.push('0.55 w [] 0 d');
    [48, 112, 306, 427, 511].forEach(function (x) { linie(x, 574, x, unten); });
    linie(48, 574, 511, 574);
    for (var i = 0; i <= anz; i++) linie(48, 556 - i * rh, 511, 556 - i * rh);
    t('F2', 8.5, 53, 561, 'Datum'); t('F2', 8.5, 117, 561, 'Leistung'); t('F2', 8.5, 311, 561, 'von / bis'); t('F2', 8.5, 432, 561, 'Stunden');
    zeilen.forEach(function (z, i) {
      var y = 556 - i * rh - rh / 2 - 4;
      t('F1', 8.5, 56, y, datumKurz(z.datum)); t('F1', 8.5, 118, y, kuerzen(z.leistung, 8.5, 184));
      t('F1', 8.5, 320, y, zeitKurz(z.von) + '-' + zeitKurz(z.bis));
      var s = zahl(z.stunden); t('F1', 8.5, 469 - breite(s, 8.5) / 2, y, s);
    });
    // Summen (rutschen bei längeren Tabellen nach unten)
    var dy = Math.min(0, unten - 460);
    o.push('0.7 w [1.2 2.2] 0 d');
    function summe(y, label, wert, euro) {
      y += dy; t('F1', 10, 356, y, label);
      if (euro) t('F1', 10, 425, y, '€');
      linie(euro ? 434 : 432, y - 2, 506, y - 2);
      if (wert !== '') rechts('F1', 10, 504, y + 4, wert);
    }
    summe(400, 'Stunden gesamt:', zahl(n.stunden), false);
    summe(373, 'Stundensatz:', zahl(n.satz, true), true);
    summe(346, 'Summe:', zahl(n.summe, true), true);
    summe(319, 'km-Geld:', n.km ? zahl(n.km, true) : '', true);
    summe(292, 'Nächtigung:', n.naechtigung ? zahl(n.naechtigung, true) : '', true);
    summe(265, 'Gesamt:', zahl(n.gesamt, true), true);
    // Fuß
    t('F1', 9.5, 48, 160, 'Anmerkungen:'); linie(116, 158, 509, 158); t('F1', 9.5, 121, 163, kuerzen(n.anmerkung, 9.5, 386));
    t('F1', 9.5, 48, 132, 'Verantwortliche STR/Stabstelle:'); linie(190, 130, 509, 130); t('F1', 9.5, 194, 135, kuerzen(n.stelle || '', 9.5, 312));
    t('F1', 9.5, 48, 104, 'Kostenstelle:'); linie(105, 102, 251, 102); t('F1', 9.5, 109, 107, n.kostenstelle || '');
    var ortLabel = (n.ort || 'Graz') + ', am:', ox = 48 + breite(ortLabel, 9.5) + 4;
    t('F1', 9.5, 48, 69, ortLabel); linie(ox, 67, ox + 80, 67); t('F1', 9.5, ox + 3, 72, datumLang(datum));
    linie(60, 27, 180, 27); linie(334, 27, 458, 27);
    t('F1', 8.5, 79, 15, 'Beschäftigte/r'); t('F1', 8.5, 374, 15, 'STR/Stabstelle');
    t('F1', 7.5, 439, 4, 'Gültig ab 8/2015');
    return o.join('\n');
  }

  // noten: Liste aus IS.honorarnoten; datum: YYYY-MM-DD für „Graz, am"; gibt Uint8Array zurück
  function erstellen(noten, datum) {
    var seiten = [];
    noten.forEach(function (n) {
      for (var i = 0; i < n.zeilen.length || i === 0; i += 14) {
        var teil = n.zeilen.slice(i, i + 14);
        var nn = n;
        if (n.zeilen.length > 14) {
          nn = {}; for (var k in n) nn[k] = n[k];
          nn.stunden = Math.round(teil.reduce(function (a, z) { return a + z.stunden; }, 0) * 100) / 100;
          nn.summe = Math.round(nn.stunden * n.satz * 100) / 100;
          if (i > 0) { nn.km = 0; nn.naechtigung = 0; }
          nn.gesamt = Math.round((nn.summe + nn.km + nn.naechtigung) * 100) / 100;
          nn.anmerkung = n.anmerkung + ' (Blatt ' + (i / 14 + 1) + ')';
        }
        seiten.push(seite(nn, teil, datum));
      }
    });
    var obj = [], kids = [];
    obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    obj[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    obj[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    obj[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>';
    obj[6] = '<< /Title ' + pdfText('Honorarnote') + ' /Producer (InnoSchool) >>';
    seiten.forEach(function (inhalt, i) {
      var p = 7 + i * 2, c = p + 1;
      kids.push(p + ' 0 R');
      obj[p] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + c + ' 0 R >>';
      obj[c] = '<< /Length ' + inhalt.length + ' >>\nstream\n' + inhalt + '\nendstream';
    });
    obj[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
    var out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', off = [];
    for (var i = 1; i < obj.length; i++) { off[i] = out.length; out += i + ' 0 obj\n' + obj[i] + '\nendobj\n'; }
    var x = out.length;
    out += 'xref\n0 ' + obj.length + '\n0000000000 65535 f \n';
    for (i = 1; i < obj.length; i++) out += ('000000000' + off[i]).slice(-10) + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + obj.length + ' /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
    var b = new Uint8Array(out.length);
    for (i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255;
    return b;
  }
  return { erstellen: erstellen, breite: breite };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HONORAR_PDF;
