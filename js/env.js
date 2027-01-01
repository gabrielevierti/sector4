// What kind of place each circuit is. t: run-off outside the corners (g gravel, a asphalt, s street with walls);
// sky: what stands on the horizon (h hills, height; c city, height); dry: how burnt the grass is; tone: age of the asphalt.
const PLACE = {
  austin: { t: 'a', h: .5, dry: .5 }, bahrain: { t: 'a', h: .12, dry: 1, sand: 1 }, baku: { t: 's', c: .8 }, catalunya: { t: 'g', h: .9, dry: .45 }, hockenheimring: { t: 'g', h: .45 }, hungaroring: { t: 'g', h: .8, dry: .3 }, imola: { t: 'g', h: .8 },
  interlagos: { t: 'a', h: .5, c: .5 }, istanbul: { t: 'a', h: .6, dry: .5 }, jeddah: { t: 's', c: .55, sand: 1 }, 'las-vegas': { t: 's', c: 1.2, dry: .85 }, lusail: { t: 'g', h: .05, c: .4, dry: .8, sand: 1 }, madring: { t: 's', c: .5, dry: .6 }, 'marina-bay': { t: 's', c: 1.3 }, melbourne: { t: 'g', c: .5, dry: .15 },
  'mexico-city': { t: 'a', c: .35, h: .7 }, miami: { t: 's', c: .35 }, monaco: { t: 's', c: .7, h: 1.6 }, montreal: { t: 'g', c: .45, h: .2 }, monza: { t: 'g', h: .7 }, mugello: { t: 'g', h: 1.2 }, nurburgring: { t: 'g', h: .9 }, 'paul-ricard': { t: 'a', h: .7, dry: .6 }, portimao: { t: 'g', h: .8, dry: .7 },
  sepang: { t: 'g', h: .5 }, shanghai: { t: 'a', c: .4 }, silverstone: { t: 'g', h: .25, dry: .2 }, sirius: { t: 'a', h: 2.2 }, 'spa-francorchamps': { t: 'g', h: 1.3 }, spielberg: { t: 'g', h: 2.4 }, suzuka: { t: 'g', h: .8 }, 'yas-marina': { t: 'a', c: .4, sand: 1, dry: .3 }, zandvoort: { t: 'g', h: .35, dry: .5, sand: .5 }
};
export const envOf = race => { const p = PLACE[race.h.circuitId] || { t: race.T.street ? 's' : 'g', h: .6 }; return { h: 0, c: 0, dry: .25, sand: 0, ...p, street: p.t === 's' }; };

// Real sun: altitude and azimuth from the race date, time and coordinates
export function sunPos(date, lat, lon) {
  const r = Math.PI / 180, J = date.getTime() / 86400000 + 2440587.5, n = J - 2451545, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * r;
  const lam = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, eps = 23.439 * r, dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24, ha = (gmst * 15 + lon) * r - ra, la = lat * r;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  return { alt: alt / r, az: ((az / r) + 360) % 360 };
}
