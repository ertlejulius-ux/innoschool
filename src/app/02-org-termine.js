/* Organisation: Start, Kalender, Termine, Besetzung, Ausschreibung, Postausgang */

// Kleine Datenhelfer
function kommendeTermine() { const h = heute(); return werte(S.daten.termine).filter((t) => t.datum >= h).sort(sortTermine); }
function einsaetzeVon(terminId) { return werte(S.daten.einsaetze).filter((e) => e.termin === terminId); }
function bestaetigteNamen(t) { return einsaetzeVon(t.id).filter((e) => e.status === 'bestaetigt').map((e) => L.vorname(pname(e.person))); }
function aktivePersonen() { return werte(S.daten.personen).filter((p) => p.aktiv !== false).sort((a, b) => a.name.localeCompare(b.name, 'de')); }
async function stillAktion(aktion, daten) { const r = await S.backend.aktion(aktion, daten); S.daten = await S.backend.zustand(); return r; }

// ---------------------------------------------------------------------------
// Startseite
// ---------------------------------------------------------------------------
ANSICHTEN_ORG.start = () => {
  const h = heute();
  const e = S.daten.einstellungen.app || {};
  const bis = L.plusTage(h, +e.unbesetztTage || 14);
  const kommend = kommendeTermine().filter((t) => t.status !== 'abgesagt');
  const fehlend = kommend.filter((t) => besetzung(t).fehlt > 0);
  const baldFehlend = fehlend.filter((t) => t.datum <= bis);
  const vorgemerkt = werte(S.daten.nachrichten).filter((n) => n.status === 'vorgemerkt');
  const fehlgeschlagen = werte(S.daten.nachrichten).filter((n) => n.status === 'fehlgeschlagen');
  const konflikte = (S.daten.konflikte || []).filter((k) => k.termine.some((id) => S.daten.termine[id] && S.daten.termine[id].datum >= h));
  const vor7 = new Date(Date.now() - 7 * 86400000).toISOString();
  const meldungen = werte(S.daten.einsaetze).filter((x) => {
    const t = S.daten.termine[x.termin];
    if (!t || t.datum < h || t.status === 'abgesagt') return false;
    if (x.status === 'interessiert') return true;
    return ['zurueckgezogen', 'kann_nicht', 'bestaetigt'].includes(x.status) && x.aktualisiert > vor7 && x.quelle !== '' && (x.verlauf || []).slice(-1)[0] && (x.verlauf || []).slice(-1)[0].durch === x.person;
  }).sort((a, b) => (a.aktualisiert < b.aktualisiert ? 1 : -1)).slice(0, 8);
  const projekte = werte(S.daten.projekte).filter((p) => p.status === 'in_arbeit' || p.status === 'geplant').sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'in_arbeit' ? -1 : 1));
  const p = ich();
  const stunde = +L.wienJetzt().zeit.slice(0, 2);
  const gruss = stunde < 11 ? 'Guten Morgen' : stunde < 18 ? 'Hallo' : 'Guten Abend';
  return `
  <div class="kopfzeile">
    <div><div class="unter">${esc(fd(h, 'lang'))}</div><h1>${gruss}, ${esc(L.vorname(p ? p.name : ''))}</h1></div>
    <div class="zeile"><a class="k" href="#/ausschreibung">Ausschreiben</a><a class="k primaer" href="#/termin-neu">+ Neuer Termin</a></div>
  </div>
  ${baldFehlend.length || vorgemerkt.length ? `<div class="hinweis warn" role="status">
    <b>${baldFehlend.length ? `${baldFehlend.length} ${baldFehlend.length === 1 ? 'Termin' : 'Termine'} in den nächsten ${+e.unbesetztTage || 14} Tagen ${baldFehlend.length === 1 ? 'ist' : 'sind'} noch nicht vollständig besetzt.` : 'Alles besetzt in den nächsten Tagen.'}</b>
    ${vorgemerkt.length ? `<span>${vorgemerkt.length} ${vorgemerkt.length === 1 ? 'Benachrichtigung ist' : 'Benachrichtigungen sind'} vorgemerkt · <a href="#/postausgang">prüfen und senden</a></span>` : ''}
  </div>` : ''}
  ${fehlgeschlagen.length ? `<div class="hinweis fehler"><b>${fehlgeschlagen.length} E-Mail(s) konnten nicht gesendet werden.</b><a href="#/postausgang?status=fehlgeschlagen">Ansehen</a></div>` : ''}
  ${konflikte.length ? `<div class="hinweis fehler"><b>⚠ ${konflikte.length} Doppelbuchung(en):</b> ${konflikte.map((k) => `${esc(pname(k.person))} – ${k.termine.map((id) => `<a href="#/termin/${att(id)}">${esc(fd(S.daten.termine[id].datum, 'kurz'))} ${esc(S.daten.termine[id].beginn)}</a>`).join(' und ')}`).join('; ')}</div>` : ''}
  <div class="spalten">
    <section class="karte breit" aria-labelledby="h-fehlt">
      <div class="kopf"><h2 id="h-fehlt">Termine mit fehlender Besetzung</h2><a class="klein fett" href="${link('kalender', { ansicht: 'liste', besetzung: 'fehlt' })}">Alle anzeigen</a></div>
      <div class="liste">${fehlend.slice(0, 7).map((t) => terminZeileStart(t)).join('') || '<p class="leer">Alle kommenden Termine sind vollständig besetzt.</p>'}</div>
    </section>
    <section class="karte schmal" aria-labelledby="h-meld">
      <h2 id="h-meld">Neue Meldungen aus dem Team</h2>
      <div class="liste">${meldungen.map(meldungZeile).join('') || '<p class="leer">Keine neuen Meldungen.</p>'}</div>
    </section>
  </div>
  <div class="spalten">
    <section class="karte breit" aria-labelledby="h-next">
      <div class="kopf"><h2 id="h-next">Nächste Workshops</h2><a class="klein fett" href="#/kalender">Zum Kalender</a></div>
      <div class="liste">${kommend.slice(0, 6).map((t) => `<div class="eintrag">
        <div class="wann"><span class="fett">${esc(fd(t.datum, 'kurz'))}</span><span class="klein leise">${esc(zeit(t))}</span></div>
        <div class="was"><a href="#/termin/${att(t.id)}" class="fett" style="color:var(--text)">${esc(terminTitel(t))}</a><span class="klein leise">${esc(bestaetigteNamen(t).join(', ') || 'noch niemand bestätigt')}</span></div>
        ${chip(t)}</div>`).join('') || '<p class="leer">Keine kommenden Termine. <a href="#/termin-neu">Jetzt einen anlegen</a>.</p>'}</div>
    </section>
    <section class="karte schmal" aria-labelledby="h-proj">
      <div class="kopf"><h2 id="h-proj">Laufende und geplante Projekte</h2><a class="klein fett" href="#/projekte">Alle</a></div>
      <div class="liste">${projekte.slice(0, 5).map((pr) => {
        const naechste = werte(S.daten.aufgaben).filter((a) => a.projekt === pr.id && !a.erledigt).sort((a, b) => ((a.faellig || '9') < (b.faellig || '9') ? -1 : 1))[0];
        return `<div class="eintrag"><div class="was"><a href="#/projekt/${att(pr.id)}" class="fett" style="color:var(--text)">${esc(pr.name)}</a>
          <span class="klein leise">${naechste ? `Nächste Aufgabe: ${esc(naechste.titel)} · ${esc(L.vorname(pname(naechste.zustaendig)))}${naechste.faellig ? ' · bis ' + esc(fd(naechste.faellig, 'kurz')) : ''}` : esc(pr.naechsteSchritte || 'Keine offenen Aufgaben')}</span></div>
          <span class="chip ${pr.status === 'in_arbeit' ? 'blau' : 'neutral'}">${esc(L.PROJEKT_STATUS[pr.status])}</span></div>`;
      }).join('') || '<p class="leer">Keine laufenden Projekte.</p>'}</div>
    </section>
  </div>`;
};
function terminZeileStart(t) {
  const b = besetzung(t);
  const offen = einsaetzeVon(t.id).filter((e) => e.status === 'interessiert').length;
  return `<div class="eintrag">
    <div class="wann"><span class="fett">${esc(fd(t.datum, 'kurz'))}</span><span class="klein leise">${esc(zeit(t))}</span></div>
    <div class="was"><a href="#/termin/${att(t.id)}" class="fett" style="color:var(--text)">${esc(terminTitel(t))}</a><span class="klein leise">${esc(formatName(t.format))}${offen ? ` · <b style="color:var(--akzent-dunkel)">${offen} ${offen === 1 ? 'Meldung' : 'Meldungen'} offen</b>` : ''}</span></div>
    ${chip(t)}
    ${b.status === 'nicht_ausgeschrieben' ? `<a class="k klein-k" href="${link('ausschreibung', { termine: t.id })}">Ausschreiben</a>` : `<a class="k klein-k" href="#/termin/${att(t.id)}">Besetzen</a>`}
  </div>`;
}
function meldungZeile(x) {
  const t = S.daten.termine[x.termin];
  const name = esc(L.vorname(pname(x.person))) + ' ' + esc((pname(x.person).split(' ')[1] || '').slice(0, 1)) + '.';
  const konf = x.status === 'interessiert' ? L.konflikteFuer(S.daten, x.person, t.id) : [];
  let text, knopf = '';
  if (x.status === 'interessiert') {
    text = `<b class="fett">${name}</b> kann am ${esc(fd(t.datum, 'kurz'))}`;
    knopf = konf.length || besetzung(t).fehlt === 0 ? `<a class="k klein-k" href="#/termin/${att(t.id)}">Ansehen</a>` : `<button class="k primaer klein-k" data-a="einsatz-bestaetigen" data-id="${att(x.id)}">Bestätigen</button>`;
  } else if (x.status === 'zurueckgezogen') { text = `<b class="fett">${name}</b> zieht Einsatz zurück`; knopf = `<a class="k klein-k" href="#/termin/${att(t.id)}">Nachbesetzen</a>`; }
  else if (x.status === 'bestaetigt') text = `<b class="fett">${name}</b> hat zugesagt (${esc(fd(t.datum, 'kurz'))})`;
  else text = `<b class="fett">${name}</b> kann nicht am ${esc(fd(t.datum, 'kurz'))}`;
  const unter = konf.length ? `<span class="klein" style="color:var(--rot-text)">⚠ überschneidet sich mit ${esc(terminTitel(konf[0]))}, ${esc(konf[0].beginn)}</span>`
    : `<span class="klein leise">${esc(schuleZuTermin(t) ? schuleZuTermin(t).name : terminTitel(t))}${x.kommentar ? ' · „' + esc(x.kommentar) + '“' : ''}</span>`;
  return `<div class="eintrag"><div class="was"><span>${text}</span>${unter}</div>${knopf}</div>`;
}

// ---------------------------------------------------------------------------
// Kalender
// ---------------------------------------------------------------------------
function kalFilterAnwenden(liste) {
  const k = S.ui.kal;
  return liste.filter((t) => {
    if (k.schule) { const s = schuleZuTermin(t); if (!s || s.id !== k.schule) return false; }
    if (k.person && !einsaetzeVon(t.id).some((e) => e.person === k.person && L.AKTIVE_EINSATZ_STATUS.includes(e.status))) return false;
    if (k.besetzung) {
      const b = besetzung(t).status;
      if (k.besetzung === 'fehlt') { if (!['offen', 'teilweise', 'nicht_ausgeschrieben'].includes(b)) return false; }
      else if (b !== k.besetzung) return false;
    }
    return true;
  });
}
ANSICHTEN_ORG.kalender = (r) => {
  const k = S.ui.kal;
  if (r.q.ansicht) k.ansicht = r.q.ansicht;
  if (r.q.besetzung !== undefined) k.besetzung = r.q.besetzung;
  const h = heute();
  if (!k.monat) k.monat = h.slice(0, 7);
  if (!k.woche) k.woche = L.montagDerWoche(h);
  const [j, m] = k.monat.split('-').map(Number);
  const titel = k.ansicht === 'monat' ? L.fmtMonat(j, m) : k.ansicht === 'woche' ? `Woche ${fd(k.woche, 'zahl').slice(0, 6)} – ${fd(L.plusTage(k.woche, 6), 'zahl')}` : 'Alle Termine';
  const schulen = werte(S.daten.schulen).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return `
  <div class="kopfzeile">
    <div class="zeile">
      ${k.ansicht !== 'liste' ? `<button class="k" data-a="kal-blaettern" data-richtung="-1" aria-label="Zurück">‹</button><button class="k" data-a="kal-blaettern" data-richtung="1" aria-label="Weiter">›</button><button class="k" data-a="kal-heute">Heute</button>` : ''}
      <h1 style="margin-left:6px">${esc(titel)}</h1>
    </div>
    <div class="zeile">
      <div class="segment" role="group" aria-label="Ansicht">
        ${['monat', 'woche', 'liste'].map((a) => `<button data-a="kal-ansicht" data-ansicht="${a}" class="${k.ansicht === a ? 'aktiv' : ''}" aria-pressed="${k.ansicht === a}">${{ monat: 'Monat', woche: 'Woche', liste: 'Liste' }[a]}</button>`).join('')}
      </div>
      <a class="k primaer" href="#/termin-neu">+ Neuer Termin</a>
    </div>
  </div>
  <div class="filter">
    <label class="feld">Teammitglied<select data-change="kal-filter" data-feld="person"><option value="">Alle Personen</option>${aktivePersonen().map((p) => opt(p.id, p.name, k.person)).join('')}</select></label>
    <label class="feld">Schule<select data-change="kal-filter" data-feld="schule"><option value="">Alle Schulen</option>${schulen.map((s) => opt(s.id, s.name, k.schule)).join('')}</select></label>
    <label class="feld">Besetzung<select data-change="kal-filter" data-feld="besetzung"><option value="">Alle Status</option>${opt('fehlt', 'Nur mit fehlender Besetzung', k.besetzung)}${Object.keys(L.BESETZUNG).map((b) => opt(b, L.BESETZUNG[b].text, k.besetzung)).join('')}</select></label>
    ${k.person || k.schule || k.besetzung ? '<button class="k leise-k" data-a="kal-filter-weg">Filter zurücksetzen</button>' : ''}
  </div>
  ${k.ansicht === 'monat' ? kalMonat(j, m) : k.ansicht === 'woche' ? kalWoche() : kalListe()}
  <div class="legende" aria-label="Legende">${Object.keys(L.BESETZUNG).map((b) => `<span class="chip b-${b}">${L.BESETZUNG[b].symbol} ${esc(L.BESETZUNG[b].text)}</span>`).join('')}<span class="leise">Zahl = bestätigt / benötigt</span></div>`;
};
function kalEintrag(t) {
  const b = besetzung(t);
  return `<a class="ev b-${b.status}" href="#/termin/${att(t.id)}" title="${att(terminTitel(t) + ' – ' + L.BESETZUNG[b.status].text)}">
    <span class="fett">${L.BESETZUNG[b.status].symbol} ${esc(t.beginn)}</span><span class="t">${esc(schuleZuTermin(t) ? schuleZuTermin(t).name : '')} ${esc(t.klasse || '')}</span>
    ${b.status !== 'abgesagt' ? `<span class="fett">${b.bestaetigt}/${b.benoetigt}</span>` : ''}</a>`;
}
function tagZelle(datum, termine, monat, gewaehlt) {
  const h = heute();
  const ft = L.feiertag(datum);
  const wt = L.wochentagIndex(datum);
  const frei = ft || wt === 0 || wt === 6;
  const klassen = ['tag', frei ? 'frei' : '', monat && datum.slice(0, 7) !== monat ? 'anderer' : '', datum === h ? 'heute' : '', datum === gewaehlt ? 'gewaehlt' : ''].join(' ');
  const punkte = termine.slice(0, 4).map((t) => `<i class="p b-${besetzung(t).status}"></i>`).join('') + (termine.length > 4 ? '<i class="mehr">+</i>' : '');
  const beschr = fd(datum, 'lang') + ', ' + (termine.length ? termine.length + (termine.length === 1 ? ' Termin' : ' Termine') : 'keine Termine');
  return `<div class="${klassen}">
    <div class="kopf"><span class="nr">${+datum.slice(8)}</span><span class="notiz">${esc(ft)}</span>${datum >= h ? `<a class="neu" href="${link('termin-neu', { datum })}" aria-label="Neuer Termin am ${att(fd(datum, 'zahl'))}">+</a>` : ''}</div>
    <span class="punkte" aria-hidden="true">${punkte}</span>
    ${termine.map(kalEintrag).join('')}
    <button class="tag-knopf" data-a="kal-tag" data-datum="${att(datum)}" aria-label="${att(beschr)}"></button>
  </div>`;
}
// Handy: Termine des gewählten Tages als große Karten unter dem Monatsraster
function tagesListe(datum, ts) {
  const h = heute();
  return `<section class="tagesliste" aria-label="Termine am ${att(fd(datum, 'zahl'))}">
    <div class="tl-kopf"><h2>${esc(fd(datum, 'lang'))}</h2>${L.feiertag(datum) ? `<span class="klein leise">${esc(L.feiertag(datum))}</span>` : ''}</div>
    ${ts.length ? ts.map((t) => {
      const s = schuleZuTermin(t);
      const namen = bestaetigteNamen(t);
      return `<a class="tcard" href="#/termin/${att(t.id)}"><span class="zeit">${esc(zeit(t))}</span><span class="was"><b>${esc(s ? s.name : '')}${t.klasse ? ' · ' + esc(t.klasse) : ''}</b><span class="klein leise">${esc(formatName(t.format))}${namen.length ? ' · ' + esc(namen.join(', ')) : ''}</span></span>${chip(t)}</a>`;
    }).join('') : '<p class="leer">An diesem Tag ist nichts geplant.</p>'}
    ${datum >= h ? `<a class="k" href="${link('termin-neu', { datum })}">+ Termin an diesem Tag</a>` : ''}
  </section>`;
}
function kalMonat(j, m) {
  const erster = `${j}-${String(m).padStart(2, '0')}-01`;
  const start = L.montagDerWoche(erster);
  const alle = kalFilterAnwenden(werte(S.daten.termine)).sort(sortTermine);
  const proTag = {};
  alle.forEach((t) => { (proTag[t.datum] = proTag[t.datum] || []).push(t); });
  const monat = erster.slice(0, 7);
  const k = S.ui.kal;
  const h = heute();
  // Sichtbarer Bereich des Rasters (inkl. Tage der Nachbarmonate), damit dort angetippte Tage gewählt bleiben
  let ende = start;
  for (let w = 0; w < 6; w++) { const ws = L.plusTage(start, w * 7); if (w > 3 && ws.slice(0, 7) !== monat) break; ende = L.plusTage(ws, 6); }
  const gewaehlt = k.tag && k.tag >= start && k.tag <= ende ? k.tag : (h.slice(0, 7) === monat ? h : erster);
  let html = '<div class="tabelle-box"><div class="monat"><div class="kopfzeile-tage">' + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<div>${d}</div>`).join('') + '</div>';
  for (let w = 0; w < 6; w++) {
    const wochenStart = L.plusTage(start, w * 7);
    if (w > 3 && wochenStart.slice(0, 7) !== monat) break;
    html += '<div class="woche">';
    for (let d = 0; d < 7; d++) { const datum = L.plusTage(wochenStart, d); html += tagZelle(datum, proTag[datum] || [], monat, gewaehlt); }
    html += '</div>';
  }
  return html + '</div></div>' + tagesListe(gewaehlt, proTag[gewaehlt] || []);
}
function kalWoche() {
  const k = S.ui.kal;
  const alle = kalFilterAnwenden(werte(S.daten.termine)).sort(sortTermine);
  let html = '<div class="tabelle-box"><div class="woche-raster">';
  for (let d = 0; d < 7; d++) {
    const datum = L.plusTage(k.woche, d);
    const ts = alle.filter((t) => t.datum === datum);
    html += `<div class="tag${L.feiertag(datum) || d > 4 ? ' frei' : ''}${datum === heute() ? ' heute' : ''}"><div class="kopf"><span class="nr">${esc(fd(datum, 'kurz'))}</span><span class="notiz">${esc(L.feiertag(datum))}</span></div>
      ${ts.map((t) => kalEintrag(t).replace('</a>', `<span class="t">${esc(formatName(t.format))}</span><span class="t">${esc(bestaetigteNamen(t).join(', '))}</span></a>`)).join('')}
      ${datum >= heute() ? `<a class="klein leise" href="${link('termin-neu', { datum })}">+ Termin</a>` : ''}</div>`;
  }
  return html + '</div></div>';
}
function kalListe() {
  const k = S.ui.kal;
  const h = heute();
  const alle = kalFilterAnwenden(werte(S.daten.termine)).filter((t) => k.vergangen || t.datum >= h).sort(sortTermine);
  const auswahl = k.auswahl;
  return `
  <div class="zeile" style="justify-content:space-between">
    <label class="check"><input type="checkbox" data-change="kal-vergangen" ${k.vergangen ? 'checked' : ''}> Vergangene Termine anzeigen</label>
    <div class="zeile">${auswahl.size ? `<span class="klein">${auswahl.size} ausgewählt</span><button class="k leise-k klein-k" data-a="kal-auswahl-weg">Auswahl aufheben</button>` : '<span class="klein leise kal-hinweis">Termine ankreuzen, um mehrere gemeinsam auszuschreiben.</span>'}
      <button class="k primaer kal-auswahlknopf" data-a="kal-ausschreiben" ${auswahl.size ? '' : 'disabled'}>Ausgewählte ausschreiben</button></div>
  </div>
  <div class="tabelle-box"><table class="kartentabelle">
    <thead><tr><th><span class="sr">Auswahl</span></th><th>Datum</th><th>Zeit</th><th>Schule · Klasse</th><th>Format</th><th>Besetzung</th><th>Bestätigt</th><th>Verantwortlich</th></tr></thead>
    <tbody>${alle.map((t) => {
      const s = schuleZuTermin(t);
      const kannAuswaehlen = t.status !== 'abgesagt' && t.datum >= h;
      return `<tr class="${t.datum < h ? 'vergangen' : ''}">
        <td>${kannAuswaehlen ? `<input type="checkbox" aria-label="Auswählen" data-change="kal-auswahl" value="${att(t.id)}" ${auswahl.has(t.id) ? 'checked' : ''}>` : ''}</td>
        <td data-l="Datum" style="white-space:nowrap"><a href="#/termin/${att(t.id)}" class="fett">${esc(fd(t.datum, 'kurz'))}</a></td>
        <td data-l="Zeit" style="white-space:nowrap">${esc(zeit(t))}</td>
        <td data-l="Schule" class="schule">${esc(s ? s.name : '')}${t.klasse ? ' · ' + esc(t.klasse) : ''}</td>
        <td data-l="Format">${esc(formatName(t.format))}</td>
        <td data-l="Besetzung">${chip(t)}</td>
        <td data-l="Bestätigt">${esc(bestaetigteNamen(t).join(', '))}</td>
        <td data-l="Verantwortlich">${esc(L.vorname(pname(t.verantwortlich)))}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="leer">Keine Termine für diese Auswahl.</td></tr>'}</tbody>
  </table></div>`;
}
AKT['kal-tag'] = (el) => { S.ui.kal.tag = el.dataset.datum; render(); };
AKT['kal-ansicht'] = (el) => { S.ui.kal.ansicht = el.dataset.ansicht; geh('#/kalender'); };
AKT['kal-heute'] = () => { S.ui.kal.monat = heute().slice(0, 7); S.ui.kal.woche = L.montagDerWoche(heute()); render(); };
AKT['kal-blaettern'] = (el) => {
  const k = S.ui.kal;
  const n = +el.dataset.richtung;
  if (k.ansicht === 'woche') k.woche = L.plusTage(k.woche, 7 * n);
  else { let [j, m] = k.monat.split('-').map(Number); m += n; if (m < 1) { m = 12; j--; } if (m > 12) { m = 1; j++; } k.monat = j + '-' + String(m).padStart(2, '0'); }
  render();
};
AEND['kal-filter'] = (el) => { S.ui.kal[el.dataset.feld] = el.value; if (location.hash.includes('?')) geh('#/kalender'); else render(); };
AKT['kal-filter-weg'] = () => { Object.assign(S.ui.kal, { person: '', schule: '', besetzung: '' }); geh('#/kalender'); };
AEND['kal-vergangen'] = (el) => { S.ui.kal.vergangen = el.checked; render(); };
AEND['kal-auswahl'] = (el) => { if (el.checked) S.ui.kal.auswahl.add(el.value); else S.ui.kal.auswahl.delete(el.value); render(); };
AKT['kal-auswahl-weg'] = () => { S.ui.kal.auswahl.clear(); render(); };
AKT['kal-ausschreiben'] = () => { const ids = Array.from(S.ui.kal.auswahl); S.ui.kal.auswahl.clear(); S.ui.as = null; geh(link('ausschreibung', { termine: ids.join(',') })); };

// ---------------------------------------------------------------------------
// Termindetail
// ---------------------------------------------------------------------------
ANSICHTEN_ORG.termin = (r) => {
  const t = S.daten.termine[r.pfad[1]];
  if (!t) return '<h1>Termin nicht gefunden</h1><p><a href="#/kalender">Zum Kalender</a></p>';
  if (r.pfad[2] === 'bearbeiten') return terminFormular(t);
  const s = schuleZuTermin(t);
  const b = besetzung(t);
  const k = S.daten.kontakte[t.kontakt];
  const buchung = S.daten.buchungen[t.buchung];
  const reihe = werte(S.daten.termine).filter((x) => x.buchung === t.buchung).sort(sortTermine);
  const es = einsaetzeVon(t.id);
  const gruppe = (st) => es.filter((e) => e.status === st);
  const mats = L.terminMaterialien(S.daten, t);
  const formatMats = (S.daten.formate[t.format] && S.daten.formate[t.format].materialien) || [];
  const vorgemerkt = werte(S.daten.nachrichten).filter((n) => n.termin === t.id && n.status === 'vorgemerkt');
  const verlauf = werte(S.daten.protokoll).filter((p) => p.objektId === t.id).sort((a, b2) => (a.zeit < b2.zeit ? 1 : -1)).slice(0, 12);
  const vergangen = t.datum < heute();
  const projekt = S.daten.projekte[t.projekt];
  const ausgeschrieben = werte(S.daten.ausschreibungen).filter((a) => (a.termine || []).includes(t.id)).sort((a, b2) => (a.erstellt < b2.erstellt ? 1 : -1))[0];
  return `
  <div class="klein leise"><a href="#/kalender">Kalender</a> › ${esc(fd(t.datum, 'lang'))}</div>
  <div class="kopfzeile">
    <div style="display:flex;flex-direction:column;gap:8px">
      <h1>${esc(terminTitel(t))}</h1>
      <div class="zeile">
        <span class="chip neutral">Termin: ${t.status === 'abgesagt' ? 'abgesagt' : vergangen ? 'durchgeführt' : 'geplant'}</span>${chip(t)}
        ${ausgeschrieben ? `<span class="chip neutral">ausgeschrieben am ${esc(L.fmtZeitstempel(ausgeschrieben.erstellt).slice(0, 6))}</span>` : ''}
      </div>
    </div>
    <div class="zeile">
      <a class="k" href="#/termin/${att(t.id)}/bearbeiten">Bearbeiten</a>
      ${t.status !== 'abgesagt' && !vergangen ? `<button class="k" data-a="zuteilen" data-termin="${att(t.id)}">Person zuteilen</button>
        <a class="k primaer" href="${link('ausschreibung', { termine: t.id })}">${ausgeschrieben ? 'Erneut ausschreiben' : 'Ausschreiben'}</a>
        <button class="k gefahr" data-a="termin-absagen" data-id="${att(t.id)}">Absagen</button>` : ''}
      ${t.status === 'abgesagt' ? `<button class="k" data-a="termin-reaktivieren" data-id="${att(t.id)}">Wieder aktivieren</button><button class="k gefahr" data-a="termin-loeschen" data-id="${att(t.id)}">Löschen</button>` : ''}
    </div>
  </div>
  ${t.status === 'abgesagt' && t.absagegrund ? `<div class="hinweis fehler">Abgesagt: ${esc(t.absagegrund)}</div>` : ''}
  ${vorgemerkt.length ? `<div class="hinweis warn"><b>${vorgemerkt.length} ${vorgemerkt.length === 1 ? 'Person ist' : 'Personen sind'} von einer Änderung betroffen.</b><a href="${link('postausgang', { termin: t.id })}">Benachrichtigungen prüfen und senden</a></div>` : ''}
  <div class="spalten">
    <div class="breit" style="display:flex;flex-direction:column;gap:20px">
      <section class="karte" aria-labelledby="h-eck">
        <h2 id="h-eck">Eckdaten</h2>
        <dl class="dl">
          <div><dt>Datum und Zeit</dt><dd>${esc(fd(t.datum, 'lang'))}, ${esc(zeit(t))}${L.feiertag(t.datum) ? ` <span class="chip rot">${esc(L.feiertag(t.datum))}</span>` : ''}</dd></div>
          <div><dt>Format</dt><dd>${esc(formatName(t.format))}</dd></div>
          <div><dt>Veranstaltungsort</dt><dd>${esc(s ? s.name : '')}${t.ort ? `<br><a href="https://www.openstreetmap.org/search?query=${encodeURIComponent(t.ort)}" target="_blank" rel="noopener">${esc(t.ort)}</a>` : ''}</dd></div>
          <div><dt>Kontaktperson</dt><dd>${k ? `${esc(k.name)}${k.funktion ? ', ' + esc(k.funktion) : ''}<br>${k.email ? `<a href="mailto:${att(k.email)}">${esc(k.email)}</a>` : ''}${k.telefon ? ` · <a href="tel:${att(k.telefon.replace(/\s/g, ''))}">${esc(k.telefon)}</a>` : ''}` : '<span class="leise">–</span>'}</dd></div>
          <div><dt>Klasse und Teilnehmende</dt><dd>${esc(t.klasse || '–')}${t.teilnehmende !== '' && t.teilnehmende !== undefined ? ' · ' + esc(t.teilnehmende) + ' Personen' : ''}</dd></div>
          <div><dt>Benötigte Teammitglieder</dt><dd>${esc(t.benoetigt)}</dd></div>
          <div><dt>Buchung</dt><dd>${reihe.length > 1 ? `Reihe mit ${reihe.length} Terminen: ${reihe.map((x) => x.id === t.id ? `<b>${esc(fd(x.datum, 'kurz'))}</b>` : `<a href="#/termin/${att(x.id)}">${esc(fd(x.datum, 'kurz'))}</a>`).join(', ')}` : 'Einzeltermin'}${buchung && buchung.notizen ? `<br><span class="klein leise">${esc(buchung.notizen)}</span>` : ''}</dd></div>
          <div><dt>Verantwortlich</dt><dd>${esc(pname(t.verantwortlich))}${projekt ? `<br><span class="klein">Projekt: <a href="#/projekt/${att(projekt.id)}">${esc(projekt.name)}</a></span>` : ''}</dd></div>
        </dl>
        ${t.hinweise ? `<div class="kasten"><span class="mini leise fett">Hinweise fürs Team</span><span style="white-space:pre-wrap">${esc(t.hinweise)}</span></div>` : ''}
        ${t.notizIntern ? `<div class="kasten"><span class="mini leise fett">Interne Notiz (nur Organisation)</span><span style="white-space:pre-wrap">${esc(t.notizIntern)}</span></div>` : ''}
      </section>
      <section class="karte" aria-labelledby="h-mat">
        <div class="kopf"><h2 id="h-mat">Materialien</h2><a class="klein fett" href="#/termin/${att(t.id)}/bearbeiten">verknüpfen</a></div>
        ${mats.map((id) => {
          const m = S.daten.materialien[id];
          const d = L.aktuelleDatei(S.daten, id);
          return `<div class="zeile" style="justify-content:space-between">${d ? `<a href="#" data-a="datei-laden" data-id="${att(d.id)}">${esc(m.titel)}</a>` : `<span>${esc(m.titel)}</span>`}
            <span class="mini fett" style="color:${m.team ? 'var(--gruen-text)' : 'var(--leise)'}">${d ? 'v' + esc(d.version) + ' · aktuell' : 'keine Datei'} · ${formatMats.includes(id) ? 'vom Format' : 'nur dieser Termin'}${m.team ? '' : ' · nicht fürs Team freigegeben'}</span></div>`;
        }).join('') || '<p class="leer">Keine Materialien verknüpft.</p>'}
      </section>
      <section class="karte" aria-labelledby="h-verl">
        <h2 id="h-verl">Verlauf</h2>
        ${verlauf.map((p) => `<span class="klein"><b class="fett">${esc(L.fmtZeitstempel(p.zeit))}</b> · ${esc(L.vorname(p.personName || 'System'))}: ${esc(p.aktion)}${p.text ? ' – ' + esc(p.text) : ''}</span>`).join('') || '<p class="leer">Noch keine Einträge.</p>'}
      </section>
    </div>
    <section class="karte schmal" aria-labelledby="h-bes" style="gap:14px">
      <h2 id="h-bes">Besetzung</h2>
      <div style="display:flex;flex-direction:column;gap:6px">
        <div class="zeile" style="justify-content:space-between"><span class="fett">${b.bestaetigt} von ${b.benoetigt} bestätigt</span>${b.fehlt ? `<span class="fett" style="color:var(--rot-text)">${b.fehlt} ${b.fehlt === 1 ? 'fehlt' : 'fehlen'}</span>` : '<span class="fett" style="color:var(--gruen-text)">vollständig</span>'}</div>
        <div class="balken" aria-hidden="true"><span style="width:${Math.min(100, Math.round(100 * b.bestaetigt / Math.max(1, b.benoetigt)))}%"></span></div>
      </div>
      ${besetzungGruppe('Bestätigt', gruppe('bestaetigt'), t)}
      ${besetzungGruppe('Zugeteilt – wartet auf Zusage', gruppe('zugeteilt'), t)}
      ${besetzungGruppe('Interessiert', gruppe('interessiert'), t)}
      ${besetzungGruppe('Eingeladen, keine Antwort', gruppe('eingeladen'), t)}
      ${besetzungGruppe('Kann nicht', gruppe('kann_nicht'), t)}
      ${besetzungGruppe('Zurückgezogen / nicht berücksichtigt', gruppe('zurueckgezogen').concat(gruppe('nicht_beruecksichtigt')), t)}
      ${t.status !== 'abgesagt' && !vergangen ? `<button class="k gestrichelt" data-a="zuteilen" data-termin="${att(t.id)}">+ Person direkt zuteilen</button>` : ''}
    </section>
  </div>`;
};
function letzteEinladung(personId, terminId) {
  return werte(S.daten.einladungen).filter((e) => e.person === personId && (e.termine || []).includes(terminId)).sort((a, b) => (a.erstellt < b.erstellt ? 1 : -1))[0];
}
function besetzungGruppe(titel, liste, t) {
  if (!liste.length && titel !== 'Bestätigt') return '';
  const vergangen = t.datum < heute() || t.status === 'abgesagt';
  const zeilen = liste.map((e) => {
    const p = person(e.person);
    const konf = e.status !== 'bestaetigt' ? L.konflikteFuer(S.daten, e.person, t.id) : [];
    const ein = letzteEinladung(e.person, t.id);
    const nachricht = werte(S.daten.nachrichten).filter((n) => n.person === e.person && (n.termin === t.id || (n.termine || []).includes(t.id)) && ['einladung', 'zuteilung', 'erinnerung_antwort'].includes(n.anlass)).sort((a, b) => (a.erstellt < b.erstellt ? 1 : -1))[0];
    let info = '';
    if (konf.length) info = `<span class="klein" style="color:var(--rot-text)">⚠ Bereits bestätigt: ${esc(terminTitel(konf[0]))}, ${esc(fd(konf[0].datum, 'kurz'))} ${esc(zeit(konf[0]))}</span>`;
    else if (['eingeladen', 'zugeteilt'].includes(e.status)) {
      const wie = nachricht ? (nachricht.status === 'gesendet' ? 'E-Mail gesendet ' + L.fmtZeitstempel(nachricht.gesendet).slice(0, 6) : nachricht.status === 'manuell_geteilt' ? 'per WhatsApp geteilt (manuell) ' + L.fmtZeitstempel(nachricht.gesendet).slice(0, 6) : nachricht.status === 'fehlgeschlagen' ? 'E-Mail fehlgeschlagen' : nachricht.status === 'vorgemerkt' ? 'Nachricht noch nicht verschickt' : '') : '';
      info = `<span class="klein leise">${esc(wie)}${ein ? (ein.geoeffnet ? ' · Link geöffnet ' + esc(L.fmtZeitstempel(ein.geoeffnet).slice(0, 6)) : ' · Link nicht geöffnet') : ''}</span>`;
    } else if (e.kommentar) info = `<span class="klein leise">„${esc(e.kommentar)}“</span>`;
    else if (e.status === 'interessiert') info = '<span class="klein leise">keine Überschneidung</span>';
    let knoepfe = '';
    if (!vergangen) {
      if (e.status === 'interessiert') knoepfe = konf.length ? '<button class="k klein-k" disabled>Konflikt</button>' : `<button class="k primaer klein-k" data-a="einsatz-bestaetigen" data-id="${att(e.id)}">Bestätigen</button><button class="k klein-k" data-a="einsatz-nb" data-id="${att(e.id)}" title="Nicht berücksichtigen">✕</button>`;
      else if (e.status === 'zugeteilt') knoepfe = `<button class="k klein-k" data-a="einsatz-erinnern" data-id="${att(e.id)}">Erinnern</button><button class="k klein-k" data-a="einsatz-zusage" data-id="${att(e.id)}" ${konf.length ? 'disabled' : ''}>Zusage erhalten</button><button class="k klein-k" data-a="einsatz-entfernen" data-id="${att(e.id)}" title="Entfernen">✕</button>`;
      else if (e.status === 'eingeladen') knoepfe = `<button class="k klein-k" data-a="einsatz-erinnern" data-id="${att(e.id)}">Erinnern</button><button class="k klein-k" data-a="einsatz-entfernen" data-id="${att(e.id)}" title="Entfernen">✕</button>`;
      else if (e.status === 'bestaetigt') knoepfe = `<button class="k klein-k" data-a="einsatz-zurueck" data-id="${att(e.id)}">Zurückziehen</button>`;
      else knoepfe = `<button class="k klein-k leise-k" data-a="einsatz-entfernen" data-id="${att(e.id)}" title="Entfernen">✕</button>`;
    }
    return `<div class="person${konf.length ? ' konflikt' : ''}"><div class="info"><span class="fett">${esc(p ? p.name : '–')}</span>${info}</div>${knoepfe}</div>`;
  }).join('');
  return `<div class="gruppe"><span class="titel">${esc(titel)} (${liste.length})</span>${zeilen || '<span class="leise">Noch niemand bestätigt.</span>'}</div>`;
}

AKT['einsatz-bestaetigen'] = (el) => {
  const e = S.daten.einsaetze[el.dataset.id];
  const p = person(e.person);
  const t = S.daten.termine[e.termin];
  dialog(`${dlgKopf('Einsatz bestätigen')}
    <p><b>${esc(p.name)}</b> für <b>${esc(terminTitel(t))}</b> am ${esc(fd(t.datum, 'kurz'))}, ${esc(zeit(t))} bestätigen?</p>
    <form data-form="bestaetigen"><input type="hidden" name="id" value="${att(e.id)}">
      <label class="check"><input type="checkbox" name="benachrichtigen" data-bool checked> Bestätigung per E-Mail an ${esc(L.vorname(p.name))} senden</label>
      <div class="aktionen"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Bestätigen</button></div>
    </form>`);
};
FORM['bestaetigen'] = async (d) => { schliessen(); await tu('einsatz.status', { id: d.id, status: 'bestaetigt', benachrichtigen: d.benachrichtigen }, 'Bestätigt.'); };
AKT['einsatz-zusage'] = async (el) => {
  const e = S.daten.einsaetze[el.dataset.id];
  if (await bestaetigen('Zusage eintragen?', `Hat ${esc(pname(e.person))} mündlich oder telefonisch zugesagt? Dann wird der Einsatz bestätigt.`, 'Zusage eintragen')) {
    await tu('einsatz.status', { id: e.id, status: 'bestaetigt', zusageErhalten: true }, 'Zusage eingetragen.');
  }
};
AKT['einsatz-nb'] = (el) => {
  const e = S.daten.einsaetze[el.dataset.id];
  dialog(`${dlgKopf('Nicht berücksichtigen')}
    <p>${esc(pname(e.person))} wird für diesen Termin nicht eingeteilt.</p>
    <form data-form="nicht-beruecksichtigen"><input type="hidden" name="id" value="${att(e.id)}">
      <label class="check"><input type="checkbox" name="benachrichtigen" data-bool checked> Kurze Nachricht „Team ist bereits vollständig“ senden</label>
      <div class="aktionen"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div>
    </form>`);
};
FORM['nicht-beruecksichtigen'] = async (d) => { schliessen(); await tu('einsatz.status', { id: d.id, status: 'nicht_beruecksichtigt', benachrichtigen: d.benachrichtigen }, 'Gespeichert.'); };
AKT['einsatz-zurueck'] = async (el) => {
  const e = S.daten.einsaetze[el.dataset.id];
  if (await bestaetigen('Einsatz zurückziehen?', `${esc(pname(e.person))} ist dann nicht mehr für diesen Termin eingeteilt. Bitte die Person selbst informieren.`, 'Zurückziehen', true)) {
    await tu('einsatz.status', { id: e.id, status: 'zurueckgezogen' }, 'Zurückgezogen.');
  }
};
AKT['einsatz-entfernen'] = async (el) => {
  const e = S.daten.einsaetze[el.dataset.id];
  if (await bestaetigen('Aus der Liste entfernen?', `${esc(pname(e.person))} wird bei diesem Termin nicht mehr angezeigt. Ein bereits verschickter Link funktioniert dann nicht mehr für diesen Termin.`, 'Entfernen', true)) {
    await tu('einsatz.status', { id: e.id, status: 'entfernen' }, 'Entfernt.');
  }
};
AKT['einsatz-erinnern'] = async (el) => {
  const e = S.daten.einsaetze[el.dataset.id];
  const p = person(e.person);
  const r = await tu('einsatz.erinnern', { id: e.id, kanal: p.kanal });
  if (!r) return;
  if (r.kanal === 'whatsapp') whatsappDialog([r], 'Erinnerung per WhatsApp teilen');
  else toast('Erinnerung an ' + L.vorname(p.name) + ' gesendet.');
};
AKT['termin-absagen'] = (el) => {
  const t = S.daten.termine[el.dataset.id];
  dialog(`${dlgKopf('Termin absagen')}
    <p>${esc(terminTitel(t))}, ${esc(fd(t.datum, 'kurz'))}. Betroffene Personen werden zur Benachrichtigung vorgemerkt – du prüfst die Nachrichten vor dem Versand.</p>
    <form data-form="termin-absagen"><input type="hidden" name="id" value="${att(t.id)}">
      <label class="feld">Grund (erscheint in der Nachricht)<textarea name="grund" rows="2" placeholder="z. B. Die Klasse ist an diesem Tag auf Exkursion."></textarea></label>
      <div class="aktionen"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k gefahr" type="submit">Termin absagen</button></div>
    </form>`);
};
FORM['termin-absagen'] = async (d) => {
  schliessen();
  const r = await tu('termin.absagen', d, 'Termin abgesagt.');
  if (r && r.vorgemerkt) geh(link('postausgang', { termin: d.id }));
};
AKT['termin-reaktivieren'] = (el) => tu('termin.reaktivieren', { id: el.dataset.id }, 'Termin ist wieder aktiv.');
AKT['termin-loeschen'] = async (el) => {
  if (await bestaetigen('Termin endgültig löschen?', 'Der Termin und alle Meldungen dazu werden gelöscht. Das lässt sich nicht rückgängig machen.', 'Endgültig löschen', true)) {
    const r = await tu('termin.loeschen', { id: el.dataset.id, trotzdem: true }, 'Termin gelöscht.');
    if (r) geh('#/kalender');
  }
};
AKT['datei-laden'] = async (el) => {
  const d = S.daten.dateien[el.dataset.id];
  const url = await S.backend.dateiUrl(d);
  const a = document.createElement('a');
  a.href = url; a.download = d.name || 'datei'; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
};

// Zuteilen-Dialog
AKT['zuteilen'] = (el) => {
  const t = S.daten.termine[el.dataset.termin];
  const es = einsaetzeVon(t.id);
  const zeilen = aktivePersonen().map((p) => {
    const e = es.find((x) => x.person === p.id);
    const konf = L.konflikteFuer(S.daten, p.id, t.id);
    const amTag = werte(S.daten.einsaetze).filter((x) => x.person === p.id && x.status === 'bestaetigt' && S.daten.termine[x.termin] && S.daten.termine[x.termin].datum === t.datum && x.termin !== t.id);
    const kannFormat = (p.formate || []).includes(t.format);
    const hinweise = [];
    if (konf.length) hinweise.push(`<span style="color:var(--rot-text)">⚠ überschneidet sich mit ${esc(terminTitel(konf[0]))}, ${esc(zeit(konf[0]))}</span>`);
    else if (amTag.length) hinweise.push('am selben Tag schon ein Einsatz');
    hinweise.push(kannFormat ? 'kennt das Format' : 'Format noch nie durchgeführt');
    if (e) hinweise.push('aktuell: ' + esc(L.EINSATZ_STATUS[e.status]));
    const gesperrt = konf.length || (e && e.status === 'bestaetigt');
    return `<div class="person${konf.length ? ' konflikt' : ''}">
      <label class="check" style="flex:1 1 200px"><input type="checkbox" name="personen[]" value="${att(p.id)}" ${gesperrt ? 'disabled' : ''}>
      <span style="display:flex;flex-direction:column"><span class="fett">${esc(p.name)}${p.rolle === 'organisation' ? ' <span class="chip neutral">Organisation</span>' : ''}</span><span class="klein leise">${hinweise.join(' · ')}</span></span></label>
      <select name="kanal_${att(p.id)}" aria-label="Kanal für ${att(p.name)}" style="width:auto">${opt('email', 'E-Mail', p.kanal)}${p.telefon ? opt('whatsapp', 'WhatsApp', p.kanal) : ''}</select>
    </div>`;
  }).join('');
  const vorschau = L.nachrichtAusVorlage(S.daten, 'zuteilung', { name: 'Vorname' }, [t], {}, { appUrl: location.origin }).text.replace('{link}', '[persönlicher Link]');
  dialog(`${dlgKopf('Person zuteilen')}
    <p class="klein">${esc(terminTitel(t))} · ${esc(fd(t.datum, 'kurz'))}, ${esc(zeit(t))}. Zugeteilte Personen bekommen einen persönlichen Link und müssen <b>zusagen</b> – erst dann zählen sie als besetzt.</p>
    <form data-form="zuteilen"><input type="hidden" name="termin" value="${att(t.id)}">
      <div style="display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow:auto">${zeilen}</div>
      <label class="check" style="margin-top:12px"><input type="checkbox" name="benachrichtigen" data-bool checked> Benachrichtigen (E-Mail wird gesendet, WhatsApp-Text zum Teilen vorbereitet)</label>
      <details style="margin-top:8px"><summary class="klein">Vorschau der Nachricht</summary><div class="vorschau" style="margin-top:8px">${esc(vorschau)}</div></details>
      <div class="aktionen"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Zuteilen</button></div>
    </form>`, { breit: true });
};
FORM['zuteilen'] = async (d) => {
  const personen = d.personen || [];
  if (!personen.length) { toast('Bitte mindestens eine Person wählen.', 'fehler'); return; }
  const kanaele = {};
  personen.forEach((id) => { kanaele[id] = d['kanal_' + id] || 'email'; });
  schliessen();
  const r = await tu('einsatz.zuteilen', { termin: d.termin, personen, kanaele, benachrichtigen: d.benachrichtigen }, personen.length === 1 ? 'Zugeteilt – wartet auf Zusage.' : 'Zugeteilt – warten auf Zusage.');
  if (r && d.benachrichtigen) {
    const wa = (r.nachrichten || []).filter((n) => n.kanal === 'whatsapp');
    if (wa.length) whatsappDialog(wa, 'Zuteilung per WhatsApp teilen');
  }
};

// WhatsApp-Teilen (manuell, ohne Zustellnachweis)
function whatsappDialog(nachrichten, titel) {
  S.ui.wa = nachrichten;
  dialog(`${dlgKopf(titel || 'Per WhatsApp teilen')}
    <p class="klein leise">WhatsApp öffnet sich mit vorbereitetem Text. Nach dem Senden bitte „als geteilt markieren“. Manuell geteilte Nachrichten haben keinen Zustellnachweis – sichtbar wird nur, ob der Link geöffnet wurde.</p>
    ${nachrichten.map((n, i) => `<div class="person"><div class="info"><span class="fett">${esc(pname(n.person))}</span><span class="klein leise">${esc((person(n.person) || {}).telefon || 'keine Nummer')}</span></div>
      <a class="k wa klein-k" href="${att(n.waLink)}" target="_blank" rel="noopener">In WhatsApp öffnen</a>
      <button class="k klein-k" data-a="kopieren" data-text="${att(n.text)}">Text kopieren</button>
      <button class="k klein-k" data-a="wa-geteilt" data-id="${att(n.nachricht)}" data-i="${i}">Als geteilt markieren</button></div>`).join('')}
    <div class="aktionen"><button class="k primaer" data-a="schliessen">Fertig</button></div>`, { breit: true, keinFokus: true });
}
AKT['wa-geteilt'] = async (el) => {
  await S.backend.aktion('nachricht.geteilt', { ids: [el.dataset.id] });
  el.textContent = '✓ geteilt'; el.disabled = true;
  S.daten = await S.backend.zustand();
};

// ---------------------------------------------------------------------------
// Termin anlegen / bearbeiten
// ---------------------------------------------------------------------------
ANSICHTEN_ORG['termin-neu'] = (r) => terminFormular(null, r.q);
function terminFormular(t, q) {
  q = q || {};
  const neu = !t;
  const D = S.daten;
  const formate = werte(D.formate).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const schulen = werte(D.schulen).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const b = t ? D.buchungen[t.buchung] : null;
  const schuleId = t ? (b ? b.schule : '') : (q.schule || '');
  const fmt = t ? t.format : (q.format || (formate[0] && formate[0].id) || '');
  const f = D.formate[fmt];
  const beginn = t ? t.beginn : '08:00';
  const ende = t ? t.ende : (f ? L.zeitAusMinuten(L.minuten(beginn) + (+f.dauerMin || 180)) : '11:00');
  const kontakte = werte(D.kontakte).filter((k) => k.schule === schuleId);
  const orgPersonen = aktivePersonen().filter((p) => p.rolle === 'organisation');
  const materialien = werte(D.materialien).sort((a, c) => a.titel.localeCompare(c.titel, 'de'));
  const formatMats = (f && f.materialien) || [];
  const v = (feld, std) => esc(t ? (t[feld] === undefined ? '' : t[feld]) : (std === undefined ? '' : std));
  if (!formate.length) return `<h1>Neuer Termin</h1><div class="hinweis info">Lege zuerst ein Workshopformat an: <a href="#/einstellungen">Einstellungen › Formate</a>.</div>`;
  return `
  <div class="klein leise"><a href="#/kalender">Kalender</a> › ${neu ? 'Neuer Termin' : esc(terminTitel(t))}</div>
  <form class="karte" data-form="termin" style="gap:20px">
    <div><h1>${neu ? 'Neuer Termin' : 'Termin bearbeiten'}</h1><p class="klein leise">Pflicht sind nur Schule, Format, Datum, Zeit und benötigte Personen.</p></div>
    ${t ? `<input type="hidden" name="id" value="${att(t.id)}"><input type="hidden" name="version" value="${att(t.version)}">` : ''}
    <fieldset class="raster"><legend>Schule und Kontakt</legend>
      <label class="feld s2">Schule *<span class="zeile" style="flex-wrap:nowrap"><select name="schule" required data-change="tf-schule"><option value="">Bitte wählen …</option>${schulen.map((s) => opt(s.id, s.name, schuleId)).join('')}</select><button type="button" class="k klein-k" data-a="schule-schnell" title="Neue Schule">+ Neu</button></span></label>
      <label class="feld s2">Kontaktperson<span class="zeile" style="flex-wrap:nowrap"><select name="kontakt" id="tf-kontakt"><option value="">–</option>${kontakte.map((k) => opt(k.id, k.name + (k.funktion ? ' (' + k.funktion + ')' : ''), t ? t.kontakt : (b ? b.kontakt : ''))).join('')}</select><button type="button" class="k klein-k" data-a="kontakt-schnell" title="Neue Kontaktperson">+ Neu</button></span></label>
      <label class="feld s4">Veranstaltungsort<input type="text" name="ort" id="tf-ort" value="${v('ort')}" placeholder="${att(schuleId && D.schulen[schuleId] ? D.schulen[schuleId].adresse + ' (Schuladresse)' : 'leer = Schuladresse')}"></label>
    </fieldset>
    <fieldset class="raster"><legend>Workshop</legend>
      <label class="feld s2">Format *<select name="format" required data-change="tf-format">${formate.map((x) => opt(x.id, x.name, fmt)).join('')}</select></label>
      <label class="feld s2">Titel <span class="hilfe">leer = automatisch aus Format, Schule, Klasse</span><input type="text" name="titel" value="${v('titel')}"></label>
      <label class="feld">Datum *<input type="date" name="datum" required value="${att(t ? t.datum : (q.datum || ''))}" min="${neu ? att(heute()) : ''}"></label>
      <label class="feld">Beginn *<input type="time" name="beginn" required value="${att(beginn)}" data-change="tf-beginn" step="300"></label>
      <label class="feld">Ende *<input type="time" name="ende" required value="${att(ende)}" id="tf-ende" step="300"><span class="hilfe" id="tf-dauer">${f ? 'aus Format: ' + Math.round(f.dauerMin / 6) / 10 + ' Std.' : ''}</span></label>
      <label class="feld">Benötigte Personen *<input type="number" name="benoetigt" min="1" max="20" required value="${att(t ? t.benoetigt : (f ? f.teamgroesse : 2))}" id="tf-benoetigt"></label>
      <label class="feld">Klasse<input type="text" name="klasse" value="${v('klasse')}"></label>
      <label class="feld">Teilnehmende<input type="number" name="teilnehmende" min="0" max="999" value="${v('teilnehmende')}"></label>
      <label class="feld s2">Verantwortlich<select name="verantwortlich">${orgPersonen.map((p) => opt(p.id, p.name, t ? t.verantwortlich : S.daten.ich)).join('')}</select></label>
      <label class="feld s2">Projekt<select name="projekt"><option value="">–</option>${werte(D.projekte).filter((p) => p.status !== 'abgeschlossen' || (t && t.projekt === p.id)).map((p) => opt(p.id, p.name, t ? t.projekt : (b ? b.projekt : ''))).join('')}</select></label>
      <label class="feld s4">Hinweise fürs Team <span class="hilfe">sehen bestätigte Teammitglieder</span><textarea name="hinweise" rows="2">${v('hinweise')}</textarea></label>
      <label class="feld s4">Interne Notiz <span class="hilfe">nur Organisation</span><textarea name="notizIntern" rows="2">${v('notizIntern')}</textarea></label>
    </fieldset>
    <fieldset><legend>Materialien</legend>
      <p class="klein leise" id="tf-formatmats">${formatMats.length ? 'Automatisch vom Format: ' + esc(formatMats.map((id) => D.materialien[id] ? D.materialien[id].titel : '').filter(Boolean).join(', ')) : 'Das Format hat keine Standardmaterialien.'}</p>
      <div data-liste="materialien" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px 16px;margin-top:8px">
        ${materialien.filter((m) => !formatMats.includes(m.id)).map((m) => `<label class="check"><input type="checkbox" name="materialien[]" value="${att(m.id)}" ${t && (t.materialien || []).includes(m.id) ? 'checked' : ''}> ${esc(m.titel)}</label>`).join('') || '<span class="leer">Keine weiteren Materialien.</span>'}
      </div>
    </fieldset>
    ${neu ? `<section style="display:flex;flex-direction:column;gap:10px;padding-top:16px;border-top:1px solid var(--linie)">
      <h2>Weitere Termine dieser Buchung</h2>
      <p class="klein leise">Übernimmt alle Angaben oben – nur Datum, Zeit und Klasse ändern.</p>
      <div id="tf-reihe" style="display:flex;flex-direction:column;gap:8px"></div>
      <button type="button" class="k gestrichelt" style="align-self:flex-start" data-a="tf-reihe-plus">+ Termin hinzufügen</button>
    </section>` : ''}
    <div class="aktionen">
      <a class="k leise-k" href="${t ? '#/termin/' + att(t.id) : '#/kalender'}">Abbrechen</a>
      <button class="k${neu ? '' : ' primaer'}" type="submit" name="weiter" value="speichern">Speichern</button>
      ${neu ? '<button class="k primaer" type="submit" name="weiter" value="ausschreiben">Speichern und ausschreiben</button>' : ''}
    </div>
  </form>`;
}
AEND['tf-schule'] = (el) => {
  const s = S.daten.schulen[el.value];
  const sel = $('#tf-kontakt');
  const ks = werte(S.daten.kontakte).filter((k) => k.schule === el.value);
  sel.innerHTML = '<option value="">–</option>' + ks.map((k) => opt(k.id, k.name + (k.funktion ? ' (' + k.funktion + ')' : ''), ks.length === 1 ? k.id : '')).join('');
  $('#tf-ort').placeholder = s ? s.adresse + ' (Schuladresse)' : 'leer = Schuladresse';
};
AEND['tf-format'] = (el) => {
  const f = S.daten.formate[el.value];
  if (!f) return;
  const beginn = $('input[name=beginn]').value || '08:00';
  $('#tf-ende').value = L.zeitAusMinuten(L.minuten(beginn) + (+f.dauerMin || 180));
  $('#tf-dauer').textContent = 'aus Format: ' + Math.round(f.dauerMin / 6) / 10 + ' Std.';
  if (!$('input[name=id]')) $('#tf-benoetigt').value = f.teamgroesse || 2;
  $('#tf-formatmats').textContent = (f.materialien || []).length ? 'Automatisch vom Format: ' + f.materialien.map((id) => S.daten.materialien[id] ? S.daten.materialien[id].titel : '').filter(Boolean).join(', ') : 'Das Format hat keine Standardmaterialien.';
};
AEND['tf-beginn'] = (el) => {
  const f = S.daten.formate[$('select[name=format]').value];
  if (f && el.value) $('#tf-ende').value = L.zeitAusMinuten(L.minuten(el.value) + (+f.dauerMin || 180));
};
AKT['tf-reihe-plus'] = () => {
  const box = $('#tf-reihe');
  const form = box.closest('form');
  const letztes = $$('input[name="weitere_datum[]"]', box).pop();
  const basis = (letztes && letztes.value) || $('input[name=datum]', form).value;
  const vorschlag = basis ? L.plusTage(basis, 7) : '';
  const zeile = document.createElement('div');
  zeile.className = 'zeile';
  zeile.innerHTML = `<label class="feld" style="width:160px">Datum<input type="date" name="weitere_datum[]" value="${att(vorschlag)}" required></label>
    <label class="feld" style="width:110px">Beginn<input type="time" name="weitere_beginn[]" value="${att($('input[name=beginn]', form).value)}" step="300"></label>
    <label class="feld" style="width:110px">Ende<input type="time" name="weitere_ende[]" value="${att($('input[name=ende]', form).value)}" step="300"></label>
    <label class="feld" style="width:120px">Klasse<input type="text" name="weitere_klasse[]" value="${att($('input[name=klasse]', form).value)}"></label>
    <button type="button" class="k klein-k" style="align-self:flex-end" data-a="tf-reihe-weg">Entfernen</button>`;
  box.appendChild(zeile);
};
AKT['tf-reihe-weg'] = (el) => el.closest('.zeile').remove();
FORM['termin'] = async (d, form, knopf) => {
  const weiter = knopf && knopf.value;
  const daten = {
    schule: d.schule, kontakt: d.kontakt, ort: d.ort, format: d.format, titel: d.titel, datum: d.datum, beginn: d.beginn, ende: d.ende,
    benoetigt: d.benoetigt, klasse: d.klasse, teilnehmende: d.teilnehmende, verantwortlich: d.verantwortlich, projekt: d.projekt,
    hinweise: d.hinweise, notizIntern: d.notizIntern, materialien: d.materialien || []
  };
  if (d.id) { daten.id = d.id; daten.version = +d.version; }
  else {
    daten.weitere = (d.weitere_datum || []).map((datum, i) => ({ datum, beginn: d.weitere_beginn[i], ende: d.weitere_ende[i], klasse: d.weitere_klasse[i] })).filter((w) => w.datum);
    daten.buchungNotizen = '';
  }
  const r = await tu('termin.speichern', daten, d.id ? 'Gespeichert.' : ((x) => (x.ids.length > 1 ? x.ids.length + ' Termine angelegt.' : 'Termin angelegt.')));
  if (!r) return;
  if (weiter === 'ausschreiben') { S.ui.as = null; geh(link('ausschreibung', { termine: r.ids.join(',') })); }
  else geh('#/termin/' + r.id);
  if (r.vorgemerkt) toast(r.vorgemerkt + ' Benachrichtigung(en) zur Änderung vorgemerkt.');
  if (r.konflikte && r.konflikte.length) toast('Achtung: Durch die Änderung gibt es eine Doppelbuchung.', 'fehler');
};
AKT['schule-schnell'] = () => {
  dialog(`${dlgKopf('Neue Schule')}<form data-form="schule-schnell" class="raster">
    <label class="feld s4">Name *<input name="name" required></label>
    <label class="feld s2">Schultyp<input name="typ" placeholder="AHS, BHS, MS …"></label>
    <label class="feld s4">Adresse<input name="adresse" placeholder="Straße Nr., PLZ Ort"></label>
    <div class="aktionen s4"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Anlegen</button></div></form>`);
};
FORM['schule-schnell'] = async (d) => {
  try {
    const r = await stillAktion('schule.speichern', d);
    schliessen();
    const sel = $('select[name=schule]');
    sel.insertAdjacentHTML('beforeend', opt(r.id, d.name, r.id));
    sel.value = r.id;
    AEND['tf-schule'](sel);
    toast('Schule angelegt.');
  } catch (e) { fehlerZeigen(e); }
};
AKT['kontakt-schnell'] = () => {
  const schule = $('select[name=schule]').value;
  if (!schule) { toast('Bitte zuerst die Schule wählen.', 'fehler'); return; }
  dialog(`${dlgKopf('Neue Kontaktperson')}<form data-form="kontakt-schnell" class="raster"><input type="hidden" name="schule" value="${att(schule)}">
    <label class="feld s2">Name *<input name="name" required></label><label class="feld s2">Funktion<input name="funktion"></label>
    <label class="feld s2">E-Mail<input type="email" name="email"></label><label class="feld s2">Telefon<input type="tel" name="telefon"></label>
    <div class="aktionen s4"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Anlegen</button></div></form>`);
};
FORM['kontakt-schnell'] = async (d) => {
  try {
    const r = await stillAktion('kontakt.speichern', d);
    schliessen();
    const sel = $('#tf-kontakt');
    sel.insertAdjacentHTML('beforeend', opt(r.id, d.name, r.id));
    sel.value = r.id;
    toast('Kontaktperson angelegt.');
  } catch (e) { fehlerZeigen(e); }
};

// ---------------------------------------------------------------------------
// Ausschreibung
// ---------------------------------------------------------------------------
function asEntwurf(q) {
  if (S.ui.as && (!q.termine || S.ui.as.quelle === q.termine)) return S.ui.as;
  const vorlage = (S.daten.einstellungen.app.vorlagen || L.STANDARD_VORLAGEN).einladung;
  const termine = q.termine ? q.termine.split(',').filter((id) => S.daten.termine[id]) : [];
  const team = aktivePersonen().filter((p) => p.rolle === 'team');
  const kanaele = {};
  aktivePersonen().forEach((p) => { kanaele[p.id] = p.kanal === 'whatsapp' && p.telefon ? 'whatsapp' : 'email'; });
  S.ui.as = {
    quelle: q.termine || '', termine: new Set(termine), personen: new Set(team.map((p) => p.id)), kanaele, modus: 'interesse',
    frist: L.plusTage(heute(), 3), betreff: vorlage.betreff, text: vorlage.text, vorschau: team[0] ? team[0].id : '', alleTermine: false, ergebnis: null
  };
  return S.ui.as;
}
ANSICHTEN_ORG.ausschreibung = (r) => {
  const A = asEntwurf(r.q);
  if (A.ergebnis) return asErgebnis(A);
  const h = heute();
  const kandidaten = werte(S.daten.termine).filter((t) => t.datum >= h && t.status !== 'abgesagt' && (A.alleTermine || besetzung(t).fehlt > 0 || A.termine.has(t.id))).sort(sortTermine);
  const gewaehlt = kandidaten.filter((t) => A.termine.has(t.id));
  const personen = aktivePersonen();
  const vorschauPerson = person(A.vorschau) || personen[0];
  const vorschau = gewaehlt.length && vorschauPerson ? L.nachrichtAusVorlage(S.daten, 'einladung', vorschauPerson, gewaehlt, { frist: A.frist ? 'bis ' + fd(A.frist, 'kurz') : '' }, { appUrl: location.origin }, { betreff: A.betreff, text: A.text }) : null;
  const empf = personen.filter((p) => A.personen.has(p.id));
  const nEmail = empf.filter((p) => A.kanaele[p.id] !== 'whatsapp').length;
  const nWa = empf.length - nEmail;
  return `
  <div class="kopfzeile"><div><h1>Neue Ausschreibung</h1><p class="unter">Termine wählen, Empfänger wählen, Nachricht prüfen, senden.</p></div></div>
  <div class="spalten">
    <div class="halb" style="display:flex;flex-direction:column;gap:20px">
      <section class="karte" aria-labelledby="as-t">
        <div class="kopf"><h2 id="as-t">1 · Termine (${gewaehlt.length})</h2><label class="check klein"><input type="checkbox" data-change="as-alle" ${A.alleTermine ? 'checked' : ''}> auch vollständig besetzte zeigen</label></div>
        ${kandidaten.map((t) => `<label class="person" style="cursor:pointer"><input type="checkbox" data-change="as-termin" value="${att(t.id)}" ${A.termine.has(t.id) ? 'checked' : ''} style="width:18px;height:18px">
          <span class="info"><span class="fett">${esc(fd(t.datum, 'kurz'))} · ${esc(zeit(t))}</span><span class="klein leise">${esc(formatName(t.format))} · ${esc(schuleZuTermin(t) ? schuleZuTermin(t).name : '')} ${esc(t.klasse || '')} · ${t.benoetigt} ${t.benoetigt === 1 ? 'Person' : 'Personen'}</span></span>${chip(t)}</label>`).join('') || '<p class="leer">Keine offenen Termine. <a href="#/termin-neu">Termin anlegen</a></p>'}
        <fieldset style="display:flex;flex-direction:column;gap:6px;margin-top:6px"><legend class="klein" style="margin-bottom:4px">Modus</legend>
          <label class="check"><input type="radio" name="as-modus" value="interesse" data-change="as-modus" ${A.modus === 'interesse' ? 'checked' : ''}> Interesse melden – die Organisation bestätigt (Standard)</label>
          <label class="check"><input type="radio" name="as-modus" value="sofort" data-change="as-modus" ${A.modus === 'sofort' ? 'checked' : ''}> Sofort verbindlich eintragen (wer zuerst kommt)</label>
        </fieldset>
        <label class="feld" style="max-width:220px">Antwort bis<input type="date" value="${att(A.frist)}" data-change="as-frist" min="${att(h)}"></label>
      </section>
      <section class="karte" aria-labelledby="as-e">
        <div class="kopf"><h2 id="as-e">2 · Empfänger (${empf.length})</h2>
          <div class="segment klein" role="group" aria-label="Schnellauswahl"><button data-a="as-pers" data-was="team">Ganzes Team</button><button data-a="as-pers" data-was="format">Passendes Format</button><button data-a="as-pers" data-was="keine">Keine</button></div></div>
        ${personen.map((p) => {
          const hinweise = [];
          gewaehlt.forEach((t) => {
            const k = L.konflikteFuer(S.daten, p.id, t.id);
            if (k.length) hinweise.push(`<span style="color:var(--rot-text)">⚠ Überschneidung ${esc(fd(t.datum, 'kurz'))}</span>`);
            const e = einsaetzeVon(t.id).find((x) => x.person === p.id);
            if (e && e.status === 'bestaetigt') hinweise.push(`schon bestätigt ${esc(fd(t.datum, 'kurz'))}`);
            else if (e && e.status === 'kann_nicht') hinweise.push(`kann nicht ${esc(fd(t.datum, 'kurz'))}`);
          });
          const fehltFormat = gewaehlt.some((t) => !(p.formate || []).includes(t.format));
          if (gewaehlt.length && fehltFormat) hinweise.push('Format teils noch nie durchgeführt');
          if (p.notiz) hinweise.push('Notiz: ' + esc(p.notiz));
          return `<div class="person" style="padding:8px 10px"><label class="check" style="flex:1 1 200px"><input type="checkbox" data-change="as-person" value="${att(p.id)}" ${A.personen.has(p.id) ? 'checked' : ''}>
            <span style="display:flex;flex-direction:column"><span class="fett">${esc(p.name)}${p.rolle === 'organisation' ? ' <span class="chip neutral">Org.</span>' : ''}</span>${hinweise.length ? `<span class="klein leise">${hinweise.join(' · ')}</span>` : ''}</span></label>
            <select data-change="as-kanal" data-person="${att(p.id)}" aria-label="Kanal" style="width:auto">${opt('email', 'E-Mail', A.kanaele[p.id])}${p.telefon ? opt('whatsapp', 'WhatsApp', A.kanaele[p.id]) : ''}</select></div>`;
        }).join('')}
      </section>
    </div>
    <div class="halb" style="display:flex;flex-direction:column;gap:20px">
      <section class="karte" aria-labelledby="as-n">
        <h2 id="as-n">3 · Nachricht</h2>
        <label class="feld">Betreff<input type="text" value="${att(A.betreff)}" data-input="as-betreff"></label>
        <label class="feld">Text <span class="hilfe">Platzhalter: {vorname} {termine} {frist} {link} {absender} – {link} ist Pflicht</span><textarea rows="9" data-input="as-text">${esc(A.text)}</textarea></label>
      </section>
      <section class="karte" aria-labelledby="as-v">
        <div class="kopf"><h2 id="as-v">4 · Vorschau</h2><label class="feld" style="flex-direction:row;align-items:center;gap:8px">für <select data-change="as-vorschau" style="width:auto">${empf.map((p) => opt(p.id, p.name, vorschauPerson && vorschauPerson.id)).join('')}</select></label></div>
        ${vorschau ? `<span class="klein leise">Betreff: ${esc(vorschau.betreff)}</span><div class="vorschau" id="as-vorschau">${esc(vorschau.text.replace('{link}', location.origin + '/#/e/••••••••'))}</div>
          <span class="klein leise">Jede Person bekommt einen eigenen Link. Er gilt bis zum Termin und zeigt keine Schulkontakte.</span>` : '<p class="leer">Bitte Termine und Empfänger wählen.</p>'}
      </section>
    </div>
  </div>
  <div class="hinweis info klebeleiste">
    <span><b>${empf.length} Empfänger</b> · ${nEmail} per E-Mail, ${nWa} per WhatsApp · ${gewaehlt.length} ${gewaehlt.length === 1 ? 'Termin' : 'Termine'}</span>
    <span class="zeile"><a class="k leise-k" href="#/kalender">Abbrechen</a><button class="k primaer" data-a="as-senden" ${gewaehlt.length && empf.length ? '' : 'disabled'}>${nEmail ? nEmail + ' E-Mail' + (nEmail === 1 ? '' : 's') + ' senden' : 'Ausschreibung erstellen'}${nWa ? ' + ' + nWa + '× WhatsApp' : ''}</button></span>
  </div>`;
};
AEND['as-termin'] = (el) => { const A = S.ui.as; if (el.checked) A.termine.add(el.value); else A.termine.delete(el.value); render(); };
AEND['as-alle'] = (el) => { S.ui.as.alleTermine = el.checked; render(); };
AEND['as-modus'] = (el) => { S.ui.as.modus = el.value; };
AEND['as-frist'] = (el) => { S.ui.as.frist = el.value; render(); };
AEND['as-person'] = (el) => { const A = S.ui.as; if (el.checked) A.personen.add(el.value); else A.personen.delete(el.value); render(); };
AEND['as-kanal'] = (el) => { S.ui.as.kanaele[el.dataset.person] = el.value; render(); };
AEND['as-vorschau'] = (el) => { S.ui.as.vorschau = el.value; render(); };
AKT['as-pers'] = (el) => {
  const A = S.ui.as;
  const ts = Array.from(A.termine).map((id) => S.daten.termine[id]).filter(Boolean);
  A.personen = new Set(aktivePersonen().filter((p) => {
    if (el.dataset.was === 'keine') return false;
    if (p.rolle !== 'team') return false;
    if (el.dataset.was === 'format') return ts.length ? ts.some((t) => (p.formate || []).includes(t.format)) : true;
    return true;
  }).map((p) => p.id));
  render();
};
const INPUT = {};
document.addEventListener('input', (ev) => {
  const el = ev.target.closest('[data-input]');
  if (el && INPUT[el.dataset.input]) INPUT[el.dataset.input](el);
});
let asTimer = null;
function asVorschauAktualisieren() {
  clearTimeout(asTimer);
  asTimer = setTimeout(() => {
    const A = S.ui.as;
    const box = $('#as-vorschau');
    if (!box) return;
    const gewaehlt = Array.from(A.termine).map((id) => S.daten.termine[id]).filter(Boolean).sort(sortTermine);
    const p = person(A.vorschau) || aktivePersonen()[0];
    const v = L.nachrichtAusVorlage(S.daten, 'einladung', p, gewaehlt, { frist: A.frist ? 'bis ' + fd(A.frist, 'kurz') : '' }, { appUrl: location.origin }, { betreff: A.betreff, text: A.text });
    box.textContent = v.text.replace('{link}', location.origin + '/#/e/••••••••');
  }, 150);
}
INPUT['as-betreff'] = (el) => { S.ui.as.betreff = el.value; };
INPUT['as-text'] = (el) => { S.ui.as.text = el.value; asVorschauAktualisieren(); };
AKT['as-senden'] = async (el) => {
  const A = S.ui.as;
  if (!A.text.includes('{link}')) { toast('Der Text muss den Platzhalter {link} enthalten.', 'fehler'); return; }
  el.disabled = true;
  const personen = Array.from(A.personen).filter((id) => person(id));
  const kanaele = {};
  personen.forEach((id) => { kanaele[id] = A.kanaele[id] || 'email'; });
  try {
    const r = await S.backend.aktion('ausschreibung.erstellen', { termine: Array.from(A.termine), personen, kanaele, modus: A.modus, frist: A.frist, betreff: A.betreff, text: A.text });
    S.daten = await S.backend.zustand();
    A.ergebnis = r;
    render();
    toast('Ausschreibung erstellt.');
  } catch (e) { el.disabled = false; fehlerZeigen(e); }
};
function asErgebnis(A) {
  const r = A.ergebnis;
  const mails = r.nachrichten.filter((n) => n.kanal !== 'whatsapp');
  const wa = r.nachrichten.filter((n) => n.kanal === 'whatsapp');
  S.ui.wa = wa;
  return `
  <div class="kopfzeile"><div><h1>Ausschreibung erstellt</h1><p class="unter">${r.nachrichten.length} persönliche Einladungen.</p></div>
    <div class="zeile"><button class="k" data-a="as-neu">Neue Ausschreibung</button><a class="k primaer" href="#/kalender">Zum Kalender</a></div></div>
  <div class="spalten">
    <section class="karte halb"><h2>E-Mail (${mails.length})</h2>
      ${mails.map((n) => { const m = S.daten.nachrichten[n.nachricht]; const st = m ? m.status : ''; return `<div class="person"><div class="info"><span class="fett">${esc(pname(n.person))}</span><span class="klein leise">${esc((person(n.person) || {}).email || '')}</span></div><span class="chip ${st === 'gesendet' ? 'gruen' : st === 'fehlgeschlagen' ? 'rot' : 'neutral'}">${st === 'gesendet' ? 'gesendet' : st === 'fehlgeschlagen' ? 'fehlgeschlagen' : 'wird gesendet'}</span></div>`; }).join('') || '<p class="leer">Keine.</p>'}
      <p class="klein leise">„gesendet“ heißt: vom Mailserver angenommen – nicht „gelesen“.</p>
    </section>
    <section class="karte halb"><h2>WhatsApp zum Teilen (${wa.length})</h2>
      ${wa.map((n) => `<div class="person"><div class="info"><span class="fett">${esc(pname(n.person))}</span><span class="klein leise">${esc((person(n.person) || {}).telefon || '')}</span></div>
        <a class="k wa klein-k" href="${att(n.waLink)}" target="_blank" rel="noopener">In WhatsApp öffnen</a><button class="k klein-k" data-a="kopieren" data-text="${att(n.text)}">Text kopieren</button>
        <button class="k klein-k" data-a="wa-geteilt" data-id="${att(n.nachricht)}" ${S.daten.nachrichten[n.nachricht] && S.daten.nachrichten[n.nachricht].status === 'manuell_geteilt' ? 'disabled' : ''}>${S.daten.nachrichten[n.nachricht] && S.daten.nachrichten[n.nachricht].status === 'manuell_geteilt' ? '✓ geteilt' : 'Als geteilt markieren'}</button></div>`).join('') || '<p class="leer">Keine.</p>'}
      <p class="klein leise">Manuell geteilt = keine Zustellbestätigung. Sichtbar ist nur, ob der Link geöffnet wurde.</p>
      <hr class="trenner"><h3>Text für eine WhatsApp-Gruppe</h3>
      <div class="vorschau" id="as-gruppe">${esc(r.gruppenText)}</div>
      <p class="klein leise">Der Gruppenlink ist nicht persönlich und zeigt Inhalte erst nach Anmeldung.</p>
      <button class="k" data-a="kopieren" data-von="#as-gruppe">Gruppentext kopieren</button>
    </section>
  </div>`;
}
AKT['as-neu'] = () => { S.ui.as = null; geh('#/ausschreibung'); };

// ---------------------------------------------------------------------------
// Postausgang
// ---------------------------------------------------------------------------
const ANLASS = { einladung: 'Einladung', zuteilung: 'Zuteilung', erinnerung_antwort: 'Erinnerung (Antwort)', bestaetigung: 'Bestätigung', nicht_beruecksichtigt: 'Nicht berücksichtigt', aenderung: 'Änderung', terminabsage: 'Terminabsage', erinnerung_einsatz: 'Erinnerung (Einsatz)', rueckzug: 'Rückzug', sammelmail: 'Sammelmail' };
const NSTATUS = { vorgemerkt: 'vorgemerkt', gesendet: 'gesendet', fehlgeschlagen: 'fehlgeschlagen', manuell_geteilt: 'manuell geteilt', verworfen: 'verworfen' };
ANSICHTEN_ORG.postausgang = (r) => {
  if (r.q.status) S.ui.postausgang = r.q.status;
  const filter = S.ui.postausgang;
  let liste = werte(S.daten.nachrichten).sort((a, b) => (a.erstellt < b.erstellt ? 1 : -1));
  if (r.q.termin) liste = liste.filter((n) => n.termin === r.q.termin || (n.termine || []).includes(r.q.termin));
  if (filter !== 'alle') liste = liste.filter((n) => n.status === filter);
  const anzahl = (st) => werte(S.daten.nachrichten).filter((n) => n.status === st).length;
  const t = r.q.termin ? S.daten.termine[r.q.termin] : null;
  return `
  <div class="kopfzeile"><div><h1>Postausgang</h1><p class="unter">${t ? 'Gefiltert: ' + esc(terminTitel(t)) + ', ' + esc(fd(t.datum, 'kurz')) + ' · <a href="#/postausgang">alle anzeigen</a>' : 'Alle Nachrichten an das Team mit Status.'}</p></div></div>
  <div class="segment" role="group" aria-label="Status">${['vorgemerkt', 'gesendet', 'manuell_geteilt', 'fehlgeschlagen', 'alle'].map((s) => `<button data-a="pa-filter" data-status="${s}" class="${filter === s ? 'aktiv' : ''}">${s === 'alle' ? 'Alle' : esc(NSTATUS[s])}${s !== 'alle' ? ' (' + anzahl(s) + ')' : ''}</button>`).join('')}</div>
  ${filter === 'vorgemerkt' && liste.length ? `<div class="zeile"><label class="check"><input type="checkbox" data-change="pa-alle"> alle auswählen</label><button class="k primaer" data-a="pa-senden">Ausgewählte senden</button><button class="k" data-a="pa-verwerfen">Ausgewählte verwerfen</button></div>` : ''}
  ${filter === 'fehlgeschlagen' && liste.length ? '<div class="hinweis fehler">Meist stimmt die Mail-Einstellung (SMTP) nicht oder die Adresse ist falsch. Einstellung prüfen, dann die Person neu anschreiben.</div>' : ''}
  <div class="tabelle-box"><table>
    <thead><tr>${filter === 'vorgemerkt' ? '<th><span class="sr">Auswahl</span></th>' : ''}<th>Empfänger</th><th>Kanal</th><th>Anlass</th><th>Betreff</th><th>Erstellt</th><th>Status</th></tr></thead>
    <tbody>${liste.map((n) => `<tr>
      ${filter === 'vorgemerkt' ? `<td><input type="checkbox" class="pa-wahl" value="${att(n.id)}" aria-label="Auswählen"></td>` : ''}
      <td>${esc(pname(n.person))}</td><td>${n.kanal === 'whatsapp' ? 'WhatsApp' : 'E-Mail'}</td><td>${esc(ANLASS[n.anlass] || n.anlass)}</td>
      <td><a href="#" data-a="pa-zeigen" data-id="${att(n.id)}">${esc(n.betreff)}</a>${n.fehler ? `<br><span class="klein" style="color:var(--rot-text)">${esc(n.fehler)}</span>` : ''}</td>
      <td style="white-space:nowrap">${esc(L.fmtZeitstempel(n.erstellt))}</td>
      <td><span class="chip ${n.status === 'gesendet' ? 'gruen' : n.status === 'fehlgeschlagen' ? 'rot' : n.status === 'vorgemerkt' ? 'orange' : 'neutral'}">${esc(NSTATUS[n.status] || n.status)}</span></td></tr>`).join('') || `<tr><td colspan="7" class="leer">Keine Nachrichten.</td></tr>`}</tbody>
  </table></div>`;
};
AKT['pa-filter'] = (el) => { S.ui.postausgang = el.dataset.status; const q = S.route.q.termin ? { termin: S.route.q.termin } : null; geh(link('postausgang', q)); };
AEND['pa-alle'] = (el) => $$('.pa-wahl').forEach((c) => { c.checked = el.checked; });
AKT['pa-zeigen'] = (el) => {
  const n = S.daten.nachrichten[el.dataset.id];
  dialog(`${dlgKopf(n.betreff)}<p class="klein leise">An ${esc(pname(n.person))} · ${n.kanal === 'whatsapp' ? 'WhatsApp' : 'E-Mail'} · ${esc(NSTATUS[n.status])}</p>
    <div class="vorschau">${esc(n.text.replace('{link}', '[persönlicher Link – wird beim Senden erzeugt]'))}</div>
    <div class="aktionen">${n.status === 'vorgemerkt' ? `<button class="k" data-a="pa-einzeln-verwerfen" data-id="${att(n.id)}">Verwerfen</button><button class="k primaer" data-a="pa-einzeln-senden" data-id="${att(n.id)}">${n.kanal === 'whatsapp' ? 'Für WhatsApp vorbereiten' : 'Senden'}</button>` : '<button class="k" data-a="schliessen">Schließen</button>'}</div>`, { breit: true, keinFokus: true });
};
async function paSenden(ids) {
  if (!ids.length) { toast('Bitte Nachrichten auswählen.', 'fehler'); return; }
  schliessen();
  const r = await tu('nachricht.senden', { ids });
  if (!r) return;
  const wa = r.nachrichten.filter((n) => n.kanal === 'whatsapp');
  const mails = r.nachrichten.length - wa.length;
  if (mails) toast(mails + ' E-Mail(s) gesendet.');
  if (wa.length) whatsappDialog(wa);
}
AKT['pa-senden'] = () => paSenden($$('.pa-wahl:checked').map((c) => c.value));
AKT['pa-einzeln-senden'] = (el) => paSenden([el.dataset.id]);
AKT['pa-verwerfen'] = async () => {
  const ids = $$('.pa-wahl:checked').map((c) => c.value);
  if (!ids.length) { toast('Bitte Nachrichten auswählen.', 'fehler'); return; }
  await tu('nachricht.verwerfen', { ids }, 'Verworfen.');
};
AKT['pa-einzeln-verwerfen'] = async (el) => { schliessen(); await tu('nachricht.verwerfen', { ids: [el.dataset.id] }, 'Verworfen.'); };
