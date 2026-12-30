// Street circuits: close walls and no wide run-off. Everything else in the scene builds itself from the data.
const STREET = new Set(['jeddah', 'miami', 'monaco', 'baku', 'marina-bay', 'las-vegas', 'madring']);
export const envOf = race => ({ street: STREET.has(race.h.circuitId) || !!race.T.street });

// Real sun: altitude and azimuth from the race date, time and coordinates
export function sunPos(date, lat, lon) {
  const r = Math.PI / 180, J = date.getTime() / 86400000 + 2440587.5, n = J - 2451545, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * r;
  const lam = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, eps = 23.439 * r, dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24, ha = (gmst * 15 + lon) * r - ra, la = lat * r;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  return { alt: alt / r, az: ((az / r) + 360) % 360 };
}
