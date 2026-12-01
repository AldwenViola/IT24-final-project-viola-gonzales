// =====================================================
// REPORT PAGE (needs common.js loaded first)
// =====================================================

const REPORTS_KEY = "jogsafe_reports";
const MAX_REPORTS = 100;

const reportFormEl = $("reportForm");
const reportStatusEl = $("reportStatus");
const reportListEl = $("reportList");
const reportSubmitEl = $("reportSubmit");
const filterIssueEl = $("filterIssue");


// ---------- STORAGE ----------

function getReports() {
    try {
        const list = JSON.parse(localStorage.getItem(REPORTS_KEY));
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function storeReports(list) {
    try {
        localStorage.setItem(REPORTS_KEY, JSON.stringify(list));
        return true;
    } catch {
        return false;
    }
}


// ---------- GPS (optional) ----------

function getPosition() {
    return new Promise(resolve => {
        if (!navigator.geolocation) {
            resolve(null);
            return;
        }

        navigator.geolocation.getCurrentPosition(
            position => resolve({
                lat: Number(position.coords.latitude.toFixed(5)),
                lng: Number(position.coords.longitude.toFixed(5))
            }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
        );
    });
}


// ---------- SUBMIT ----------

reportFormEl.addEventListener("submit", async event => {
    event.preventDefault();

    const place = $("reportPlace").value.trim();
    const issue = $("issueType").value;
    const details = $("reportDetails").value.trim();

    if (!place || !issue) {
        reportStatusEl.textContent = "Please enter a place and choose an issue.";
        return;
    }

    reportSubmitEl.disabled = true;

    let gps = null;
    let gpsFailed = false;

    if ($("attachGps").checked) {
        reportStatusEl.textContent = "Getting your location...";
        gps = await getPosition();
        gpsFailed = gps === null;
    }

    const reports = getReports();

    reports.unshift({
        id: Date.now(),
        place,
        issue,
        details,
        gps,
        by: currentUser?.nickname ?? "Someone",
        email: currentUser?.email ?? "",
        submitted: new Date().toLocaleString()
    });

    if (reports.length > MAX_REPORTS) reports.length = MAX_REPORTS;

    if (!storeReports(reports)) {
        reportStatusEl.textContent =
            "Could not save. Your browser may be blocking storage.";
        reportSubmitEl.disabled = false;
        return;
    }

    reportStatusEl.textContent = gpsFailed
        ? "Report saved, but your location could not be attached."
        : "Report saved. Thank you!";

    $("reportPlace").value = "";
    $("issueType").value = "";
    $("reportDetails").value = "";
    $("attachGps").checked = false;

    reportSubmitEl.disabled = false;
    renderReports();
});


// ---------- LIST ----------

filterIssueEl.addEventListener("change", renderReports);

function renderReports() {
    reportListEl.replaceChildren();

    const filter = filterIssueEl.value;
    const reports = getReports()
        .filter(report => !filter || report.issue === filter);

    if (reports.length === 0) {
        const empty = document.createElement("p");
        empty.className = "small";
        empty.textContent = "No reports yet.";
        reportListEl.append(empty);
        return;
    }

    reports.forEach(report => {
        const item = document.createElement("div");
        item.className = "report-item";

        const top = document.createElement("div");
        top.className = "report-top";

        const tag = document.createElement("span");
        tag.className = "tag Poor";
        tag.textContent = report.issue;

        const place = document.createElement("strong");
        place.textContent = report.place;

        top.append(tag, place);
        item.append(top);

        if (report.details) {
            const details = document.createElement("p");
            details.textContent = report.details;
            item.append(details);
        }

        const meta = document.createElement("p");
        meta.className = "small";
        meta.textContent = `${report.by} · ${report.submitted}`;
        item.append(meta);

        if (report.gps) {
            const link = document.createElement("a");
            const { lat, lng } = report.gps;

            link.href =
                `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "📍 View on map";
            link.className = "map-link";
            item.append(link);
        }

        // Only the person who wrote a report can delete it
        if (currentUser && report.email === currentUser.email) {
            const del = document.createElement("button");
            del.type = "button";
            del.className = "secondary";
            del.textContent = "Delete";
            del.setAttribute("aria-label", `Delete report at ${report.place}`);
            del.addEventListener("click", () => {
                storeReports(getReports().filter(r => r.id !== report.id));
                renderReports();
            });
            item.append(del);
        }

        reportListEl.append(item);
    });
}

renderReports();