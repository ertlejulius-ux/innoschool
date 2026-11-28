/* Organisation: Projekte, Materialien, Schulen, Team, Einstellungen, Protokoll */

// ---------------------------------------------------------------------------
// Projekte
// ---------------------------------------------------------------------------
const PST = L.PROJEKT_STATUS;
ANSICHTEN_ORG.projekte = (r) => {
  if (r.q.ansicht) S.ui.projekte = r.q.ansicht;
  const alle = werte(S.daten.projekte).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const offeneAufgaben = (id) => werte(S.daten.aufgaben).filter((a) => a.projekt === id && !a.erledigt);
  const naechste = (id) => offeneAufgaben(id).sort((a, b) => ((a.faellig || '9') < (b.faellig || '9') ? -1 : 1))[0];
  const h = heute();
  const karte = (p) => {
    const n = naechste(p.id);
    const ueber = offeneAufgaben(p.id).filter((a) => a.faellig && a.faellig < h).length;
    return `<div class="pkarte" draggable="true" data-projekt="${att(p.id)}">
      <a href="#/projekt/${att(p.id)}" class="fett" style="color:var(--text)">${esc(p.name)}</a>
      <span class="klein leise">${esc(pname(p.verantwortlich))}${p.von || p.bis ? ' · ' + esc(p.von ? fd(p.von, 'zahl') : '') + '–' + esc(p.bis ? fd(p.bis, 'zahl') : '') : ''}</span>
      ${n ? `<span class="klein">Nächste: ${esc(n.titel)}${n.faellig ? ' · ' + esc(fd(n.faellig, 'kurz')) : ''}</span>` : ''}
      ${ueber ? `<span class="chip rot">${ueber} überfällig</span>` : ''}
    </div>`;
  };
  return `
  <div class="kopfzeile"><h1>Projekte</h1>
    <div class="zeile"><div class="segment"><a href="${link('projekte', { ansicht: 'board' })}" class="${S.ui.projekte === 'board' ? 'aktiv' : ''}">Board</a><a href="${link('projekte', { ansicht: 'liste' })}" class="${S.ui.projekte === 'liste' ? 'aktiv' : ''}">Liste</a></div>
    <button class="k primaer" data-a="projekt-neu">+ Neues Projekt</button></div></div>
  ${S.ui.projekte === 'board' ? `<div class="board">${Object.keys(PST).map((st) => {
    const ps = alle.filter((p) => p.status === st);
    return `<div class="spalte" data-status="${st}"><div class="titel"><span>${esc(PST[st])}</span><span class="leise">${ps.length}</span></div>${ps.map(karte).join('')}</div>`;
  }).join('')}</div><p class="klein leise">Karten zwischen den Spalten ziehen, um den Status zu ändern.</p>` : `
  <div class="tabelle-box"><table><thead><tr><th>Projekt</th><th>Status</th><th>Verantwortlich</th><th>Zeitraum</th><th>Offene Aufgaben</th><th>Nächste Aufgabe</th></tr></thead>
  <tbody>${alle.sort((a, b) => Object.keys(PST).indexOf(a.status) - Object.keys(PST).indexOf(b.status)).map((p) => {
    const n = naechste(p.id);
    return `<tr><td><a href="#/projekt/${att(p.id)}" class="fett">${esc(p.name)}</a></td><td>${esc(PST[p.status])}</td><td>${esc(pname(p.verantwortlich))}</td>
      <td style="white-space:nowrap">${p.von ? esc(fd(p.von, 'zahl')) : ''}${p.von || p.bis ? '–' : ''}${p.bis ? esc(fd(p.bis, 'zahl')) : ''}</td><td>${offeneAufgaben(p.id).length}</td>
      <td>${n ? esc(n.titel) + ' · ' + esc(L.vorname(pname(n.zustaendig))) + (n.faellig ? ' · ' + esc(fd(n.faellig, 'kurz')) : '') : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="6" class="leer">Noch keine Projekte.</td></tr>'}</tbody></table></div>`}`;
};
// Ziehen & Ablegen im Board
document.addEventListener('dragstart', (ev) => { const k = ev.target.closest && ev.target.closest('.pkarte'); if (k) { ev.dataTransfer.setData('text/plain', k.dataset.projekt); ev.dataTransfer.effectAllowed = 'move'; } });
document.addEventListener('dragover', (ev) => { const s = ev.target.closest && ev.target.closest('.spalte'); if (s) { ev.preventDefault(); s.classList.add('drop'); } });
document.addEventListener('dragleave', (ev) => { const s = ev.target.closest && ev.target.closest('.spalte'); if (s && !s.contains(ev.relatedTarget)) s.classList.remove('drop'); });
document.addEventListener('drop', (ev) => {
  const s = ev.target.closest && ev.target.closest('.spalte');
  if (!s) return;
  ev.preventDefault();
  s.classList.remove('drop');
  const id = ev.dataTransfer.getData('text/plain');
  if (id && S.daten.projekte[id] && S.daten.projekte[id].status !== s.dataset.status) tu('projekt.speichern', { id, status: s.dataset.status }, 'Status geändert.');
});
function projektFormular(p) {
  const personen = aktivePersonen();
  return `<form data-form="projekt" class="raster">${p ? `<input type="hidden" name="id" value="${att(p.id)}">` : ''}
    <label class="feld s4">Name *<input name="name" required value="${att(p ? p.name : '')}"></label>
    <label class="feld s4">Kurzbeschreibung<textarea name="beschreibung" rows="2">${esc(p ? p.beschreibung : '')}</textarea></label>
    <label class="feld s2">Status<select name="status">${Object.keys(PST).map((s) => opt(s, PST[s], p ? p.status : 'idee')).join('')}</select></label>
    <label class="feld s2">Verantwortlich<select name="verantwortlich"><option value="">–</option>${personen.map((x) => opt(x.id, x.name, p ? p.verantwortlich : S.daten.ich)).join('')}</select></label>
    <label class="feld s2">Von<input type="date" name="von" value="${att(p ? p.von : '')}"></label>
    <label class="feld s2">Bis<input type="date" name="bis" value="${att(p ? p.bis : '')}"></label>
    <fieldset class="s4" data-liste="beteiligte"><legend class="klein">Beteiligte Teammitglieder</legend>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px 14px">${personen.map((x) => `<label class="check"><input type="checkbox" name="beteiligte[]" value="${att(x.id)}" ${p && (p.beteiligte || []).includes(x.id) ? 'checked' : ''}> ${esc(x.name)}</label>`).join('')}</div></fieldset>
    <label class="feld s4">Nächste Schritte<textarea name="naechsteSchritte" rows="3">${esc(p ? p.naechsteSchritte : '')}</textarea></label>
    <div class="aktionen s4"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div>
  </form>`;
}
AKT['projekt-neu'] = () => dialog(dlgKopf('Neues Projekt') + projektFormular(null), { breit: true });
AKT['projekt-bearbeiten'] = (el) => dialog(dlgKopf('Projekt bearbeiten') + projektFormular(S.daten.projekte[el.dataset.id]), { breit: true });
FORM['projekt'] = async (d) => {
  schliessen();
  const r = await tu('projekt.speichern', d, 'Projekt gespeichert.');
  if (r && !d.id) geh('#/projekt/' + r.id);
};
ANSICHTEN_ORG.projekt = (r) => {
  const p = S.daten.projekte[r.pfad[1]];
  if (!p) return '<h1>Projekt nicht gefunden</h1><a href="#/projekte">Zu den Projekten</a>';
  const aufgaben = werte(S.daten.aufgaben).filter((a) => a.projekt === p.id).sort((a, b) => (a.erledigt - b.erledigt) || ((a.faellig || '9') < (b.faellig || '9') ? -1 : 1));
  const termine = werte(S.daten.termine).filter((t) => t.projekt === p.id).sort(sortTermine);
  const mats = (p.materialien || []).filter((id) => S.daten.materialien[id]);
  const h = heute();
  return `
  <div class="klein leise"><a href="#/projekte">Projekte</a> › ${esc(p.name)}</div>
  <div class="kopfzeile"><div style="display:flex;flex-direction:column;gap:8px"><h1>${esc(p.name)}</h1>
    <div class="zeile"><span class="chip ${p.status === 'in_arbeit' ? 'blau' : 'neutral'}">${esc(PST[p.status])}</span><span class="klein leise">${esc(pname(p.verantwortlich))}${p.von || p.bis ? ' · ' + esc(p.von ? fd(p.von, 'zahl') : '…') + ' – ' + esc(p.bis ? fd(p.bis, 'zahl') : '…') : ''}</span></div></div>
    <div class="zeile"><button class="k" data-a="projekt-bearbeiten" data-id="${att(p.id)}">Bearbeiten</button><button class="k gefahr" data-a="projekt-loeschen" data-id="${att(p.id)}">Löschen</button></div></div>
  <div class="spalten">
    <div class="breit" style="display:flex;flex-direction:column;gap:20px">
      <section class="karte"><h2>Beschreibung</h2><p style="white-space:pre-wrap">${esc(p.beschreibung || '–')}</p>
        <h3>Nächste Schritte</h3><p style="white-space:pre-wrap">${esc(p.naechsteSchritte || '–')}</p>
        <span class="klein leise">Beteiligt: ${esc((p.beteiligte || []).map(pname).join(', ') || '–')}</span></section>
      <section class="karte"><h2>Aufgaben</h2>
        <div class="liste">${aufgaben.map((a) => `<div class="eintrag">
          <label class="check" style="flex:1 1 240px"><input type="checkbox" data-change="aufgabe-erledigt" value="${att(a.id)}" ${a.erledigt ? 'checked' : ''}>
            <span style="display:flex;flex-direction:column"><span style="${a.erledigt ? 'text-decoration:line-through;color:var(--leise)' : ''}">${esc(a.titel)}</span>
            <span class="klein ${!a.erledigt && a.faellig && a.faellig < h ? '' : 'leise'}" style="${!a.erledigt && a.faellig && a.faellig < h ? 'color:var(--rot-text)' : ''}">${esc(pname(a.zustaendig))}${a.faellig ? ' · fällig ' + esc(fd(a.faellig, 'kurz')) : ''}${(a.kommentare || []).length ? ' · ' + a.kommentare.length + ' Kommentar(e)' : ''}</span></span></label>
          <button class="k klein-k" data-a="aufgabe-bearbeiten" data-id="${att(a.id)}">Bearbeiten</button></div>`).join('') || '<p class="leer">Noch keine Aufgaben.</p>'}</div>
        <form data-form="aufgabe" class="raster" style="padding-top:10px;border-top:1px solid var(--linie)"><input type="hidden" name="projekt" value="${att(p.id)}">
          <label class="feld s2">Neue Aufgabe<input name="titel" required placeholder="Was ist zu tun?"></label>
          <label class="feld">Zuständig<select name="zustaendig"><option value="">–</option>${aktivePersonen().map((x) => opt(x.id, x.name, '')).join('')}</select></label>
          <label class="feld">Fällig<input type="date" name="faellig"></label>
          <div class="s4" style="display:flex;justify-content:flex-end"><button class="k primaer" type="submit">Aufgabe hinzufügen</button></div></form>
      </section>
    </div>
    <div class="schmal" style="display:flex;flex-direction:column;gap:20px">
      <section class="karte"><div class="kopf"><h2>Workshoptermine</h2><button class="k klein-k" data-a="projekt-termine" data-id="${att(p.id)}">Verknüpfen</button></div>
        <div class="liste">${termine.map((t) => `<div class="eintrag"><div class="was"><a href="#/termin/${att(t.id)}">${esc(fd(t.datum, 'kurz'))} · ${esc(terminTitel(t))}</a></div>${chip(t)}</div>`).join('') || '<p class="leer">Keine Termine verknüpft.</p>'}</div></section>
      <section class="karte"><div class="kopf"><h2>Dateien</h2><button class="k klein-k" data-a="projekt-materialien" data-id="${att(p.id)}">Verknüpfen</button></div>
        ${mats.map((id) => { const m = S.daten.materialien[id]; const d = L.aktuelleDatei(S.daten, id); return d ? `<a href="#" data-a="datei-laden" data-id="${att(d.id)}">${esc(m.titel)} <span class="mini leise">v${esc(d.version)}</span></a>` : `<span>${esc(m.titel)}</span>`; }).join('') || '<p class="leer">Keine Dateien verknüpft.</p>'}</section>
    </div>
  </div>`;
};
AKT['projekt-loeschen'] = async (el) => {
  if (await bestaetigen('Projekt löschen?', 'Das Projekt und seine Aufgaben werden gelöscht. Termine bleiben erhalten.', 'Löschen', true)) {
    const r = await tu('projekt.loeschen', { id: el.dataset.id }, 'Projekt gelöscht.');
    if (r) geh('#/projekte');
  }
};
FORM['aufgabe'] = async (d) => { await tu('aufgabe.speichern', d, d.id ? 'Aufgabe gespeichert.' : 'Aufgabe hinzugefügt.'); schliessen(); };
AEND['aufgabe-erledigt'] = (el) => tu('aufgabe.erledigt', { id: el.value, erledigt: el.checked });
AKT['aufgabe-bearbeiten'] = (el) => {
  const a = S.daten.aufgaben[el.dataset.id];
  dialog(`${dlgKopf('Aufgabe')}<form data-form="aufgabe" class="raster"><input type="hidden" name="id" value="${att(a.id)}"><input type="hidden" name="projekt" value="${att(a.projekt)}">
    <label class="feld s4">Titel<input name="titel" required value="${att(a.titel)}"></label>
    <label class="feld s2">Zuständig<select name="zustaendig"><option value="">–</option>${aktivePersonen().map((x) => opt(x.id, x.name, a.zustaendig)).join('')}</select></label>
    <label class="feld s2">Fällig<input type="date" name="faellig" value="${att(a.faellig)}"></label>
    <div class="s4">${(a.kommentare || []).map((k) => `<div class="klein"><b class="fett">${esc(L.vorname(k.name))}</b> · ${esc(L.fmtZeitstempel(k.zeit))}: ${esc(k.text)}</div>`).join('')}</div>
    <div class="aktionen s4"><button type="button" class="k gefahr" data-a="aufgabe-loeschen" data-id="${att(a.id)}">Löschen</button><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`);
};
AKT['aufgabe-loeschen'] = async (el) => { schliessen(); await tu('aufgabe.loeschen', { id: el.dataset.id }, 'Aufgabe gelöscht.'); };
AKT['projekt-termine'] = (el) => {
  const p = S.daten.projekte[el.dataset.id];
  const ts = werte(S.daten.termine).filter((t) => t.datum >= L.plusTage(heute(), -90)).sort(sortTermine);
  dialog(`${dlgKopf('Termine verknüpfen')}<form data-form="projekt-termine"><input type="hidden" name="id" value="${att(p.id)}">
    <div data-liste="termine" style="display:flex;flex-direction:column;gap:6px;max-height:55vh;overflow:auto">${ts.map((t) => `<label class="check"><input type="checkbox" name="termine[]" value="${att(t.id)}" ${t.projekt === p.id ? 'checked' : ''}> ${esc(fd(t.datum, 'kurz'))} · ${esc(terminTitel(t))}${t.projekt && t.projekt !== p.id ? ' <span class="leise">(anderes Projekt)</span>' : ''}</label>`).join('')}</div>
    <div class="aktionen"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`, { breit: true });
};
FORM['projekt-termine'] = async (d) => { schliessen(); await tu('projekt.speichern', { id: d.id, termine: d.termine || [] }, 'Gespeichert.'); };
AKT['projekt-materialien'] = (el) => {
  const p = S.daten.projekte[el.dataset.id];
  dialog(`${dlgKopf('Dateien verknüpfen')}<form data-form="projekt-materialien"><input type="hidden" name="id" value="${att(p.id)}">
    <div data-liste="materialien" style="display:flex;flex-direction:column;gap:6px;max-height:55vh;overflow:auto">${werte(S.daten.materialien).sort((a, b) => a.titel.localeCompare(b.titel, 'de')).map((m) => `<label class="check"><input type="checkbox" name="materialien[]" value="${att(m.id)}" ${(p.materialien || []).includes(m.id) ? 'checked' : ''}> ${esc(m.titel)}</label>`).join('') || '<p class="leer">Noch keine Materialien.</p>'}</div>
    <div class="aktionen"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`);
};
FORM['projekt-materialien'] = async (d) => { schliessen(); await tu('projekt.speichern', { id: d.id, materialien: d.materialien || [] }, 'Gespeichert.'); };

// ---------------------------------------------------------------------------
// Materialbibliothek (gemeinsam für Organisation und Team)
// ---------------------------------------------------------------------------
function materialTreffer(m, suche) {
  if (!suche) return true;
  const d = L.aktuelleDatei(S.daten, m.id);
  const text = [m.titel, m.beschreibung, m.kategorie, (m.schlagwoerter || []).join(' '), d ? d.name : ''].join(' ').toLowerCase();
  return suche.toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.includes(w) || text.includes(w.replace(/(en|er|e|n|s)$/, '')));
}
function materialListe(org) {
  const alle = werte(S.daten.materialien).sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
  const kategorien = Array.from(new Set(alle.map((m) => m.kategorie).filter(Boolean))).sort();
  const gefiltert = alle.filter((m) => materialTreffer(m, S.ui.materialSuche) && (!S.ui.materialKategorie || m.kategorie === S.ui.materialKategorie));
  return `
  <div class="filter">
    <label class="feld" style="flex:1 1 260px">Suche<input type="search" value="${att(S.ui.materialSuche)}" placeholder="Titel, Dateiname, Schlagwort …" data-input="mat-suche"></label>
    <label class="feld">Kategorie<select data-change="mat-kat"><option value="">Alle</option>${kategorien.map((k) => opt(k, k, S.ui.materialKategorie)).join('')}</select></label>
  </div>
  <div class="tabelle-box"><table><thead><tr><th>Material</th><th>Kategorie</th><th>Aktuelle Version</th>${org ? '<th>Freigabe</th><th>Formate</th><th></th>' : '<th></th>'}</tr></thead>
  <tbody id="mat-liste">${gefiltert.map((m) => {
    const d = L.aktuelleDatei(S.daten, m.id);
    const formate = werte(S.daten.formate).filter((f) => (f.materialien || []).includes(m.id)).map((f) => f.name);
    return `<tr><td><span class="fett">${esc(m.titel)}</span>${m.beschreibung ? `<br><span class="klein leise">${esc(m.beschreibung)}</span>` : ''}${(m.schlagwoerter || []).length ? `<br>${m.schlagwoerter.map((s) => `<span class="chip neutral">${esc(s)}</span>`).join(' ')}` : ''}</td>
      <td>${esc(m.kategorie || '')}</td>
      <td>${d ? `<a href="#" data-a="datei-laden" data-id="${att(d.id)}">v${esc(d.version)} · ${esc(d.name)}</a><br><span class="klein leise">${esc(L.fmtZeitstempel(d.erstellt).slice(0, 10))}${d.groesse ? ' · ' + groesse(d.groesse) : ''}</span>` : '<span class="leise">keine Datei</span>'}</td>
      ${org ? `<td>${m.team ? '<span class="chip gruen">Team</span>' : '<span class="chip neutral">nur Organisation</span>'}</td><td class="klein">${esc(formate.join(', '))}</td><td><button class="k klein-k" data-a="material-oeffnen" data-id="${att(m.id)}">Öffnen</button></td>` : `<td>${d ? `<button class="k klein-k" data-a="datei-laden" data-id="${att(d.id)}">Download</button>` : ''}</td>`}</tr>`;
  }).join('') || `<tr><td colspan="${org ? 6 : 4}" class="leer">Nichts gefunden.</td></tr>`}</tbody></table></div>`;
}
ANSICHTEN_ORG.materialien = () => `
  <div class="kopfzeile"><div><h1>Materialien</h1><p class="unter">Zentral gepflegt, mit Formaten, Terminen und Projekten verknüpft – ohne doppeltes Hochladen.</p></div><button class="k primaer" data-a="material-neu">+ Neues Material</button></div>
  ${materialListe(true)}`;
let matTimer = null;
INPUT['mat-suche'] = (el) => {
  S.ui.materialSuche = el.value;
  clearTimeout(matTimer);
  matTimer = setTimeout(() => { const pos = el.selectionStart; render(); const neu = $('[data-input=mat-suche]'); if (neu) { neu.focus(); neu.setSelectionRange(pos, pos); } }, 250);
};
AEND['mat-kat'] = (el) => { S.ui.materialKategorie = el.value; render(); };
function materialFormular(m) {
  return `<form data-form="material" class="raster">${m ? `<input type="hidden" name="id" value="${att(m.id)}">` : ''}
    <label class="feld s4">Titel *<input name="titel" required value="${att(m ? m.titel : '')}"></label>
    <label class="feld s4">Kurzbeschreibung<textarea name="beschreibung" rows="2">${esc(m ? m.beschreibung : '')}</textarea></label>
    <label class="feld s2">Kategorie <span class="hilfe">Format oder Thema</span><input name="kategorie" list="kat-liste" value="${att(m ? m.kategorie : '')}">
      <datalist id="kat-liste">${Array.from(new Set(werte(S.daten.materialien).map((x) => x.kategorie).concat(werte(S.daten.formate).map((f) => f.name)).filter(Boolean))).map((k) => `<option value="${att(k)}">`).join('')}</datalist></label>
    <label class="feld s2">Schlagwörter <span class="hilfe">mit Komma trennen</span><input name="schlagwoerter" value="${att(m ? (m.schlagwoerter || []).join(', ') : '')}"></label>
    <label class="check s4"><input type="checkbox" name="team" data-bool ${!m || m.team ? 'checked' : ''}> Fürs Team freigeben (sonst nur Organisation)</label>
    <fieldset class="s4" data-liste="formate"><legend class="klein">Standardmaterial für Format (erscheint automatisch bei allen Terminen)</legend>
      <div style="display:flex;flex-wrap:wrap;gap:6px 16px">${werte(S.daten.formate).map((f) => `<label class="check"><input type="checkbox" name="formate[]" value="${att(f.id)}" ${m && (f.materialien || []).includes(m.id) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')}</div></fieldset>
    ${m ? '' : '<label class="feld s4">Datei (optional, später weitere Versionen)<input type="file" name="datei"></label>'}
    <div class="aktionen s4"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`;
}
AKT['material-neu'] = () => dialog(dlgKopf('Neues Material') + materialFormular(null), { breit: true });
FORM['material'] = async (d, form) => {
  const datei = form.querySelector('input[type=file]') && form.querySelector('input[type=file]').files[0];
  try {
    const r = await stillAktion('material.speichern', { id: d.id, titel: d.titel, beschreibung: d.beschreibung, kategorie: d.kategorie, schlagwoerter: d.schlagwoerter, team: d.team, formate: d.formate || [] });
    if (datei) { await S.backend.hochladen(r.id, datei, ''); S.daten = await S.backend.zustand(); }
    schliessen();
    render();
    toast('Material gespeichert.');
    if (d.id) AKT['material-oeffnen']({ dataset: { id: r.id } });
  } catch (e) { fehlerZeigen(e); }
};
AKT['material-oeffnen'] = (el) => {
  const m = S.daten.materialien[el.dataset.id];
  const versionen = werte(S.daten.dateien).filter((d) => d.material === m.id).sort((a, b) => b.version - a.version);
  const termine = werte(S.daten.termine).filter((t) => L.terminMaterialien(S.daten, t).includes(m.id) && t.datum >= heute()).length;
  dialog(`${dlgKopf(m.titel)}
    <div class="zeile">${m.team ? '<span class="chip gruen">fürs Team freigegeben</span>' : '<span class="chip neutral">nur Organisation</span>'}<span class="klein leise">bei ${termine} kommenden Terminen verknüpft</span></div>
    <h3>Versionen</h3>
    <div class="liste">${versionen.map((d, i) => `<div class="eintrag"><div class="was"><a href="#" data-a="datei-laden" data-id="${att(d.id)}">v${esc(d.version)} · ${esc(d.name)}</a><span class="klein leise">${esc(L.fmtZeitstempel(d.erstellt))}${d.groesse ? ' · ' + groesse(d.groesse) : ''}${d.notiz ? ' · ' + esc(d.notiz) : ''}</span></div>${i === 0 ? '<span class="chip gruen">aktuell</span>' : '<span class="chip neutral">veraltet</span>'}</div>`).join('') || '<p class="leer">Noch keine Datei.</p>'}</div>
    <form data-form="version" class="raster" style="border-top:1px solid var(--linie);padding-top:12px"><input type="hidden" name="material" value="${att(m.id)}">
      <label class="feld s2">Neue Version hochladen<input type="file" name="datei" required></label>
      <label class="feld s2">Notiz zur Version<input name="notiz" placeholder="z. B. Folien 12–15 aktualisiert"></label>
      <div class="s4" style="display:flex;justify-content:flex-end"><button class="k primaer" type="submit">Hochladen</button></div></form>
    <div class="aktionen"><button class="k gefahr" data-a="material-loeschen" data-id="${att(m.id)}">Löschen</button><button class="k" data-a="material-bearbeiten" data-id="${att(m.id)}">Angaben bearbeiten</button></div>`, { breit: true, keinFokus: true });
};
AKT['material-bearbeiten'] = (el) => dialog(dlgKopf('Material bearbeiten') + materialFormular(S.daten.materialien[el.dataset.id]), { breit: true });
FORM['version'] = async (d, form) => {
  const datei = form.querySelector('input[type=file]').files[0];
  if (!datei) return;
  try {
    await S.backend.hochladen(d.material, datei, d.notiz);
    S.daten = await S.backend.zustand();
    render();
    toast('Neue Version hochgeladen.');
    AKT['material-oeffnen']({ dataset: { id: d.material } });
  } catch (e) { fehlerZeigen(e); }
};
AKT['material-loeschen'] = async (el) => {
  if (await bestaetigen('Material löschen?', 'Das Material und alle Versionen werden gelöscht und überall entfernt.', 'Löschen', true)) {
    await tu('material.loeschen', { id: el.dataset.id }, 'Material gelöscht.');
  }
};

// ---------------------------------------------------------------------------
// Schulen
// ---------------------------------------------------------------------------
ANSICHTEN_ORG.schulen = () => {
  const schulen = werte(S.daten.schulen).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const h = heute();
  return `
  <div class="kopfzeile"><h1>Schulen</h1><button class="k primaer" data-a="schule-neu">+ Neue Schule</button></div>
  <div class="tabelle-box"><table><thead><tr><th>Schule</th><th>Typ</th><th>Adresse</th><th>Kontakte</th><th>Kommende Termine</th></tr></thead>
  <tbody>${schulen.map((s) => {
    const ks = werte(S.daten.kontakte).filter((k) => k.schule === s.id);
    const ts = werte(S.daten.termine).filter((t) => { const sc = schuleZuTermin(t); return sc && sc.id === s.id && t.datum >= h; });
    return `<tr><td><a href="#/schule/${att(s.id)}" class="fett">${esc(s.name)}</a></td><td>${esc(s.typ)}</td><td>${esc(s.adresse)}</td><td>${esc(ks.map((k) => k.name).join(', '))}</td><td>${ts.length}</td></tr>`;
  }).join('') || '<tr><td colspan="5" class="leer">Noch keine Schulen.</td></tr>'}</tbody></table></div>`;
};
function schuleFormular(s) {
  return `<form data-form="schule" class="raster">${s ? `<input type="hidden" name="id" value="${att(s.id)}">` : ''}
    <label class="feld s4">Name *<input name="name" required value="${att(s ? s.name : '')}"></label>
    <label class="feld s2">Schultyp<input name="typ" value="${att(s ? s.typ : '')}" placeholder="AHS, BHS, MS …"></label>
    <label class="feld s4">Adresse<input name="adresse" value="${att(s ? s.adresse : '')}"></label>
    <label class="feld s4">Notizen<textarea name="notizen" rows="3">${esc(s ? s.notizen : '')}</textarea></label>
    <div class="aktionen s4"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`;
}
AKT['schule-neu'] = () => dialog(dlgKopf('Neue Schule') + schuleFormular(null));
AKT['schule-bearbeiten'] = (el) => dialog(dlgKopf('Schule bearbeiten') + schuleFormular(S.daten.schulen[el.dataset.id]));
FORM['schule'] = async (d) => { schliessen(); const r = await tu('schule.speichern', d, 'Schule gespeichert.'); if (r && !d.id) geh('#/schule/' + r.id); };
ANSICHTEN_ORG.schule = (r) => {
  const s = S.daten.schulen[r.pfad[1]];
  if (!s) return '<h1>Schule nicht gefunden</h1><a href="#/schulen">Zu den Schulen</a>';
  const ks = werte(S.daten.kontakte).filter((k) => k.schule === s.id);
  const ts = werte(S.daten.termine).filter((t) => { const sc = schuleZuTermin(t); return sc && sc.id === s.id; }).sort(sortTermine).reverse();
  return `
  <div class="klein leise"><a href="#/schulen">Schulen</a> › ${esc(s.name)}</div>
  <div class="kopfzeile"><div><h1>${esc(s.name)}</h1><p class="unter">${esc([s.typ, s.adresse].filter(Boolean).join(' · '))}</p></div>
    <div class="zeile"><button class="k" data-a="schule-bearbeiten" data-id="${att(s.id)}">Bearbeiten</button><a class="k primaer" href="${link('termin-neu', { schule: s.id })}">+ Termin für diese Schule</a></div></div>
  ${s.notizen ? `<div class="kasten" style="white-space:pre-wrap">${esc(s.notizen)}</div>` : ''}
  <div class="spalten">
    <section class="karte schmal"><div class="kopf"><h2>Kontaktpersonen</h2><button class="k klein-k" data-a="kontakt-neu" data-schule="${att(s.id)}">+ Neu</button></div>
      <div class="liste">${ks.map((k) => `<div class="eintrag"><div class="was"><span class="fett">${esc(k.name)}</span><span class="klein leise">${esc(k.funktion || '')}</span>
        <span class="klein">${k.email ? `<a href="mailto:${att(k.email)}">${esc(k.email)}</a>` : ''}${k.telefon ? ' · <a href="tel:' + att(k.telefon.replace(/\s/g, '')) + '">' + esc(k.telefon) + '</a>' : ''}</span></div>
        <button class="k klein-k" data-a="kontakt-bearbeiten" data-id="${att(k.id)}">Bearbeiten</button></div>`).join('') || '<p class="leer">Keine Kontaktpersonen.</p>'}</div></section>
    <section class="karte breit"><h2>Termine</h2>
      <div class="liste">${ts.map((t) => `<div class="eintrag"><div class="wann"><span class="fett">${esc(fd(t.datum, 'kurz'))}</span><span class="klein leise">${esc(t.datum.slice(0, 4))}</span></div><div class="was"><a href="#/termin/${att(t.id)}">${esc(terminTitel(t))}</a></div>${chip(t)}</div>`).join('') || '<p class="leer">Noch keine Termine.</p>'}</div></section>
  </div>
  ${!ts.length ? `<button class="k gefahr" style="align-self:flex-start" data-a="schule-loeschen" data-id="${att(s.id)}">Schule löschen</button>` : ''}`;
};
function kontaktFormular(k, schule) {
  return `<form data-form="kontakt" class="raster">${k ? `<input type="hidden" name="id" value="${att(k.id)}">` : ''}<input type="hidden" name="schule" value="${att(k ? k.schule : schule)}">
    <label class="feld s2">Name *<input name="name" required value="${att(k ? k.name : '')}"></label><label class="feld s2">Funktion<input name="funktion" value="${att(k ? k.funktion : '')}"></label>
    <label class="feld s2">E-Mail<input type="email" name="email" value="${att(k ? k.email : '')}"></label><label class="feld s2">Telefon<input type="tel" name="telefon" value="${att(k ? k.telefon : '')}"></label>
    <div class="aktionen s4">${k ? `<button type="button" class="k gefahr" data-a="kontakt-loeschen" data-id="${att(k.id)}">Löschen</button>` : ''}<button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`;
}
AKT['kontakt-neu'] = (el) => dialog(dlgKopf('Neue Kontaktperson') + kontaktFormular(null, el.dataset.schule));
AKT['kontakt-bearbeiten'] = (el) => dialog(dlgKopf('Kontaktperson') + kontaktFormular(S.daten.kontakte[el.dataset.id]));
FORM['kontakt'] = async (d) => { schliessen(); await tu('kontakt.speichern', d, 'Gespeichert.'); };
AKT['kontakt-loeschen'] = async (el) => { schliessen(); await tu('kontakt.loeschen', { id: el.dataset.id }, 'Gelöscht.'); };
AKT['schule-loeschen'] = async (el) => {
  if (await bestaetigen('Schule löschen?', 'Die Schule und ihre Kontaktpersonen werden gelöscht.', 'Löschen', true)) {
    const r = await tu('schule.loeschen', { id: el.dataset.id }, 'Schule gelöscht.');
    if (r) geh('#/schulen');
  }
};

// ---------------------------------------------------------------------------
// Team (Personen)
// ---------------------------------------------------------------------------
ANSICHTEN_ORG.team = () => {
  const alle = werte(S.daten.personen).sort((a, b) => (a.aktiv === b.aktiv ? a.name.localeCompare(b.name, 'de') : a.aktiv === false ? 1 : -1));
  const h = heute();
  return `
  <div class="kopfzeile"><div><h1>Team</h1><p class="unter">Personen, die sich anmelden und für Einsätze melden können.</p></div><button class="k primaer" data-a="person-neu">+ Neue Person</button></div>
  <div class="tabelle-box"><table><thead><tr><th>Name</th><th>Rolle</th><th>Kontakt</th><th>Kanal</th><th>Formate</th><th>Kommende Einsätze</th><th></th></tr></thead>
  <tbody>${alle.map((p) => {
    const n = werte(S.daten.einsaetze).filter((e) => e.person === p.id && e.status === 'bestaetigt' && S.daten.termine[e.termin] && S.daten.termine[e.termin].datum >= h).length;
    return `<tr class="${p.aktiv === false ? 'vergangen' : ''}"><td class="fett">${esc(p.name)}${p.aktiv === false ? ' <span class="chip neutral">inaktiv</span>' : ''}</td>
      <td>${p.rolle === 'organisation' ? 'Organisation' : 'Team'}</td><td class="klein">${esc(p.email)}<br>${esc(p.telefon || '')}</td><td>${p.kanal === 'whatsapp' ? 'WhatsApp' : 'E-Mail'}</td>
      <td class="klein">${esc((p.formate || []).map(formatName).filter(Boolean).join(', '))}</td><td>${n}</td>
      <td><button class="k klein-k" data-a="person-bearbeiten" data-id="${att(p.id)}">Bearbeiten</button></td></tr>`;
  }).join('')}</tbody></table></div>
  <p class="klein leise">Neue Personen melden sich mit ihrer E-Mail-Adresse über einen Anmeldecode an – ein Passwort ist nicht nötig.</p>`;
};
function personFormular(p) {
  return `<form data-form="person" class="raster">${p ? `<input type="hidden" name="id" value="${att(p.id)}">` : ''}
    <label class="feld s2">Name *<input name="name" required value="${att(p ? p.name : '')}"></label>
    <label class="feld s2">E-Mail * <span class="hilfe">für Anmeldung und Benachrichtigungen</span><input type="email" name="email" required value="${att(p ? p.email : '')}"></label>
    <label class="feld s2">Mobilnummer <span class="hilfe">für WhatsApp, z. B. +43 660 …</span><input type="tel" name="telefon" value="${att(p ? p.telefon : '')}"></label>
    <label class="feld">Bevorzugter Kanal<select name="kanal">${opt('email', 'E-Mail', p ? p.kanal : 'email')}${opt('whatsapp', 'WhatsApp', p ? p.kanal : '')}</select></label>
    <label class="feld">Rolle<select name="rolle">${opt('team', 'Team', p ? p.rolle : 'team')}${opt('organisation', 'Organisation', p ? p.rolle : '')}</select></label>
    <fieldset class="s4" data-liste="formate"><legend class="klein">Formate, die die Person durchführen kann</legend>
      <div style="display:flex;flex-wrap:wrap;gap:6px 16px">${werte(S.daten.formate).map((f) => `<label class="check"><input type="checkbox" name="formate[]" value="${att(f.id)}" ${p && (p.formate || []).includes(f.id) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')}</div></fieldset>
    <label class="feld s4">Notiz <span class="hilfe">z. B. Verfügbarkeit („nur vormittags“)</span><input name="notiz" value="${att(p ? p.notiz : '')}"></label>
    <label class="check s4"><input type="checkbox" name="aktiv" data-bool ${!p || p.aktiv !== false ? 'checked' : ''}> Aktiv (kann sich anmelden und wird angefragt)</label>
    <div class="aktionen s4"><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`;
}
AKT['person-neu'] = () => dialog(dlgKopf('Neue Person') + personFormular(null), { breit: true });
AKT['person-bearbeiten'] = (el) => dialog(dlgKopf('Person bearbeiten') + personFormular(S.daten.personen[el.dataset.id]), { breit: true });
FORM['person'] = async (d) => { schliessen(); await tu('person.speichern', d, 'Gespeichert.'); };

// ---------------------------------------------------------------------------
// Einstellungen
// ---------------------------------------------------------------------------
const VORLAGE_NAMEN = { einladung: 'Einladung (Ausschreibung)', zuteilung: 'Zuteilung (Bitte bestätigen)', erinnerung_antwort: 'Erinnerung an offene Anfrage', bestaetigung: 'Bestätigung', nicht_beruecksichtigt: 'Nicht berücksichtigt', aenderung: 'Änderung', terminabsage: 'Terminabsage', erinnerung_einsatz: 'Erinnerung vor Einsatz', rueckzug: 'Rückzug (an Organisation)', sammelmail: 'Tägliche Sammelmail (an Organisation)' };
ANSICHTEN_ORG.einstellungen = () => {
  const e = S.daten.einstellungen.app;
  const formate = werte(S.daten.formate).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return `
  <h1>Einstellungen</h1>
  <div class="spalten">
    <section class="karte halb"><div class="kopf"><h2>Workshopformate</h2><button class="k klein-k" data-a="format-neu">+ Neu</button></div>
      <div class="liste">${formate.map((f) => `<div class="eintrag"><div class="was"><span class="fett">${esc(f.name)}</span><span class="klein leise">${Math.round(f.dauerMin / 6) / 10} Std. · ${f.teamgroesse} ${f.teamgroesse === 1 ? 'Person' : 'Personen'} · ${(f.materialien || []).length} Standardmaterial(ien)</span></div><button class="k klein-k" data-a="format-bearbeiten" data-id="${att(f.id)}">Bearbeiten</button></div>`).join('') || '<p class="leer">Noch keine Formate.</p>'}</div></section>
    <section class="karte halb"><h2>Allgemein und Automatik</h2>
      <form data-form="einstellungen" class="raster">
        <label class="feld s2">Name der Anwendung<input name="appName" value="${att(e.appName)}"></label>
        <label class="feld s2">Absender in Nachrichten<input name="absender" value="${att(e.absender)}"></label>
        <label class="check s4"><input type="checkbox" name="erinnerungen" data-bool ${e.erinnerungen !== false ? 'checked' : ''}> Bestätigte Personen vor dem Einsatz erinnern</label>
        <label class="feld s2">Tage vor dem Einsatz<input type="number" name="erinnerungTage" min="0" max="14" value="${att(e.erinnerungTage)}"></label>
        <label class="feld s2">Persönliche Links gültig (max. Tage)<input type="number" name="einladungTage" min="1" max="60" value="${att(e.einladungTage || 14)}"></label>
        <label class="check s4"><input type="checkbox" name="sammelmail" data-bool ${e.sammelmail !== false ? 'checked' : ''}> Tägliche Sammelmail an die Organisation, wenn Termine unbesetzt sind</label>
        <label class="feld s2">Zeitraum für „unbesetzt“ (Tage)<input type="number" name="unbesetztTage" min="1" max="60" value="${att(e.unbesetztTage)}"></label>
        <div class="aktionen s4"><button class="k primaer" type="submit">Speichern</button></div>
      </form></section>
  </div>
  <section class="karte"><h2>Nachrichtenvorlagen</h2>
    <p class="klein leise">Platzhalter: {vorname} {person} {termine} {anzahl} {datum} {frist} {link} {hinweise} {kontakt} {aenderungen} {grund} {appUrl} {absender} {tage}</p>
    <div class="liste">${Object.keys(VORLAGE_NAMEN).map((k) => `<div class="eintrag"><div class="was"><span class="fett">${esc(VORLAGE_NAMEN[k])}</span><span class="klein leise">${esc((e.vorlagen[k] || L.STANDARD_VORLAGEN[k]).betreff)}</span></div><button class="k klein-k" data-a="vorlage" data-k="${k}">Bearbeiten</button></div>`).join('')}</div></section>
  <section class="karte"><h2>${S.backend.name === 'demo' ? 'Demo-Modus' : 'Server'}</h2>
    ${S.backend.name === 'demo' ? `<p>Alle Daten liegen nur in diesem Browser. Für den gemeinsamen Betrieb mit dem Team die Anwendung auf einem Server starten (siehe Anleitung im Repository).</p>
      <div class="zeile"><button class="k" data-a="demo-export">Daten exportieren (JSON)</button><button class="k gefahr" data-a="demo-reset">Demo zurücksetzen</button></div>` :
      `<p>Mailversand (SMTP), Absenderadresse, App-Adresse und automatische Backups werden in der Server-Verwaltung eingerichtet.</p>
      <div class="zeile"><a class="k" href="/_/" target="_blank" rel="noopener">Server-Verwaltung öffnen</a><button class="k" data-a="kalender-abo">Mein Kalender-Abo</button></div>`}
    <p class="klein leise">Version ${esc(S.daten.version || L.VERSION)}</p>
  </section>`;
};
FORM['einstellungen'] = (d) => tu('einstellungen.speichern', d, 'Einstellungen gespeichert.');
AKT['vorlage'] = (el) => {
  const k = el.dataset.k;
  const v = S.daten.einstellungen.app.vorlagen[k] || L.STANDARD_VORLAGEN[k];
  dialog(`${dlgKopf(VORLAGE_NAMEN[k])}<form data-form="vorlage" class="raster"><input type="hidden" name="k" value="${att(k)}">
    <label class="feld s4">Betreff<input name="betreff" value="${att(v.betreff)}"></label>
    <label class="feld s4">Text<textarea name="text" rows="12">${esc(v.text)}</textarea></label>
    <div class="aktionen s4"><button type="button" class="k" data-a="vorlage-standard" data-k="${att(k)}">Standard wiederherstellen</button><button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`, { breit: true });
};
FORM['vorlage'] = async (d) => {
  if (['einladung', 'zuteilung', 'erinnerung_antwort'].includes(d.k) && !d.text.includes('{link}')) { toast('Diese Vorlage braucht den Platzhalter {link}.', 'fehler'); return; }
  schliessen();
  await tu('einstellungen.speichern', { vorlagen: { [d.k]: { betreff: d.betreff, text: d.text } } }, 'Vorlage gespeichert.');
};
AKT['vorlage-standard'] = async (el) => { schliessen(); await tu('einstellungen.speichern', { vorlageZuruecksetzen: el.dataset.k }, 'Standard wiederhergestellt.'); };
AKT['demo-export'] = () => download('innoschool-demo-export.json', JSON.stringify(Demo.db, null, 2), 'application/json');
function formatFormular(f) {
  return `<form data-form="format" class="raster">${f ? `<input type="hidden" name="id" value="${att(f.id)}">` : ''}
    <label class="feld s4">Name *<input name="name" required value="${att(f ? f.name : '')}"></label>
    <label class="feld s2">Standarddauer (Minuten)<input type="number" name="dauerMin" min="15" step="5" value="${att(f ? f.dauerMin : 180)}"></label>
    <label class="feld s2">Standard-Teamgröße<input type="number" name="teamgroesse" min="1" max="20" value="${att(f ? f.teamgroesse : 2)}"></label>
    <label class="feld s4">Beschreibung<textarea name="beschreibung" rows="3">${esc(f ? f.beschreibung : '')}</textarea></label>
    <fieldset class="s4" data-liste="materialien"><legend class="klein">Standardmaterialien</legend>
      <div style="display:flex;flex-direction:column;gap:6px;max-height:30vh;overflow:auto">${werte(S.daten.materialien).map((m) => `<label class="check"><input type="checkbox" name="materialien[]" value="${att(m.id)}" ${f && (f.materialien || []).includes(m.id) ? 'checked' : ''}> ${esc(m.titel)}</label>`).join('') || '<span class="leer">Noch keine Materialien.</span>'}</div></fieldset>
    <div class="aktionen s4">${f ? `<button type="button" class="k gefahr" data-a="format-loeschen" data-id="${att(f.id)}">Löschen</button>` : ''}<button type="button" class="k" data-a="schliessen">Abbrechen</button><button class="k primaer" type="submit">Speichern</button></div></form>`;
}
AKT['format-neu'] = () => dialog(dlgKopf('Neues Format') + formatFormular(null));
AKT['format-bearbeiten'] = (el) => dialog(dlgKopf('Format bearbeiten') + formatFormular(S.daten.formate[el.dataset.id]));
FORM['format'] = async (d) => { schliessen(); await tu('format.speichern', d, 'Format gespeichert.'); };
AKT['format-loeschen'] = async (el) => { schliessen(); await tu('format.loeschen', { id: el.dataset.id }, 'Format gelöscht.'); };

// ---------------------------------------------------------------------------
// Protokoll
// ---------------------------------------------------------------------------
ANSICHTEN_ORG.protokoll = () => {
  const eintraege = werte(S.daten.protokoll).sort((a, b) => (a.zeit < b.zeit ? 1 : -1)).slice(0, 300);
  const ziel = (p) => {
    if (p.objekt === 'Termin' && S.daten.termine[p.objektId]) return `<a href="#/termin/${att(p.objektId)}">${esc(terminTitel(S.daten.termine[p.objektId]))}</a>`;
    if (p.objekt === 'Projekt' && S.daten.projekte[p.objektId]) return `<a href="#/projekt/${att(p.objektId)}">${esc(S.daten.projekte[p.objektId].name)}</a>`;
    if (p.objekt === 'Schule' && S.daten.schulen[p.objektId]) return `<a href="#/schule/${att(p.objektId)}">${esc(S.daten.schulen[p.objektId].name)}</a>`;
    return esc(p.objekt);
  };
  return `<div class="kopfzeile"><div><h1>Protokoll</h1><p class="unter">Wer hat wann was geändert (die letzten 300 Einträge).</p></div></div>
  <div class="tabelle-box"><table><thead><tr><th>Zeit</th><th>Person</th><th>Aktion</th><th>Objekt</th><th>Details</th></tr></thead>
  <tbody>${eintraege.map((p) => `<tr><td style="white-space:nowrap">${esc(L.fmtZeitstempel(p.zeit))}</td><td>${esc(p.personName || 'System')}</td><td>${esc(p.aktion)}</td><td>${ziel(p)}</td><td class="klein">${esc(p.text)}</td></tr>`).join('') || '<tr><td colspan="5" class="leer">Noch keine Einträge.</td></tr>'}</tbody></table></div>`;
};
