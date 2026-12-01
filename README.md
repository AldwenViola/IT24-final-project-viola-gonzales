# JogSafe

**JogSafe** is a jogging web app that runs in the browser. It helps a jogger plan a route, track a run live with GPS (like Strava), check the weather and hazards on a map, and report road problems.

It is plain HTML, CSS and JavaScript. There is no build step, no framework and no backend.

---

## Features

### 📍 Planner (`index.html`, Plan tab)
- Click the map to place up to **10 pins**. Drag a pin to move it, click it to remove it.
- Finds a **road or footpath route** through the pins, with an "Easiest (flattest)" or "Shortest" option.
- Optional **loop** (return to start).
- Shows distance, estimated jog time at your pace, and estimated climb.
- **Save routes** (up to 20 per account) and load them again later.
- Six map styles: Standard, Satellite, Satellite + labels, Terrain, Light, Dark.
- The **last pin is your destination**. The Weather page can use it.

### 🏃 Tracker (`index.html`, Track tab)
- Live GPS tracking: Start, Pause / Resume, Finish.
- Live stats: time, distance, current pace, average pace, climb.
- Floating stats on the map while you run.
- **Destination guide**: free run, "go to my last pin" (routes from where you are, re-routes if you go off route), or "follow my planned route". Shows distance left, estimated time left, and tells you when you arrive.
- Optional voice update every kilometre. The screen stays on while running (when the browser supports it).
- **Finish screen**: title, notes and per-km splits.
- **Training log**: totals for this week, this month and all time, plus personal bests (longest run, fastest pace, fastest km, most climb).
- **My runs**: saved runs with View and Delete.

### ⛅ Weather map (`weather.html`)
- Layers: **Radar** (past 2 hours), **Temp**, **Rain**, **Wind**, **Pressure**, **Clouds**, with a colour legend.
- **Timeline**: play or drag through the next 72 hours, or jump to Now, +3h, +6h, +12h, +24h, +48h.
- Optional **wind particles** (moving lines).
- **Tap the map** to see data at that point and a run forecast for that spot.
- Weather markers (icon and temperature) and **hazard areas** (thunderstorm, heavy rain / flooding, strong gusts, heat, fog). Both follow the selected time.
- Road reports with GPS from the Report page are shown on the map.
- Buttons for **Degrees ON/OFF**, **Hazards ON/OFF** and **Clean view**. Your choice is remembered.
- Place choices: tap the map, my location, my planned destination, or search by name.
- Optional current weather using an OpenWeather API key.

### ⚠️ Reports (`report.html`)
- Report a road issue (pothole, flooding, obstruction, damaged sidewalk, other) with an optional GPS location.
- Filter the list by issue type. You can delete your own reports.

### Everywhere
- Sign up, log in and log out.
- Light and dark mode.
- Works on phones and desktops.

---

## Files

| File | What it does |
|---|---|
| `index.html` | Main page: login, sign up, Planner and Track tabs, map |
| `script.js` | Code for `index.html` (see sections below) |
| `style.css` | Styles for **all** pages |
| `common.js` | Shared by `weather.html` and `report.html`: theme, login check, log out |
| `weather.html` | Weather map page |
| `weather.js` | Code for the weather map |
| `report.html` | Road issue report page |
| `report.js` | Code for the report page |

### `script.js` sections
1. **Light / dark mode**
2. **Part 1: Login, sign up, log out** (salted SHA-256 password hash)
3. **Part 2: Map and map styles**
4. **Part 2B: Pins and route planning** (routing, elevation, distance, time)
5. **Part 2D: Saved routes**
6. **Part 2E: Live tracker** (GPS, guide line, splits, run history, training log)
7. **Tabs and map toolbar**
8. **Part 3: Start the page**

### `weather.js` sections
Helpers, map, layers and colour legend, forecast data grid, colour field, radar, timeline, layer switching, wind particles, markers and hazards, data at point, spot forecast, OpenWeather current weather, start.

---

## How to run

You need a local web server. Opening the files by double-clicking can break some browser features.

**With VS Code:**
1. Install the **Live Server** extension.
2. Put all 8 files in one folder.
3. Right-click `index.html` and choose **Open with Live Server**. It opens at `http://127.0.0.1:5500`.
4. Sign up with a Gmail address (any `@gmail.com` address, it is not checked), then log in.

You also need an **internet connection**: the map tiles, routing and weather data come from online services.

### GPS notes
- Browsers only share GPS on `localhost` / `127.0.0.1` or on **HTTPS** sites. To track a run on your phone, host the folder on something like GitHub Pages or Netlify.
- A computer's location is only approximate. Test real tracking on a phone.
- Browsers can pause GPS when the screen locks or the tab is in the background. Keep the screen on and the tab open while running.
- A run in progress is lost if you refresh the page.

---

## Online services used

All of these are free and need **no API key**, except the optional OpenWeather box.

| Service | Used for |
|---|---|
| [Leaflet](https://leafletjs.com/) | The map library |
| OpenStreetMap, CARTO, Esri, OpenTopoMap | Map tiles |
| `routing.openstreetmap.de` (OSRM) | Footpath, bike and road routes |
| [Open-Meteo](https://open-meteo.com/) | Forecast, elevation, place search |
| [RainViewer](https://www.rainviewer.com/) | Rain radar (past 2 hours) |
| OpenWeather (optional, needs a key) | Current weather box on the Weather page |

Please keep the map attributions visible. They are part of each service's terms.

---

## What is saved in the browser

Everything is stored in `localStorage` on the device. Nothing is sent to a server.

| Key | Contents |
|---|---|
| `jogsafe_users` | Accounts (name, nickname, email, salted password hash) |
| `jogsafe_session` | Who is logged in |
| `jogsafe_theme` | Light or dark mode |
| `jogsafe_map_style` | Chosen map style |
| `jogsafe_saved_<email>` | Saved routes for that account |
| `jogsafe_runs_<email>` | Saved runs for that account (up to 30) |
| `jogsafe_last_plan` | Last destination pin, so the Weather page can use it |
| `jogsafe_reports` | Road reports (shared by everyone using this browser) |
| `jogsafe_weather_prefs` | Degrees / Hazards / Clean view choices |

---

## Limitations

- **The login is a demo.** Accounts live only in the browser, so it is not real security. Do not use a real password you care about.
- Reports and runs are **not shared** between devices or users. That would need a backend.
- Weather hazards come from the forecast. They are **not official warnings** (for example PAGASA). Always check official sources and look at the sky before you run.
- Radar covers the past 2 hours only. Forecast layers use a coarse grid, so they are smoother and less detailed than a professional weather map.
- Route climb is a rough estimate from coarse elevation data. Check traffic, sidewalks and one-way roads yourself.

---

## Ideas for later

- Share live location with a safety contact (needs a backend).
- Offline use.
- Sharing reports between users.# IT24-final-project-viola-gonzales
