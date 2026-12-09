# Tactica v2.0

Tactica is a local-network eFootball squad manager, live pre-match opponent scout, and tactical match analyzer built with FastAPI, SQLite, Pillow, Google Gemini Vision, React (Vite), and Tailwind CSS. It runs on your PC and opens smoothly as an installable PWA on a tablet (such as Xiaomi Pad 7), smartphone, or desktop over the same Wi-Fi network.

## Core Features (v2.0)

1. **Live Capture (Tablet/Phone Rear Camera & PC Screen Capture):** Capture eFootball screens directly inside **My Squad** and **Match Analyzer** using a full-screen rear-camera viewfinder (`getUserMedia`) with a TV/monitor alignment grid guide, a native device camera fallback (`capture="environment"`) for plain HTTP LAN Wi-Fi, or instant 1-frame PC game capture (`getDisplayMedia`).
2. **High-Sharpness OCR Squad Management & Skill Tags (My Squad):** Pillow preprocesses uploaded screenshots (EXIF orientation fix, high-resolution LANCZOS scaling, contrast boost, and unsharp mask) before Gemini Vision extracts accented footballer names (`K. Mbappé`, `R. Araújo`), OVR ratings, positions, playstyles, and player skills (`Super-sub`, `Double Touch`, `Through Passing`, `Interception`). Includes 1-click **Quick Edit** and a 1-click **Super-sub** badge toggle on every player card.
3. **Starting XI, Bench & Super-Sub Plan, and Opponent Weaknesses:** Every tactical report selects 11 starters strictly from your SQLite squad, builds a 4 to 5 player **Bench & Super-Sub Plan** (prioritizing `is_supersub = True` players with minute timing and impact rationale), and highlights 3 concrete opponent weaknesses.
4. **Interactive 2D Tactical Pitch (Tap-to-Swap & Line Synergy):** Tap any pitch starter and another pitch node or bench player to swap positions live on the 2D board, inspect real-time **Line Playstyle Synergy** (`Defense`, `Midfield`, `Attack` such as `Build Up + Destroyer` CBs and `Anchor Man` DMF protection), and persist custom lineups to SQLite.
5. **Quick Scout (Pre-Match Mode):** Upload 1 photo of the opponent's pre-match Game Plan during the kick-off loading screen to get an immediate counter-formation, counter Team Playstyle, opponent weak spots, and pre-match `Individual Instructions` (`Tight Marking`, `Man Marking`, `Defensive`, `Anchoring`, `Counter Target`).
6. **Saved Reports & Analytics Dashboard:** Log match outcomes (`Win`, `Draw`, `Loss`, scoreline, and notes) on saved analyses to track real **Win Rate (%)**, **Most Effective Formation**, and **Best Team Playstyle**.
7. **PWA & Xiaomi Pad 7 Optimization:** Ships with `manifest.json`, `192x192` and `512x512` app icons, `standalone` display mode for **Add to Home Screen**, Light/Dark dual theme, portrait and landscape responsiveness, and `>= 44x44px` touch targets.

## Project Structure

```text
Tactica/
├── .env.example
├── .gitignore
├── PRD.md
├── README.md
├── start-backend.ps1
├── start-frontend.ps1
├── start-all.ps1
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── services/
│   │   │   └── gemini_service.py
│   │   └── routers/
│   │       ├── squad.py
│   │       └── match.py
│   └── tests/
│       └── test_api.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── public/
    │   ├── manifest.json
    │   ├── sw.js
    │   ├── icon.svg
    │   ├── icon-192.png
    │   └── icon-512.png
    └── src/
        ├── main.jsx
        ├── index.css
        ├── App.jsx
        ├── lib/
        │   ├── api.js
        │   └── formations.js
        └── components/
            ├── NavigationShell.jsx
            ├── UploadDropzone.jsx
            ├── LiveCaptureModal.jsx
            ├── SquadView.jsx
            ├── PlayerCard.jsx
            ├── MatchAnalyzerView.jsx
            ├── AnalysisReportView.jsx
            ├── TacticalPitch.jsx
            └── ReportsHistoryView.jsx
```

## Prerequisites

- Python 3.11+ (tested on Python 3.12)
- Node.js 20+ and npm
- A Google AI Studio API key

## Quick Setup (Windows PowerShell)

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the project root and insert your Gemini API key:

```powershell
Copy-Item .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY=your_actual_google_ai_studio_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

*(Note: Player portraits are fetched automatically from the free TheSportsDB API without requiring any extra API key. Abbreviated eFootball names such as `J. Kimmich`, `M. de Ligt`, and `T. Müller` are resolved to full names automatically before lookup.)*

### 2. Install Backend Dependencies

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 3. Install Frontend Dependencies

```powershell
cd ..\frontend
npm install
```

## Running Tactica on Local Wi-Fi

### Option A: One-Command Launch (Two Terminals)

From the project root (`d:\Tactica`), run:

```powershell
.\start-all.ps1
```

This launches the FastAPI backend on `0.0.0.0:8000` (auto-migrating existing SQLite tables safely on startup) and the Vite dev server on `0.0.0.0:5173`, printing the exact local Wi-Fi URL for your tablet or smartphone.

### Option B: Start Manually

Terminal 1 (Backend):

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Terminal 2 (Frontend):

```powershell
cd frontend
npm run dev
```

## Opening & Installing as a PWA on Xiaomi Pad 7 or Smartphone

1. Connect both your host PC and your tablet/phone to the same Wi-Fi network.
2. Read the **Local Wi-Fi URL** card in Tactica's left sidebar (e.g. `http://192.168.1.15:5173`).
3. Open Chrome or Mi Browser on your Xiaomi Pad 7 / phone and visit `http://<YOUR_PC_IP>:5173`.
4. Open the browser menu and tap **Add to Home screen** to launch Tactica in full-screen `standalone` mode without the browser address bar.

## API Endpoints Summary

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check, Gemini key status, and current squad count |
| `GET` | `/api/network-info` | Detects host LAN IPv4 addresses for Wi-Fi access |
| `POST` | `/api/squad/upload` | Pillow-sharpened multi-upload OCR extraction (`skills`, `is_supersub`, auto TheSportsDB portrait) + SQLite upsert |
| `POST` | `/api/squad/refresh-images` | Fetch missing player portraits (`strCutout` / `strThumb`) from TheSportsDB and save to SQLite |
| `POST` | `/api/squad` | Manual single-player upsert into SQLite |
| `PATCH` | `/api/squad/{id}` | Quick Edit player fields (`name`, `overall_rating`, `skills`, `is_supersub`; re-fetches portrait on name change) |
| `GET` | `/api/squad` | List squad with optional `?position=`, `?search=`, and `?supersub_only=true` filters |
| `DELETE` | `/api/squad/{id}` | Remove a player by ID |
| `POST` | `/api/analyze-match` | Post-match analysis returning Starting XI, 4-5 Super-Subs, and 3 Opponent Weaknesses |
| `POST` | `/api/quick-scout` | Fast 1-photo pre-match opponent Game Plan counter scout |
| `GET` | `/api/analyses` | List saved match reports plus aggregated win-rate analytics |
| `GET` | `/api/analytics/summary` | Standalone win-rate, best formation, and best playstyle analytics summary |
| `PATCH` | `/api/analyses/{id}/result` | Record `Win` / `Draw` / `Loss`, scoreline, and post-match notes |
| `PATCH` | `/api/analyses/{id}/lineup` | Persist interactive Tap-to-Swap Starting XI & Bench edits |
| `DELETE` | `/api/analyses/{id}` | Delete a saved match report |

## Running Tests

Backend tests:

```powershell
cd backend
.\.venv\Scripts\pytest -v
```

Frontend production build check:

```powershell
cd frontend
npm run build
```
