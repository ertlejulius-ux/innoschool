/// <reference path="../pb_data/types.d.ts" />
// InnoSchool Einsatzplanung v2 – Datenbankstruktur
//  - daten:     alle fachlichen Daten als ein JSON-Dokument (nur über die InnoSchool-API, keine API-Regeln)
//  - dateien:   Materialdateien (geschützt, nur für angemeldete, aktive Personen)
//  - users:     Anmeldungen (eine je Person), keine öffentliche Registrierung
migrate((app) => {
  for (const alt of ['eintraege', 'dateien', 'daten']) {
    try { app.delete(app.findCollectionByNameOrId(alt)); } catch (e) { /* nicht vorhanden */ }
  }
  app.save(new Collection({
    type: 'base', name: 'daten',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'json', type: 'text', max: 20000000 },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }
    ]
  }));

  const users = app.findCollectionByNameOrId('users');
  for (const f of ['rolle', 'person']) if (!users.fields.getByName(f)) users.fields.add(new TextField({ name: f, max: 40 }));
  users.listRule = null; users.viewRule = null;
  users.createRule = null; users.updateRule = null; users.deleteRule = null;
  users.passwordAuth.enabled = false; // Anmeldung nur über /api/is/anmelden bzw. den persönlichen Link
  try { users.otp.enabled = false; } catch (e) { /* egal */ }
  users.authAlert.enabled = false;
  users.authToken.duration = 400 * 24 * 60 * 60; // angemeldet bleiben; wird bei jedem Öffnen der App erneuert
  users.indexes = (users.indexes || []).concat(['CREATE INDEX idx_users_person ON users (person)']);
  app.save(users);

  app.save(new Collection({
    type: 'base', name: 'dateien',
    listRule: null,
    viewRule: '@request.auth.collectionName = "users" && @request.auth.rolle != ""',
    createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'material', type: 'text', max: 40 },
      { name: 'datei', type: 'file', required: true, maxSelect: 1, maxSize: 52428800, protected: true },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false }
    ]
  }));
}, (app) => {
  for (const name of ['dateien', 'daten']) {
    try { app.delete(app.findCollectionByNameOrId(name)); } catch (e) { /* bereits entfernt */ }
  }
});
