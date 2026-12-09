# Tactica

Tactica is a local-network eFootball squad manager and match tactical analyzer built with FastAPI, SQLite, Google Gemini Vision (`gemini-2.5-flash`), React (Vite), and Tailwind CSS. It runs on your PC and opens smoothly on a tablet (such as Xiaomi Pad 7), smartphone, or desktop over the same Wi-Fi network.

## Core Features

1. **Automated Squad Management (My Squad):** Upload 1 to 10 screenshots from eFootball's My Team menu. Gemini Vision extracts each player's name, overall rating, primary position, eFootball playstyle, and one-sentence tactical strengths into SQLite using automatic upsert deduplication. Includes position filters, search, manual player upsert, and lightweight inline delete confirmation.
2. **Match Style and Gameplay Analyzer:** Upload half-time/full-time Match Stats screenshots, opponent formation sheets, and optional in-game radar screenshots (up to 3). Tactica sends your entire SQLite squad roster as context to `gemini-2.5-flash` so every recommended Starting XI player comes strictly from your own database.
3. **Interactive 2D Tactical Pitch:** Visualizes all 11 selected players on a proportional SVG football pitch with Vertical and Landscape views, position codes, tabular OVR badges, individual instruction markers (`DEF`, `CTR`, `ANC`, `OFF`), and a touch-friendly player inspector.
4. **Saved Match Reports:** Persists completed analyses in SQLite so you can reopen past formations and tactical boards anytime.
5. **Local Wi-Fi Multi-Device Access:** Backend binds to `0.0.0.0:8000`, Vite binds to `0.0.0.0:5173`, and the frontend resolves API requests dynamically using `window.location.hostname`.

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
- A Google AI Studio API key with access to `gemini-2.5-flash`

## Quick Setup (Windows PowerShell)

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the project root and insert your Gemini API key:

```powershell
Copy-Item .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY=your_actual_google_ai_studio_api_key
GEMINI_MODEL=gemini-2.5-flash
```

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

This launches the FastAPI backend on `0.0.0.0:8000` and the Vite dev server on `0.0.0.0:5173`, and prints the exact local Wi-Fi URL for your tablet or smartphone.

### Option B: Start Manually

Terminal 1 (Backend):

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Terminal 2 (Frontend):

```powershell
cd frontend
npm run dev
```

(`npm run dev` runs `vite --host 0.0.0.0 --port 5173`.)

## Opening on Xiaomi Pad 7, Smartphone, or Another Device

1. Connect both your host PC and your tablet/phone to the same Wi-Fi network.
2. Find your PC's local IP address (shown inside Tactica's **Local Wi-Fi URL** sidebar panel, or run `ipconfig` and read the `IPv4 Address` under your Wireless LAN adapter, e.g. `192.168.1.15`).
3. Open Chrome/Safari on your tablet or phone and visit:
   `http://<YOUR_PC_IP>:5173`
4. All frontend API calls automatically resolve to `http://<YOUR_PC_IP>:8000` using `window.location.hostname`.

### Windows Firewall Note

If your tablet or phone cannot reach `http://<YOUR_PC_IP>:5173` or API calls time out, allow inbound TCP ports `5173` and `8000` on your **Private** Wi-Fi profile in Windows Defender Firewall (run PowerShell as Administrator):

```powershell
New-NetFirewallRule -DisplayName "Tactica Frontend (5173)" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private
New-NetFirewallRule -DisplayName "Tactica Backend (8000)" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow -Profile Private
```

## API Endpoints Summary

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check, Gemini key status, and current squad count |
| `GET` | `/api/network-info` | Detects host LAN IPv4 addresses for Wi-Fi access |
| `POST` | `/api/squad/upload` | Multi-upload squad screenshots for Gemini Vision extraction and SQLite upsert |
| `POST` | `/api/squad` | Manual single-player upsert into SQLite |
| `GET` | `/api/squad` | List squad with optional `?position=` and `?search=` filters |
| `DELETE` | `/api/squad/{id}` | Remove a player by ID |
| `POST` | `/api/analyze-match` | Analyze match stats + optional gameplay screenshots against your SQLite squad |
| `GET` | `/api/analyses` | List saved match reports |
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
