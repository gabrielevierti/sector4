// Every piece of interface text, in one place
const T = {
  tagline: "Every Formula 1 race since 2018, replayed in 3D from real data", open: "Open the race in 3D", latest: "Latest race", season: "Season", races: "races",
  search: "Search circuit, driver or team", none: "No race found.", wet: "Wet", sc: "Safety car", redf: "Red flag", climb: "elevation", back: "All races",
  loading: "Loading race data", building: "Building the circuit", err: "This race could not be loaded.", retry: "Retry",
  nogl: "Your browser could not start 3D graphics (WebGL). Try an up-to-date browser or enable hardware acceleration.", lap: "Lap", of: "of", tower: "Standings",
  story: "Race story", tele: "Full telemetry", traces: "Trace comparison", laps: "Race pace", slip: "DRS and slipstream", heat: "Tyre temperatures ≈", gaps: "Gaps", poss: "Positions", strat: "Strategy", corners: "Corners", table: "Lap statistics",
  rc: "Race control", wx: "Weather", result: "Result", info: "Data & method", gap: "To leader", int: "Interval", leader: "leader", lapd: "lap", lapds: "laps", out: "out",
  pit: "pit", fin: "finish", c_all: "Circuit", c_orbit: "Orbit", c_chase: "Chase", c_onboard: "Onboard", c_helmet: "Helmet", c_front: "Front", c_side: "Side", c_tv: "TV", c_heli: "Heli",
  c_top: "Top", view: "View", labels: "Driver names", corn: "Corner numbers", bcast: "Broadcast graphics", trails: "Trails", big: "Enlarge cars when far away", spin: "Auto-rotate",
  skipred: "Skip red flags", qual: "Graphics quality", qa: "Auto", eco: "Battery saver (30 fps, cooler)", ql: "Low", qm: "Medium", qh: "High", qu: "Ultra", shot: "Save image", paint: "Colour the track", p_none: "Off", p_v: "Speed",
  p_pedal: "Throttle & brake", p_gear: "Gear", p_dom: "Who is faster", p_g: "Lateral G", p_drs: "DRS zones", p_grade: "Gradient", v: "Speed", thr: "Throttle",
  brk: "Brake", gear: "Gear", rpm: "Engine rpm", drs: "DRS", ax: "Longitudinal G", ay: "Lateral G", steer: "Wheel angle", power: "Power at wheels", bforce: "Brake force",
  down: "Downforce", drag: "Drag", grip: "Grip used", hw: "Headwind", delta: "Delta", slope: "Gradient", wheel: "Wheel", loads: "Total wheel load", work: "Tyre work",
  est: "estimated", estl: "Values estimated by the physics model", meas: "Measured", curs: "live", bests: "best", cur: "Current lap", best: "Best lap", duel: "Duel in 3D",
  duelx: "Back to race", csv: "Copy CSV", copied: "Copied", link: "Copy a link to this moment", chans: "Channels", reset: "Reset zoom",
  nolap: "No complete telemetry for this lap: pick another one.", vs: "Compare", pickb: "Pick a driver to compare", remove: "Remove", last: "Last lap", bestl: "Best",
  tyre: "Tyre", age: "laps", speedt: "Top speed", ahead: "Ahead", behind: "Behind", radio: "Team radio", r_ab: "Radio: selected two", r_all: "Radio: everyone",
  r_off: "Radio: off", r_ext: "Team radio plays on the site itself, gabrielevierti.github.io/sector4: this preview cannot reach it", r_bad: "not available", snd: "Sound", clean: "Hide graphics",
  duelh: "Runs the two selected laps together in 3D", dash: "Full analysis", corner: "Corner", vmin: "Min speed", vin: "Entry", brkp: "Brakes at",
  gasp: "Full throttle at", tsec: "Time", before: "m before", after: "m after", flat: "flat out", full: "Full throttle", braking: "Braking", lico: "Lift & coast",
  clip: "Clipping", shifts: "Gear shifts", ideal: "Ideal lap", pace: "Median pace", deg: "Degradation", stops: "Stops", pitt: "Time in pit lane", grid: "Grid",
  pts: "Points", time: "Time", pos: "Pos.", driver: "Driver", team: "Team", stint: "Stint", air: "Air", trk: "Track", hum: "Humidity", wind: "Wind", rain: "Rain",
  dry: "Dry", press: "Pressure", local: "local time", st1: "Track clear", st2: "Yellow flag", st4: "Safety car", st5: "Red flag", st6: "Virtual safety car",
  st7: "VSC ending", grid0: "On the grid", ph_red: "Red flag", ph_form: "Formation lap", ph_sc0: "Safety car start", ph_show: "On the grid", ph_lap0: "Formation lap", grid1: "Grid", ph_grid: "Standing start", ph_roll: "Behind the safety car", ph_gap: "Break", ph_halt: "Red flag", done: "Chequered flag", play: "Play", pause: "Pause", rate: "Speed", golap: "Go to lap", prevl: "Previous lap",
  nextl: "Next lap", b5: "Back 5 seconds", f5: "Forward 5 seconds", hlx: "Drag to zoom, hover to see the spot on track",
  hlxm: "Tap the chart to see the spot on track, drag to zoom", clickl: "Click a lap to take the replay there", allm: "All", onlyf: "Flags", ofd: "Driver",
  menu: "Settings", close: "Close", share: "Share", ovt: "On-track overtakes", unoff: "Free, unofficial project, not affiliated with Formula 1, the FIA or any team.",
  real: "Photorealistic", fast: "Fastest lap", sortby: "Tap a column to sort", keys: "Drag to turn any camera, pinch to get closer, double tap to go back. Space: play. Arrows: 5 s. Shift + arrows: lap. 1-9: cameras. D: draw. F: aerodynamics. P: photorealistic. C: creator tools. H: hide graphics. M: mute."
};
export const t = k => T[k] ?? k;
const GP = { Australian: 'Australia', Austrian: 'Austria', Belgian: 'Belgium', Brazilian: 'Brazil', British: 'Great Britain', Canadian: 'Canada', Chinese: 'China', French: 'France', German: 'Germany', Hungarian: 'Hungary', Italian: 'Italy', Japanese: 'Japan', Mexican: 'Mexico', Russian: 'Russia', Spanish: 'Spain', Portuguese: 'Portugal', Styrian: 'Styria', Turkish: 'Türkiye', Tuscan: 'Tuscany', Dutch: 'Netherlands', 'Saudi Arabian': 'Saudi Arabia' };
export const gpName = g => { const k = g.replace(' Grand Prix', ''); return GP[k] || k; };
export const fmtDate = d => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(new Date(d + 'T12:00:00'));
export const nf = (x, d = 0) => x == null || !isFinite(x) ? '–' : x.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
