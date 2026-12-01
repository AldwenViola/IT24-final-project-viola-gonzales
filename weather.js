// =====================================================
// WEATHER MAP PAGE (needs Leaflet + common.js loaded first)
//
// Layers: Radar (past), Temp, Rain, Wind, Pressure, Clouds (forecast).
// Forecast data: Open-Meteo (free, no key). Radar: RainViewer (free).
// =====================================================

const PLAN_KEY = "jogsafe_last_plan";      // written by the Planner page
const REPORTS_KEY = "jogsafe_reports";     // written by the Report page
const MAP_STYLE_KEY = "jogsafe_map_style";

const DEFAULT_CENTER = [8.3695, 124.8681];

const placeModeEl = $("placeMode");
const searchFormEl = $("searchForm");
const searchInputEl = $("searchInput");
const searchResultsEl = $("searchResults");
const placeNoteEl = $("placeNote");
const runKmEl = $("runKm");
const runPaceEl = $("runPace");
const forecastStartEl = $("forecastStart");
const forecastStatusEl = $("forecastStatus");
const forecastResultEl = $("forecastResult");
const forecastButton = $("forecastButton");
const weatherStatusEl = $("weatherStatus");
const weatherResultEl = $("weatherResult");
const layerStatusEl = $("layerStatus");
const hazardSummaryEl = $("hazardSummary");

const layerBar = $("layerBar");
const condButton = $("condButton");
const hazardButton = $("hazardButton");
const cleanButton = $("cleanButton");
const legendBar = $("legendBar");
const lgTitle = $("lgTitle");
const lgGrad = $("lgGrad");
const lgTicks = $("lgTicks");
const particlesToggle = $("particlesToggle");
const timelineEl = $("timeline");
const tlPlay = $("tlPlay");
const tlSlider = $("tlSlider");
const tlChips = $("tlChips");
const tlDays = $("tlDays");
const tlTime = $("tlTime");
const tlDay = $("tlDay");

let chosenPlace = null;      // spot picked by tapping the map or searching
let spotMarker = null;


// =====================================================
// SMALL HELPERS
// =====================================================

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

function formatTime(date) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatDay(date) {
    return date.toLocaleDateString([], { weekday: "short", day: "numeric" });
}

function weatherText(code) {
    if (code === 0) return "Clear sky";
    if (code === 1) return "Mostly clear";
    if (code === 2) return "Partly cloudy";
    if (code === 3) return "Overcast";
    if (code === 45 || code === 48) return "Fog";
    if (code >= 51 && code <= 57) return "Drizzle";
    if (code >= 61 && code <= 67) return "Rain";
    if (code >= 71 && code <= 77) return "Snow";
    if (code >= 80 && code <= 82) return "Rain showers";
    if (code === 85 || code === 86) return "Snow showers";
    if (code >= 95) return "Thunderstorm";
    return "Unknown";
}

function weatherEmoji(code, isDay = 1) {
    if (code === 0) return isDay ? "☀️" : "🌙";
    if (code === 1 || code === 2) return isDay ? "🌤️" : "☁️";
    if (code === 3) return "☁️";
    if (code === 45 || code === 48) return "🌫️";
    if (code >= 51 && code <= 57) return "🌦️";
    if (code >= 61 && code <= 67) return "🌧️";
    if (code >= 71 && code <= 77) return "❄️";
    if (code >= 80 && code <= 82) return "🌧️";
    if (code === 85 || code === 86) return "❄️";
    if (code >= 95) return "⛈️";
    return "❔";
}

function rainLabel(rate) {
    if (rate < 0.1) return "None";
    if (rate < 2.5) return "Light";
    if (rate < 7.6) return "Moderate";
    return "Heavy";
}

function line(text, className) {
    const p = document.createElement("p");
    p.textContent = text;
    if (className) p.className = className;
    return p;
}

// Web Mercator helpers: the weather grid and overlay use the same
// projection as the map, so colours line up with the real places.
function mercY(lat) {
    const r = clamp(lat, -85, 85) * Math.PI / 180;
    return Math.log(Math.tan(Math.PI / 4 + r / 2));
}

function invMercY(y) {
    return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
}


// =====================================================
// THE MAP
// =====================================================

function readPlan() {
    try {
        return JSON.parse(localStorage.getItem(PLAN_KEY));
    } catch {
        return null;
    }
}

const startPlan = readPlan();

const map = L.map("map", { zoomControl: false, minZoom: 3 })
    .setView(startPlan ? [startPlan.lat, startPlan.lng] : DEFAULT_CENTER, 9);

L.control.zoom({ position: "bottomright" }).addTo(map);

// Radar and the colour field live in their own pane, so the dark-mode
// map filter never recolours them
map.createPane("wxpane");
map.getPane("wxpane").style.zIndex = 250;
map.getPane("wxpane").style.pointerEvents = "none";

const OSM_CREDIT =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const CARTO_CREDIT = `${OSM_CREDIT} &copy; <a href="https://carto.com/attributions">CARTO</a>`;
const ESRI_CREDIT =
    "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";

const MAP_STYLES = {
    standard: () => L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: OSM_CREDIT
    }),

    satellite: () => L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
            maxZoom: 19,
            maxNativeZoom: 18,
            attribution: ESRI_CREDIT
        }),

    terrain: () => L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        maxNativeZoom: 17,
        subdomains: "abc",
        attribution:
            'Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'
    }),

    light: () => L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
        maxZoom: 20,
        subdomains: "abcd",
        attribution: CARTO_CREDIT
    }),

    dark: () => L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        maxZoom: 20,
        subdomains: "abcd",
        attribution: CARTO_CREDIT
    })
};

const mapStyleEl = $("mapStyle");
let currentBase = null;
let currentStyleKey = "standard";

function applyMapStyle(key) {
    if (!MAP_STYLES[key]) key = "standard";

    if (currentBase) map.removeLayer(currentBase);

    currentBase = MAP_STYLES[key]().addTo(map);
    currentStyleKey = key;
    map.getContainer().dataset.style = key;
    mapStyleEl.value = key;
}

function savedMapStyle() {
    try {
        return localStorage.getItem(MAP_STYLE_KEY);
    } catch {
        return null;
    }
}

applyMapStyle(savedMapStyle() ?? "standard");

mapStyleEl.addEventListener("change", () => {
    applyMapStyle(mapStyleEl.value);

    try {
        localStorage.setItem(MAP_STYLE_KEY, mapStyleEl.value);
    } catch {
        // Storage may be blocked; the style still changes for this visit
    }
});

// Clicking the map controls must not count as tapping the map
[$("mapToolbar"), layerBar, legendBar, timelineEl].forEach(el => {
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
});


// =====================================================
// LAYERS: COLOURS AND LEGEND
// =====================================================

// Each stop is [value, red, green, blue, opacity 0-1]
const LAYERS = {
    radar: {
        label: "Rain radar (past 2 hours)",
        min: 0, max: 4,
        stops: [
            [0, 120, 200, 255, 1], [1, 50, 130, 255, 1], [2, 50, 190, 90, 1],
            [3, 250, 220, 50, 1], [4, 230, 50, 50, 1]
        ],
        ticks: [
            { v: 0.4, text: "Light" }, { v: 1.5, text: "Moderate" },
            { v: 2.7, text: "Heavy" }, { v: 3.6, text: "Intense" }
        ]
    },

    temp: {
        label: "Temperature (°C)",
        key: "temp",
        min: -10, max: 45,
        stops: [
            [-10, 130, 22, 146, 0.7], [0, 32, 140, 236, 0.7],
            [10, 35, 200, 200, 0.7], [18, 60, 221, 60, 0.7],
            [25, 230, 240, 40, 0.7], [30, 255, 180, 40, 0.75],
            [38, 252, 100, 20, 0.8], [45, 200, 30, 30, 0.85]
        ],
        ticks: [0, 10, 20, 30, 40].map(v => ({ v, text: String(v) })),
        format: v => `${v.toFixed(1)} °C`
    },

    rain: {
        label: "Rain forecast (mm/h)",
        key: "precip",
        min: 0, max: 40,
        stops: [
            [0, 190, 210, 230, 0], [0.1, 150, 200, 255, 0.35],
            [0.5, 110, 170, 255, 0.6], [2, 60, 130, 255, 0.7],
            [5, 50, 190, 110, 0.75], [10, 245, 220, 50, 0.8],
            [20, 250, 130, 40, 0.85], [40, 190, 20, 170, 0.9]
        ],
        ticks: [0, 10, 20, 30, 40].map(v => ({ v, text: String(v) })),
        format: v => `${v.toFixed(1)} mm/h`
    },

    wind: {
        label: "Wind speed (km/h)",
        key: "speed",
        min: 0, max: 100,
        stops: [
            [0, 200, 215, 240, 0], [8, 130, 170, 255, 0.4],
            [20, 60, 200, 210, 0.55], [35, 110, 220, 90, 0.65],
            [50, 250, 230, 60, 0.72], [70, 250, 140, 40, 0.8],
            [100, 200, 30, 60, 0.88]
        ],
        ticks: [0, 20, 40, 60, 80, 100].map(v => ({ v, text: String(v) })),
        format: v => `${Math.round(v)} km/h`
    },

    pressure: {
        label: "Pressure (hPa)",
        key: "pressure",
        min: 960, max: 1040,
        stops: [
            [960, 50, 60, 200, 0.65], [985, 60, 150, 230, 0.6],
            [1000, 110, 210, 190, 0.55], [1010, 200, 235, 160, 0.5],
            [1015, 250, 225, 110, 0.55], [1025, 245, 150, 60, 0.65],
            [1040, 200, 50, 50, 0.75]
        ],
        ticks: [960, 980, 1000, 1020, 1040].map(v => ({ v, text: String(v) })),
        format: v => `${Math.round(v)} hPa`
    },

    clouds: {
        label: "Cloud cover (%)",
        key: "cloud",
        min: 0, max: 100,
        stops: [
            [0, 255, 255, 255, 0], [25, 225, 232, 245, 0.35],
            [60, 190, 198, 215, 0.6], [100, 120, 128, 150, 0.85]
        ],
        ticks: [0, 25, 50, 75, 100].map(v => ({ v, text: String(v) })),
        format: v => `${Math.round(v)} %`
    }
};

let layer = "rain";

function colorAt(stops, value) {
    if (value <= stops[0][0]) return stops[0].slice(1);

    for (let i = 1; i < stops.length; i++) {
        if (value <= stops[i][0]) {
            const a = stops[i - 1];
            const b = stops[i];
            const t = (value - a[0]) / (b[0] - a[0]);

            return [
                a[1] + (b[1] - a[1]) * t,
                a[2] + (b[2] - a[2]) * t,
                a[3] + (b[3] - a[3]) * t,
                a[4] + (b[4] - a[4]) * t
            ];
        }
    }

    return stops[stops.length - 1].slice(1);
}

function renderLegend() {
    const cfg = LAYERS[layer];
    const steps = 12;
    const parts = [];

    for (let i = 0; i <= steps; i++) {
        const value = cfg.min + (cfg.max - cfg.min) * i / steps;
        const [r, g, b] = colorAt(cfg.stops, value);

        parts.push(`rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)}) ` +
            `${(i / steps * 100).toFixed(0)}%`);
    }

    lgTitle.textContent = cfg.label;
    lgGrad.style.background = `linear-gradient(to right, ${parts.join(",")})`;
    lgTicks.replaceChildren();

    cfg.ticks.forEach(tick => {
        const span = document.createElement("span");
        span.textContent = tick.text;
        span.style.left = `${(tick.v - cfg.min) / (cfg.max - cfg.min) * 100}%`;
        lgTicks.append(span);
    });
}


// =====================================================
// FORECAST DATA GRID (Open-Meteo, hourly for the next 3 days)
// =====================================================

const GRID_COLS = 10;
const GRID_ROWS = 6;
const HOURS = 72;

const CONT_KEYS =
    ["temp", "feels", "precip", "cloud", "pressure", "speed", "u", "v", "gust"];

let grid = null;
let gridRequestId = 0;
let gridTimer = null;
let hourIdx = 0;             // which forecast hour is shown (0 = now)


async function loadGrid() {
    const id = ++gridRequestId;

    const b = map.getBounds().pad(0.2);
    const south = Math.max(b.getSouth(), -80);
    const north = Math.min(b.getNorth(), 80);
    const west = Math.max(b.getWest(), -180);
    const east = Math.min(b.getEast(), 180);
    const yS = mercY(south);
    const yN = mercY(north);

    const lats = [];
    const lngs = [];

    for (let r = 0; r < GRID_ROWS; r++) {
        const lat = invMercY(yS + r / (GRID_ROWS - 1) * (yN - yS));

        for (let c = 0; c < GRID_COLS; c++) {
            lats.push(lat.toFixed(2));
            lngs.push((west + c / (GRID_COLS - 1) * (east - west)).toFixed(2));
        }
    }

    const url = new URL("https://api.open-meteo.com/v1/forecast");

    url.searchParams.set("latitude", lats.join(","));
    url.searchParams.set("longitude", lngs.join(","));
    url.searchParams.set("hourly",
        "temperature_2m,apparent_temperature,precipitation,weather_code," +
        "cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m," +
        "wind_gusts_10m,is_day");
    url.searchParams.set("forecast_hours", String(HOURS));
    url.searchParams.set("wind_speed_unit", "kmh");
    url.searchParams.set("timeformat", "unixtime");

    layerStatusEl.textContent = "Loading weather data...";

    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(20000) });

        if (!response.ok) {
            const error = new Error(`HTTP ${response.status}`);
            error.status = response.status;
            throw error;
        }

        const data = await response.json();
        const list = Array.isArray(data) ? data : [data];

        if (list.length !== GRID_COLS * GRID_ROWS) throw new Error("Bad data");

        if (id !== gridRequestId) return;    // the map moved again

        grid = buildGrid(list, { south, north, west, east, yS, yN });

        hourIdx = Math.min(hourIdx, grid.H - 1);

        layerStatusEl.textContent =
            `Updated ${formatTime(new Date())}. Weather data by Open-Meteo.`;

        afterGridLoad();

    } catch (error) {
        console.error(error);

        if (id !== gridRequestId) return;

        layerStatusEl.textContent = error.status === 429
            ? "Too many requests. Please wait a moment."
            : "Weather data unavailable. Check your internet connection.";
    }
}

function buildGrid(list, area) {
    const H = list[0].hourly.time.length;
    const total = GRID_COLS * GRID_ROWS * H;

    const g = {
        ...area,
        cols: GRID_COLS,
        rows: GRID_ROWS,
        H,
        times: list[0].hourly.time,
        loadedAt: Date.now(),
        v: {},
        code: new Int16Array(total),
        isDay: new Uint8Array(total)
    };

    CONT_KEYS.forEach(key => { g.v[key] = new Float32Array(total); });

    list.forEach((point, i) => {
        const hr = point.hourly;

        for (let h = 0; h < H; h++) {
            const k = i * H + h;
            const speed = hr.wind_speed_10m[h] ?? 0;
            const dir = (hr.wind_direction_10m[h] ?? 0) * Math.PI / 180;

            g.v.temp[k] = hr.temperature_2m[h] ?? 0;
            g.v.feels[k] = hr.apparent_temperature[h] ?? 0;
            g.v.precip[k] = hr.precipitation[h] ?? 0;
            g.v.cloud[k] = hr.cloud_cover[h] ?? 0;
            g.v.pressure[k] = hr.pressure_msl[h] ?? 1010;
            g.v.speed[k] = speed;
            g.v.gust[k] = hr.wind_gusts_10m[h] ?? 0;

            // Wind direction is where it comes FROM, so the air moves the opposite way
            g.v.u[k] = -speed * Math.sin(dir);    // towards east
            g.v.v[k] = -speed * Math.cos(dir);    // towards north

            g.code[k] = hr.weather_code[h] ?? 0;
            g.isDay[k] = hr.is_day[h] ?? 1;
        }
    });

    return g;
}

// Do we need to ask for new data after the map moved?
function gridNeedsRefresh() {
    if (!grid) return true;

    const b = map.getBounds();

    const inside =
        b.getSouth() >= grid.south && b.getNorth() <= grid.north &&
        b.getWest() >= grid.west && b.getEast() <= grid.east;

    if (!inside) return true;

    // Zoomed in a lot: ask again for a finer grid
    const viewHeight = mercY(b.getNorth()) - mercY(b.getSouth());

    return viewHeight < (grid.yN - grid.yS) / 3;
}


// ---------- READING THE GRID AT ANY PLACE AND HOUR ----------

function frac(lat, lng) {
    return [
        clamp((lng - grid.west) / (grid.east - grid.west) * (grid.cols - 1),
            0, grid.cols - 1),
        clamp((mercY(lat) - grid.yS) / (grid.yN - grid.yS) * (grid.rows - 1),
            0, grid.rows - 1)
    ];
}

function bilinear(arr, fx, fy, h) {
    const c0 = Math.floor(fx);
    const r0 = Math.floor(fy);
    const c1 = Math.min(c0 + 1, grid.cols - 1);
    const r1 = Math.min(r0 + 1, grid.rows - 1);
    const tx = fx - c0;
    const ty = fy - r0;

    const at = (r, c) => arr[(r * grid.cols + c) * grid.H + h];

    const top = at(r0, c0) * (1 - tx) + at(r0, c1) * tx;
    const bottom = at(r1, c0) * (1 - tx) + at(r1, c1) * tx;

    return top * (1 - ty) + bottom * ty;
}

function nearestCell(fx, fy, h) {
    return (Math.round(fy) * grid.cols + Math.round(fx)) * grid.H + h;
}

function sampleAt(lat, lng, h) {
    if (!grid) return null;

    const [fx, fy] = frac(lat, lng);
    const sample = {};

    CONT_KEYS.forEach(key => {
        sample[key] = bilinear(grid.v[key], fx, fy, h);
    });

    const k = nearestCell(fx, fy, h);

    sample.code = grid.code[k];
    sample.isDay = grid.isDay[k];

    return sample;
}

// Worst rain and storms in the 3 hours after hour h
function lookahead(lat, lng, h) {
    const [fx, fy] = frac(lat, lng);

    let rainMax = 0;
    let storm = false;

    for (let k = h; k <= Math.min(h + 3, grid.H - 1); k++) {
        rainMax = Math.max(rainMax, bilinear(grid.v.precip, fx, fy, k));
        if (grid.code[nearestCell(fx, fy, k)] >= 95) storm = true;
    }

    return { rainMax, storm };
}

function hourDate(h = hourIdx) {
    return grid ? new Date(grid.times[h] * 1000) : new Date();
}

function hourLabel(h = hourIdx) {
    if (!grid) return "";

    return h === 0
        ? "now"
        : `${formatDay(hourDate(h))} ${formatTime(hourDate(h))}`;
}


// =====================================================
// COLOUR FIELD ON THE MAP (Temp, Rain, Wind, Pressure, Clouds)
// =====================================================

const fieldCanvas = document.createElement("canvas");
let fieldOverlay = null;

function removeField() {
    if (fieldOverlay) map.removeLayer(fieldOverlay);
    fieldOverlay = null;
}

function renderField() {
    if (layer === "radar" || !grid) {
        removeField();
        return;
    }

    const cfg = LAYERS[layer];
    const values = grid.v[cfg.key];

    const spanX = (grid.east - grid.west) * Math.PI / 180;
    const spanY = grid.yN - grid.yS;

    const w = 240;
    const h = clamp(Math.round(w * spanY / spanX), 40, 320);

    fieldCanvas.width = w;
    fieldCanvas.height = h;

    const ctx = fieldCanvas.getContext("2d");
    const image = ctx.createImageData(w, h);
    const data = image.data;

    for (let j = 0; j < h; j++) {
        const fy = (1 - (j + 0.5) / h) * (grid.rows - 1);

        for (let i = 0; i < w; i++) {
            const fx = (i + 0.5) / w * (grid.cols - 1);
            const [r, g, b, a] = colorAt(cfg.stops, bilinear(values, fx, fy, hourIdx));
            const p = (j * w + i) * 4;

            data[p] = r;
            data[p + 1] = g;
            data[p + 2] = b;
            data[p + 3] = a * 255;
        }
    }

    ctx.putImageData(image, 0, 0);

    const url = fieldCanvas.toDataURL("image/png");
    const bounds = [[invMercY(grid.yS), grid.west], [invMercY(grid.yN), grid.east]];

    if (!fieldOverlay) {
        fieldOverlay = L.imageOverlay(url, bounds, {
            pane: "wxpane",
            interactive: false
        }).addTo(map);
    } else {
        fieldOverlay.setUrl(url);
        fieldOverlay.setBounds(bounds);
    }
}


// =====================================================
// RAIN RADAR (RainViewer, free, no key) - past 2 hours
// =====================================================

let radarFrames = [];
let radarHost = "";
let radarLayer = null;
let radarIndex = 0;
let radarLoadedAt = 0;

function removeRadar() {
    if (radarLayer) map.removeLayer(radarLayer);
    radarLayer = null;
}

async function loadRadar() {
    tlTime.textContent = "Loading...";

    try {
        const response = await fetch(
            "https://api.rainviewer.com/public/weather-maps.json",
            { signal: AbortSignal.timeout(12000) });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();

        radarHost = data.host;
        radarFrames = data.radar?.past ?? [];

        if (!radarHost || radarFrames.length === 0) {
            throw new Error("No radar frames");
        }

        radarLoadedAt = Date.now();
        radarIndex = radarFrames.length - 1;

        if (layer === "radar") {
            showRadarFrame(radarIndex);
            updateTimeline();
        }

    } catch (error) {
        console.error(error);
        tlTime.textContent = "Radar unavailable";
        tlDay.textContent = "Try another layer";
        layerStatusEl.textContent =
            "Rain radar could not be loaded. Check your internet connection.";
    }
}

function showRadarFrame(index) {
    if (layer !== "radar" || radarFrames.length === 0) return;

    radarIndex = index;

    const frame = radarFrames[index];

    removeRadar();

    // Always use the host and path exactly as the API gives them
    radarLayer = L.tileLayer(
        `${radarHost}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
            pane: "wxpane",
            opacity: 0.75,
            maxNativeZoom: 7,
            maxZoom: 19,
            attribution:
                '<a href="https://www.rainviewer.com/" target="_blank" rel="noopener">Weather data by RainViewer</a>'
        }).addTo(map);
}


// =====================================================
// TIMELINE (now, next hours and days)
// =====================================================

let playTimer = null;
let daysKey = "";

function timelineTimes() {
    return layer === "radar"
        ? radarFrames.map(frame => frame.time)
        : (grid ? grid.times : []);
}

function timelineIndex() {
    return layer === "radar" ? radarIndex : hourIdx;
}

function buildDays(times) {
    const radar = layer === "radar";
    const key = `${radar}-${times.length}-${times[0]}`;

    if (key === daysKey) return;

    daysKey = key;
    tlDays.replaceChildren();

    if (radar) {
        const span = document.createElement("span");
        span.textContent = "Past 2 hours";
        tlDays.append(span);
        return;
    }

    const groups = [];

    times.forEach(t => {
        const date = new Date(t * 1000);
        const last = groups[groups.length - 1];

        if (last && last.day === date.toDateString()) last.count++;
        else groups.push({ day: date.toDateString(), count: 1, date });
    });

    groups.forEach(group => {
        const span = document.createElement("span");
        span.style.flex = String(group.count);
        span.textContent = group.count >= 5 ? formatDay(group.date) : "";
        tlDays.append(span);
    });
}

function updateTimeline() {
    const times = timelineTimes();
    const index = timelineIndex();
    const radar = layer === "radar";

    tlChips.classList.toggle("hidden", radar);
    tlSlider.max = Math.max(0, times.length - 1);
    tlSlider.value = index;
    tlSlider.disabled = times.length === 0;
    tlPlay.disabled = times.length === 0;

    if (times.length === 0) {
        tlTime.textContent = radar ? "Loading..." : "Loading...";
        tlDay.textContent = "";
        tlDays.replaceChildren();
        daysKey = "";
        return;
    }

    const date = new Date(times[index] * 1000);

    let relative;

    if (radar) {
        relative = index === times.length - 1
            ? "latest"
            : `${(times.length - 1 - index) * 10} min ago`;
    } else {
        relative = index === 0 ? "now" : `in ${index} h`;
    }

    tlTime.textContent = formatTime(date);
    tlDay.textContent = `${formatDay(date)} · ${relative}`;

    buildDays(times);
}

// Show a different time everywhere on the map
function setIndex(index) {
    const count = timelineTimes().length;

    if (count === 0) return;

    index = clamp(index, 0, count - 1);

    if (layer === "radar") {
        showRadarFrame(index);
    } else {
        hourIdx = index;
        refreshModelView();
    }

    updateTimeline();
}

function stopPlay() {
    clearInterval(playTimer);
    playTimer = null;
    tlPlay.textContent = "▶";
    tlPlay.setAttribute("aria-label", "Play");
}

tlPlay.addEventListener("click", () => {
    if (playTimer) {
        stopPlay();
        return;
    }

    const count = timelineTimes().length;

    if (count === 0) return;

    tlPlay.textContent = "⏸";
    tlPlay.setAttribute("aria-label", "Pause");

    playTimer = setInterval(() => {
        setIndex((timelineIndex() + 1) % timelineTimes().length);
    }, layer === "radar" ? 700 : 450);
});

tlSlider.addEventListener("input", () => {
    stopPlay();
    setIndex(Number(tlSlider.value));
});

// Quick jumps: Now, +3h, +6h ...
[0, 3, 6, 12, 24, 48].forEach(hours => {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = hours === 0 ? "Now" : `+${hours}h`;
    button.addEventListener("click", () => {
        stopPlay();
        setIndex(hours);
    });

    tlChips.append(button);
});


// =====================================================
// SWITCHING LAYERS
// =====================================================

function setLayer(name) {
    stopPlay();

    layer = name;

    layerBar.querySelectorAll(".layer-btn").forEach(button => {
        const active = button.dataset.layer === name;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });

    renderLegend();

    if (name === "radar") {
        removeField();

        if (radarFrames.length === 0 ||
            Date.now() - radarLoadedAt > 10 * 60 * 1000) {
            loadRadar();
        } else {
            showRadarFrame(radarIndex);
        }

    } else {
        removeRadar();
        renderField();
    }

    // Wind shows its moving particles automatically
    if (name === "wind" && !particlesToggle.checked) {
        particlesToggle.checked = true;
        setParticles(true);
    }

    updateTimeline();
}

layerBar.querySelectorAll(".layer-btn").forEach(button => {
    button.addEventListener("click", () => setLayer(button.dataset.layer));
});


// =====================================================
// WIND PARTICLES (moving lines that show the wind)
// =====================================================

const particleCanvas = document.createElement("canvas");
particleCanvas.className = "wind-canvas";
document.querySelector(".map-wrap").append(particleCanvas);

const pctx = particleCanvas.getContext("2d");
const FIELD_CELL = 20;

let windField = null;
let particles = [];
let particleFrame = null;
let mapMoving = false;

function sizeParticleCanvas() {
    const size = map.getSize();

    particleCanvas.width = size.x;
    particleCanvas.height = size.y;
}

function buildWindField() {
    if (!particlesToggle.checked || !grid) {
        windField = null;
        return;
    }

    const size = map.getSize();
    const cols = Math.ceil(size.x / FIELD_CELL) + 1;
    const rows = Math.ceil(size.y / FIELD_CELL) + 1;

    const field = {
        cols,
        rows,
        dx: new Float32Array(cols * rows),
        dy: new Float32Array(cols * rows),
        speed: new Float32Array(cols * rows)
    };

    for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
            const ll = map.containerPointToLatLng([i * FIELD_CELL, j * FIELD_CELL]);
            const s = sampleAt(ll.lat, ll.lng, hourIdx);
            const k = j * cols + i;

            field.speed[k] = s.speed;

            if (s.speed > 0.1) {
                field.dx[k] = s.u / s.speed;      // east is to the right
                field.dy[k] = -s.v / s.speed;     // north is up the screen
            }
        }
    }

    windField = field;
}

function newParticle(randomAge) {
    return {
        x: Math.random() * particleCanvas.width,
        y: Math.random() * particleCanvas.height,
        age: randomAge ? Math.floor(Math.random() * 80) : 0
    };
}

function seedParticles() {
    const count = Math.min(1400,
        Math.round(particleCanvas.width * particleCanvas.height / 1400));

    particles = Array.from({ length: count }, () => newParticle(true));
}

function tickParticles() {
    particleFrame = requestAnimationFrame(tickParticles);

    if (!windField || mapMoving) return;

    const w = particleCanvas.width;
    const h = particleCanvas.height;

    // Fade the old trails a little
    pctx.globalCompositeOperation = "destination-in";
    pctx.fillStyle = "rgba(0, 0, 0, 0.92)";
    pctx.fillRect(0, 0, w, h);

    pctx.globalCompositeOperation = "source-over";
    pctx.lineWidth = 1.3;
    pctx.strokeStyle =
        currentStyleKey === "satellite" || currentStyleKey === "dark"
            ? "rgba(255, 255, 255, 0.85)"
            : "rgba(25, 45, 85, 0.85)";
    pctx.beginPath();

    particles.forEach(p => {
        const i = Math.round(p.x / FIELD_CELL);
        const j = Math.round(p.y / FIELD_CELL);
        const k = j * windField.cols + i;

        const outside =
            i < 0 || j < 0 || i >= windField.cols || j >= windField.rows ||
            p.x < 0 || p.y < 0 || p.x > w || p.y > h;

        if (outside || p.age > 90 || windField.speed[k] < 0.5) {
            Object.assign(p, newParticle(false));
            return;
        }

        const step = 0.3 + windField.speed[k] * 0.045;
        const nx = p.x + windField.dx[k] * step;
        const ny = p.y + windField.dy[k] * step;

        pctx.moveTo(p.x, p.y);
        pctx.lineTo(nx, ny);

        p.x = nx;
        p.y = ny;
        p.age++;
    });

    pctx.stroke();
}

function setParticles(on) {
    if (on) {
        sizeParticleCanvas();
        buildWindField();
        seedParticles();

        if (!particleFrame) particleFrame = requestAnimationFrame(tickParticles);

    } else {
        cancelAnimationFrame(particleFrame);
        particleFrame = null;
        windField = null;
        pctx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
    }
}

particlesToggle.addEventListener("change", () => setParticles(particlesToggle.checked));

map.on("movestart zoomstart", () => {
    mapMoving = true;
    pctx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
});

map.on("resize", () => {
    if (particlesToggle.checked) setParticles(true);
});


// =====================================================
// WEATHER MARKERS + HAZARDS (follow the selected time)
// =====================================================

// What is shown on the map (remembered for the next visit)
const PREFS_KEY = "jogsafe_weather_prefs";

function readPrefs() {
    try {
        return JSON.parse(localStorage.getItem(PREFS_KEY)) ?? {};
    } catch {
        return {};
    }
}

const savedPrefs = readPrefs();

let condOn = savedPrefs.cond ?? true;        // degree markers
let hazardOn = savedPrefs.hazard ?? true;    // hazard areas + road reports
let cleanOn = savedPrefs.clean ?? false;     // clean view: hide all of them

const condLayer = L.layerGroup().addTo(map);       // temperature + icon markers
const hazardLayer = L.layerGroup().addTo(map);     // red / orange areas + badges
const roadLayer = L.layerGroup().addTo(map);       // road issue reports

let lastCells = [];

// ON = green button, OFF = grey button
function setButton(button, on, label) {
    button.classList.toggle("secondary", !on);
    button.setAttribute("aria-pressed", String(on));

    if (label) button.textContent = `${label}: ${on ? "ON" : "OFF"}`;
}

// WHERE TO PUT MARKERS (fewer when zoomed in close)
function markerPoints() {
    const zoom = map.getZoom();
    const cols = zoom >= 13 ? 1 : zoom >= 10 ? 3 : 4;
    const rows = zoom >= 13 ? 1 : zoom >= 10 ? 2 : 3;

    const b = map.getBounds().pad(-0.12);
    const south = Math.max(b.getSouth(), -85);
    const north = Math.min(b.getNorth(), 85);
    const west = b.getWest();
    const east = b.getEast();

    const cellH = map.distance([south, west], [north, west]) / rows;
    const midLat = (south + north) / 2;
    const cellW = map.distance([midLat, west], [midLat, east]) / cols;
    const radius = Math.max(500, Math.min(cellW, cellH) / 2);

    const points = [];

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            points.push({
                lat: south + (r + 0.5) / rows * (north - south),
                lng: west + (c + 0.5) / cols * (east - west),
                radius
            });
        }
    }

    return points;
}

// WHAT IS DANGEROUS AT A POINT
function hazardsFor(s, look) {
    const list = [];
    const add = (level, icon, text) => list.push({ level, icon, text });

    if (s.code >= 95) {
        add("bad", "⛈️", "Thunderstorm");
    } else if (look.storm) {
        add("warn", "⛈️", "Thunderstorm possible in the next 3 hours");
    }

    if (s.precip >= 7.6) {
        add("bad", "🌧️", "Heavy rain. Flooding and slippery roads possible");
    } else if (look.rainMax >= 7.6) {
        add("warn", "🌧️", "Heavy rain expected in the next 3 hours");
    } else if (s.precip >= 2.5) {
        add("warn", "🌦️", "Moderate rain. Roads may be slippery");
    }

    if (s.gust >= 60) {
        add("bad", "💨", `Very strong wind gusts (${Math.round(s.gust)} km/h)`);
    } else if (s.gust >= 40) {
        add("warn", "💨", `Strong wind gusts (${Math.round(s.gust)} km/h)`);
    }

    if (s.feels >= 42) {
        add("bad", "🥵", `Dangerous heat. Feels like ${Math.round(s.feels)} °C`);
    } else if (s.feels >= 36) {
        add("warn", "🌡️", `Hot. Feels like ${Math.round(s.feels)} °C, drink water`);
    }

    if (s.code === 45 || s.code === 48) {
        add("warn", "🌫️", "Fog. Low visibility");
    }

    return list;
}

function levelOf(hazards) {
    if (hazards.some(h => h.level === "bad")) return "bad";
    if (hazards.length > 0) return "warn";
    return "";
}

// POPUP FOR ONE MARKER
function cellPopup(cell) {
    const s = cell.sample;
    const box = document.createElement("div");
    box.className = "wx-popup";

    const title = document.createElement("strong");
    title.textContent = `${weatherEmoji(s.code, s.isDay)} ${weatherText(s.code)}`;

    box.append(
        title,
        line(`Weather ${hourLabel()}`, "small"),
        line(`Temperature: ${Math.round(s.temp)} °C (feels like ${Math.round(s.feels)} °C)`),
        line(`Rain: ${rainLabel(s.precip)} (${s.precip.toFixed(1)} mm/h)`),
        line(`Wind: ${Math.round(s.speed)} km/h, gusts ${Math.round(s.gust)} km/h`)
    );

    if (cell.hazards.length > 0) {
        box.append(line("Hazards:", "wx-popup-title"));
        cell.hazards.forEach(h => box.append(line(`${h.icon} ${h.text}`)));
    }

    return box;
}

function renderMarkers() {
    condLayer.clearLayers();
    hazardLayer.clearLayers();
    lastCells = [];

    if (grid) {
        markerPoints().forEach(point => {
            const sample = sampleAt(point.lat, point.lng, hourIdx);
            const look = lookahead(point.lat, point.lng, hourIdx);
            const hazards = hazardsFor(sample, look);
            const level = levelOf(hazards);
            const cell = { ...point, sample, hazards };
            const ll = [point.lat, point.lng];

            lastCells.push(cell);

            L.marker(ll, {
                icon: L.divIcon({
                    className: "",
                    html:
                        `<div class="wx-pin ${level}">` +
                        `<span class="wx-emoji">${weatherEmoji(sample.code, sample.isDay)}</span>` +
                        `<b>${Math.round(sample.temp)}°</b></div>`,
                    iconSize: [64, 34],
                    iconAnchor: [32, 17]
                })
            }).bindPopup(() => cellPopup(cell)).addTo(condLayer);

            if (level) {
                L.circle(ll, {
                    radius: point.radius,
                    color: level === "bad" ? "#d33" : "#e0a21f",
                    weight: 2,
                    fillOpacity: 0.16,
                    bubblingMouseEvents: false
                }).bindPopup(() => cellPopup(cell)).addTo(hazardLayer);

                L.marker(ll, {
                    icon: L.divIcon({
                        className: "",
                        html: `<div class="hz-badge ${level}">⚠️</div>`,
                        iconSize: [26, 26],
                        iconAnchor: [13, 46]
                    })
                }).bindPopup(() => cellPopup(cell)).addTo(hazardLayer);
            }
        });
    }

    renderHazardSummary();
}


// ROAD ISSUE REPORTS (from the Report page, only those with GPS)
const ROAD_ICONS = {
    "Pothole": "🕳️",
    "Flooding": "🌊",
    "Obstruction": "🚧",
    "Damaged sidewalk": "⚠️",
    "Other": "❗"
};

function readReports() {
    try {
        const list = JSON.parse(localStorage.getItem(REPORTS_KEY));
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function loadRoadReports() {
    roadLayer.clearLayers();

    const all = readReports();
    const mapped = all.filter(r =>
        r.gps && typeof r.gps.lat === "number" && typeof r.gps.lng === "number");

    mapped.forEach(report => {
        const box = document.createElement("div");
        box.className = "wx-popup";

        const title = document.createElement("strong");
        title.textContent = `${report.issue}: ${report.place}`;
        box.append(title);

        if (report.details) box.append(line(report.details));
        box.append(line(`${report.by} · ${report.submitted}`, "small"));

        L.marker([report.gps.lat, report.gps.lng], {
            icon: L.divIcon({
                className: "",
                html: `<div class="road-pin">${ROAD_ICONS[report.issue] ?? "❗"}</div>`,
                iconSize: [30, 30],
                iconAnchor: [15, 15]
            })
        }).bindPopup(box).addTo(roadLayer);
    });

    return { total: all.length, mapped: mapped.length };
}

window.addEventListener("storage", event => {
    if (event.key === REPORTS_KEY) renderHazardSummary();
});


// SIDEBAR LIST OF HAZARDS
function renderHazardSummary() {
    hazardSummaryEl.replaceChildren();

    if (grid) {
        hazardSummaryEl.append(line(`Showing weather ${hourLabel()}.`, "small"));
    }

    let count = 0;

    lastCells.forEach(cell => {
        cell.hazards.forEach(hazard => {
            if (count >= 8) return;
            count++;

            const row = document.createElement("div");
            row.className = `verdict ${hazard.level} hz-row`;

            const text = document.createElement("span");
            text.textContent =
                `${hazard.icon} ${hazard.text} (${cell.lat.toFixed(2)}, ${cell.lng.toFixed(2)})`;

            const show = document.createElement("button");
            show.type = "button";
            show.className = "secondary";
            show.textContent = "Show";
            show.addEventListener("click", () => {
                map.flyTo([cell.lat, cell.lng], Math.max(map.getZoom(), 11));
            });

            row.append(text, show);
            hazardSummaryEl.append(row);
        });
    });

    if (count === 0 && lastCells.length > 0) {
        const ok = document.createElement("div");
        ok.className = "verdict good";
        ok.textContent = "✅ No weather hazards found in this map view.";
        hazardSummaryEl.append(ok);
    }

    const reports = loadRoadReports();

    const roads = document.createElement("p");
    roads.className = "small";
    roads.append(
        `🚧 Road reports: ${reports.total} total, ${reports.mapped} with GPS shown on the map. `
    );

    const link = document.createElement("a");
    link.href = "report.html";
    link.className = "map-link";
    link.textContent = "Report an issue";
    roads.append(link);

    hazardSummaryEl.append(roads);
}

function showLayer(group, visible) {
    if (visible && !map.hasLayer(group)) group.addTo(map);
    if (!visible && map.hasLayer(group)) map.removeLayer(group);
}

// Show or hide the markers, hazards and road reports
function applyOverlays() {
    showLayer(condLayer, condOn && !cleanOn);
    showLayer(hazardLayer, hazardOn && !cleanOn);
    showLayer(roadLayer, hazardOn && !cleanOn);

    setButton(condButton, condOn && !cleanOn, "🌡 Degrees");
    setButton(hazardButton, hazardOn && !cleanOn, "⚠️ Hazards");

    // In clean view the two buttons are paused until you show everything again
    condButton.disabled = cleanOn;
    hazardButton.disabled = cleanOn;

    cleanButton.classList.toggle("secondary", !cleanOn);
    cleanButton.setAttribute("aria-pressed", String(cleanOn));
    cleanButton.textContent = cleanOn ? "👁 Show all" : "👁 Clean view";

    if (cleanOn) map.closePopup();

    try {
        localStorage.setItem(PREFS_KEY,
            JSON.stringify({ cond: condOn, hazard: hazardOn, clean: cleanOn }));
    } catch {
        // Storage may be blocked; the buttons still work for this visit
    }
}

condButton.addEventListener("click", () => {
    condOn = !condOn;
    applyOverlays();
});

hazardButton.addEventListener("click", () => {
    hazardOn = !hazardOn;
    applyOverlays();
});

cleanButton.addEventListener("click", () => {
    cleanOn = !cleanOn;
    applyOverlays();
});


// =====================================================
// KEEPING EVERYTHING IN STEP
// =====================================================

// A different hour was chosen: redraw everything that depends on it
function refreshModelView() {
    renderField();
    renderMarkers();
    buildWindField();
}

function afterGridLoad() {
    refreshModelView();
    updateTimeline();

    if (particlesToggle.checked) setParticles(true);
}

map.on("moveend", () => {
    mapMoving = false;

    renderMarkers();

    if (particlesToggle.checked) setParticles(true);

    clearTimeout(gridTimer);
    gridTimer = setTimeout(() => {
        if (gridNeedsRefresh()) loadGrid();
    }, 900);
});

// Data older than 30 minutes is refreshed in the background
setInterval(() => {
    if (grid && Date.now() - grid.loadedAt > 30 * 60 * 1000) loadGrid();
}, 5 * 60 * 1000);


// =====================================================
// DATA AT POINT + CHOOSING A SPOT
// =====================================================

function showPointPopup(latlng) {
    const s = sampleAt(latlng.lat, latlng.lng, hourIdx);

    if (!s) return;

    const box = document.createElement("div");
    box.className = "wx-popup";

    const title = document.createElement("strong");
    title.textContent = "DATA AT POINT";

    box.append(
        title,
        line(`${latlng.lat.toFixed(3)}°, ${latlng.lng.toFixed(3)}°`, "small"),
        line(`${weatherEmoji(s.code, s.isDay)} ${weatherText(s.code)} · ${hourLabel()}`,
            "wx-popup-title")
    );

    ["temp", "rain", "wind", "pressure", "clouds"].forEach(name => {
        const cfg = LAYERS[name];
        const row = line(
            `${cfg.label.split(" (")[0].replace(" forecast", "")}: ${cfg.format(s[cfg.key])}`,
            name === layer ? "wx-active-row" : "");
        box.append(row);
    });

    L.popup({ maxWidth: 260 }).setLatLng(latlng).setContent(box).openOn(map);
}

function setSpot(place, fly) {
    const ll = [place.lat, place.lng];

    if (!spotMarker) {
        spotMarker = L.marker(ll, {
            icon: L.divIcon({
                className: "",
                html: '<div class="spot-pin">📍</div>',
                iconSize: [30, 30],
                iconAnchor: [15, 30]
            }),
            interactive: false,
            zIndexOffset: 900
        }).addTo(map);
    } else {
        spotMarker.setLatLng(ll);
    }

    if (fly) map.flyTo(ll, Math.max(map.getZoom(), 11));
}

// TAP THE MAP = see the data there, and check the forecast for that spot
map.on("click", event => {
    chosenPlace = {
        lat: event.latlng.lat,
        lng: event.latlng.lng,
        name: `Map spot (${event.latlng.lat.toFixed(3)}, ${event.latlng.lng.toFixed(3)})`
    };

    placeModeEl.value = "map";
    updatePlaceUI();
    setSpot(chosenPlace, false);
    showPointPopup(event.latlng);
    runForecast();
});

function updatePlaceUI() {
    const mode = placeModeEl.value;

    searchFormEl.classList.toggle("hidden", mode !== "search");

    if (mode !== "search") searchResultsEl.replaceChildren();

    if (mode === "map") {
        placeNoteEl.textContent = chosenPlace
            ? `Selected: ${chosenPlace.name}`
            : "Tap anywhere on the map to choose a spot.";

    } else if (mode === "here") {
        placeNoteEl.textContent =
            "Uses your device location when you press Check forecast.";

    } else if (mode === "planner") {
        const plan = readPlan();

        if (!plan) {
            placeNoteEl.textContent =
                "No planned route yet. Place pins on the Planner page first.";
            return;
        }

        if (typeof plan.km === "number") runKmEl.value = plan.km.toFixed(1);
        if (plan.pace) runPaceEl.value = plan.pace;

        placeNoteEl.textContent =
            `Destination of your planned route (${plan.pins} pins` +
            (typeof plan.km === "number" ? `, about ${plan.km.toFixed(1)} km` : "") +
            ").";

    } else {
        placeNoteEl.textContent = chosenPlace
            ? `Selected: ${chosenPlace.name}`
            : "Type a town or street, then choose a result.";
    }
}

placeModeEl.addEventListener("change", updatePlaceUI);


// SEARCH A PLACE BY NAME (Open-Meteo geocoding, no key needed)
async function searchPlaces(query) {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");

    url.searchParams.set("name", query);
    url.searchParams.set("count", "5");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");

    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();

    return (data.results ?? []).map(r => ({
        name: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
        lat: r.latitude,
        lng: r.longitude
    }));
}

searchFormEl.addEventListener("submit", async event => {
    event.preventDefault();

    const query = searchInputEl.value.trim();

    if (query.length < 2) {
        placeNoteEl.textContent = "Type at least 2 letters.";
        return;
    }

    placeNoteEl.textContent = "Searching...";
    searchResultsEl.replaceChildren();

    try {
        const places = await searchPlaces(query);

        if (places.length === 0) {
            placeNoteEl.textContent = "No place found. Try another name.";
            return;
        }

        placeNoteEl.textContent = "Choose a result:";

        places.forEach(place => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "secondary place-option";
            button.textContent = `📍 ${place.name}`;

            button.addEventListener("click", () => {
                chosenPlace = place;

                searchResultsEl.querySelectorAll("button")
                    .forEach(b => b.classList.remove("selected"));
                button.classList.add("selected");

                placeNoteEl.textContent = `Selected: ${place.name}`;

                setSpot(place, true);
                runForecast();
            });

            searchResultsEl.append(button);
        });

    } catch (error) {
        console.error(error);
        placeNoteEl.textContent =
            "Search unavailable. Check your internet connection.";
    }
});


// GET THE DEVICE LOCATION
function getHere() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Your browser does not support location."));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            position => resolve({
                lat: position.coords.latitude,
                lng: position.coords.longitude,
                name: "My location"
            }),
            error => reject(new Error(
                error.code === 1
                    ? "Location permission denied. Allow location for this site, or tap the map instead."
                    : "Could not get your location. Tap the map instead."
            )),
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
        );
    });
}

// WORK OUT WHICH PLACE TO CHECK
async function resolvePlace() {
    const mode = placeModeEl.value;

    if (mode === "here") return await getHere();

    if (mode === "planner") {
        const plan = readPlan();

        if (!plan) {
            throw new Error(
                "No planned route yet. Place pins on the Planner page first.");
        }

        return { lat: plan.lat, lng: plan.lng, name: "Planned destination" };
    }

    if (!chosenPlace) {
        throw new Error(mode === "search"
            ? "Search for a place and choose a result first."
            : "Tap the map to choose a spot first.");
    }

    return chosenPlace;
}


// =====================================================
// FORECAST FOR ONE SPOT (detail by the minute for the next 2 hours)
// =====================================================

// FIND THE FORECAST SLOT CLOSEST TO A TIME (unix seconds)
function nearestIndex(times, targetSec) {
    let best = 0;

    for (let i = 1; i < times.length; i++) {
        if (Math.abs(times[i] - targetSec) <
            Math.abs(times[best] - targetSec)) {
            best = i;
        }
    }

    return best;
}

async function getForecast(lat, lon) {
    const url = new URL("https://api.open-meteo.com/v1/forecast");

    url.searchParams.set("latitude", lat);
    url.searchParams.set("longitude", lon);
    url.searchParams.set("minutely_15",
        "temperature_2m,precipitation,weather_code,wind_speed_10m");
    url.searchParams.set("hourly", "precipitation_probability");
    url.searchParams.set("wind_speed_unit", "kmh");
    url.searchParams.set("timeformat", "unixtime");
    url.searchParams.set("forecast_days", "2");

    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });

    if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }

    return await response.json();
}

function readSlot(data, minutesFromNow) {
    const targetSec = Math.floor(Date.now() / 1000) + minutesFromNow * 60;

    const m = data.minutely_15;
    const i = nearestIndex(m.time, targetSec);

    const h = data.hourly;
    const j = nearestIndex(h.time, targetSec);

    return {
        time: new Date(m.time[i] * 1000),
        temp: m.temperature_2m[i],
        // the value is mm per 15 minutes, so x4 gives mm per hour
        rainRate: (m.precipitation[i] ?? 0) * 4,
        wind: m.wind_speed_10m[i],
        code: m.weather_code[i],
        chance: h.precipitation_probability?.[j] ?? null
    };
}

// DECIDE IF IT IS GOOD TO JOG DURING THE RUN
function makeVerdict(data, startMin, runMin) {
    const slots = [];

    for (let t = startMin; t <= startMin + runMin; t += 15) {
        slots.push(readSlot(data, t));
    }

    const maxRate = Math.max(...slots.map(s => s.rainRate));
    const storm = slots.some(s => s.code >= 95);
    const firstRain = slots.find(s => s.rainRate >= 0.1);

    if (storm) {
        return {
            level: "bad",
            text: "Thunderstorm possible during your run. It is better to wait or skip."
        };
    }

    if (maxRate >= 2.5) {
        return {
            level: "bad",
            text: `${rainLabel(maxRate)} rain likely during your run` +
                (firstRain ? `, starting around ${formatTime(firstRain.time)}.` : ".")
        };
    }

    if (maxRate >= 0.1) {
        return {
            level: "warn",
            text: "Light rain possible during your run" +
                (firstRain ? `, around ${formatTime(firstRain.time)}.` : ".")
        };
    }

    return {
        level: "good",
        text: "No rain expected during your run."
    };
}

function renderForecast(data, startMin, runMin, placeName) {
    forecastResultEl.replaceChildren();

    // WHAT IT LOOKS LIKE RIGHT NOW
    const now = readSlot(data, 0);

    const nowCard = document.createElement("div");
    nowCard.className = "now-card";

    const emoji = document.createElement("span");
    emoji.className = "now-emoji";
    emoji.textContent = weatherEmoji(now.code, 1);

    const nowText = document.createElement("div");

    const nowTitle = document.createElement("strong");
    nowTitle.textContent = placeName;

    nowText.append(
        nowTitle,
        line(`${weatherText(now.code)} · ${Number(now.temp).toFixed(1)} °C`),
        line(`Rain: ${rainLabel(now.rainRate)} · Wind: ${Math.round(now.wind)} km/h`, "small")
    );

    nowCard.append(emoji, nowText);
    forecastResultEl.append(nowCard);

    // VERDICT FOR THE RUN
    const verdict = makeVerdict(data, startMin, runMin);

    const box = document.createElement("div");
    box.className = `verdict ${verdict.level}`;

    box.append(
        line(verdict.text),
        line(`Checked for a ${Math.round(runMin)} min run starting ` +
             (startMin === 0 ? "now." : `in ${startMin} min.`), "small")
    );
    forecastResultEl.append(box);

    // TABLE OF THE NEXT 2 HOURS
    const wrap = document.createElement("div");
    wrap.className = "table-scroll";

    const table = document.createElement("table");
    table.className = "forecast-table";

    const head = document.createElement("tr");

    ["Time", "Weather", "Temp", "Rain", "Wind"].forEach(label => {
        const th = document.createElement("th");
        th.textContent = label;
        head.append(th);
    });

    table.append(head);

    [0, 30, 60, 90, 120].forEach(min => {
        const slot = readSlot(data, min);
        const row = document.createElement("tr");

        if (min === startMin) row.className = "start-row";

        const chance = slot.chance !== null ? ` (${slot.chance}%)` : "";

        [
            min === 0 ? "Now" : formatTime(slot.time),
            `${weatherEmoji(slot.code, 1)} ${weatherText(slot.code)}`,
            `${Number(slot.temp).toFixed(1)} °C`,
            `${rainLabel(slot.rainRate)}${chance}`,
            `${Math.round(slot.wind)} km/h`
        ].forEach(value => {
            const td = document.createElement("td");
            td.textContent = value;
            row.append(td);
        });

        table.append(row);
    });

    wrap.append(table);
    forecastResultEl.append(wrap);

    forecastResultEl.append(line(
        "Forecast is an estimate (source: Open-Meteo). Short-term rain timing " +
        "can be off by a while, so check the sky before you run. " +
        "Percent is the chance of rain for that hour.", "small"));
}

async function runForecast() {
    const km = Number(runKmEl.value) || 3;
    const pace = Number(runPaceEl.value) || 6;
    const runMin = Math.min(Math.max(km * pace, 15), 120);
    const startMin = Number(forecastStartEl.value);
    const mode = placeModeEl.value;

    forecastStatusEl.textContent = "Finding the place...";
    forecastResultEl.replaceChildren();
    forecastButton.disabled = true;

    try {
        const place = await resolvePlace();

        setSpot(place, mode === "here" || mode === "planner");

        forecastStatusEl.textContent = "Loading forecast...";

        const data = await getForecast(place.lat, place.lng);

        renderForecast(data, startMin, runMin, place.name);
        forecastStatusEl.textContent = "Forecast loaded.";

    } catch (error) {
        console.error(error);

        if (error.status === 429) {
            forecastStatusEl.textContent = "Too many requests. Please wait a moment.";
        } else if (error.status ||
                   error.name === "TimeoutError" ||
                   error.name === "TypeError") {
            forecastStatusEl.textContent =
                "Forecast unavailable. Check your internet connection.";
        } else {
            // Our own friendly messages about the place
            forecastStatusEl.textContent = error.message;
        }

    } finally {
        forecastButton.disabled = false;
    }
}

forecastButton.addEventListener("click", runForecast);


// =====================================================
// CURRENT WEATHER (OpenWeather, needs a key)
// =====================================================

async function getCurrentWeather(lat, lon, apiKey) {
    const url = new URL("https://api.openweathermap.org/data/2.5/weather");

    url.searchParams.set("lat", lat);
    url.searchParams.set("lon", lon);
    url.searchParams.set("units", "metric");
    url.searchParams.set("appid", apiKey);

    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });

    if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }

    return await response.json();
}

$("weatherButton").addEventListener("click", async () => {

    const apiKey = $("apiKey").value.trim();

    if (!apiKey) {
        weatherStatusEl.textContent = "Enter your OpenWeather API key first.";
        return;
    }

    weatherStatusEl.textContent = "Loading current weather...";
    weatherResultEl.replaceChildren();

    try {
        const place = await resolvePlace();
        const data = await getCurrentWeather(place.lat, place.lng, apiKey);

        const temp = data.main?.temp;
        const tempText = temp !== undefined ? Number(temp).toFixed(1) : "N/A";

        const box = document.createElement("div");

        const heading = document.createElement("h4");
        heading.textContent = `Weather: ${place.name}`;

        box.append(
            heading,
            line(`Temperature: ${tempText} °C`),
            line(`Condition: ${data.weather?.[0]?.description ?? "Unavailable"}`),
            line(`Humidity: ${data.main?.humidity ?? "N/A"}%`),
            line(`Wind speed: ${data.wind?.speed ?? "N/A"} m/s`)
        );

        weatherResultEl.append(box);
        weatherStatusEl.textContent = "Weather data loaded.";

    } catch (error) {
        console.error(error);

        if (error.status === 401) {
            weatherStatusEl.textContent =
                "Unauthorized: check your API key and activation.";
        } else if (error.status === 429) {
            weatherStatusEl.textContent = "Request limit reached. Please wait.";
        } else if (error.status || error.name === "TimeoutError" ||
                   error.name === "TypeError") {
            weatherStatusEl.textContent =
                "Weather unavailable. Check your connection and API key.";
        } else {
            weatherStatusEl.textContent = error.message;
        }
    }
});


// =====================================================
// START
// =====================================================

updatePlaceUI();
applyOverlays();
setLayer("rain");
renderHazardSummary();       // shows the road reports right away
loadGrid();

requestAnimationFrame(() => {
    map.invalidateSize();
    sizeParticleCanvas();
});