import { venues } from "../data/venues.js";
import { clock, londonDay, londonBounds, sunPosition, daylightWindow } from "./solar.js";

const byId = (id) => document.getElementById(id);
const minute = 60_000;
const london = { latitude: 51.5074, longitude: -0.1278 };
const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const slider = byId("timeline");
const search = byId("query");
const mapButton = byId("show-map");
const listButton = byId("show-list");
const mapStatus = byId("map-status");
let activeView = "list";
let reference = london;
let live = true;
let day;
let start;
let end;
let map;
let markers;
let mapLoading = false;
let mapRequested = true;
let tileWatchdog;

function updateDaylightWindow() {
  const { sunrise, sunset } = daylightWindow(start, end, reference.latitude, reference.longitude);
  byId("day-window").textContent = sunrise && sunset
    ? "Sunrise " + clock.format(sunrise) + "  ·  Sunset " + clock.format(sunset)
    : "Daylight times unavailable";
  if (sunrise && sunset) {
    const dawn = (sunrise - start) / (end - start) * 100;
    const dusk = (sunset - start) / (end - start) * 100;
    slider.style.setProperty("--dawn", dawn + "%");
    slider.style.setProperty("--dusk", dusk + "%");
  }
}

function paintSun(now = new Date()) {
  const today = londonDay.format(now);
  if (live && today !== day) {
    day = today;
    [start, end] = londonBounds(day);
    slider.max = (end - start) / minute - 1;
    updateDaylightWindow();
  }
  if (live) slider.value = Math.floor((now.getTime() - start) / minute);

  const time = live ? now : new Date(start + Number(slider.value) * minute);
  const { altitude, azimuth, daylight } = sunPosition(time, reference.latitude, reference.longitude);
  const timeLabel = clock.format(time);
  const bearing = (Math.round(azimuth) % 360) + "° " + directions[Math.round(azimuth / 45) % 8];
  byId("time").textContent = timeLabel;
  byId("bearing").textContent = bearing;
  byId("altitude").textContent = altitude.toFixed(1) + "°";
  byId("daylight").textContent = daylight ? "Yes" : "No";
  byId("reference").textContent = reference === london ? "Central London" : reference.name;
  slider.setAttribute("aria-valuetext", timeLabel + " London time, " + bearing);
  byId("sun-arrow").style.transform = "rotate(" + azimuth + "deg)";
  byId("compass").classList.toggle("night", !daylight);
}

function setLive(value) {
  live = value;
  byId("now").setAttribute("aria-pressed", String(value));
  paintSun();
}

function selectVenue(venue) {
  reference = venue ? { ...venue.location, name: venue.name } : london;
  updateDaylightWindow();
  paintSun();
}

function link(label, href) {
  const element = document.createElement("a");
  element.textContent = label;
  element.href = href;
  return element;
}

function venueDetails(venue) {
  const card = document.createElement("article");
  const name = document.createElement("h3");
  name.textContent = venue.name;
  const address = document.createElement("p");
  address.textContent = venue.area + " · " + venue.address;
  const links = document.createElement("div");
  links.className = "venue-links";
  const destination = encodeURIComponent(venue.name + ", " + venue.address);
  links.append(link("Pub website", venue.website),
    link("Directions", "https://www.google.com/maps/dir/?api=1&destination=" + destination),
    link("Pin source", venue.location.sourceUrl));
  card.append(name, address, links);
  return card;
}

function filteredVenues() {
  const words = search.value.trim().toLowerCase().split(/\s+/);
  return venues.filter((venue) => {
    const haystack = [venue.name, venue.area, venue.city, venue.address].join(" ").toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

function paintPlaces() {
  const matches = filteredVenues();
  byId("result-count").textContent = matches.length ? matches.length + (matches.length === 1 ? " pub" : " pubs") : "No pubs match your search";
  byId("pub-list").replaceChildren(...matches.map((venue) => {
    const item = document.createElement("li");
    const card = venueDetails(venue);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Sun position here";
    button.addEventListener("click", () => {
      selectVenue(venue);
      byId("solar-title").focus();
    });
    card.append(button);
    item.append(card);
    return item;
  }));

  if (!map) return;
  markers.clearLayers();
  for (const venue of matches) {
    const label = document.createElement("span");
    label.textContent = venue.name;
    const { latitude, longitude } = venue.location;
    const pin = L.marker([latitude, longitude], {
      title: venue.name,
      alt: venue.name,
      icon: L.divIcon({ className: "pub-pin", html: label, iconSize: [12, 12], iconAnchor: [6, 6] })
    }).addTo(markers);
    pin.bindPopup(venueDetails(venue)).on("popupopen", () => selectVenue(venue));
  }
  if (matches.length) map.fitBounds(markers.getBounds(), { padding: [75, 56], maxZoom: 14 });
  if (activeView === "map" && !mapLoading) mapStatus.textContent = matches.length ? "" : "No pubs match your search.";
}

function showView(view) {
  activeView = view;
  const wantsMap = view === "map";
  byId("map-view").hidden = !wantsMap;
  byId("list-view").hidden = wantsMap;
  mapButton.setAttribute("aria-pressed", String(wantsMap));
  listButton.setAttribute("aria-pressed", String(!wantsMap));
  if (wantsMap && map) {
    map.invalidateSize();
    paintPlaces();
  }
}

function mapUnavailable() {
  clearTimeout(tileWatchdog);
  mapLoading = false;
  mapRequested = false;
  const focusMap = document.activeElement === mapButton || byId("map-view").contains(document.activeElement);
  showView("list");
  map?.remove();
  map = undefined;
  mapStatus.textContent = "Map unavailable. You can browse the same pubs in the list. Select Map to retry.";
  if (focusMap) listButton.focus();
}

const leafletBase = "https://unpkg.com/leaflet@1.9.4/dist/leaflet";
let leafletAssets;
function loadLeaflet() {
  if (leafletAssets) return leafletAssets;
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = leafletBase + ".css";
  const script = document.createElement("script");
  script.src = leafletBase + ".js";
  const added = [stylesheet, script];
  let timeout;
  const assets = Promise.all(added.map((element) => new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = reject;
    document.head.append(element);
  })));
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(reject, 8000);
  });
  leafletAssets = Promise.race([assets, deadline]).catch((error) => {
    added.forEach((element) => element.remove());
    leafletAssets = undefined;
    throw error;
  }).finally(() => clearTimeout(timeout));
  return leafletAssets;
}

async function openMap() {
  mapRequested = true;
  if (map) {
    showView("map");
    return;
  }
  if (mapLoading) return;
  mapLoading = true;
  mapStatus.textContent = "Loading map…";
  try {
    await loadLeaflet();
    if (!mapRequested) {
      mapLoading = false;
      return;
    }
    showView("map");
    map = L.map("map", { scrollWheelZoom: false }).setView([london.latitude, london.longitude], 11);
    markers = L.featureGroup().addTo(map);
    paintPlaces();
    let loadedTile = false;
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
    tiles.on("loading", () => {
      loadedTile = false;
      clearTimeout(tileWatchdog);
      tileWatchdog = setTimeout(() => {
        if (!loadedTile) mapUnavailable();
      }, 8000);
    }).on("tileload", () => {
      loadedTile = true;
      mapLoading = false;
      clearTimeout(tileWatchdog);
      if (activeView === "map") mapStatus.textContent = filteredVenues().length ? "" : "No pubs match your search.";
    }).on("load", () => {
      if (!loadedTile) mapUnavailable();
    }).addTo(map);
  } catch {
    if (mapRequested) mapUnavailable();
    else mapLoading = false;
  }
}

slider.addEventListener("input", () => setLive(false));
byId("now").addEventListener("click", () => setLive(true));
mapButton.addEventListener("click", () => openMap());
listButton.addEventListener("click", () => {
  mapRequested = false;
  mapStatus.textContent = "";
  showView("list");
});
search.addEventListener("input", () => {
  if (reference !== london && !filteredVenues().some((venue) => venue.name === reference.name)) selectVenue();
  paintPlaces();
});
paintSun();
paintPlaces();
setInterval(() => { if (live) paintSun(); }, 15_000);
openMap();
