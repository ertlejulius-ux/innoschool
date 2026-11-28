# InnoSchool Einsatzplanung

Gemeinsamer Workshopkalender für InnoSchool: Termine eintragen, Teammitglieder zuteilen oder Workshops ausschreiben, Meldungen bestätigen – und jederzeit sehen, wo noch Personen fehlen. Teammitglieder antworten über einen persönlichen Link am Smartphone, ohne Passwort.

- **Eine Datei für die Oberfläche:** [`index.html`](index.html) enthält die komplette Anwendung (Organisation, Team, persönliche Links).
- **Ein Container für den Betrieb:** [PocketBase](https://pocketbase.io) liefert Datenbank, Anmeldung, Dateiablage, Mailversand und Backups. Gestartet wird alles mit Docker Compose.
- **Demo ohne Server:** `index.html` direkt im Browser öffnen → Demo-Modus mit Beispieldaten, gespeichert nur in diesem Browser.

## Inhalt

1. [Funktionen](#funktionen)
2. [Demo ausprobieren](#demo-ausprobieren)
3. [Installation auf einem Server](#installation-auf-einem-server)
4. [Erreichbarkeit: lokal oder EU-Webserver](#erreichbarkeit-lokal-oder-eu-webserver)
5. [Backup und Wiederherstellung](#backup-und-wiederherstellung)
6. [Updates](#updates)
7. [Auf dem Handy](#auf-dem-handy)
8. [Sicherheit und Datenschutz](#sicherheit-und-datenschutz)
9. [Aufbau und Entwicklung](#aufbau-und-entwicklung)
10. [Grenzen und nächste Schritte](#grenzen-und-nächste-schritte)

## Funktionen

**Kalender und Termine**
- Monats-, Wochen- und Listenansicht, Filter nach Teammitglied, Schule und Besetzungsstatus, österreichische Feiertage.
- Neuer Termin mit fünf Pflichtfeldern; Schule übernimmt Adresse und Kontakt, Format übernimmt Dauer, Teamgröße und Materialien.
- Buchungen mit mehreren Terminen (Workshopreihe) in einem Schritt.
- Terminstatus (geplant/abgesagt) und Besetzungsstatus getrennt; der Besetzungsstatus wird automatisch berechnet:
  `! noch nicht ausgeschrieben` · `○ offen` · `◐ teilweise besetzt` · `✓ vollständig besetzt` · `✕ abgesagt`.
- Schutz vor stillem Überschreiben: Haben beide Organisationspersonen denselben Termin offen, sieht die zweite beim Speichern einen Hinweis.

**Besetzung**
- **Direkte Zuteilung:** Die Person wird angefragt und muss zusagen; erst dann zählt sie als besetzt. Eine mündliche Zusage kann die Organisation eintragen.
- **Ausschreibung:** mehrere Termine an ausgewählte Personen oder das ganze Team; Teammitglieder melden Interesse, die Organisation bestätigt. Optional je Ausschreibung: „sofort verbindlich“ (wer zuerst kommt).
- Pro Termin sichtbar: bestätigt, zugeteilt (wartet auf Zusage), interessiert, eingeladen (mit „Link geöffnet“), kann nicht.
- **Keine Überbesetzung, keine Doppelbuchung** – auch bei gleichzeitigen Anmeldungen. Bestätigungen laufen am Server in einer Transaktion; Überschneidungen werden geprüft und angezeigt.
- Änderungen (Datum, Zeit, Ort) und Absagen merken Benachrichtigungen für alle Betroffenen vor; die Organisation prüft und sendet.

**Kommunikation**
- E-Mail über einen frei wählbaren SMTP-Dienst, mit Vorschau vor dem Versand und Postausgang mit Status.
- WhatsApp: vorbereiteter Text mit persönlichem Link zum Öffnen in WhatsApp oder Kopieren. Manuell Geteiltes wird ehrlich als „manuell geteilt“ angezeigt – ohne Zustellnachweis.
- Persönliche, befristete Links (gültig bis zum Termin, höchstens 14 Tage einstellbar). In der Datenbank liegt nur ein Hash des Links.
- Anpassbare Vorlagen für alle Nachrichten.

**Automatik (ohne KI)**
- Erinnerung an bestätigte Teammitglieder vor dem Einsatz (Standard: 2 Tage vorher).
- Tägliche Sammelmail an die Organisation, wenn Termine in den nächsten 14 Tagen unbesetzt sind.
- Hinweis an die verantwortliche Person, wenn jemand einen bestätigten Einsatz zurückzieht.
- Persönliches Kalender-Abo (iCal) für Teammitglieder.

**Projekte und Materialien**
- Projektübersicht als Board oder Liste mit Status, Zeitraum, Beteiligten, Aufgaben (Zuständigkeit, Fälligkeit, Kommentare), verknüpften Terminen und Dateien.
- Materialbibliothek mit Kategorien, Schlagwörtern, Suche, Versionen („aktuell“/„veraltet“), Freigabe fürs Team und Verknüpfung mit Formaten, Terminen und Projekten – einmal hochladen, überall verwenden.

**Rollen und Startseiten**
- Organisation: Startseite mit unbesetzten Terminen, neuen Meldungen, nächsten Workshops und Projekten; alles verwalten; Protokoll aller Änderungen.
- Team: meine nächsten Einsätze (mit Adresse, Kontakt, Kolleg:innen, Materialien), offene Anfragen, meine Meldungen, Materialien, Aufgaben.

## Demo ausprobieren

`index.html` herunterladen und im Browser öffnen. Oben in der schwarzen Leiste kann man zwischen Personen wechseln (Organisation oder Team) und den zuletzt erzeugten persönlichen Link öffnen. „Demo zurücksetzen“ erzeugt die Beispieldaten neu.

Die Demo speichert nur im Browser. Für den Einsatz mit dem Team braucht es den Server.

## Installation auf einem Server

**Schnellster Weg (ca. 20 Minuten):** einen kleinen Ubuntu-Server mieten, einen DNS-Eintrag `einsatz.deine-domain.at → Server-IP` anlegen, per SSH verbinden und ausführen:

```bash
curl -fsSL https://raw.githubusercontent.com/ertlejulius-ux/innoschool/main/scripts/install.sh | sudo bash
```

Das Skript fragt nach Domain und Mailzugang, installiert Docker, startet die App mit HTTPS, richtet tägliche Backups ein und zeigt am Ende Einrichtungscode und Verwaltungszugang an.

**Manuell:**

Voraussetzungen: ein Linux-Rechner mit Docker und Docker Compose ab Version 2.24, 1 GB RAM, wenige GB Speicher.

```bash
git clone https://github.com/ertlejulius-ux/innoschool.git /opt/innoschool
cd /opt/innoschool
cp .env.example .env
nano .env                      # APP_URL, Mailversand (SMTP) und ggf. DOMAIN eintragen
docker compose up -d --build   # Standard: HTTP auf Port 8090
```

**Ersteinrichtung**

1. `APP_URL` im Browser öffnen. Beim ersten Aufruf erscheint die **Ersteinrichtung**: Name, E-Mail und Passwort der ersten Organisationsperson eintragen. Dabei wird der `SETUP_CODE` aus der `.env` abgefragt. Ist keiner gesetzt, bleibt die Einrichtung gesperrt – so kann niemand Fremdes sie vorwegnehmen.
2. Für die **Server-Verwaltung** (Mail, Backups, Ratenbegrenzung) einen Verwaltungszugang anlegen:
   ```bash
   docker compose exec innoschool /pb/pocketbase superuser upsert admin@innoschool.at 'EIN-LANGES-PASSWORT' --dir=/pb/pb_data
   ```
   Danach ist die Verwaltung unter `APP_URL/_/` erreichbar.
3. In der Verwaltung prüfen bzw. einstellen:
   - **Settings › Mail settings:** Absender und SMTP (werden aus `.env` übernommen, falls dort gesetzt). „Send test email“ nutzen.
   - **Settings › Application:** Application URL = `APP_URL`.
   - **Settings › Rate limits:** aktivieren (schützt Anmeldung und persönliche Links vor Durchprobieren).
   - **Settings › Backups:** automatische Sicherung, z. B. täglich 02:00, 7 Stück behalten.
4. In der App unter **Team** die Teammitglieder anlegen, unter **Einstellungen** die Workshopformate und unter **Schulen** die Schulen.

Teammitglieder melden sich mit ihrer E-Mail-Adresse über einen **Anmeldecode** an (kein Passwort nötig). Das Handy bleibt 60 Tage angemeldet. Über „Zum Startbildschirm hinzufügen“ verhält sich die Seite wie eine App.

## Erreichbarkeit: lokal oder EU-Webserver

Teammitglieder öffnen Links von unterwegs. Der Server muss deshalb **aus dem Internet erreichbar** sein, rund um die Uhr. Dieselbe Anwendung läuft in allen Varianten:

| Variante | Aufwand | Kosten | Wann sinnvoll |
| --- | --- | --- | --- |
| **A. EU-Webserver mit eigenem HTTPS** (empfohlen) | gering | kleiner VPS, grob 6–15 €/Monat (Ende 2026) | Echtbetrieb |
| B. Eigener Server + Cloudflare Tunnel | gering | 0 € zusätzlich | Rechner läuft ohnehin 24/7, US-Dienst als Durchleitung akzeptabel |
| C. Eigener Server + Portfreigabe | mittel | 0 € zusätzlich | öffentliche IP vorhanden, Router lässt sich konfigurieren |
| D. Eigener Server + WireGuard zu Mini-VPS | hoch | wie A | Daten sollen zu Hause bleiben, ohne US-Dienst |

**Variante A – EU-Webserver (z. B. Hetzner, netcup, IONOS):**
1. VPS mit Ubuntu oder Debian bestellen (2 vCPU, 2–4 GB RAM reichen), Docker installieren.
2. DNS-Eintrag `einsatz.innoschool.at` → IP des Servers.
3. In `.env`: `DOMAIN=einsatz.innoschool.at` und `APP_URL=https://einsatz.innoschool.at`.
4. Start mit automatischem Let's-Encrypt-Zertifikat:
   ```bash
   docker compose -f docker-compose.yml -f compose.https.yml up -d --build
   ```
5. Firewall: nur 22, 80, 443 offen. Auftragsverarbeitungsvertrag mit dem Hoster abschließen.

**Variante B – eigener Server mit Cloudflare Tunnel:** Im Cloudflare-Dashboard unter Zero Trust einen Tunnel anlegen, den Token als `CLOUDFLARE_TUNNEL_TOKEN` in `.env` eintragen, öffentlichen Hostnamen auf `http://innoschool:8090` zeigen lassen. Start:
```bash
docker compose -f docker-compose.yml -f compose.tunnel.yml up -d --build
```
Keine Portfreigabe nötig, funktioniert auch ohne öffentliche IP. Achtung: Der Verkehr wird bei Cloudflare (US-Unternehmen) entschlüsselt weitergeleitet.

**Variante C – Portfreigabe:** Router leitet 80/443 an den Server weiter, DynDNS-Name als `DOMAIN`, Start wie bei A. Voraussetzung ist eine öffentliche IPv4/IPv6-Adresse (bei vielen Anschlüssen nicht vorhanden). Das Heimnetz ist dann von außen erreichbar.

**Variante D – WireGuard zu Mini-VPS:** Ein kleiner EU-VPS nimmt Port 443 an und reicht den verschlüsselten Verkehr per WireGuard und TCP-Durchleitung (z. B. HAProxy im TCP-Modus) an den eigenen Server weiter; HTTPS endet erst zu Hause. Datenschutzfreundlich, aber zwei Systeme zu pflegen.

**Nur im lokalen Netz testen:** `docker compose up -d --build`, dann `http://<server-ip>:8090`. Links funktionieren dann nur im selben Netz.

## Backup und Wiederherstellung

Alle Daten liegen im Ordner `pb_data/` (Datenbank, hochgeladene Dateien, Einstellungen).

**Sicherung (zwei Wege, am besten beide):**
- **In der Server-Verwaltung** (`/_/` › Settings › Backups): automatische ZIP-Sicherungen nach Zeitplan, optional direkt auf S3-kompatiblen Speicher in der EU.
- **Skript** für Sicherungen inkl. `.env`:
  ```bash
  sh scripts/backup.sh                 # legt backups/innoschool_JJJJ-MM-TT_HHMM.tar.gz an (14 werden behalten)
  crontab -e                           # täglich 02:00:
  0 2 * * * cd /opt/innoschool && sh scripts/backup.sh >> backups/backup.log 2>&1
  ```
  Mit gesetzten `RESTIC_REPOSITORY` und `RESTIC_PASSWORD` wird zusätzlich eine verschlüsselte Kopie außer Haus angelegt (Aufbewahrung 7 Tage, 4 Wochen, 6 Monate). Der Dienst wird dafür wenige Sekunden angehalten.

**Wiederherstellung:**
```bash
sh scripts/restore.sh backups/innoschool_2026-12-01_0200.tar.gz
```
Das Skript hält den Dienst an, legt die bisherigen Daten als Kopie beiseite, spielt die Sicherung ein und startet neu. Alternativ in der Server-Verwaltung › Backups › „Restore“.

**Auf einen neuen Server umziehen:** Repository klonen, Sicherungsdatei kopieren, `sh scripts/restore.sh <datei>`, DNS umstellen.

**Testen:** Einmal im Quartal eine Sicherung auf einem Testrechner wiederherstellen und prüfen.

## Updates

Einfach (macht Sicherung, Update und Neustart in einem Schritt, die Daten bleiben erhalten):

```bash
cd /opt/innoschool && sudo bash scripts/update.sh
```

Von Hand:

```bash
cd /opt/innoschool
sh scripts/backup.sh
git pull
docker compose -f docker-compose.yml -f compose.https.yml up -d --build   # ohne Domain: nur "docker compose up -d --build"
```

Änderungen am Programm: Quelltexte liegen in `src/`; `index.html` und `server/pb_public/index.html` werden daraus mit `npm run build` gebaut und mit eingecheckt. Der Server holt sich Änderungen erst beim Update (es gibt keine automatische Übernahme).

Die PocketBase-Version steht im `Dockerfile` (`PB_VERSION`); der Download wird gegen die offizielle Prüfsumme geprüft. Laut PocketBase-Changelog ist 0.40.6 die letzte Version, die auf GitHub erscheint; künftige Versionen kommen von einem neuen Download-Host. Vor einem Versionssprung die Release Notes lesen.

## Auf dem Handy

Die Oberfläche ist für das Handy gebaut: untere Navigation, große Tippflächen, der Monatskalender mit Punkten und den Terminen des angetippten Tages als Karten, die Terminliste als Karten, Formulare als Blatt von unten.

**Als App installieren** (Symbol auf dem Startbildschirm, öffnet ohne Adressleiste):
- **iPhone/iPad (Safari):** Teilen-Symbol › „Zum Home-Bildschirm“.
- **Android (Chrome):** Menü (⋮) › „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.

Die App speichert nur die Oberfläche zwischen, niemals Daten: Termine, Anmeldung und Dateien kommen immer frisch vom Server. Ohne Internet öffnet sich daher die Hülle, aber es sind keine Termine zu sehen. Die Installation braucht HTTPS (mit der Installation per Skript gegeben).

Symbole neu erzeugen: `python3 scripts/icons.py` (benötigt Pillow), danach `npm run build`.

## Sicherheit und Datenschutz

- Ohne Anmeldung oder gültigen persönlichen Link zeigt die App nichts außer der Anmeldeseite. Öffentliche Registrierung ist abgeschaltet.
- **Rechte werden am Server geprüft:** Alle Änderungen laufen über die InnoSchool-API, die bei jeder Anfrage Rolle und Zuständigkeit prüft. Die Daten-Collection ist für direkte Zugriffe gesperrt.
- Persönliche Links enthalten nur ein zufälliges Token; gespeichert wird nur dessen SHA-256-Hash. Links laufen ab und werden beim Erinnern ersetzt.
- Team sieht von Schulen nur Name, Ort und Zeit; Kontaktdaten erst bei bestätigtem Einsatz. Von Kolleg:innen nur den Vornamen am gemeinsamen Einsatz. Interne Notizen und nicht freigegebene Materialien sieht das Team nicht.
- Dateien sind geschützt (Download nur mit kurzlebigem Token und passender Berechtigung).
- Keine Tracker, keine externen Schriften oder Skripte, Content-Security-Policy in der Seite.
- Deaktivierte Personen verlieren sofort den Zugriff.
- Ersteinrichtung nur mit `SETUP_CODE`; Anfragen werden vom Server gebremst (Rate-Limit), um automatisiertes Durchprobieren von Codes zu erschweren.
- Die Server-Verwaltung unter `/_/` ist nur mit dem Admin-Passwort aus der Installation zugänglich. Passwort gut aufbewahren und nicht weitergeben.
- Wer sich nur an Stufe 1 hält (Anmeldung), sollte die Konten sparsam vergeben und Ausgeschiedene sofort deaktivieren. Für zusätzlichen Schutz: Cloudflare Access (Variante B) oder VPN.
- Für die DSGVO: Auftragsverarbeitungsverträge mit Hoster und Maildienst, Eintrag im Verarbeitungsverzeichnis, kurze Datenschutzinformation fürs Team. Löschfristen sind festzulegen (z. B. Kontaktdaten inaktiver Schulen nach 3 Jahren prüfen). Protokoll und Nachrichtenverlauf werden automatisch nach 400 Tagen entfernt.

## Aufbau und Entwicklung

```
index.html                     fertige Single-File-Oberfläche (wird gebaut)
src/logic.js                   gemeinsame Geschäftslogik – läuft im Browser (Demo) und im Server
src/app/*.js, app.css          Oberfläche
src/shell.html                 HTML-Gerüst
build.mjs                      baut index.html und kopiert die Logik für den Server
server/pb_hooks/               API-Routen, Transaktionen, Mailversand, Automatik (PocketBase)
server/pb_migrations/          Datenbankstruktur
server/pb_public/index.html    Kopie der Oberfläche, die PocketBase ausliefert
Dockerfile, docker-compose.yml Betrieb; compose.https.yml / compose.tunnel.yml für Varianten A/B
scripts/backup.sh, restore.sh  Sicherung und Wiederherstellung
test/                          Tests (Logik, Server-Hooks, Oberfläche)
```

Bauen und testen (Node.js 20+):
```bash
node build.mjs          # erzeugt index.html und server/pb_public/index.html
npm test                # Geschäftslogik (Besetzung, Rechte, Links …) und Server-Hooks
npm install && npm run test:ui   # Oberfläche im Demo-Modus mit jsdom durchklicken
```

**Datenhaltung:** Fachliche Einträge (Termine, Personen, Einsätze …) liegen als JSON-Datensätze in der SQLite-Datenbank von PocketBase (Collection `eintraege`), Dateien in der Collection `dateien`. Die Geschäftslogik prüft Beziehungen und Regeln. Das hält die Struktur klein und den Code für Demo und Server identisch.

**Gleichzeitigkeit:** PocketBase nutzt für Schreibzugriffe genau eine Datenbankverbindung. Jede Aktion lädt die Daten in einer Transaktion, prüft (z. B. „noch ein Platz frei?“, „keine Überschneidung?“) und speichert. Zwei Aktionen können sich also nicht überholen.

## Grenzen und nächste Schritte

- **Getestet:** Geschäftslogik und Oberfläche automatisiert; die PocketBase-Anbindung mit einer nachgebauten Laufzeit. Vor dem Echtbetrieb einmal komplett auf dem Zielserver durchspielen (Einrichtung, Ausschreibung, Antwort per Link, Mailversand).
- **Mengen:** ausgelegt für ein kleines Team und einige hundert Termine pro Jahr.
- **Später:** automatischer WhatsApp-Versand über die WhatsApp Business Platform (vorher Kosten, Vorlagen-Freigabe und Datenschutz prüfen), KI-Entwürfe (Termin aus Lehrer-Mail, Nachrichten formulieren) über die OpenAI API nur serverseitig und nur als prüfbarer Entwurf, Ersatzliste für volle Termine, Schulferien je Bundesland.
