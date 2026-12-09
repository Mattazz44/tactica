# Product Requirements Document: Tactica

## 1. Product Summary

Tactica is a local-network web application that helps eFootball players organize their personal squad roster and diagnose match performance from screenshots. The app runs on a host computer over local Wi-Fi and opens directly in browsers on tablets (such as Xiaomi Pad 7), smartphones, and desktops.

Instead of suggesting generic meta players the user does not own, Tactica stores the user's real eFootball squad in a local SQLite database and passes that roster to Google Gemini Vision (`gemini-2.5-flash`) with strict Pydantic Structured Outputs. Every recommended Starting XI and individual instruction is grounded in the user's own squad.

## 2. Target Devices and Usage Context

- **Mobile (< 768px):** Used beside a console or during short breaks between matches. Requires single-column reflow, thumb-reachable bottom navigation, horizontal scrollable position filters, and touch targets of at least 44x44px.
- **Tablet Portrait and Landscape (768px to 1024px, e.g. Xiaomi Pad 7):** Primary second-screen tactical companion. Uses a compact top navigation bar and a 2-column split view so the user reads tactical diagnosis and instructions while keeping the 2D tactical pitch visible without heavy scrolling.
- **Desktop (> 1024px):** Fixed collapsible left navigation sidebar paired with a spacious multi-column workspace and full LAN URL copy helper.

## 3. Design Direction and UI Constraints

- **Design Read:** Local-network tactical workspace for eFootball players in a restrained dark analysis-room interface (dial ENERGY 1 / RHYTHM 2 / MOTION 1).
- **Color System:**
  - Base canvas: `#09090B`
  - Elevated surface cards: `#18181B` with 1px structural hairline border `#27272A`
  - Interactive control border: `#71717A` (meets 3:1 WCAG non-text contrast against `#18181B`)
  - Primary text: `#F8FAFC` (19.02:1 on canvas, 16.93:1 on card)
  - Secondary text: `#94A3B8` (7.76:1 on canvas, 6.91:1 on card)
  - Tactical pitch turf: `#0E221B` with `#366251` field lines
  - Single deliberate accent: muted pitch emerald `#10B981` (primary button fill with `#09090B` text at 7.84:1) and `#34D399` (active indicator, focus ring at 9.22:1, tactical highlights)
- **Typography:** `Plus Jakarta Sans` for prose and UI labels; `JetBrains Mono` with tabular numerals strictly for overall ratings, formations, position codes, and numeric counts.
- **Visual Restraint:** No neon glows, no background mesh gradients, no heavy drop-shadows, no marketing hero section, no fabricated statistics, and consistent 8px to 12px border radius.

## 4. Functional Requirements

### 4.1 Automated Squad Management ("My Squad")

- **Multi-Screenshot Upload (`POST /api/squad/upload`):** Accepts 1 to 10 eFootball "My Team" screenshots per batch.
- **Structured Vision Extraction:** Uses `google-genai` SDK with `gemini-2.5-flash` and a strict Pydantic schema extracting:
  - `name` (`str`)
  - `overall_rating` (`int`, 40 to 120)
  - `primary_position` (`Literal["CF", "LWF", "RWF", "AMF", "CMF", "DMF", "LB", "RB", "CB", "GK"]`)
  - `playstyle` (`str`)
  - `key_strengths` (`str`, one-sentence tactical summary)
- **Upsert Persistence:** Deduplicates by accent-folded normalized name in SQLite so re-uploading updated player cards updates ratings and playstyles in place.
- **Manual Upsert (`POST /api/squad`):** Lets users add or correct an individual player directly from a keyboard-accessible modal dialog.
- **Read and Filter (`GET /api/squad`):** Supports filtering by `?position=` and `?search=`, returning per-position counts and players ordered by rating descending.
- **Delete (`DELETE /api/squad/{id}`):** Removes a player with lightweight inline confirmation on the card.

### 4.2 Match Style and Gameplay Analyzer ("Match Analyzer")

- **Multipart Analysis Endpoint (`POST /api/analyze-match`):**
  - `match_stats_images` (required, 1 to 5 images): half-time/full-time Match Stats screens and/or opponent formation sheets.
  - `gameplay_images` (optional, up to 3 images): key in-game build-up or conceded-goal frames for reading positioning and the mini-map radar.
  - `notes` (optional text): scoreline or recurring match notes.
- **Roster Readiness Guard:** Requires at least 11 players in SQLite before running analysis, returning a clear HTTP 400 guidance message otherwise.
- **Personal Squad Context and Grounding:** Loads the entire SQLite squad and passes it to `gemini-2.5-flash`. Post-processing verifies that all 11 selected players in `starting_xi` map strictly to real players in the user's SQLite database.

### 4.3 Structured Tactical Output and 2D Pitch Visualization

Every completed analysis conforms to a strict Pydantic JSON schema and persists to SQLite (`match_reports`):

- `match_diagnosis`: Objective breakdown of the user's play style and primary reasons for conceding or stalling.
- `recommended_team_playstyle`: Object containing `playstyle` (`Long Ball Counter`, `Quick Counter`, `Possession Game`, `Out Wide`, or `Long Ball`) and `tactical_reason`.
- `recommended_formation`: Formation string (e.g., `4-2-1-3`, `4-3-3`, `4-2-2-2`, `3-2-3-2`).
- `starting_xi`: Array of exactly 11 objects (`position_slot`, `player_name`, `overall_rating`, `playstyle`, `tactical_role_reason`) selected strictly from the user's database using eFootball playstyle synergy (such as pairing `Build Up` + `Destroyer` center-backs and an `Anchor Man` DMF).
- `individual_instructions`: Array of targeted player instructions (`instruction_type`: `Defensive`, `Counter Target`, `Anchoring`, or `Offensive`, `player_name`, `reason`).
- `actionable_tips`: Array of 3 concrete gameplay adjustments for the next match.

**Frontend 2D Tactical Pitch:**
- Proportional SVG pitch supporting Vertical mode (default on mobile and tablet split-view) and Landscape mode (toggleable on tablet and desktop).
- Maps all 11 players onto collision-free formation coordinates with position slot, OVR rating, short name, and instruction badge tags (`DEF`, `CTR`, `ANC`, `OFF`).
- Tapping or clicking any player node opens an inline tactical inspector below the pitch showing their role rationale and assigned individual instructions without relying on hover-only tooltips.

### 4.4 Saved Reports History

- `GET /api/analyses` and `DELETE /api/analyses/{id}` persist and manage previous tactical reports in SQLite so users can reload any past formation onto the 2D pitch.

### 4.5 Local Wi-Fi Network Access

- Backend listens on `0.0.0.0:8000` with permissive local-development CORS (`*`).
- Vite frontend listens on `0.0.0.0:5173`.
- Frontend resolves API host dynamically via `window.location.hostname` so tablets and phones on LAN communicate with the host PC without `localhost` failures.
- `GET /api/network-info` detects host LAN IPv4 addresses and surfaces a one-click Copy URL dialog inside the UI.

## 5. Non-Functional Requirements

- **Accessibility (WCAG AA):** Verified contrast ratios >= 4.5:1 for all text and >= 3:1 for non-text interactive boundaries; full keyboard navigation (Tab, Enter, Space, Escape); visible `:focus-visible` outlines; `prefers-reduced-motion` support.
- **Resilience:** Explicit empty, loading, and error states on every data view, naming cause and recovery action.
- **Data Honesty:** Zero hardcoded placeholder statistics or fake match outputs.
