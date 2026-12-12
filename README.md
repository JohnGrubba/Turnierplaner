# Turnierplaner 🏆

Echtzeit-Turniermanager (PWA) mit **Sails.js** — sobald jemand eine Seite offen hat, sehen **alle** sofort jeden Spielstand. Kein Polling: Änderungen werden per Socket.io (Sails-Sockets) in Echtzeit an alle Clients gestreamt.

## Spiele

- **♠ 2er Schnapsen** — Match auf konfigurierbar 1–3 gewonnene Bummerl (Standard: 2). Eingegeben wird pro Bummerl nur sein Spielpunkte-Endstand (z. B. 7:2, 5:7), nie die einzelnen Partien (66 Augen). Tabellen-Ranking: Siege → Punktedifferenz (Spielpunkte) → Direktvergleich.
- **🏓 Tischtennis** — Sätze bis 11 (Verlängerung um 2), Match „Best of …“
- **⚽ Drehfußball** — Spiele bis Toreziel (5/10), auch als feste Teams („Lisa & Jonas“)

## Turniermodi

- **Gruppenphase + K.o.** (Gruppen → qualifiziert für den K.o.-Baum, optional Spiel um Platz 3)
- **Einfach-K.o.** (mit Freilosen bei Nicht-Zweierpotenz, optional Platz-3-Spiel)
- **Doppel-K.o.** (Gewinnerbaum, Verliererbaum, Grand Final inkl. Reset-Regel)
- **Liga / Jeder gegen Jeden** (Tabelle, optional Top-4/Top-8-Playoffs)

Mit Preisgeld & Platz-Preisen, Startgeld, Datum/Ort und optionalem **öffentlichen Live-Link** für Zuschauer (nur Lesen).

## Benutzer & Rechte

- Es gibt genau **einen vorinstallierten Administrator**: `jo.grubbauer@gmail.com` (Passwort wird per `ADMIN_PASSWORD` gesetzt, Standard wie vereinbart).
- **Nur der Administrator** kann neue Konten anlegen (Seite „Benutzer“).
- Jeder Besitzer kann sein Turnier **mit anderen Konten teilen** — diese können dann Ergebnisse eintragen, ändern und zurücksetzen (ebenfalls live).
- Spieler werden einmal gespeichert und sind bei jedem Turnier auswählbar.

## Starten (Docker — empfohlen)

```bash
docker compose up --build
# öffnen: http://localhost:1337
```

Daten liegen in Postgres (Volume `db_data`). Tabellen werden automatisch angelegt/aktualisiert (`--migrate=alter`). Hinweis: Das Docker-Image läuft bewusst mit `NODE_ENV=development`, weil Sails `migrate: 'alter'` in der Production-Umgebung verweigert – so richtet sich die Datenbank beim ersten Start selbst ein. Für einen gehärteten Betrieb kannst du danach `NODE_ENV=production` setzen (Tabellen existieren dann bereits).

Vor Produktiveinsatz `SESSION_SECRET`, ein starkes DB- und Admin-Passwort per `.env` setzen und die App hinter HTTPS betreiben.

## Starten (Bun lokal, ohne Docker)

Mit Docker-Datenbank (nur DB aus Compose starten):

```bash
docker compose up -d db
DATABASE_URL=postgres://turnierplaner:turnierplaner-dev-password@localhost:5432/turnierplaner bun run dev
```

Ohne `DATABASE_URL` nutzt die App `sails-disk` (flüchtig, nur zum Ausprobieren):

```bash
bun install
bun run dev
```

## Echtzeit

- Server: Sails-Sockets (`sails.sockets.broadcast`) in Räume `global` und `tournament-<id>`.
- Client abonniert Räume über `GET /api/subscribe` (Socket) und lädt bei Push-Events die betroffenen Daten nach — **kein Polling, kein `setInterval`**.
- Live-Zwischenstände in der Ergebnisansicht werden sofort für alle sichtbar.

## PWA

Installierbar (Manifest + Service Worker, App-Shell wird gecacht; API/Sockets werden nie gecacht). Voll responsiv inkl. Bottom-Navigation auf dem Handy.

## Tests

```bash
bun test/game-rules.test.js   # reine Logik-Tests (Wertung, Deuce, Schnapsen …)
```

## Konfiguration (Umgebungsvariablen)

| Variable | Standard | Bedeutung |
|---|---|---|
| `DATABASE_URL` | — (sails-disk) | Postgres-URL |
| `SESSION_SECRET` | Dev-Wert | Session-Geheimnis (in Produktion setzen!) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | siehe .env.example | Start-Administrator |
| `APP_PORT` | `1337` | Host-Port in Docker Compose |

> ⚠️ In Produktion unbedingt `SESSION_SECRET`, `POSTGRES_PASSWORD` und das Admin-Passwort per `.env` ändern.
