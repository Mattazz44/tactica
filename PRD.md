# Product Requirements Document: Tactica v2.0

## 1. Product Summary

Tactica v2.0 is a local-network Progressive Web App (PWA) that helps eFootball players build their personal squad database via high-sharpness screenshot OCR, scout opponent formations live before kick-off, diagnose post-match performance, manage second-half Super-Sub rotations, and track formation win rates over time. It runs on a host PC over local Wi-Fi and opens smoothly on tablets (such as Xiaomi Pad 7), smartphones, and desktops.

Every recommended Starting XI and Bench Super-Sub plan is strictly grounded in the user's own SQLite squad roster via Google Gemini Vision Structured Outputs.

## 2. Target Devices and Usage Context

- **Mobile (< 768px):** Single-column layout, thumb-reachable bottom navigation bar, horizontal scrollable position filters, native rear-camera capture support over Wi-Fi, and touch targets of at least `44x44px`.
- **Tablet Portrait and Landscape (768px to 1024px, e.g. Xiaomi Pad 7):** Second-screen live tactical companion beside a TV, monitor, or handheld screen. Supports `standalone` PWA Home Screen mode, 2-column Bento split views, Tap-to-Swap on the 2D pitch, and full-screen rear-camera viewfinder alignment guides.
- **Desktop (> 1024px):** Persistent left sidebar with Local Wi-Fi URL widget, Light/Dark theme switch, 1-frame PC game window screen capture (`getDisplayMedia`), and wide analytical workspace.

## 3. Design System (Dual-Theme Clean Sports Analytics)

- **Aesthetic Direction:** Restrained, functional sports analytics workspace inspired by Linear, Stripe, and Opta Sports Analytics. No decorative hero banners, no neon glows, no mesh gradients, and zero fabricated numbers.
- **Light Mode (Default):**
  - Canvas: `#F8FAFC`
  - Surface Cards & Sidebar: `#FFFFFF` with `1px solid #E2E8F0` hairline border
  - Primary Text: `#0F172A` | Secondary Text: `#64748B`
  - Primary Accent: `#15803D` (`#FFFFFF` button text, WCAG AA 5.02:1)
- **Dark Mode:**
  - Canvas: `#09090B`
  - Surface Cards & Sidebar: `#121215` with `1px solid #27272A` border
  - Primary Text: `#F8FAFC` | Secondary Text: `#A1A1AA`
  - Primary Accent: `#10B981` (`#09090B` button text, WCAG AA 7.84:1)
- **Typography:** `Inter` for UI copy and tactical analysis; `JetBrains Mono` with `tabular-nums` strictly for OVR ratings, formations, scorelines, and win-rate percentages.

## 4. Functional Requirements (v2.0)

### 4.1 Live Capture Modal (`My Squad` & `Match Analyzer`)
- **Tablet/Phone Camera Viewfinder:** Uses `navigator.mediaDevices.getUserMedia` (`facingMode: "environment"`) with a full-screen viewfinder, 3x3 + corner-bracket TV/monitor alignment overlay, camera flip button, and large shutter button.
- **LAN Wi-Fi Camera Fallback:** Includes `<input type="file" accept="image/*" capture="environment">` so tablets and phones accessing Tactica over plain HTTP LAN IP (`http://192.168.x.x:5173`) can always capture directly from the rear camera.
- **Desktop Screen Capture:** Uses `navigator.mediaDevices.getDisplayMedia({ video: true })` to grab a crisp single frame from an active PC eFootball window and queue it directly for upload.

### 4.2 High-Sharpness OCR & Player Skills (`My Squad`)
- **Pillow Image Preprocessing (`POST /api/squad/upload`):** Applies EXIF transpose, LANCZOS high-resolution preservation (up to `2560px`, upscaling small crops), subtle contrast enhancement, and `UnsharpMask` sharpening prior to Gemini Vision inference.
- **Letter-by-Letter Accented Name & Skill Extraction:** Extracts exact footballer spellings including diacritics (`é, ü, ñ, ć`, initials `K. Mbappé`), `skills` (`JSON` list in SQLite, e.g. `["Super-sub", "Double Touch", "Through Passing", "Interception"]`), and `is_supersub` (`Boolean`).
- **Quick Edit & 1-Click Super-Sub Toggle (`PATCH /api/squad/{id}`):** Inline card editing lets users fix OCR typos, ratings, positions, playstyles, or skills in one click, plus toggle a player's `Super-sub` badge directly on the card.

### 4.3 Starting XI, Super-Subs & Opponent Weaknesses (`Match Analyzer`)
- **`starting_xi` (11 players):** Chosen strictly from the user's SQLite squad using position fit and playstyle synergy.
- **`super_subs` (4 to 5 bench players):** Chosen strictly from remaining squad players without overlap, prioritizing `is_supersub = True` cards, complete with `position_slot`, `sub_timing`, and `impact_reason`.
- **`opponent_weaknesses` (3 points):** Actionable tactical vulnerabilities identified from the uploaded opponent formation or match stats.

### 4.4 Pre-Match Quick Scout Mode (`POST /api/quick-scout`)
- Dedicated **Quick Scout (Pre-Match)** tab in Match Analyzer accepting 1 opponent Game Plan photo during the pre-match screen and rapidly returning a counter-formation, counter Team Playstyle, opponent weaknesses, Starting XI + Super-Subs, and pre-match `Individual Instructions` (`Tight Marking`, `Man Marking`, `Defensive`, `Anchoring`, `Counter Target`, `Offensive`).

### 4.5 Interactive 2D Tactical Pitch (`Tap-to-Swap` & `Line Synergy`)
- **Tap-to-Swap (`PATCH /api/analyses/{id}/lineup`):** Users tap a starter on the 2D SVG pitch and tap another pitch starter or bench Super-Sub to swap positions live and save the adjusted lineup.
- **Line Playstyle Synergy Indicators:** Real-time synergy evaluation across `Defense`, `Midfield`, and `Attack` (e.g. `Build Up + Destroyer` optimal CB pairing, `Anchor Man` counter-attack shield, balanced wing + finisher front line).

### 4.6 Saved Reports & Analytics Dashboard
- **Non-Destructive SQLite Auto-Migration:** `init_db()` inspects `PRAGMA table_info` on startup and safely adds v2.0 columns (`skills_json`, `is_supersub`, `analysis_mode`, `match_result`, `score_for`, `score_against`, `result_notes`) without losing existing user data.
- **Outcome Logging & Metrics (`PATCH /api/analyses/{id}/result`, `GET /api/analytics/summary`):** Displays **Win Rate (%)**, **Most Effective Formation**, and **Best Team Playstyle** above the report history list, allowing users to log `Win`/`Draw`/`Loss` + scorelines, reopen past tactical boards, or delete old reports.

## 5. Non-Functional Requirements

- **Accessibility (WCAG AA):** Contrast >= 4.5:1 for normal text and >= 3:1 for large text and UI controls across both Light and Dark themes; full keyboard navigation (`Tab`, `Enter`, `Escape`); visible `:focus-visible` rings; `>= 44x44px` touch targets.
- **PWA Standalone Support:** Valid `manifest.json`, icons (`192x192`, `512x512`, `SVG`), and service worker for clean installation on Xiaomi Pad 7 and mobile browsers.
