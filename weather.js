const THEME_KEY = "jogsafe_theme";
const SESSION_KEY = "jogsafe_session";
const $ = id => document.getElementById(id);
const themeButton = $("themeButton");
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
    }
});
function readSession() {
    try {
        return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
        return null;
    }
}
const currentUser = readSession();
if (!currentUser) {
    location.replace("index.html");
} else {
    $("welcomeText").textContent = `Hi, ${currentUser.nickname}`;
}
$("logoutButton").addEventListener("click", () => {
    try {
        localStorage.removeItem(SESSION_KEY);
    } catch { 
    }
    location.href = "index.html";
});
