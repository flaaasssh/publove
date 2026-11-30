const fireLabels = {
  "open-fire": "Open fire",
  "real-fire": "Real fire"
};

export function filterVenues(venues, { query, area, seating, atmosphere, fire }) {
  const keywords = query.toLocaleLowerCase("en-GB").trim().split(/\s+/).filter(Boolean);
  return venues.filter(venue => {
    const searchable = [venue.name, venue.area, venue.city, venue.address]
      .join(" ").toLocaleLowerCase("en-GB");
    return keywords.every(word => searchable.includes(word))
      && (!area || venue.area === area)
      && (!seating || venue.indoorSeating?.types.includes(seating))
      && (!atmosphere || venue.atmosphere.includes(atmosphere))
      && (!fire || (venue.fireplace?.location === "indoors"
        && venue.fireplace.verification?.sourceUrl && venue.fireplace.verification.checkedOn
        && (fire === "verified" || venue.fireplace.type === fire)));
  });
}

function startFinder(venues) {
  const form = document.querySelector("#filters");
  const results = document.querySelector("#venues");
  const status = document.querySelector("#results-count");
  const template = document.querySelector("#venue-card");
  const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

  const getOptions = values => [...new Set(values)].sort((a, b) => a.localeCompare(b, "en-GB"));
  const options = {
    area: getOptions(venues.map(venue => venue.area)),
    seating: getOptions(venues.flatMap(venue => venue.indoorSeating?.types ?? [])),
    atmosphere: getOptions(venues.flatMap(venue => venue.atmosphere))
  };
  for (const [key, values] of Object.entries(options)) {
    for (const value of values) form.elements[key].add(new Option(value, value));
  }

  function render() {
    const filters = Object.fromEntries(new FormData(form));
    const matches = filterVenues(venues, filters);
    status.textContent = matches.length === 1 ? "1 pub found" : matches.length + " pubs found";
    document.querySelector("#empty").hidden = matches.length > 0;
    results.replaceChildren(...matches.map(venue => {
      const card = template.content.cloneNode(true);
      const setText = (selector, value) => { card.querySelector(selector).textContent = value; };
      const { fireplace, indoorSeating } = venue;
      const verification = fireplace?.location === "indoors" && fireplace.verification?.checkedOn
        && fireplace.verification.sourceUrl ? fireplace.verification : null;
      setText(".area", venue.area);
      setText("h3", venue.name);
      setText(".address", venue.address);
      setText(".description", venue.description);
      setText(".fire", verification ? "Verified · " + (fireLabels[fireplace.type] ?? "Indoor fireplace") : "Fireplace unverified");
      setText(".seating", indoorSeating?.types?.join(" · ") || "Seating details unverified");
      setText(".atmosphere", venue.atmosphere.join(" · ") || "Atmosphere unclassified");
      const evidence = card.querySelector(".evidence");
      evidence.hidden = !verification;
      if (verification) {
        const time = evidence.querySelector("time");
        time.dateTime = verification.checkedOn;
        time.textContent = dateFormat.format(new Date(verification.checkedOn));
        evidence.querySelector("a").href = verification.sourceUrl;
        const details = evidence.querySelector(".more-evidence");
        details.hidden = !verification.detailSourceUrl;
        if (verification.detailSourceUrl) details.href = verification.detailSourceUrl;
      }
      card.querySelector(".website").href = venue.website;
      card.querySelector(".directions").href = "https://www.google.com/maps/search/?api=1&query="
        + encodeURIComponent(venue.name + ", " + venue.address);
      return card;
    }));
  }

  form.addEventListener("input", render);
  form.addEventListener("submit", event => {
    event.preventDefault();
    render();
  });
  form.addEventListener("reset", () => queueMicrotask(render));
  document.querySelector("#clear-empty").addEventListener("click", () => {
    form.reset();
    form.elements.query.focus();
  });
  render();
}

if (typeof document !== "undefined") {
  fetch(new URL("../data/snug-venues.json", import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error("Venue data unavailable");
      return response.json();
    })
    .then(startFinder)
    .catch(() => {
      document.querySelector("#results-count").textContent = "Pub listings could not load. Refresh to try again.";
    });
}
