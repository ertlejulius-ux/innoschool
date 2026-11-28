/// <reference path="../pb_data/types.d.ts" />
// InnoSchool Einsatzplanung – Datenbankstruktur
//  - eintraege: alle fachlichen Daten (Termine, Personen, Einsätze …) als JSON je Eintrag.
//               Zugriff ausschließlich über die InnoSchool-API (pb_hooks), daher keine API-Regeln.
//  - dateien:   Workshopmaterialien (Versionen) mit geschützten Dateien.
//  - users:     Anmeldung (E-Mail-Code oder Passwort); öffentliche Registrierung ist abgeschaltet.
migrate((app) => {
  const eintraege = new Collection({
    type: 'base',
    name: 'eintraege',
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'typ', type: 'text', required: true, max: 40 },
      { name: 'daten', type: 'text', max: 2000000 },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }
    ],
    indexes: ['CREATE INDEX idx_eintraege_typ ON eintraege (typ)']
  });
  app.save(eintraege);

  const users = app.findCollectionByNameOrId('users');
  if (!users.fields.getByName('rolle')) users.fields.add(new TextField({ name: 'rolle', max: 20 }));
  users.createRule = null;   // keine öffentliche Registrierung
  users.updateRule = null;   // Profiländerungen nur über die InnoSchool-Verwaltung
  users.deleteRule = null;
  users.otp.enabled = true;
  users.otp.length = 6;
  users.otp.duration = 600;
  users.otp.emailTemplate.subject = 'Dein Anmeldecode für {APP_NAME}';
  users.otp.emailTemplate.body = '<p>Hallo,</p><p>dein Anmeldecode lautet:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">{OTP}</p><p>Er gilt 10 Minuten. Wenn du keinen Code angefordert hast, ignoriere diese E-Mail.</p><p>{APP_NAME}</p>';
  users.passwordAuth.enabled = true;
  users.authAlert.enabled = false;
  users.resetPasswordTemplate.subject = 'Neues Passwort für {APP_NAME}';
  users.resetPasswordTemplate.body = '<p>Hallo,</p><p>über den folgenden Link kannst du ein neues Passwort festlegen:</p><p><a href="{APP_URL}/_/#/auth/confirm-password-reset/{TOKEN}">Neues Passwort festlegen</a></p><p>Wenn du das nicht angefordert hast, ignoriere diese E-Mail.</p><p>{APP_NAME}</p>';
  users.authToken.duration = 60 * 24 * 60 * 60; // 60 Tage angemeldet bleiben
  app.save(users);

  const orgRegel = '@request.auth.rolle = "organisation"';
  const dateien = new Collection({
    type: 'base',
    name: 'dateien',
    // Team nur mit aktiver Rolle: deaktivierte Personen haben rolle = "" und verlieren sofort den Dateizugriff
    listRule: orgRegel + ' || (@request.auth.rolle = "team" && team = true)',
    viewRule: orgRegel + ' || (@request.auth.rolle = "team" && team = true)',
    createRule: orgRegel,
    updateRule: orgRegel,
    deleteRule: orgRegel,
    fields: [
      { name: 'material', type: 'text', required: true, max: 20 },
      { name: 'version', type: 'number', onlyInt: true, min: 1 },
      { name: 'notiz', type: 'text', max: 500 },
      { name: 'team', type: 'bool' },
      { name: 'datei', type: 'file', required: true, maxSelect: 1, maxSize: 104857600, protected: true },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false }
    ],
    indexes: ['CREATE INDEX idx_dateien_material ON dateien (material)']
  });
  app.save(dateien);
}, (app) => {
  for (const name of ['dateien', 'eintraege']) {
    try { app.delete(app.findCollectionByNameOrId(name)); } catch (e) { /* bereits entfernt */ }
  }
  const users = app.findCollectionByNameOrId('users');
  const feld = users.fields.getByName('rolle');
  if (feld) users.fields.removeById(feld.id);
  app.save(users);
});
