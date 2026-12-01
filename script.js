// =====================================================
// LIGHT / DARK MODE
// =====================================================

const THEME_KEY = "jogsafe_theme";
const themeButton = document.getElementById("themeButton");

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;

    themeButton.textContent = theme === "dark" ? "☀️ Light" : "🌙 Dark";
    themeButton.setAttribute("aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
}

function savedTheme() {
    try {
        return localStorage.getItem(THEME_KEY);
    } catch {
        return null;
    }
}

// First visit follows the device setting
applyTheme(
    savedTheme() ??
    (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
);

themeButton.addEventListener("click", () => {
    const next =
        document.documentElement.dataset.theme === "dark" ? "light" : "dark";

    applyTheme(next);

    try {
        localStorage.setItem(THEME_KEY, next);
    } catch {
        // Storage may be blocked; the theme still changes for this visit
    }
});


// =====================================================
// PART 1: LOGIN / SIGN UP / LOGOUT
// =====================================================

const USERS_KEY = "jogsafe_users";
const SESSION_KEY = "jogsafe_session";

const authView = document.getElementById("authView");
const appView = document.getElementById("appView");
const userBar = document.getElementById("userBar");
const welcomeText = document.getElementById("welcomeText");


// STORAGE HELPERS
function getUsers() {
    try {
        return JSON.parse(localStorage.getItem(USERS_KEY)) ?? [];
    } catch {
        return [];
    }
}

function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function getSession() {
    try {
        return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
        return null;
    }
}

function startSession(user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
        email: user.email,
        fullName: user.fullName,
        nickname: user.nickname
    }));
}

function clearSession() {
    localStorage.removeItem(SESSION_KEY);
}


// PASSWORD HASHING (salted SHA-256)
function makeSalt() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(salt + password);
    const buffer = await crypto.subtle.digest("SHA-256", data);

    return Array.from(new Uint8Array(buffer),
        b => b.toString(16).padStart(2, "0")).join("");
}


// Passwords are hashed with the browser's crypto, which only works on
// localhost (127.0.0.1) or HTTPS pages, not on http://192.168.x.x
const NEEDS_SECURE_PAGE =
    "This page must be opened at http://127.0.0.1 (localhost) or over HTTPS " +
    "to sign up or log in. Plain http://192.168.x.x addresses are blocked by the browser.";


// MESSAGES
function showMessage(id, text, isError = true) {
    const el = document.getElementById(id);
    el.textContent = text;
    el.className = isError ? "form-message error" : "form-message success";
}


// SWITCH BETWEEN LOGIN / SIGNUP / LOGOUT SCREENS
function showAuthView(viewId) {
    appView.classList.add("hidden");
    userBar.classList.add("hidden");
    authView.classList.remove("hidden");

    ["loginView", "signupView", "logoutView"].forEach(id => {
        document.getElementById(id).classList.toggle("hidden", id !== viewId);
    });

    document.getElementById("loginMessage").textContent = "";
    document.getElementById("signupMessage").textContent = "";
}


// SHOW THE MAIN APP
function showApp() {
    const session = getSession();

    if (!session) {
        showAuthView("loginView");
        return;
    }

    authView.classList.add("hidden");
    appView.classList.remove("hidden");
    userBar.classList.remove("hidden");
    welcomeText.textContent = `Hi, ${session.nickname}`;
    renderSavedRoutes();
    renderRuns();

    // The map was hidden, so Leaflet must re-measure its size
    requestAnimationFrame(() => map.invalidateSize());
}


// LINKS/BUTTONS THAT SWITCH SCREENS (data-view="...")
document.querySelectorAll("[data-view]").forEach(el => {
    el.addEventListener("click", event => {
        event.preventDefault();
        showAuthView(el.dataset.view);
    });
});


// SIGN UP
document.getElementById("signupForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        const fullName = document.getElementById("fullName").value.trim();
        const nickname = document.getElementById("nickname").value.trim();
        const email = document.getElementById("signupEmail")
            .value.trim().toLowerCase();
        const password = document.getElementById("newPassword").value;
        const confirm = document.getElementById("confirmPassword").value;

        if (!fullName || !nickname || !email || !password || !confirm) {
            showMessage("signupMessage", "Please fill in every field.");
            return;
        }

        if (!/^[a-z0-9._%+-]+@gmail\.com$/.test(email)) {
            showMessage("signupMessage",
                "Please enter a valid Gmail address (ending in @gmail.com).");
            return;
        }

        if (password.length < 8) {
            showMessage("signupMessage",
                "Password must be at least 8 characters.");
            return;
        }

        if (password !== confirm) {
            showMessage("signupMessage", "Passwords do not match.");
            return;
        }

        if (!window.crypto?.subtle) {
            showMessage("signupMessage", NEEDS_SECURE_PAGE);
            return;
        }

        const users = getUsers();

        if (users.some(user => user.email === email)) {
            showMessage("signupMessage",
                "An account with this Gmail already exists.");
            return;
        }

        const salt = makeSalt();
        const passwordHash = await hashPassword(password, salt);

        users.push({ fullName, nickname, email, salt, passwordHash });
        saveUsers(users);

        document.getElementById("signupForm").reset();
        showMessage("signupMessage",
            "Account created! Redirecting to log in...", false);

        setTimeout(() => showAuthView("loginView"), 1200);
    });


// LOG IN
document.getElementById("loginForm")
    .addEventListener("submit", async event => {

        event.preventDefault();

        const email = document.getElementById("loginEmail")
            .value.trim().toLowerCase();
        const password = document.getElementById("loginPassword").value;

        if (!email || !password) {
            showMessage("loginMessage",
                "Please enter your email and password.");
            return;
        }

        if (!window.crypto?.subtle) {
            showMessage("loginMessage", NEEDS_SECURE_PAGE);
            return;
        }

        const user = getUsers().find(u => u.email === email);
        const failMessage = "Incorrect email or password.";

        if (!user) {
            showMessage("loginMessage", failMessage);
            return;
        }

        const hash = await hashPassword(password, user.salt);

        if (hash !== user.passwordHash) {
            showMessage("loginMessage", failMessage);
            return;
        }

        startSession(user);
        document.getElementById("loginForm").reset();
        showApp();
    });


// LOG OUT
document.getElementById("logoutButton")
    .addEventListener("click", () => {
        clearSession();
        showAuthView("logoutView");
    });


// =====================================================
// PART 2: MAP AND MAP STYLES
// =====================================================

const map = L.map("map").setView([8.3695, 124.8681], 14);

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

    hybrid: () => L.layerGroup([
        L.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
                maxZoom: 19,
                maxNativeZoom: 18,
                attribution: ESRI_CREDIT
            }),
        L.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {
                maxZoom: 19,
                maxNativeZoom: 18
            })
    ]),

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

const MAP_STYLE_KEY = "jogsafe_map_style";
const mapStyleEl = document.getElementById("mapStyle");
let currentBase = null;

function applyMapStyle(key) {
    if (!MAP_STYLES[key]) key = "standard";

    if (currentBase) map.removeLayer(currentBase);

    currentBase = MAP_STYLES[key]().addTo(map);

    // The CSS uses this to darken only the Standard map in dark mode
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


// =====================================================
// PART 2B: PIN MULTIPLE STOPS ON YOUR RUN
// =====================================================

const plannerStatusEl = document.getElementById("plannerStatus");
const plannerResultEl = document.getElementById("plannerResult");
const paceInputEl = document.getElementById("paceInput");
const addPinButton = document.getElementById("addPinButton");
const loopCheckbox = document.getElementById("loopCheckbox");
const routePrefEl = document.getElementById("routePref");

const MAX_PINS = 10;

// The routing server may only snap a pin to a road within this distance
const SNAP_RADIUS = 300; // metres

let pins = [];            // all pin markers, in running order
let adding = false;       // true while clicking the map adds pins
let planLine = null;
let planKm = null;
let planKind = "";
let planClimb = null;     // total climb in metres (null if unknown)
let planProfile = "";     // which kind of roads were used
let planRequestId = 0;
let planPoints = [];      // the drawn road path, used by the live tracker

// Footpaths and roads first, then bike roads, then all roads
const ROUTE_SERVERS = [
    { name: "footpaths and roads",
      url: "https://routing.openstreetmap.de/routed-foot/route/v1/driving/" },
    { name: "bike-friendly roads",
      url: "https://routing.openstreetmap.de/routed-bike/route/v1/driving/" },
    { name: "all roads",
      url: "https://routing.openstreetmap.de/routed-car/route/v1/driving/" }
];


// PIN ICONS (first = blue, last = red, middle = teal)
function pinIcon(index, total) {
    const type =
        index === 0 ? "start" :
        index === total - 1 ? "dest" : "mid";

    return L.divIcon({
        className: "",
        html: `<div class="pin ${type}">${index + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
    });
}

function refreshPinIcons() {
    pins.forEach((pin, i) => pin.setIcon(pinIcon(i, pins.length)));
}


// REMOVE A PIN
function removePin(pin) {
    map.removeLayer(pin);
    pins = pins.filter(p => p !== pin);

    refreshPinIcons();
    updatePlan();
}

function removePopup(pin) {
    const box = document.createElement("div");

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Remove this pin";
    button.addEventListener("click", () => removePin(pin));

    box.append(button);
    return box;
}


// ADD A PIN (update = false when loading many pins at once)
function addPin(latlng, update = true) {
    if (pins.length >= MAX_PINS) {
        plannerStatusEl.textContent =
            `You can place up to ${MAX_PINS} pins. Remove one to add another.`;
        return;
    }

    const pin = L.marker(latlng, {
        icon: pinIcon(pins.length, pins.length + 1),
        draggable: true
    }).addTo(map);

    pin.bindPopup(removePopup(pin));
    pin.on("dragend", updatePlan);

    pins.push(pin);

    if (update) {
        refreshPinIcons();
        updatePlan();
    }
}


// ADD-PINS MODE
function setAdding(on) {
    adding = on;

    map.getContainer().classList.toggle("picking", on);
    addPinButton.classList.toggle("mode-active", on);
    addPinButton.textContent = on ? "✔ Done adding" : "📍 Add pins";

    if (on) {
        plannerStatusEl.textContent =
            "Click the map to add pins. Click Done adding when finished.";
    } else {
        updatePlan();
    }
}

addPinButton.addEventListener("click", () => setAdding(!adding));

map.on("click", event => {
    if (adding) addPin(event.latlng);
});


// USE MY LOCATION AS A PIN
document.getElementById("myLocationButton")
    .addEventListener("click", () => {

        if (!navigator.geolocation) {
            plannerStatusEl.textContent =
                "Your browser does not support location.";
            return;
        }

        plannerStatusEl.textContent = "Finding your location...";

        navigator.geolocation.getCurrentPosition(
            position => {
                const latlng = L.latLng(
                    position.coords.latitude,
                    position.coords.longitude
                );

                addPin(latlng);
                map.setView(latlng, 15);
            },
            () => {
                plannerStatusEl.textContent =
                    "Could not get your location. Allow location access, or click the map instead.";
            }
        );
    });


// UNDO LAST PIN
document.getElementById("undoPinButton")
    .addEventListener("click", () => {
        if (pins.length > 0) removePin(pins[pins.length - 1]);
    });


loopCheckbox.addEventListener("change", updatePlan);


// SHOW DISTANCE AND ESTIMATED TIME
function formatDuration(totalMinutes) {
    const minutes = Math.round(totalMinutes);

    if (minutes < 60) return `${minutes} min`;

    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function showPlanResult() {
    plannerResultEl.replaceChildren();

    if (planKm === null) return;

    const pace = Number(paceInputEl.value) || 6;

    const box = document.createElement("div");
    box.className = "plan-result";

    const stops = document.createElement("p");
    stops.textContent =
        `${pins.length} pins` + (loopCheckbox.checked ? " (loop)" : "");

    const distance = document.createElement("p");
    distance.textContent =
        `Total distance: ${planKm.toFixed(2)} km (${planKind})`;

    const time = document.createElement("p");
    time.textContent =
        `Estimated jog time: ${formatDuration(planKm * pace)} at ${pace} min/km`;

    box.append(stops, distance, time);

    if (planClimb !== null) {
        const climb = document.createElement("p");
        climb.textContent = `Estimated climb: ${Math.round(planClimb)} m`;
        box.append(climb);
    }

    const note = document.createElement("p");
    note.className = "small";
    note.textContent = planKind === "straight lines"
        ? "Straight lines only. They do not follow roads."
        : `Uses ${planProfile}. Climb is a rough estimate from coarse elevation data. ` +
          "Check traffic, sidewalks and one-way roads yourself before running.";

    box.append(note);
    plannerResultEl.append(box);
}

paceInputEl.addEventListener("input", showPlanResult);


// ---------- EASIEST ROUTE HELPERS ----------

// Ask the routing server for a leg, with up to 3 alternatives.
// The pins may only snap to a road within SNAP_RADIUS metres; if no road
// is that close the server returns an error and the next server is tried.
async function fetchLeg(a, b, server) {
    const url =
        `${server.url}${a.lng},${a.lat};${b.lng},${b.lat}` +
        `?overview=full&geometries=geojson&alternatives=3` +
        `&radiuses=${SNAP_RADIUS};${SNAP_RADIUS}`;

    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();

    if (!data.routes?.length) throw new Error("No route found");

    return data.routes;
}

// Keep only some evenly spaced points of a path
function samplePoints(coords, max) {
    if (coords.length <= max) return coords;

    const out = [];

    for (let i = 0; i < max; i++) {
        out.push(coords[Math.round(i * (coords.length - 1) / (max - 1))]);
    }

    return out;
}

// Elevation in metres for a list of [lng, lat] points (free, no key)
async function getElevations(points) {
    const chunks = [];

    for (let i = 0; i < points.length; i += 100) {
        chunks.push(points.slice(i, i + 100));
    }

    const results = await Promise.all(chunks.map(async chunk => {
        const url = new URL("https://api.open-meteo.com/v1/elevation");

        url.searchParams.set("latitude",
            chunk.map(p => p[1].toFixed(5)).join(","));
        url.searchParams.set("longitude",
            chunk.map(p => p[0].toFixed(5)).join(","));

        const response = await fetch(url, { signal: AbortSignal.timeout(8000) });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();

        if (!Array.isArray(data.elevation) ||
            data.elevation.length !== chunk.length) {
            throw new Error("Bad elevation data");
        }

        return data.elevation;
    }));

    return results.flat();
}

// Total uphill metres
function climbOf(elevations) {
    let up = 0;

    for (let i = 1; i < elevations.length; i++) {
        const diff = elevations[i] - elevations[i - 1];
        if (diff > 0) up += diff;
    }

    return up;
}

// For each leg, choose the alternative with the least effort
async function pickEasiest(legs, preference) {
    const firstOnly = legs.map(alts => ({ route: alts[0], climb: null }));

    if (preference === "shortest") return firstOnly;

    const samples = [];
    const index = [];

    legs.forEach((alts, li) => {
        alts.forEach((route, ai) => {
            const pts = samplePoints(route.geometry.coordinates, 12);
            index.push({ li, ai, start: samples.length, count: pts.length });
            samples.push(...pts);
        });
    });

    let elevations;

    try {
        elevations = await getElevations(samples);
    } catch (error) {
        console.error(error);
        return firstOnly;   // no elevation data, so use the default path
    }

    const best = legs.map(() => null);

    index.forEach(({ li, ai, start, count }) => {
        const route = legs[li][ai];
        const climb = climbOf(elevations.slice(start, start + count));

        // 100 m of climbing counts like 1 extra km
        const effort = route.distance / 1000 + climb / 100;

        if (!best[li] || effort < best[li].effort) {
            best[li] = { route, climb, effort };
        }
    });

    return best;
}

// Try footpaths, then bike roads, then all roads
async function findPath(stops) {
    let lastError;

    for (const server of ROUTE_SERVERS) {
        try {
            const legs = await Promise.all(
                stops.slice(1).map((stop, i) => fetchLeg(stops[i], stop, server))
            );

            const picked = await pickEasiest(legs, routePrefEl.value);

            let points = [];
            let meters = 0;
            let climb = 0;
            let climbKnown = true;

            picked.forEach((leg, i) => {
                const coords = leg.route.geometry.coordinates
                    .map(([lng, lat]) => [lat, lng]);

                points = points.concat(i === 0 ? coords : coords.slice(1));
                meters += leg.route.distance;

                if (leg.climb === null) climbKnown = false;
                else climb += leg.climb;
            });

            return {
                points,
                km: meters / 1000,
                climb: climbKnown ? climb : null,
                profile: server.name
            };

        } catch (error) {
            console.error(`${server.name} failed:`, error);
            lastError = error;
        }
    }

    throw lastError;
}

routePrefEl.addEventListener("change", () => updatePlan());


// DRAW THE ROUTE THROUGH ALL PINS
// SAVE THE DESTINATION SO weather.html CAN USE IT
function rememberPlan() {
    try {
        if (pins.length === 0) {
            localStorage.removeItem("jogsafe_last_plan");
            return;
        }

        const p = pins[pins.length - 1].getLatLng();

        localStorage.setItem("jogsafe_last_plan", JSON.stringify({
            lat: p.lat,
            lng: p.lng,
            km: planKm,
            pace: Number(paceInputEl.value) || 6,
            pins: pins.length
        }));
    } catch {
        // Storage may be blocked; the Weather page just won't see the route
    }
}

paceInputEl.addEventListener("input", rememberPlan);


async function updatePlan() {

    // Cancel any older request right away, so it can never draw a stale route
    const requestId = ++planRequestId;

    if (planLine) {
        map.removeLayer(planLine);
        planLine = null;
    }

    planKm = null;
    planClimb = null;
    planPoints = [];
    showPlanResult();
    rememberPlan();

    if (pins.length === 0) {
        if (!adding) plannerStatusEl.textContent = "No pins placed yet.";
        return;
    }

    if (pins.length === 1) {
        plannerStatusEl.textContent =
            "1 pin placed. Add at least one more to see a route.";
        return;
    }

    const stops = pins.map(pin => pin.getLatLng());

    if (loopCheckbox.checked) stops.push(stops[0]);

    let points = stops;
    let km = 0;
    let kind = "straight lines";
    let climb = null;
    let profile = "";

    for (let i = 1; i < stops.length; i++) {
        km += map.distance(stops[i - 1], stops[i]) / 1000;
    }

    plannerStatusEl.textContent = "Finding a path through your pins...";

    try {
        const found = await findPath(stops);

        points = found.points;
        km = found.km;
        climb = found.climb;
        profile = found.profile;
        kind = "road path";

    } catch (error) {
        console.error(error);
        // Falls back to the straight lines set above
    }

    // Ignore this result if the pins changed while we waited
    if (requestId !== planRequestId) return;

    const mainLine = L.polyline(points, {
        color: "#0b5fff",
        weight: 5,
        opacity: 0.85,
        dashArray: kind === "straight lines" ? "8 8" : null
    });

    const layers = [mainLine];

    // Short dashed connectors from the pins to where the path snapped to the road
    if (kind === "road path") {
        const dash = { color: "#0b5fff", weight: 3, opacity: 0.7, dashArray: "4 8" };

        layers.push(
            L.polyline([stops[0], points[0]], dash),
            L.polyline([points[points.length - 1], stops[stops.length - 1]], dash)
        );
    }

    planLine = L.featureGroup(layers).addTo(map);
    planPoints = kind === "road path" ? points : [];

    // Don't move the map while the person is clicking pins or running
    if (!adding && trackState === "idle") {
        map.fitBounds(planLine.getBounds(), { padding: [40, 40] });
    }

    planKm = km;
    planKind = kind;
    planClimb = climb;
    planProfile = profile;
    rememberPlan();

    plannerStatusEl.textContent =
        kind === "road path"
            ? "Path found."
            : "Could not load a road path, so straight lines are shown.";

    showPlanResult();
}


// REMOVE ALL PINS
function clearAllPins() {
    planRequestId++;

    pins.forEach(pin => map.removeLayer(pin));
    pins = [];

    if (planLine) map.removeLayer(planLine);
    planLine = null;
    planKm = null;
    planClimb = null;
    planPoints = [];
    rememberPlan();
}

// CLEAR BUTTON
document.getElementById("clearPlanButton")
    .addEventListener("click", () => {
        clearAllPins();
        setAdding(false);
        plannerResultEl.replaceChildren();
        plannerStatusEl.textContent = "No pins placed yet.";
    });


// =====================================================
// PART 2D: SAVED ROUTES
// =====================================================

const routeNameEl = document.getElementById("routeName");
const saveStatusEl = document.getElementById("saveStatus");
const savedListEl = document.getElementById("savedList");

const MAX_SAVED = 20;


// Each account keeps its own saved routes
function savedKey() {
    const session = getSession();
    return session ? `jogsafe_saved_${session.email}` : null;
}

function getSavedRoutes() {
    const key = savedKey();
    if (!key) return [];

    try {
        const list = JSON.parse(localStorage.getItem(key));

        return Array.isArray(list)
            ? list.filter(r => r && Array.isArray(r.pins))
            : [];
    } catch {
        return [];
    }
}

function storeSavedRoutes(list) {
    const key = savedKey();
    if (!key) return false;

    try {
        localStorage.setItem(key, JSON.stringify(list));
        return true;
    } catch {
        return false;
    }
}


// SAVE THE CURRENT PINS
document.getElementById("saveRouteButton")
    .addEventListener("click", () => {

        if (pins.length < 2) {
            saveStatusEl.textContent =
                "Place at least 2 pins on the map first.";
            return;
        }

        const saved = getSavedRoutes();

        if (saved.length >= MAX_SAVED) {
            saveStatusEl.textContent =
                `You can save up to ${MAX_SAVED} routes. Delete one first.`;
            return;
        }

        const name =
            routeNameEl.value.trim() || `My route ${saved.length + 1}`;

        saved.push({
            id: Date.now(),
            name,
            loop: loopCheckbox.checked,
            km: planKm,
            kind: planKind,
            pins: pins.map(pin => {
                const p = pin.getLatLng();
                return [p.lat, p.lng];
            }),
            savedAt: new Date().toLocaleDateString()
        });

        if (!storeSavedRoutes(saved)) {
            saveStatusEl.textContent =
                "Could not save. Your browser may be blocking storage.";
            return;
        }

        routeNameEl.value = "";
        saveStatusEl.textContent = `Saved "${name}".`;
        renderSavedRoutes();
    });


// LOAD A SAVED ROUTE BACK ONTO THE MAP
function loadSavedRoute(route) {
    setAdding(false);
    clearAllPins();

    loopCheckbox.checked = route.loop;

    route.pins.forEach(([lat, lng]) => addPin(L.latLng(lat, lng), false));

    refreshPinIcons();
    updatePlan();

    saveStatusEl.textContent = `Loaded "${route.name}".`;
}


// DELETE A SAVED ROUTE
function deleteSavedRoute(id) {
    storeSavedRoutes(getSavedRoutes().filter(r => r.id !== id));
    saveStatusEl.textContent = "Route deleted.";
    renderSavedRoutes();
}


// SHOW THE LIST
function renderSavedRoutes() {
    savedListEl.replaceChildren();

    const saved = getSavedRoutes();

    if (saved.length === 0) {
        const empty = document.createElement("p");
        empty.className = "small";
        empty.textContent = "No saved routes yet.";
        savedListEl.append(empty);
        return;
    }

    saved.forEach(route => {
        const item = document.createElement("div");
        item.className = "saved-item";

        const info = document.createElement("div");

        const name = document.createElement("strong");
        name.textContent = route.name;

        const meta = document.createElement("p");
        meta.className = "small";

        const km = typeof route.km === "number"
            ? `${route.km.toFixed(2)} km · ` : "";

        meta.textContent =
            `${km}${route.pins.length} pins` +
            (route.loop ? " · loop" : "") +
            ` · ${route.savedAt}`;

        info.append(name, meta);

        const actions = document.createElement("div");
        actions.className = "saved-actions";

        const loadButton = document.createElement("button");
        loadButton.type = "button";
        loadButton.textContent = "Load";
        loadButton.addEventListener("click", () => loadSavedRoute(route));

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "secondary";
        deleteButton.textContent = "Delete";
        deleteButton.setAttribute("aria-label", `Delete ${route.name}`);
        deleteButton.addEventListener("click", () => deleteSavedRoute(route.id));

        actions.append(loadButton, deleteButton);
        item.append(info, actions);
        savedListEl.append(item);
    });
}


// =====================================================
// PART 2E: LIVE TRACKER (like Strava / Google Maps)
// =====================================================

const MAX_ACCURACY = 35;    // metres: ignore GPS fixes less accurate than this
const MIN_STEP = 4;         // metres: ignore smaller moves (GPS jitter)
const MAX_SPEED = 12;       // m/s: ignore impossible jumps for a jogger
const OFF_ROUTE = 80;       // metres away from the guide line = off route
const ARRIVE_RADIUS = 25;   // metres from the destination = arrived
const MAX_RUNS = 30;

const trackStartButton = document.getElementById("trackStartButton");
const trackPauseButton = document.getElementById("trackPauseButton");
const trackFinishButton = document.getElementById("trackFinishButton");
const trackStatusEl = document.getElementById("trackStatus");
const guideModeEl = document.getElementById("guideMode");
const guideInfoEl = document.getElementById("guideInfo");
const voiceCheckbox = document.getElementById("voiceCheckbox");
const runSummaryEl = document.getElementById("runSummary");
const runListEl = document.getElementById("runList");
const trainingEl = document.getElementById("trainingLog");
const trackHud = document.getElementById("trackHud");
const hudLeft = document.getElementById("hudLeft");
const liveButton = document.getElementById("liveButton");

let trackState = "idle";     // idle | running | paused
let watchId = null;
let wakeLock = null;
let timerId = null;

let trackPoints = [];        // [lat, lng] of the path you actually ran
let trackMeters = 0;
let trackGain = 0;
let refAlt = null;
let lastFix = null;          // { ll, t }
let recent = [];             // { t, m } for the current pace
let startedAt = 0;
let pausedAt = 0;
let pausedTotal = 0;
let endedAt = 0;

let followMe = true;
let lastKnown = null;
let meMarker = null;
let meCircle = null;
let trailLine = null;

let guidePoints = [];
let guideCum = [];
let guideIdx = 0;
let guideLine = null;
let guideRequestId = 0;
let needGuide = false;
let arrived = false;
let lastReroute = 0;
let nextVoiceKm = 1;
let splitTimes = [];        // elapsed seconds when each full km was reached
let finishedRun = null;


// ---------- SMALL HELPERS ----------

const pad2 = n => String(n).padStart(2, "0");

function formatClock(totalSec) {
    const s = Math.max(0, Math.round(totalSec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);

    return h > 0
        ? `${h}:${pad2(m)}:${pad2(s % 60)}`
        : `${pad2(m)}:${pad2(s % 60)}`;
}

function formatPace(secPerKm) {
    if (!isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return "--:--";

    let m = Math.floor(secPerKm / 60);
    let s = Math.round(secPerKm % 60);

    if (s === 60) { m += 1; s = 0; }

    return `${m}:${pad2(s)}`;
}

function setStat(name, text) {
    document.querySelectorAll(`[data-stat="${name}"]`)
        .forEach(el => { el.textContent = text; });
}

function speak(text) {
    if (!voiceCheckbox.checked || !("speechSynthesis" in window)) return;

    try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    } catch {
        // Voice is optional
    }
}

function elapsedSec() {
    if (!startedAt) return 0;

    const end =
        trackState === "running" ? Date.now() :
        trackState === "paused" ? pausedAt : endedAt;

    return Math.max(0, (end - startedAt - pausedTotal) / 1000);
}


// ---------- SCREEN STAYS ON WHILE RUNNING ----------

async function keepAwake() {
    try {
        if ("wakeLock" in navigator) {
            wakeLock = await navigator.wakeLock.request("screen");
        }
    } catch {
        // Not supported or blocked; tracking still works
    }
}

function releaseAwake() {
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && trackState === "running") {
        keepAwake();
    }
});


// ---------- YOUR POSITION ON THE MAP ----------

function drawMe(ll, accuracy) {
    if (!meMarker) {
        meMarker = L.marker(ll, {
            icon: L.divIcon({
                className: "",
                html: '<div class="me-dot"></div>',
                iconSize: [22, 22],
                iconAnchor: [11, 11]
            }),
            zIndexOffset: 1000,
            interactive: false
        }).addTo(map);

        meCircle = L.circle(ll, {
            radius: accuracy || 20,
            color: "#1a73e8",
            weight: 1,
            fillOpacity: 0.12,
            interactive: false
        }).addTo(map);
    } else {
        meMarker.setLatLng(ll);
        meCircle.setLatLng(ll);
        meCircle.setRadius(accuracy || 20);
    }
}

function removeMe() {
    if (meMarker) map.removeLayer(meMarker);
    if (meCircle) map.removeLayer(meCircle);
    meMarker = null;
    meCircle = null;
    lastKnown = null;
}

function updateLiveButton() {
    const tracking = trackState !== "idle";

    liveButton.textContent = tracking
        ? (followMe ? "🧭 Following" : "🧭 Follow me")
        : (watchId !== null ? "📡 Live: on" : "📡 Live location");

    liveButton.classList.toggle("mode-active",
        tracking ? followMe : watchId !== null);
}

// The map stops following you as soon as you drag it
map.on("dragstart", () => {
    if (followMe && watchId !== null) {
        followMe = false;
        updateLiveButton();
    }
});

liveButton.addEventListener("click", () => {
    if (trackState !== "idle") {
        followMe = !followMe;
        if (followMe && lastKnown) map.setView(lastKnown, Math.max(map.getZoom(), 16));
        updateLiveButton();
        return;
    }

    if (watchId !== null) {
        stopWatch();
        removeMe();
    } else {
        followMe = true;
        trackStatusEl.textContent = "Finding your location...";
        startWatch();
    }

    updateLiveButton();
});


// ---------- GPS WATCH ----------

function startWatch() {
    if (watchId !== null) return;

    if (!navigator.geolocation) {
        trackStatusEl.textContent = "Your browser does not support location.";
        return;
    }

    watchId = navigator.geolocation.watchPosition(onFix, onFixError, {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000
    });
}

function stopWatch() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
}

function onFixError(error) {
    console.error(error);

    if (error.code === 1) {
        trackStatusEl.textContent =
            "Location permission denied. Allow location for this site in your browser settings, then try again.";
        abortRun();
    } else if (error.code === 2) {
        trackStatusEl.textContent =
            "Your position is unavailable. Check that GPS / location is turned on.";
    } else {
        trackStatusEl.textContent = "Waiting for a GPS signal...";
    }
}

function onFix(position) {
    const c = position.coords;
    const ll = L.latLng(c.latitude, c.longitude);

    lastKnown = ll;
    drawMe(ll, c.accuracy);

    if (followMe) {
        map.setView(ll, Math.max(map.getZoom(), 16), { animate: true });
    }

    if (trackState === "idle") {
        trackStatusEl.textContent =
            `Live location on (accuracy about ${Math.round(c.accuracy)} m).`;
        return;
    }

    // First good fix: build the route from where you really are
    if (needGuide && c.accuracy <= MAX_ACCURACY) {
        needGuide = false;
        buildGuide(ll);
    }

    if (trackState !== "running") {
        updateGuide(ll);
        return;
    }

    if (c.accuracy > MAX_ACCURACY) {
        trackStatusEl.textContent =
            `Weak GPS signal (±${Math.round(c.accuracy)} m). Waiting for a better fix...`;
        return;
    }

    trackStatusEl.textContent =
        `Tracking... GPS accuracy about ${Math.round(c.accuracy)} m.`;

    const now = position.timestamp || Date.now();

    if (lastFix) {
        const d = map.distance(lastFix.ll, ll);
        const dt = (now - lastFix.t) / 1000;

        if (d < MIN_STEP) return;                       // standing still
        if (dt > 0 && d / dt > MAX_SPEED) return;       // GPS jump

        trackMeters += d;
    }

    // Climb from GPS altitude, ignoring changes smaller than 3 m
    if (typeof c.altitude === "number") {
        if (refAlt === null) {
            refAlt = c.altitude;
        } else if (c.altitude - refAlt >= 3) {
            trackGain += c.altitude - refAlt;
            refAlt = c.altitude;
        } else if (refAlt - c.altitude >= 3) {
            refAlt = c.altitude;
        }
    }

    lastFix = { ll, t: now };
    trackPoints.push([ll.lat, ll.lng]);
    trailLine.addLatLng(ll);

    recent.push({ t: now, m: trackMeters });
    while (recent.length > 2 && now - recent[0].t > 30000) recent.shift();

    // Voice update at every full kilometre
    while (trackMeters >= nextVoiceKm * 1000) {
        const sec = elapsedSec();
        const pace = sec / (trackMeters / 1000);

        splitTimes.push(sec);

        speak(
            `${nextVoiceKm} kilometer${nextVoiceKm > 1 ? "s" : ""} done. ` +
            `Time ${Math.floor(sec / 60)} minutes. ` +
            `Average pace ${Math.floor(pace / 60)} minutes ` +
            `${Math.round(pace % 60)} seconds per kilometer.`
        );

        nextVoiceKm++;
    }

    updateStats();
    updateGuide(ll);
}


// ---------- LIVE NUMBERS ----------

function updateStats() {
    const sec = elapsedSec();
    const km = trackMeters / 1000;

    setStat("time", formatClock(sec));
    setStat("distance", km.toFixed(2));
    setStat("avgpace", km > 0.01 ? formatPace(sec / km) : "--:--");
    setStat("climb", Math.round(trackGain));

    let current = "--:--";

    if (recent.length >= 2) {
        const a = recent[0];
        const b = recent[recent.length - 1];
        const meters = b.m - a.m;
        const seconds = (b.t - a.t) / 1000;

        if (meters >= 10 && seconds > 0) {
            current = formatPace(seconds / (meters / 1000));
        }
    }

    setStat("pace", current);
}


// ---------- GUIDE LINE (route to the destination) ----------

function clearGuide() {
    guideRequestId++;

    if (guideLine) map.removeLayer(guideLine);
    guideLine = null;
    guidePoints = [];
    guideCum = [];
    guideIdx = 0;
    arrived = false;

    guideInfoEl.classList.add("hidden");
    hudLeft.classList.add("hidden");
    setStat("remaining", "--");
}

function setGuide(points, draw) {
    if (guideLine) map.removeLayer(guideLine);
    guideLine = null;

    guidePoints = points;
    guideIdx = 0;
    arrived = false;
    guideCum = [0];

    for (let k = 1; k < points.length; k++) {
        guideCum[k] = guideCum[k - 1] +
            map.distance(L.latLng(points[k - 1]), L.latLng(points[k]));
    }

    if (draw && points.length > 1) {
        guideLine = L.polyline(points, {
            color: "#8a3ffc",
            weight: 5,
            opacity: 0.8
        }).addTo(map);

        if (trailLine) trailLine.bringToFront();
    }
}

async function buildGuide(from, fixedPoints) {
    const myId = ++guideRequestId;
    const mode = guideModeEl.value;

    let points = [];

    if (mode === "planned") {
        points = (fixedPoints ?? planPoints).slice();

    } else if (mode === "destination" && pins.length > 0) {
        const dest = pins[pins.length - 1].getLatLng();

        guideInfoEl.className = "verdict warn";
        guideInfoEl.textContent = "Finding a route to your destination...";

        try {
            points = (await findPath([from, dest])).points;
        } catch (error) {
            console.error(error);
            points = [[from.lat, from.lng], [dest.lat, dest.lng]];
        }
    }

    if (myId !== guideRequestId) return;   // a newer request replaced this one

    if (points.length < 2) {
        guideInfoEl.classList.add("hidden");
        return;
    }

    setGuide(points, mode === "destination");
    if (lastKnown) updateGuide(lastKnown);
}

function closestGuideVertex(ll, lo, hi) {
    let best = lo;
    let bestDist = Infinity;

    for (let i = lo; i <= hi; i++) {
        const d = map.distance(ll, L.latLng(guidePoints[i]));

        if (d < bestDist) {
            bestDist = d;
            best = i;
        }
    }

    return { index: best, dist: bestDist };
}

function updateGuide(ll) {
    if (guidePoints.length < 2) return;

    const last = guidePoints.length - 1;

    let found = closestGuideVertex(
        ll, Math.max(0, guideIdx - 10), Math.min(last, guideIdx + 150));

    // Far from the nearby part of the line: search the whole line
    if (found.dist > OFF_ROUTE) found = closestGuideVertex(ll, 0, last);

    guideIdx = found.index;

    const remaining = Math.max(0, guideCum[last] - guideCum[guideIdx]);
    const toEnd = map.distance(ll, L.latLng(guidePoints[last]));

    setStat("remaining", (remaining / 1000).toFixed(2));
    hudLeft.classList.remove("hidden");
    guideInfoEl.classList.remove("hidden");

    if (toEnd <= ARRIVE_RADIUS && trackState === "running") {
        if (!arrived) {
            arrived = true;
            if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
            speak("You have arrived at your destination.");
        }

        guideInfoEl.className = "verdict good";
        guideInfoEl.textContent =
            "🏁 You have arrived! Press Finish to save your run.";
        return;
    }

    if (found.dist > OFF_ROUTE) {
        guideInfoEl.className = "verdict warn";
        guideInfoEl.textContent =
            `⚠️ You are ${Math.round(found.dist)} m off the route.`;

        // Destination mode finds a new route automatically
        if (guideModeEl.value === "destination" &&
            trackState === "running" &&
            Date.now() - lastReroute > 30000) {

            lastReroute = Date.now();
            guideInfoEl.textContent += " Finding a new route...";
            buildGuide(ll);
        }

        return;
    }

    const km = trackMeters / 1000;
    const paceMin = (elapsedSec() > 60 && km > 0.1)
        ? elapsedSec() / 60 / km
        : (Number(paceInputEl.value) || 6);

    guideInfoEl.className = "verdict good";
    guideInfoEl.textContent =
        `📍 ${(remaining / 1000).toFixed(2)} km to go · about ` +
        `${formatDuration(remaining / 1000 * paceMin)} left`;
}


// ---------- START / PAUSE / FINISH ----------

function setTrackUI() {
    const idle = trackState === "idle";

    trackStartButton.classList.toggle("hidden", !idle);
    trackPauseButton.classList.toggle("hidden", idle);
    trackFinishButton.classList.toggle("hidden", idle);
    trackPauseButton.textContent =
        trackState === "paused" ? "▶ Resume" : "⏸ Pause";

    guideModeEl.disabled = !idle;
    trackHud.classList.toggle("hidden", idle);

    updateLiveButton();
}

function clearTrackLayers() {
    if (trailLine) map.removeLayer(trailLine);
    trailLine = null;
    clearGuide();
}

function resetTrackData() {
    trackPoints = [];
    trackMeters = 0;
    trackGain = 0;
    refAlt = null;
    lastFix = null;
    recent = [];
    startedAt = 0;
    pausedAt = 0;
    pausedTotal = 0;
    endedAt = 0;
    nextVoiceKm = 1;
    splitTimes = [];
    finishedRun = null;

    runSummaryEl.classList.add("hidden");
    runSummaryEl.replaceChildren();

    setStat("time", "00:00");
    setStat("distance", "0.00");
    setStat("pace", "--:--");
    setStat("avgpace", "--:--");
    setStat("climb", "0");
    setStat("remaining", "--");
}

function startRun() {
    if (!navigator.geolocation) {
        trackStatusEl.textContent = "Your browser does not support location.";
        return;
    }

    const mode = guideModeEl.value;

    if (mode === "destination" && pins.length === 0) {
        trackStatusEl.textContent =
            "Place a destination pin on the Plan tab first, or choose Free run.";
        return;
    }

    if (mode === "planned" && planPoints.length < 2) {
        trackStatusEl.textContent =
            "Plan a route with at least 2 pins on the Plan tab first (wait for \"Path found\").";
        return;
    }

    // Copy the planned path now: leaving "add pins" mode re-plans the route
    const plannedPoints = planPoints.slice();

    clearTrackLayers();
    resetTrackData();
    if (adding) setAdding(false);

    trackState = "running";
    startedAt = Date.now();
    followMe = true;
    needGuide = mode !== "none";

    trailLine = L.polyline([], {
        color: "#ff5a1f",
        weight: 6,
        opacity: 0.95
    }).addTo(map);

    // Guide for "planned" mode can be shown right away
    if (mode === "planned") {
        needGuide = false;
        buildGuide(lastKnown ?? L.latLng(plannedPoints[0]), plannedPoints);
    }

    startWatch();
    keepAwake();

    clearInterval(timerId);
    timerId = setInterval(updateStats, 1000);

    trackStatusEl.textContent = "Starting... waiting for a GPS signal.";
    setTrackUI();
    updateStats();
}

function pauseResume() {
    if (trackState === "running") {
        trackState = "paused";
        pausedAt = Date.now();
        trackStatusEl.textContent = "Paused. Press Resume to continue.";

    } else if (trackState === "paused") {
        pausedTotal += Date.now() - pausedAt;
        lastFix = null;          // do not count the distance moved while paused
        recent = [];
        trackState = "running";
        trackStatusEl.textContent = "Tracking...";
    }

    setTrackUI();
}

// Stop everything without saving anything
function abortRun() {
    clearInterval(timerId);
    timerId = null;
    stopWatch();
    releaseAwake();
    removeMe();
    clearTrackLayers();
    resetTrackData();

    trackState = "idle";
    needGuide = false;
    setTrackUI();
}

function finishRun() {
    if (trackState === "idle") return;

    endedAt = trackState === "paused" ? pausedAt : Date.now();

    const sec = elapsedSec();
    const km = trackMeters / 1000;

    clearInterval(timerId);
    timerId = null;
    stopWatch();
    releaseAwake();
    removeMe();

    trackState = "idle";
    setTrackUI();
    updateStats();

    if (trackMeters < 20) {
        trackStatusEl.textContent = "Run was too short to save.";
        clearTrackLayers();
        return;
    }

    finishedRun = {
        id: Date.now(),
        date: new Date().toLocaleString(),
        km,
        sec,
        gain: Math.round(trackGain),
        title: defaultRunTitle(),
        notes: "",
        splits: splitTimes.map((t, i) => t - (i === 0 ? 0 : splitTimes[i - 1])),
        points: trackPoints.slice()
    };

    if (trailLine) map.fitBounds(trailLine.getBounds(), { padding: [40, 40] });

    showRunSummary(finishedRun);
    trackStatusEl.textContent = "Run finished.";
}

function defaultRunTitle() {
    const hour = new Date().getHours();

    if (hour < 12) return "Morning run";
    if (hour < 17) return "Afternoon run";
    if (hour < 21) return "Evening run";
    return "Night run";
}

function showRunSummary(run) {
    runSummaryEl.replaceChildren();
    runSummaryEl.classList.remove("hidden");

    const heading = document.createElement("strong");
    heading.textContent = "🏁 Run finished";

    const line1 = document.createElement("p");
    line1.textContent =
        `${run.km.toFixed(2)} km in ${formatClock(run.sec)}`;

    const line2 = document.createElement("p");
    line2.textContent =
        `Average pace ${formatPace(run.sec / run.km)} min/km · climb ${run.gain} m`;

    runSummaryEl.append(heading, line1, line2);

    // Time for each full kilometre
    if (run.splits.length > 0) {
        const splits = document.createElement("p");
        splits.className = "small";
        splits.textContent = "Splits: " +
            run.splits.map((sec, i) => `km ${i + 1} ${formatPace(sec)}`).join(" · ");
        runSummaryEl.append(splits);
    }

    // Title and notes, like Strava's Finish screen
    const titleLabel = document.createElement("label");
    titleLabel.htmlFor = "runTitle";
    titleLabel.textContent = "Title";

    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.id = "runTitle";
    titleInput.maxLength = 40;
    titleInput.value = run.title;

    const notesLabel = document.createElement("label");
    notesLabel.htmlFor = "runNotes";
    notesLabel.textContent = "How did it feel?";

    const notesInput = document.createElement("textarea");
    notesInput.id = "runNotes";
    notesInput.rows = 2;
    notesInput.maxLength = 200;
    notesInput.placeholder = "Add notes about your run";

    const buttons = document.createElement("div");
    buttons.className = "saved-actions";
    buttons.style.marginTop = "10px";

    const save = document.createElement("button");
    save.type = "button";
    save.textContent = "💾 Save run";
    save.addEventListener("click", () => {
        run.title = titleInput.value.trim() || defaultRunTitle();
        run.notes = notesInput.value.trim();

        if (saveRun(run)) {
            runSummaryEl.classList.add("hidden");
            trackStatusEl.textContent = `Saved "${run.title}".`;
        } else {
            trackStatusEl.textContent =
                "Could not save. Your browser may be blocking storage.";
        }
    });

    const discard = document.createElement("button");
    discard.type = "button";
    discard.className = "secondary";
    discard.textContent = "Discard";
    discard.addEventListener("click", () => {
        clearTrackLayers();
        resetTrackData();
        trackStatusEl.textContent = "Run discarded.";
    });

    buttons.append(save, discard);
    runSummaryEl.append(titleLabel, titleInput, notesLabel, notesInput, buttons);
}

trackStartButton.addEventListener("click", startRun);
trackPauseButton.addEventListener("click", pauseResume);
trackFinishButton.addEventListener("click", finishRun);

// Logging out stops any run that is in progress
document.getElementById("logoutButton")
    .addEventListener("click", () => {
        abortRun();
        stopWatch();
        updateLiveButton();
    });


// ---------- RUN HISTORY (saved on this device, per account) ----------

function runsKey() {
    const session = getSession();
    return session ? `jogsafe_runs_${session.email}` : null;
}

function getRuns() {
    const key = runsKey();
    if (!key) return [];

    try {
        const list = JSON.parse(localStorage.getItem(key));

        return Array.isArray(list)
            ? list.filter(r => r && typeof r.km === "number" &&
                typeof r.sec === "number" && Array.isArray(r.points))
            : [];
    } catch {
        return [];
    }
}

function storeRuns(list) {
    const key = runsKey();
    if (!key) return false;

    try {
        localStorage.setItem(key, JSON.stringify(list));
        return true;
    } catch {
        return false;
    }
}

function saveRun(run) {
    const runs = getRuns();

    runs.unshift(run);
    if (runs.length > MAX_RUNS) runs.length = MAX_RUNS;

    const ok = storeRuns(runs);
    if (ok) renderRuns();

    return ok;
}

function viewRun(run) {
    if (trackState !== "idle") {
        trackStatusEl.textContent = "Finish your current run first.";
        return;
    }

    clearTrackLayers();

    trailLine = L.polyline(run.points, {
        color: "#ff5a1f",
        weight: 6,
        opacity: 0.95
    }).addTo(map);

    map.fitBounds(trailLine.getBounds(), { padding: [40, 40] });
    trackStatusEl.textContent = `Showing "${run.date}".`;
}

// ---------- TRAINING LOG (totals and personal bests) ----------

function startOfWeek(date) {
    const d = new Date(date);

    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));   // weeks start on Monday

    return d.getTime();
}

function renderTraining() {
    trainingEl.replaceChildren();

    const runs = getRuns();

    if (runs.length === 0) {
        const empty = document.createElement("p");
        empty.className = "small";
        empty.textContent =
            "Save a run to see your weekly totals and personal bests.";
        trainingEl.append(empty);
        return;
    }

    const now = new Date();
    const weekStart = startOfWeek(now);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const periods = [
        ["This week", runs.filter(r => r.id >= weekStart)],
        ["This month", runs.filter(r => r.id >= monthStart)],
        ["All time", runs]
    ];

    // TOTALS TABLE
    const wrap = document.createElement("div");
    wrap.className = "table-scroll";

    const table = document.createElement("table");
    table.className = "forecast-table";

    const head = document.createElement("tr");

    ["", "Runs", "Distance", "Time", "Avg pace"].forEach(label => {
        const th = document.createElement("th");
        th.textContent = label;
        head.append(th);
    });

    table.append(head);

    periods.forEach(([label, list]) => {
        const km = list.reduce((sum, r) => sum + r.km, 0);
        const sec = list.reduce((sum, r) => sum + r.sec, 0);

        const row = document.createElement("tr");

        [
            label,
            String(list.length),
            `${km.toFixed(1)} km`,
            formatClock(sec),
            km > 0 ? formatPace(sec / km) : "--:--"
        ].forEach((value, i) => {
            const cell = document.createElement(i === 0 ? "th" : "td");
            cell.textContent = value;
            row.append(cell);
        });

        table.append(row);
    });

    wrap.append(table);
    trainingEl.append(wrap);

    // PERSONAL BESTS
    const best = (list, score) =>
        list.reduce((top, r) => (top === null || score(r) > score(top) ? r : top), null);

    const day = run => new Date(run.id).toLocaleDateString();

    const longest = best(runs, r => r.km);
    const longestTime = best(runs, r => r.sec);
    const climb = best(runs, r => r.gain ?? 0);
    const fastest = best(runs.filter(r => r.km >= 1), r => -(r.sec / r.km));

    // Fastest single kilometre from the saved splits
    let fastestKm = null;

    runs.forEach(run => {
        (run.splits ?? []).forEach(sec => {
            if (!fastestKm || sec < fastestKm.sec) fastestKm = { sec, run };
        });
    });

    const bests = document.createElement("div");
    bests.className = "bests";

    const title = document.createElement("strong");
    title.textContent = "🏆 Personal bests";
    bests.append(title);

    const items = [
        longest && `Longest run: ${longest.km.toFixed(2)} km (${day(longest)})`,
        longestTime && `Longest time: ${formatClock(longestTime.sec)} (${day(longestTime)})`,
        fastest && `Fastest average pace: ${formatPace(fastest.sec / fastest.km)} min/km (${day(fastest)})`,
        fastestKm && `Fastest 1 km: ${formatPace(fastestKm.sec)} (${day(fastestKm.run)})`,
        climb && climb.gain > 0 && `Most climb: ${climb.gain} m (${day(climb)})`
    ].filter(Boolean);

    items.forEach(text => {
        const p = document.createElement("p");
        p.className = "small";
        p.textContent = text;
        bests.append(p);
    });

    trainingEl.append(bests);
}


function renderRuns() {
    renderTraining();

    runListEl.replaceChildren();

    const runs = getRuns();

    if (runs.length === 0) {
        const empty = document.createElement("p");
        empty.className = "small";
        empty.textContent = "No saved runs yet.";
        runListEl.append(empty);
        return;
    }

    runs.forEach(run => {
        const item = document.createElement("div");
        item.className = "saved-item";

        const info = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = run.title
            ? run.title
            : `${run.km.toFixed(2)} km · ${formatClock(run.sec)}`;

        const meta = document.createElement("p");
        meta.className = "small";
        meta.textContent =
            (run.title ? `${run.km.toFixed(2)} km · ${formatClock(run.sec)} · ` : "") +
            `${formatPace(run.sec / run.km)} min/km · ${run.date}`;

        info.append(title, meta);

        if (run.notes) {
            const notes = document.createElement("p");
            notes.className = "small";
            notes.textContent = run.notes;
            info.append(notes);
        }

        const actions = document.createElement("div");
        actions.className = "saved-actions";

        const view = document.createElement("button");
        view.type = "button";
        view.textContent = "View";
        view.addEventListener("click", () => viewRun(run));

        const del = document.createElement("button");
        del.type = "button";
        del.className = "secondary";
        del.textContent = "Delete";
        del.setAttribute("aria-label", `Delete run ${run.date}`);
        del.addEventListener("click", () => {
            storeRuns(getRuns().filter(r => r.id !== run.id));
            renderRuns();
        });

        actions.append(view, del);
        item.append(info, actions);
        runListEl.append(item);
    });
}

setTrackUI();
renderRuns();


// =====================================================
// TABS + MAP TOOLBAR
// =====================================================

function openTab(id) {
    document.querySelectorAll(".tab").forEach(tab => {
        tab.classList.toggle("active", tab.dataset.tab === id);
    });

    document.querySelectorAll(".tab-panel").forEach(panel => {
        panel.classList.toggle("active", panel.id === id);
    });
}

document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => openTab(tab.dataset.tab));
});

// Pressing "Add pins" shows the Plan tab so you can see distance and time
addPinButton.addEventListener("click", () => openTab("planTab"));

// Clicking the toolbar must not drop a pin on the map underneath
L.DomEvent.disableClickPropagation(document.getElementById("mapToolbar"));


// =====================================================
// PART 3: START THE PAGE
// =====================================================

if (getSession()) {
    showApp();
} else {
    showAuthView("loginView");
}