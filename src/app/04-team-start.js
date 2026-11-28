/* Team-Bereich und Programmstart */

function meineEinsaetze() { return werte(S.daten.einsaetze).filter((e) => e.person === S.daten.ich); }
function teamTermin(e) { return S.daten.termine[e.termin]; }
function teamOffene() {
  const h = heute();
  return meineEinsaetze().filter((e) => ['eingeladen', 'zugeteilt'].includes(e.status) && teamTermin(e) && teamTermin(e).datum >= h && teamTermin(e).status !== 'abgesagt');
}
function teamModus(e) { const a = S.daten.ausschreibungen[e.ausschreibung]; return a ? a.modus : 'interesse'; }
function teamKarteFuer(e) { return teamKarte(teamTermin(e), { status: e.status, modus: teamModus(e), kommentar: e.kommentar }); }
const nachTermin = (a, b) => sortTermine(teamTermin(a), teamTermin(b));

ANSICHTEN_TEAM.start = () => {
  const h = heute();
  const meine = meineEinsaetze().filter((e) => teamTermin(e));
  const bestaetigt = meine.filter((e) => e.status === 'bestaetigt' && teamTermin(e).datum >= h).sort(nachTermin);
  const offen = teamOffene();
  const meldungen = meine.filter((e) => e.status === 'interessiert' && teamTermin(e).datum >= h).sort(nachTermin);
  const aufgaben = werte(S.daten.aufgaben).filter((a) => !a.erledigt).sort((a, b) => ((a.faellig || '9') < (b.faellig || '9') ? -1 : 1));
  const matIds = Array.from(new Set([].concat(...bestaetigt.map((e) => teamTermin(e).materialien || []))));
  const p = ich();
  return `
  <h1 style="padding:0 4px">Hallo ${esc(L.vorname(p.name))}!</h1>
  ${installHinweis()}
  ${offen.length ? `<a href="#/offen" class="hinweis warn" style="text-decoration:none"><span style="display:flex;flex-direction:column"><b>${offen.length} ${offen.length === 1 ? 'Anfrage wartet' : 'Anfragen warten'} auf deine Antwort</b><span class="klein">${offen.some((e) => e.status === 'zugeteilt') ? 'Du wurdest eingeplant – bitte bestätigen.' : 'Kannst du?'}</span></span><span aria-hidden="true" style="font-size:20px">›</span></a>` : ''}
  <section style="display:flex;flex-direction:column;gap:10px" aria-labelledby="t-eins">
    <h2 id="t-eins" style="padding:0 4px">Meine nächsten Einsätze</h2>
    ${bestaetigt.length ? teamKarteFuer(bestaetigt[0]) + bestaetigt.slice(1, 4).map((e) => {
      const t = teamTermin(e);
      return `<a class="tkarte ok" href="#/einsaetze" style="flex-direction:row;justify-content:space-between;align-items:center;color:inherit;text-decoration:none"><span style="display:flex;flex-direction:column"><b>${esc(fd(t.datum, 'kurz'))} · ${esc(t.beginn)}</b><span class="klein" style="color:var(--text-2)">${esc(t.schule)}${t.klasse ? ', ' + esc(t.klasse) : ''} · ${esc(t.formatName)}</span></span><span aria-hidden="true">›</span></a>`;
    }).join('') : '<p class="leer" style="padding:0 4px">Gerade keine bestätigten Einsätze.</p>'}
    <button class="k leise-k klein-k" style="align-self:flex-start" data-a="kalender-abo">Einsätze im Handykalender abonnieren</button>
  </section>
  ${meldungen.length ? `<section style="display:flex;flex-direction:column;gap:10px" aria-labelledby="t-meld"><h2 id="t-meld" style="padding:0 4px">Meine Meldungen</h2>
    <div class="karte" style="padding:4px 16px;gap:0"><div class="liste">${meldungen.map((e) => { const t = teamTermin(e); return `<div class="eintrag"><div class="was"><b class="fett">${esc(fd(t.datum, 'kurz'))} · ${esc(t.schule)}</b><span class="klein leise">${esc(t.formatName)}</span></div><span class="mini fett" style="color:var(--akzent-dunkel)">wartet auf Bestätigung</span></div>`; }).join('')}</div></div></section>` : ''}
  ${matIds.length ? `<section style="display:flex;flex-direction:column;gap:10px" aria-labelledby="t-mat"><h2 id="t-mat" style="padding:0 4px">Passende Materialien</h2>
    <div class="karte" style="padding:4px 16px;gap:0"><div class="liste">${matIds.map((id) => { const m = S.daten.materialien[id]; const d = L.aktuelleDatei(S.daten, id); return m ? `<div class="eintrag"><div class="was">${d ? `<a href="#" data-a="datei-laden" data-id="${att(d.id)}">${esc(m.titel)}</a>` : esc(m.titel)}</div>${d ? `<span class="mini fett" style="color:var(--gruen-text)">v${esc(d.version)} · aktuell</span>` : ''}</div>` : ''; }).join('')}</div></div></section>` : ''}
  ${aufgaben.length ? `<section style="display:flex;flex-direction:column;gap:10px" aria-labelledby="t-auf"><h2 id="t-auf" style="padding:0 4px">Meine Aufgaben</h2>
    ${aufgaben.slice(0, 3).map(teamAufgabe).join('')}${aufgaben.length > 3 ? '<a href="#/aufgaben" class="klein" style="padding:0 4px">Alle Aufgaben</a>' : ''}</section>` : ''}`;
};
ANSICHTEN_TEAM.offen = () => {
  const h = heute();
  const liste = meineEinsaetze().filter((e) => teamTermin(e) && teamTermin(e).datum >= h && ['eingeladen', 'zugeteilt', 'interessiert', 'kann_nicht'].includes(e.status)).sort(nachTermin);
  return `<h1 style="padding:0 4px">Offene Workshops</h1>
    <p class="klein leise" style="padding:0 4px">Anfragen an dich. Bei Ausschreibungen bestätigt die Organisation; bei Zuteilungen reicht deine Zusage.</p>
    ${liste.map(teamKarteFuer).join('') || '<p class="leer" style="padding:0 4px">Gerade keine offenen Anfragen. Neue kommen per E-Mail oder WhatsApp.</p>'}`;
};
ANSICHTEN_TEAM.einsaetze = () => {
  const h = heute();
  const meine = meineEinsaetze().filter((e) => e.status === 'bestaetigt' && teamTermin(e));
  const kommend = meine.filter((e) => teamTermin(e).datum >= h).sort(nachTermin);
  const vorbei = meine.filter((e) => teamTermin(e).datum < h).sort(nachTermin).reverse().slice(0, 20);
  return `<h1 style="padding:0 4px">Meine Einsätze</h1>
    ${kommend.map(teamKarteFuer).join('') || '<p class="leer" style="padding:0 4px">Keine kommenden Einsätze.</p>'}
    <button class="k" data-a="kalender-abo">Im Handykalender abonnieren</button>
    ${vorbei.length ? `<h2 style="padding:0 4px">Vergangene Einsätze</h2><div class="karte" style="padding:4px 16px;gap:0"><div class="liste">${vorbei.map((e) => { const t = teamTermin(e); return `<div class="eintrag"><div class="was"><span class="fett">${esc(fd(t.datum))}</span><span class="klein leise">${esc(t.schule)} · ${esc(t.formatName)}</span></div></div>`; }).join('')}</div></div>` : ''}`;
};
ANSICHTEN_TEAM.materialien = () => `<h1 style="padding:0 4px">Materialien</h1><p class="klein leise" style="padding:0 4px">Freigegebene Workshopunterlagen, immer in der aktuellen Version.</p>${materialListe(false)}`;
function teamAufgabe(a) {
  return `<div class="tkarte" style="gap:8px">
    <label class="check"><input type="checkbox" data-change="aufgabe-erledigt" value="${att(a.id)}" ${a.erledigt ? 'checked' : ''} style="width:22px;height:22px">
      <span style="display:flex;flex-direction:column"><span style="${a.erledigt ? 'text-decoration:line-through;color:var(--leise)' : ''}">${esc(a.titel)}</span><span class="klein leise">${esc(a.projektName || '')}${a.faellig ? ' · bis ' + esc(fd(a.faellig, 'kurz')) : ''}</span></span></label>
    ${(a.kommentare || []).map((k) => `<span class="klein"><b class="fett">${esc(L.vorname(k.name))}</b>: ${esc(k.text)}</span>`).join('')}
    <form data-form="aufgabe-kommentar" class="zeile" style="flex-wrap:nowrap"><input type="hidden" name="id" value="${att(a.id)}"><input type="text" name="text" placeholder="Kommentar" aria-label="Kommentar" required><button class="k klein-k" type="submit">Senden</button></form>
  </div>`;
}
ANSICHTEN_TEAM.aufgaben = () => {
  const alle = werte(S.daten.aufgaben).sort((a, b) => (a.erledigt - b.erledigt) || ((a.faellig || '9') < (b.faellig || '9') ? -1 : 1));
  const projekte = werte(S.daten.projekte);
  return `<h1 style="padding:0 4px">Meine Aufgaben</h1>
    ${alle.map(teamAufgabe).join('') || '<p class="leer" style="padding:0 4px">Keine Aufgaben.</p>'}
    ${projekte.length ? `<h2 style="padding:0 4px">Meine Projekte</h2>${projekte.map((p) => `<div class="tkarte"><b>${esc(p.name)}</b><span class="chip neutral" style="align-self:flex-start">${esc(L.PROJEKT_STATUS[p.status])}</span>${p.beschreibung ? `<span class="klein">${esc(p.beschreibung)}</span>` : ''}${p.naechsteSchritte ? `<span class="klein leise">Nächste Schritte: ${esc(p.naechsteSchritte)}</span>` : ''}</div>`).join('')}` : ''}`;
};
FORM['aufgabe-kommentar'] = (d) => tu('aufgabe.kommentar', d, 'Kommentar gespeichert.');

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
function nachRender() { /* Platz für spätere Erweiterungen */ }

async function programmStart() {
  const nurDemo = location.protocol === 'file:' || /[?&]demo(=1)?\b/.test(location.search);
  let modus = 'demo';
  if (!nurDemo) {
    try {
      const st = await Server.status();
      if (st && st.app === 'innoschool') { modus = 'server'; if (st.einrichtungNoetig) S.setup = { code: !!st.einrichtungsCode }; }
    } catch (e) { /* kein Server → Demo */ }
  }
  S.backend = modus === 'server' ? Server : Demo;
  if (modus === 'demo') Demo.init();
  let vorher = S.route.pfad[0];
  window.addEventListener('hashchange', () => {
    S.ui.menue = false;
    if (!location.hash.startsWith('#/e/')) S.einladung = null;
    // Jeder neue Aufruf der Ausschreibung beginnt mit einem frischen Entwurf
    if (/^#\/ausschreibung/.test(location.hash) && vorher !== 'ausschreibung') S.ui.as = null;
    render();
    vorher = S.route.pfad[0];
  });
  let zuletzt = Date.now();
  document.addEventListener('visibilitychange', () => {
    // beim Zurückkehren in den Tab frische Daten holen (nicht während Formulare offen sind)
    if (document.visibilityState !== 'visible' || !S.daten || $('#dlg') || Date.now() - zuletzt < 20000) return;
    if (['termin-neu', 'ausschreibung'].includes(S.route.pfad[0]) || S.route.pfad[2] === 'bearbeiten') return;
    zuletzt = Date.now();
    neuLaden().catch(() => {});
  });
  if (S.setup || (modus === 'server' && !(await Server.angemeldet()))) { render(); return; }
  try { S.daten = await S.backend.zustand(); }
  catch (e) { S.daten = null; if (modus === 'server') { Server.token = ''; speicher('innoschool-token', null); } else fehlerZeigen(e); }
  render();
}
programmStart();
