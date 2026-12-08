# Night Stay Tokens (food management)

Ported from the standalone `incubation-token-system` project and built into the STIC app: one app and one
login system, with the token data kept in its own tables. Staff keep a **daily food list** of the people staying the night; the mess counter
scans each person and issues **one token per meal**, printed on a thermal or label printer.

## The meal cycle

A food list is dated for the **night**. **Tokens are issued only once the list is finalized (locked)**: a scan
against a draft list is refused with "not finalized yet", and unlocking a list stops issuing until it is
finalized again. It covers three meals:

| Meal | Served | Uses the list dated |
|---|---|---|
| Dinner | that night, 7:30 PM – 10:30 PM | that day |
| Breakfast | next morning, 7:30 AM – 10:00 AM | the day before |
| Lunch | next day, 12:00 PM – 3:00 PM | the day before |

So the list for 18 Oct feeds dinner on the 18th and breakfast + lunch on the 19th. The meal is chosen
automatically from the time in India (IST): before 11:30 AM is breakfast, until 4:30 PM lunch, after that
dinner. Each person gets **one token per meal per day** (enforced by a unique database constraint, so two
simultaneous scans cannot both issue). Token numbers look like `INC-261018-001`.

## Who can do what

| Login | Role | Access |
|---|---|---|
| Admin | `ADMIN` | Everything in the app, plus all token pages |
| Token desk | `TOKEN` | All token pages (dashboard, lists, scanner, members, reports); nothing else in the app |
| Shared counter | `COUNTER` | The scanner only: verify, issue and print tokens |

Mentor and student logins have no access. Seeded accounts for local use: `tokens@stic.edu.in` and
`counter@stic.edu.in` (passwords from `TOKEN_DESK_PASSWORD` / `COUNTER_PASSWORD` when seeding; defaults are in
`frontend/prisma/seed.ts` and **must be changed** for real use). Admins create more token-desk users
the same way as any other user.

## Pages (`/food/...`)

- **Food Dashboard**: tonight's list, tokens issued by meal, live token feed, the phone
  scanner QR codes, and the **Food Request Letter** (official PDF for catering, with print/download).
- **Daily Food List**: build the list for a date (search, scan, add several at once), **Finalize** to lock
  it and **Unlock** to edit again. **Mess Letter (PDF)** makes the official food request letter for catering
  (preview, edit, download, print). A second tab holds the datewise logs and the night-stay audit (who took
  dinner, breakfast and lunch), with CSV export.
- **Scan & Token** (the mess terminal): scan or type an ID (hardware barcode scanners type like a keyboard)
  and issue the token for the current meal. Shows not found / not on the list / already issued, with a sound
  cue. Printer settings and a diagnostic test slip are on this page.
- **Members**: college students and startup interns, with **ID Cards (PDF)** (printable cards with a scannable QR) for
  whoever the filters show.
- **Food Reports**: date range by department and meal; per-member history.
- **Phone scanner** (`/food-mobile-scan`): scan with a phone camera in token mode or food-list-intake mode.
  Staff sign in on the phone first. Scans appear live on the desktop dashboard.

## How members work

The token module keeps **its own registry**, separate from the STIC students. Nothing is copied
in from STIC and nothing is written back; only the staff logins are STIC users.

- **College students** are added in **Members** (one at a time or a bulk table: the college, batch and
  department are worked out from the roll number, e.g. `SIT23CS108`). The roll number is the ID.
- **Startup interns** have no restrictions: only the startup name is needed. Whatever ID is scanned or typed becomes
  the intern's ID (any format), the name defaults to the startup name, and phone and email are optional. Add them in
  **Members > Add Startup Intern** (leave the ID empty to generate INT-0001, INT-0002, ...), or just scan an unknown
  ID on the **Daily Food List** or the phone scanner: it asks for the startup name, registers the ID and adds it to
  the list in one step.
- A scan matches a roll number, intern ID, 4-6 digit suffix, phone number or (for lists) a name.
- Deleting a member who already has tokens keeps the history and just hides them.

## The ticket

Every ticket prints in this order, on the thermal printer, the browser slip and the Bluetooth label:

```
SRI SAIRAM TECHNO          <- organisation name, large
INCUBATOR FOUNDATION
INCUBATION
        001                <- the running number only (001, 002, ...), very large
    26-10-2026             <- the date, below the number
     [ DINNER ]            <- which meal: BREAKFAST, LUNCH or DINNER
Name, ID, department / startup, time
```

The number restarts at 001 each day and counts across all three meals. The full token code
(`INC-261026-001`) is still what is stored and what the QR on the label carries.

## Printing

Choose the method in **Scan & Token > Printer settings**:

1. **USB thermal printer** (default): the server prints raw ESC/POS to the printer attached to the machine
   running the app. macOS and Linux use a CUPS queue (`lp -o raw`); Windows uses a RAW print job. Set
   `THERMAL_PRINTER_NAME` (queue name; default is the system printer), `THERMAL_PRINTER_COLS` (42 for 80 mm,
   32 for 58 mm) and `AUTO_PRINT_SESSIONS` (default `BREAKFAST,LUNCH,DINNER`, so every meal prints on scan; `NONE` to turn off). **This only works
   when the app runs directly on the machine with the printer; the Docker container cannot reach a USB
   printer.** A print failure never cancels the token.

   To print over USB, run the app on the machine and keep only the database and file storage in Docker:

   ```bash
   docker compose stop app                     # the app container cannot see USB printers
   cd frontend && npm run build && npm run start:host
   ```

   `start:host` serves on port 3001 and reads `frontend/.env.production.local` (database and storage on
   localhost, plus `THERMAL_PRINTER_NAME`). Find the queue name with `lpstat -p` and check it prints with
   **Scan & Token > Printer settings > Print Diagnostic Test Slip**. The system default printer is used when
   `THERMAL_PRINTER_NAME` is not set, which is usually the office laser printer, not the thermal one.
2. **Bluetooth label printer**: the browser prints a TSPL label over Web Serial (the printer advertises as
   `B11-11090223`). Pair it at OS level as a Bluetooth serial device (Windows: Settings > Bluetooth, then
   check the COM port; macOS pairing of classic SPP devices is unreliable, so use the Windows counter laptop),
   then **Connect printer** in the settings. **Web Serial needs HTTPS or localhost.** There is a hardware-free
   fake: build with `PRINTER_MODE=mock`.

   Label width is 320 dots, confirmed against this printer. For a different model, redo the discovery
   (`/tools/printer-discovery.html`) and confirm with a real print; an Android HCI snoop capture of the
   vendor app is the most reliable way to find the protocol.

The browser slip preview (Print Slip) still works as before for any browser-connected printer.

## HTTPS (printer and phone cameras)

Web Serial and phone cameras both need a secure context. For the LAN:

```bash
docker compose --profile https up -d
```

starts Caddy with its own certificate authority at `https://stic.local` (`STIC_HOSTNAME`, `HTTPS_PORT` in
`.env`). Add `<server-ip> stic.local` to the counter laptop's hosts file and trust Caddy's CA once:

```bash
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root-ca.crt
```

(Windows, as admin: `certutil -addstore -f "ROOT" caddy-root-ca.crt`.) To reach the phone scanner from outside
the LAN, `npm run tunnel` (in `frontend/`) opens a public https tunnel and the dashboard QR codes pick it up.

## Backups

The `backup` service writes a gzipped `pg_dump` of the whole database daily at `BACKUP_HOUR` (default 2 AM) to
the `backups` volume and prunes after `BACKUP_RETENTION_DAYS` (default 30). Restore with
`infra/backup/restore.sh <file>`, which prints the command instead of running it. Copy the volume off the
machine now and then.

## Data

Tables: `food_members`, `daily_food_lists`, `daily_food_eligibilities`, `food_tokens`. The operations are called through one authenticated endpoint,
`POST /api/tokens/rpc/<operation>`, with the role rules in `frontend/lib/server/tokens/registry.ts`. Other
endpoints under `/api/tokens/`: `scan-submit` (phone scans), `food-list-sync`, `terminal-stream`,
`reports/export`, `letters/food-request`, `printer/test`, `tunnel-status`.

## Tests

```bash
cd frontend
npm run test           # label-printer unit tests (TSPL encoder, bitmap packing, serial mutex)
npm run test:tokens    # the API against the running app: roles, lists, the meal cycle, duplicates, exports
```

`test:tokens` uses far-future dates and removes what it creates.
