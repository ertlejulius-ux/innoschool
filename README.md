# InnoSchool Einsatzplanung

Workshop-Termine planen und besetzen – fürs Handy gemacht.

- **Koordination** legt Termine an (Workshop, Schule, Ansprechperson, Auto). In den ersten 48 Stunden hat die Koordination Vorrecht, danach gilt für alle: **wer zuerst zusagt, ist dabei**.
- **Team** öffnet einmal seinen persönlichen Link, danach bleibt das Handy angemeldet. Kein Passwort, kein Code.
- **Automatik**: neue Termine an alle, Nachfassen 7 Tage vorher, Warnung an die Koordination 3 Tage vorher, Erinnerungen 2 Tage vorher und am Vortag um 18 Uhr – als Mitteilung aufs Handy und per E-Mail. WhatsApp-Gruppennachrichten werden fertig vorbereitet.
- Dazu: Projekte mit Aufgaben, Materialbibliothek mit Versionen, Nachrichten, Protokoll.
- **Excel-Export** (Kalender → „Excel“ oder Mehr → Excel-Export): Termine eines Monats, mehrerer Monate oder eines Schuljahres im Layout der bisherigen Tabelle „Workshop Termine“, plus Blatt „Initiativen“ aus den Projekten.
- **Termine** als Monat, Liste oder sortier-/filterbare **Tabelle**; Termine **duplizieren**; **Suche** über alles (Strg/Cmd + K).
- **Material**: Dateien per Ziehen & Ablegen, mehrere Dateien pro Material, gleicher Dateiname = neue Version, Vorschau für PDF und Bilder, Kategorien.
- **Abwesenheiten**, **Ideen-Liste** (Anfragen ohne Datum, auch im Excel-Export), **Statistik** (Einsätze, Lead, Fahrten pro Person).
- **Personen löschen** (kommende Einsätze werden vorher angezeigt und ausgetragen; Name bleibt in vergangenen Terminen).
- **Ablaufplan**: beim Anlegen ein Zeitplan-Vorschlag passend zu Workshop und Dauer (Standard-Ablauf je Workshop hinterlegbar), im Termin als Zeitplan sichtbar.
- **Honorarnote**: füllt für jede Person das Formular „Abrechnung für fallweise Beschäftigte“ automatisch mit ihren Einsätzen des Monats (von/bis inkl. Fahrt, änderbar; andere Leistungen wie Innoday ergänzbar). Alles außerhalb der Steiermark kommt auf eine eigene Note mit der Marketing-Kostenstelle (31540 statt 31610). PDF zum Herunterladen, Koordination bekommt alle Noten in einer PDF. Am 25. kommt automatisch eine Erinnerung (Tag, Stundensatz und Kostenstellen unter Honorarnote → Einstellungen). Bundesland je Schule/Termin, sonst aus der Postleitzahl.
- **Eure Workshops aus den Folien 2026**: Ideenfindung (Muster), Junior Company Ideation, Junior Company Weiterentwicklung (Schwerpunkte Produkt · Vision/Mission/Strategie · Logo & Marketing), Pitch-Training, Volksschule „NEU kann man lernen“, Diplomarbeit Teil 1 und Teil 2, KI-Workshop – jeweils mit Ablauf, Packliste und Hinweisen. Neue Installationen haben sie sofort; bei einer bestehenden Installation unter *Schulen & Workshops → Workshops → Übernehmen* (vorhandene Workshops bleiben unverändert). Mehrere Schwerpunkte im Ablauf mit Zeilen `# Name` anlegen.
- **Kalender fürs Team**: eigene Einsätze hervorgehoben, andere Termine ausgegraut.
- **Hell/Dunkel**: folgt dem Gerät oder fest einstellbar.

Anleitungen zum Ausdrucken/Weitergeben: [`docs/Anleitung-Koordination.pdf`](docs/Anleitung-Koordination.pdf) und [`docs/Anleitung-Team.pdf`](docs/Anleitung-Team.pdf).

## Inhalt
1. [Installation auf dem Server](#1-installation-auf-dem-server)
2. [Alte Installation entfernen](#2-alte-installation-entfernen)
3. [Admin-Zugang und Passwort](#3-admin-zugang-und-passwort)
4. [Updates](#4-updates)
5. [E-Mail-Versand](#5-e-mail-versand)
6. [Backups](#6-backups)
7. [Technik](#7-technik)

## 1. Installation auf dem Server

Voraussetzung: Ubuntu/Debian-Server, A-Eintrag der Domain (`@`) zeigt auf die Server-IP.

```bash
git clone https://github.com/ertlejulius-ux/innoschool.git /opt/innoschool
sudo bash /opt/innoschool/scripts/install.sh
```

Das Skript fragt nach Domain, deinem Namen, deiner E-Mail und einem Passwort (leer lassen = wird erzeugt), installiert Docker, startet die App mit HTTPS, richtet tägliche Backups ein und zeigt am Ende deinen Zugang an. Der Zugang steht auch in `/opt/innoschool/ZUGANG.txt` (`sudo cat /opt/innoschool/ZUGANG.txt`).

Danach: `https://DEINE-DOMAIN` öffnen → **„Koordination/Admin: mit Passwort anmelden“**.

## 2. Alte Installation entfernen

Für einen sauberen Neustart (alle alten Daten werden gelöscht):

```bash
cd /opt/innoschool
docker compose -f docker-compose.yml -f compose.https.yml down
cd /
rm -rf /opt/innoschool
docker image prune -af
```

Danach wie in Abschnitt 1 neu installieren.

## 3. Admin-Zugang und Passwort

- Anmelden: in der App „Koordination/Admin: mit Passwort anmelden“, mit E-Mail und Passwort.
- Ändern: in der App unter **Mehr → Einstellungen → Passwort für den PC**.
- Vergessen: `sudo bash /opt/innoschool/scripts/passwort.sh` setzt ein neues (und schreibt es in `ZUGANG.txt`).
- Koordination (Florian, Elena) kann sich unter Einstellungen ebenfalls ein Passwort für den PC geben. Am Handy reicht der persönliche Link.
- Technische Datenbank-Verwaltung: `https://DEINE-DOMAIN/_/` mit denselben Daten (im Alltag nicht nötig).

## 4. Updates

Wenn sich auf GitHub etwas geändert hat:

```bash
sudo bash /opt/innoschool/scripts/update.sh
```

Macht zuerst eine Sicherung, holt den neuen Stand, baut neu und startet. Die Daten bleiben erhalten.

## 5. E-Mail-Versand

Ohne Mail funktioniert alles, Erinnerungen kommen dann nur als Mitteilung aufs Handy. Einrichten oder ändern:

```bash
sudo bash /opt/innoschool/scripts/mail.sh
```

Gefragt werden Absenderadresse, SMTP-Server, Port, Benutzer und Passwort (stehen beim Mail-Anbieter). Test: in der App unter **Nachrichten** eine Nachricht an alle schicken.

## 6. Backups

Täglich um 02:00 nach `/opt/innoschool/backups` (die letzten 14 bleiben). Manuell: `sudo sh scripts/backup.sh`. Zurückspielen: `sudo bash scripts/restore.sh backups/innoschool_DATUM.tar.gz`. Für Sicherheit außer Haus die Backup-Dateien zusätzlich gelegentlich herunterladen.

## 7. Technik

| Teil | Wo |
|---|---|
| Logik (Vorrecht, Besetzung, Automatik, Rechte) | `src/logic.js` – läuft im Browser (Demo) und am Server |
| Oberfläche | `src/app.js`, `src/app.css`, `src/shell.html` → `node build.mjs` baut `index.html` |
| Excel-Export | `src/xlsx.js` – erzeugt die .xlsx direkt im Browser |
| Server | PocketBase mit `server/pb_hooks` (API unter `/api/is/…`, Automatik jede Minute) |
| Handy-Mitteilungen | `push/` – kleiner Dienst (Web Push), nur intern erreichbar |
| Daten | `pb_data/` (SQLite), nicht im Repository |

- `index.html` im Repository ist eine **Demo mit Beispieldaten** (läuft ohne Server, z. B. direkt im Browser).
- Tests: `npm test`
- Änderungen an der Oberfläche: in `src/` ändern, `node build.mjs`, committen, am Server `scripts/update.sh`.

**Sicherheit:** keine öffentliche Registrierung; persönliche Links sind 24 Zeichen lang und zufällig, laufen nicht ab, können aber jederzeit neu erzeugt werden (alter Link und alle damit verbundenen Geräte sind dann sofort abgemeldet). Deaktivierte Personen verlieren sofort den Zugriff. Rechte werden am Server geprüft. Fehlversuche bei Link und Passwort werden gebremst. Mitteilungen werden nach 90 Tagen, das Protokoll nach 400 Tagen gelöscht.
