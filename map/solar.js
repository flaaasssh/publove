const radians = Math.PI / 180;
const minute = 60_000;
const horizon = -0.833; // Standard apparent sunrise/sunset altitude.
const zone = "Europe/London";

export const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});
export const londonDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
});

function midnight(utcDate) {
  // London is either on GMT or one hour ahead at UTC midnight.
  return utcDate - (clock.format(utcDate) === "01:00" ? 60 * minute : 0);
}

export function londonBounds(day) {
  const utc = Date.parse(day + "T00:00:00Z");
  return [midnight(utc), midnight(utc + 86_400_000)];
}

export function sunPosition(date, latitude, longitude) {
  // NOAA fractional-year approximation. Azimuth is clockwise from true north.
  // https://gml.noaa.gov/grad/solcalc/solareqns.PDF
  const year = date.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const yearLength = Date.UTC(year + 1, 0, 1) - yearStart;
  const utcMinutes = (date.getTime() % 86_400_000 + 86_400_000) % 86_400_000 / minute;
  const gamma = 2 * Math.PI * (date.getTime() - yearStart - 43_200_000) / yearLength;
  const c = Math.cos(gamma);
  const s = Math.sin(gamma);
  const c2 = Math.cos(2 * gamma);
  const s2 = Math.sin(2 * gamma);
  const timeCorrection = 229.18 * (0.000075 + 0.001868 * c - 0.032077 * s - 0.014615 * c2 - 0.040849 * s2);
  const declination = 0.006918 - 0.399912 * c + 0.070257 * s - 0.006758 * c2 + 0.000907 * s2
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const hourAngle = ((utcMinutes + timeCorrection + 4 * longitude) / 4 - 180) * radians;
  const lat = latitude * radians;
  const altitude = Math.asin(Math.sin(lat) * Math.sin(declination)
    + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle)) / radians;
  const azimuth = (Math.atan2(Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)) / radians + 180) % 360;
  return { altitude, azimuth, daylight: altitude >= horizon };
}

export function daylightWindow(start, end, latitude, longitude) {
  let sunrise;
  let sunset;
  let previous = sunPosition(new Date(start), latitude, longitude).daylight;
  for (let time = start + minute; time < end; time += minute) {
    const { daylight } = sunPosition(new Date(time), latitude, longitude);
    if (daylight && !previous) sunrise = time;
    if (!daylight && previous) sunset = time;
    previous = daylight;
  }
  return { sunrise, sunset };
}
