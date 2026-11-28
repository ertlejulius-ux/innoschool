'use strict';
// UI-Smoke-Test im Demo-Modus mit jsdom: alle Ansichten rendern, Kernablauf durchklicken.
// Aufruf: JSDOM_PFAD=/pfad/zu/node_modules/jsdom node test/ui.smoke.js
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.JSDOM_PFAD || 'jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const fehler = [];
const dom = new JSDOM(html, {
  url: 'http://localhost/?demo=1#/start',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
    if (!window.CSS) window.CSS = {};
    window.CSS.escape = (s) => String(s).replace(/[^\w-]/g, (c) => '\\' + c);
    window.scrollTo = () => {};
    window.open = () => null;
    window.console.error = (...a) => fehler.push(a.map(String).join(' '));
    window.addEventListener('error', (e) => fehler.push('window.error: ' + e.message));
    window.addEventListener('unhandledrejection', (e) => fehler.push('unhandled: ' + (e.reason && e.reason.stack || e.reason)));
  }
});
const w = dom.window;
const d = w.document;
const warte = (ms) => new Promise((r) => setTimeout(r, ms || 30));
const $ = (s) => d.querySelector(s);
const $$ = (s) => Array.from(d.querySelectorAll(s));
async function geh(hash) { w.location.hash = hash; await warte(40); }
function klick(el) { if (!el) throw new Error('Element fehlt'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); }
function h1() { const e = $('#app h1'); return e ? e.textContent.trim() : '(kein h1)'; }
let ok = 0;
function pruefe(bed, text) { if (!bed) throw new Error('Prüfung fehlgeschlagen: ' + text); ok++; }

(async () => {
  await warte(200);
  pruefe($('.demo-leiste'), 'Demo-Leiste sichtbar');
  pruefe(/Guten|Hallo/.test(h1()), 'Startseite Organisation: ' + h1());
  const orgRouten = ['#/kalender', '#/termin-neu', '#/ausschreibung', '#/postausgang', '#/projekte', '#/materialien', '#/schulen', '#/team', '#/einstellungen', '#/protokoll'];
  for (const r of orgRouten) { await geh(r); pruefe(h1() !== '(kein h1)', 'Ansicht ' + r + ' → ' + h1()); }
  // Kalender-Ansichten
  for (const a of ['woche', 'liste', 'monat']) { await geh('#/kalender'); klick($(`[data-a=kal-ansicht][data-ansicht=${a}]`)); await warte(); pruefe($('.ev') || $('table'), 'Kalender ' + a); }
  // Termindetail, Projekt, Schule
  // Handy-Bedienung: untere Navigation, „Mehr“-Blatt, Tag antippen im Monat, Kartenliste
  await geh('#/start');
  pruefe($('.org-nav') && $$('.org-nav a').length === 4 && $('.org-nav button[data-a=menue]'), 'Organisation: untere Navigation mit vier Bereichen und „Mehr“');
  klick($('.org-nav button[data-a=menue]')); await warte();
  pruefe($('.blatt') && $$('.blatt a').length === 6, '„Mehr“-Blatt zeigt die übrigen sechs Bereiche');
  klick($('.blatt-hinten')); await warte();
  pruefe(!$('.blatt'), '„Mehr“-Blatt schließt per Tipp daneben');
  await geh('#/kalender?ansicht=monat');
  const tag = $('.tag-knopf[data-datum]:not([data-datum=""])');
  pruefe(tag && $('.tagesliste'), 'Monat: Tagesliste und antippbare Tage vorhanden');
  klick(tag); await warte();
  pruefe($('.tag.gewaehlt') && $('.tagesliste h2'), 'Monat: angetippter Tag wird gewählt');
  await geh('#/kalender?ansicht=liste');
  pruefe($('.kartentabelle td[data-l=Datum]'), 'Liste: Zeilen tragen Beschriftungen für die Kartenansicht');
  await geh('#/kalender?ansicht=liste');
  const terminLink = $('td a[href^="#/termin/"]');
  await geh(terminLink.getAttribute('href'));
  pruefe($('#h-bes'), 'Termindetail mit Besetzung: ' + h1());
  await geh(terminLink.getAttribute('href') + '/bearbeiten');
  pruefe(h1() === 'Termin bearbeiten', 'Bearbeiten-Formular');
  await geh('#/projekte?ansicht=liste'); await geh($('td a[href^="#/projekt/"]').getAttribute('href')); pruefe($('form[data-form=aufgabe]'), 'Projektdetail');
  await geh('#/schulen'); await geh($('td a[href^="#/schule/"]').getAttribute('href')); pruefe(/Kontaktpersonen/.test($('#app').textContent), 'Schuldetail');

  // Kernablauf 1: Meldung von Lea bestätigen (BORG Sonnenhang)
  await geh('#/start');
  const bestKnopf = $$('[data-a=einsatz-bestaetigen]')[0];
  pruefe(bestKnopf, 'Bestätigen-Knopf auf Startseite');
  klick(bestKnopf); await warte();
  pruefe($('dialog form[data-form=bestaetigen]'), 'Bestätigungsdialog');
  $('dialog form[data-form=bestaetigen]').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await warte(80);

  // Kernablauf 2: neuen Termin anlegen und ausschreiben
  await geh('#/termin-neu');
  const f = $('form[data-form=termin]');
  f.querySelector('[name=schule]').value = f.querySelector('[name=schule] option:nth-child(2)').value;
  f.querySelector('[name=datum]').value = '2030-03-12';
  f.querySelector('[name=klasse]').value = '5C';
  klick($('[data-a=tf-reihe-plus]')); await warte();
  pruefe($$('input[name="weitere_datum[]"]').length === 1, 'Reihe-Zeile hinzugefügt');
  const weiter = f.querySelector('button[value=ausschreiben]');
  f.dispatchEvent(new w.SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: weiter }));
  await warte(120);
  pruefe(w.location.hash.startsWith('#/ausschreibung'), 'nach Speichern zur Ausschreibung: ' + w.location.hash);
  pruefe(/Neue Ausschreibung/.test(h1()), 'Ausschreibungsseite');
  const senden = $('[data-a=as-senden]');
  pruefe(senden && !senden.disabled, 'Senden-Knopf aktiv');
  klick(senden); await warte(120);
  pruefe(/Ausschreibung erstellt/.test(h1()), 'Ausschreibung erstellt: ' + h1());
  pruefe($$('a.k.wa').length >= 1, 'WhatsApp-Knöpfe vorhanden');
  klick($('[data-a=wa-geteilt]')); await warte(60);

  // Kernablauf 3: Person zuteilen → wartet auf Zusage
  await geh('#/kalender?ansicht=liste');
  const neuerTermin = $$('td a[href^="#/termin/"]').find((a) => /12\.03\./.test(a.textContent));
  await geh(neuerTermin.getAttribute('href'));
  klick($('[data-a=zuteilen]')); await warte();
  const box = $$('dialog input[name="personen[]"]').find((c) => !c.disabled && !c.checked);
  box.checked = true;
  $('dialog form[data-form=zuteilen]').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await warte(120);
  pruefe(/Zugeteilt – wartet auf Zusage/.test($('#app').textContent), 'Zugeteilt-Gruppe sichtbar');

  // Kernablauf 4: persönlicher Link → Zusage
  const linkEl = $$('.demo-leiste a').find((a) => /persönlichen Link/.test(a.textContent));
  pruefe(linkEl, 'Demo-Link vorhanden');
  await geh(linkEl.getAttribute('href')); await warte(80);
  pruefe(/Hallo/.test(h1()), 'Link-Seite: ' + h1());
  const ja = $('[data-a=link-antwort][data-antwort=ja]');
  pruefe(ja, 'Antwortknopf auf Link-Seite');
  klick(ja); await warte(120);
  pruefe(/fix eingeteilt|Interesse gemeldet/.test($('#app').textContent), 'Antwort gespeichert');

  // Team-Sicht
  const sel = $('[data-change=demo-person]');
  const lea = Array.from(sel.options).find((o) => /Lea/.test(o.textContent));
  sel.value = lea.value; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
  await warte(120);
  pruefe(/Hallo Lea/.test(h1()), 'Team-Start: ' + h1());
  pruefe($('.team-nav'), 'Team-Navigation');
  for (const r of ['#/offen', '#/einsaetze', '#/materialien', '#/aufgaben']) { await geh(r); pruefe(h1() !== '(kein h1)', 'Team-Ansicht ' + r + ' → ' + h1()); }
  pruefe(!/Interne Kalkulation/.test($('#app').textContent), 'interne Materialien im Team unsichtbar');
  await geh('#/aufgaben');
  const cb = $('[data-change=aufgabe-erledigt]');
  cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true })); await warte(80);
  // Antwort im Team-Bereich
  await geh('#/offen');
  const tja = $('[data-a=team-antwort][data-antwort=ja]');
  if (tja) { klick(tja); await warte(100); }

  if (fehler.length) { console.log('FEHLER:\n' + fehler.join('\n')); process.exit(1); }
  console.log(`UI-Smoke-Test bestanden (${ok} Prüfungen).`);
  process.exit(0);
})().catch((e) => { console.log('ABBRUCH:', e.message); if (fehler.length) console.log('FEHLER:\n' + fehler.join('\n')); process.exit(1); });
