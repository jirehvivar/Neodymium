# Library CLI

Command-line library manager on SQLite. Search books, check them in/out, list active loans, and handle fines from a text menu.

## New: React UI ("The Neodymium Library")

An interactive frontend in `frontend/` replaces the plain HTML templates. It talks to
Django through JSON endpoints (`baseGUI/libraryApp/api.py`) and adds live search,
book covers from Open Library, a stats dashboard, sortable tables, and toast
notifications.

Run it with two terminals:

```bash
# Terminal 1 — Django API (port 8000)
cd baseGUI
python manage.py runserver

# Terminal 2 — React app (port 5173)
cd frontend
npm install        # first time only (requires Node 18+)
npm run dev
```

Then open http://localhost:5173/ — the Vite dev server proxies `/api` requests to
Django automatically. The old server-rendered pages still work at
http://127.0.0.1:8000/ if you need them.

### Live demo on GitHub Pages

A fully interactive demo is published automatically on every push to `main`:

**https://jirehvivar.github.io/Neodymium/**

GitHub Pages can't run Django, so the demo build (`VITE_DEMO=1`) answers API
calls in the browser from a snapshot of the library data
(`frontend/public/demo-data.json`, no personal fields) with the same business
rules — 3-loan limit, fines block checkout, $0.25/day. Changes reset on
refresh. Deployment lives in `.github/workflows/pages.yml`.

## Requirements
- Python 3.10+
- Official Django release (At least ver 5.2.9)
- Packages: `sqlalchemy`, `pandas` (`sqlite3` is stdlib)

Install extras:
```bash
pip install sqlalchemy pandas
python -m pip install Django
```
## Django Site
- Hosted locally: http://127.0.0.1:8000/
## Project Layout
- `database_normalizer.py` – prompts for raw CSVs and normalizes them into `normalized_files/`.
- `database_creator.py` – builds `library.db` from normalized CSVs.
- `main.py` – CLI entry point.
- `db_*.py` – feature modules (search, checkout, check-in, fines, loans, admin backdate).
- `card_utils.py` – normalizes Card IDs (accepts `ID000123`, `000123`, or `123`).

## Running the Website
1) Change directory to the location of baseGUI directory
```bash
cd baseGUI
```
make sure to put the correct filepath to baseGUI

2) Run python command: "python manage.py runserver" (make sure Django installed as at least above version)
```bash
python manage.py runserver
```
3) Go to a web browser (like Google Chrome, Firefox, etc.) and type:
```bash
http://127.0.0.1:8000/
```
This will run the website locally.

## Setup
1) Prepare data (skip if `normalized_files/` already exists):
```bash
python database_normalizer.py  # follow prompts for books.csv (tab-separated) and borrowers.csv
```
2) Build the SQLite database:
```bash
python database_creator.py
```
3) Run the CLI :
```bash
python main.py
```

## Menu Actions
- `1` Search for Book: case-insensitive substring match on ISBN/Title/Author with availability.
- `2` Check Out Book: validates ISBN/card, max 3 active loans, no unpaid fines, and book availability.
- `3` Check In Book: search by ISBN, Card ID, or borrower name; pick entries to return.
- `4` Refresh Fines: recalculates fines for all late loans; leaves paid fines untouched.
- `5` View Fines: lists fines (optionally includes paid, marked `(paid)`).
- `6` Pay Fines: pays all unpaid fines for a Card ID if all fined books are returned.
- `7` List Checked Out Books: shows active loans, optionally filtered by Card ID.
- `B` Backdate Due Date (admin): set a new due date for the most recent loan of an ISBN.
- `Q` Quit.

## Notes
- Dates use `YYYY-MM-DD`.
- Fine rate is $0.25/day, rounded to cents. Paid fines are never overwritten when refreshing.
- Card IDs are normalized automatically to the `ID######` format.
