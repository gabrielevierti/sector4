# Sector Four

**F1 race analyzer.** Every Formula 1 race since 2018, replayed in 3D from real data. Free, no account, all in the browser.

![Sector Four](docs/preview.jpg)

A lap has three sectors. The fourth is where you find out why.

- **Replay**: pick a season and a race, scrub forwards and backwards, slow down to 0.1×, jump to any lap.
- **3D**: circuits with real shape, elevation and, where surveyed, width. Cars for each rule era with team livery, number and driver name. Nine cameras: free orbit, chase, onboard, TV, helicopter and more.
- **One page**: timing tower, dials for the two drivers you pick, live lap trace, map, race control messages and team radio over the 3D view. Scroll down and every chart is there at once.
- **Sound**: engines synthesised from the real rpm, gear and throttle, louder as you get closer. Team radio plays at the right moment of the race.
- **Real weather and light**: rain, wet asphalt, wind, sun direction at the actual time of the race.
- **Analysis**: overlaid traces of any two laps, delta, 3D duel, corner by corner, race pace, gaps, positions, strategy, CSV export.

## New races add themselves

The [Update races](.github/workflows/update-races.yml) job runs every day, and every three hours on Sunday and Monday. When the data source publishes a race, the job builds it, commits it to `data/` and republishes the site. If the official classification is not out yet the race appears with the order on track, and is completed later. New seasons are picked up the same way.

To check for a race right away: **Actions → Update races → Run workflow**.

## Run it on your computer

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. The races are already in `data/`. To build them yourself:

```bash
pip install numpy scipy pyyaml
python3 tools/build_data.py --update                                      # new races only
python3 tools/build_data.py --year 2026 --only "Italian Grand Prix" --force   # rebuild one race
```

## What is measured and what is estimated

**Measured** (about 4 samples per second for each car): position along the track, speed, engine rpm, gear, throttle, brake, DRS; lap and sector times, tyres, stops, flags, weather, official classification. Track shape and elevation come from the cars' GPS.

**Estimated**, and marked as such in the site:

- *Lateral position on track.* Public data snaps every car to the same line. Side-by-side running, grid slots and racing lines are reconstructed: gaps and order are real, the side of an overtake is not.
- *Wheel and steering angle, G, power, brake force, downforce, drag, grip, wheel loads*: from real speed, curvature, gradient, air density and wind, with one car model per rule era ([`js/physics.js`](js/physics.js)). Good for comparing two drivers, not as absolute values.
- *Track wetness*: from recorded rain, temperature and fitted tyres.
- *Active wings since 2026*: not in the public data.
- *Track width* where no public survey exists (street circuits and a few others).
- *Engine sound*: synthesis, not recordings.
- Run-off, pits, grandstand and car shapes are illustrative and carry no branding.

**Team radio**: original clips from the public TracingInsights archive, about 14,000 messages. The site plays them from there and holds no copies. 2022 and some races are missing.

Two races are missing because the source has no usable telemetry: Bahrain 2018 and Australia 2018.

## Structure

| Path | Content |
|---|---|
| `index.html`, `css/`, `js/` | the site, plain ES modules with no build step |
| `js/race.js` | data format, time model, track geometry |
| `js/world.js`, `car.js`, `view.js` | scene, cars, cameras |
| `js/physics.js` | estimated channels and per-lap analysis |
| `js/hud.js`, `audio.js` | on-screen graphics, engine sound and radio |
| `js/analysis.js`, `telemetry.js`, `charts.js` | panels and charts |
| `js/text.js` | every piece of interface text |
| `data/` | one package of about 1 MB per race, written by the tools |
| `tools/build_data.py` | from public data to race packages |
| `tools/radio.py` | team radio index |
| `tools/to_json.py` | text version of the packages, for hosts that do not serve binary files |

## Sources and licences

[TracingInsights](https://github.com/TracingInsights) (Apache-2.0), [F1DB](https://github.com/f1db/f1db) (CC BY 4.0), [TUMFTM racetrack-database](https://github.com/TUMFTM/racetrack-database) (LGPL-3.0), [f1-circuits](https://github.com/bacinger/f1-circuits) (MIT), [three.js](https://threejs.org) (MIT), [Archivo](https://github.com/Omnibus-Type/Archivo) (OFL). Sector Four code: [MIT](LICENSE).

Unofficial project, not affiliated with Formula 1, the FIA or any team.
