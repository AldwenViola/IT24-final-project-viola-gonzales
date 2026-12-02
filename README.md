# JogSafe: Jogging Route Condition and Weather Finder

Route planning, live run tracking, weather and hazard maps, and road issue reports for joggers, all in the browser.

## Problem

- Joggers use separate apps to plan a route, track a run and check the weather, so there is no single place to decide whether a route is safe to run.
- Road problems such as potholes, flooding and obstructions are not shared with other joggers, and weather hazards are hard to see on a map before heading out.

## Target Users

Joggers; Runners; Walkers; Fitness Beginners

## Solution

A centralized web app where users plan a route on a map, follow it live with GPS, check the weather and hazards for the route and time of their run, and report road problems for others to see.

## Main Feature

Users can plan a road or footpath route through up to 10 pins with distance, estimated time and climb, track the run live with GPS (time, distance, pace, splits and a destination guide), and check a timeline weather map with hazard areas for the places they will run.

## Pages

- Homepage / Login: Sign up, log in and log out, with light and dark mode.
- Planner: Click the map to place pins, choose the easiest (flattest) or shortest route, optional loop, estimated jog time and climb, six map styles, and saved routes (up to 20 per account).
- Tracker: Live GPS tracking with Start, Pause and Finish, live stats, a destination guide with automatic re-routing, optional voice update every kilometre, per-km splits, a training log with personal bests, and saved runs.
- Weather Map: Radar, temperature, rain, wind, pressure and cloud layers, a 72-hour timeline, wind particles, weather markers, hazard areas (thunderstorm, heavy rain or flooding, strong gusts, heat, fog), a run forecast for any tapped spot, and road reports shown on the map.
- Report: Report a road issue (pothole, flooding, obstruction, damaged sidewalk, other) with an optional GPS location, filter reports by type, and delete your own.

## How to Run

- Use a local web server, such as the Live Server extension in VS Code. Opening the files by double-clicking can break some browser features.
- Put all the files in one folder, open index.html with Live Server, then sign up with a Gmail address and log in.
- An internet connection is needed for map tiles, routing and weather data.
- GPS only works on localhost or HTTPS. To track a run on a phone, host the folder on a site such as GitHub Pages or Netlify, and keep the screen on and the tab open while running.

## Built With

- HTML, CSS and JavaScript (no framework, no build step, no backend)
- Leaflet with OpenStreetMap, CARTO, Esri and OpenTopoMap map tiles
- OSRM (routing.openstreetmap.de) for footpath, bike and road routes
- Open-Meteo for forecast, elevation and place search
- RainViewer for rain radar
- OpenWeather for current weather (optional, needs an API key)

## Notes

- Everything is saved in the browser with localStorage, so accounts, reports and runs are not shared between devices or users. A real version needs a backend.
- The login is a demo and is not real security, so do not use a password you care about.
- Weather hazards come from forecast data and are not official warnings. Always check official sources and look at the sky before you run.
- Radar covers the past 2 hours only, and route climb is a rough estimate from coarse elevation data.
- A run in progress is lost if the page is refreshed.

## Ideas for Later

- Share live location with a safety contact
- Offline use
- Sharing reports between users

Map data © OpenStreetMap contributors.
