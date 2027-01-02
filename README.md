<p><picture><source media="(prefers-color-scheme: light)" srcset="docs/logo-dark.svg"><img src="logo.svg" alt="Sector 4" width="420"></picture></p>

**Every Formula 1 race since 2018, replayed in 3D from real data.** Watch it from anywhere, take it apart, explain it to others. Free, no account, nothing to install.

**[Open Sector 4](https://gabrielevierti.github.io/sector4/)**

![A race with standings, lap traces, stints and tyres](docs/preview.jpg)

A lap has three sectors. The fourth is where you find out why.

## What you can do with it

| If you are | You can |
|---|---|
| **a race analyst** | overlay any two laps metre by metre, read delta, stints, tyres and strategy, measure what slipstream and DRS were worth, export to CSV |
| **a video maker or a journalist** | replay a moment from the camera you need, draw on it, record it with sound in 16:9, 9:16 or 1:1, save 4K stills |
| **a commentator or a teacher** | stop the race, move the camera and show what a car was doing, with arrows, rulers and spotlights that stay on the track |
| **a sim racer** | sit in the helmet of the pole man and compare your braking points with his |
| **a fan** | scrub through a Grand Prix like a film, jump to its overtakes and accidents, listen to the engines and to the radio |

## See it

| | |
|---|---|
| ![Helmet view](docs/helmet.jpg) **From the helmet.** Hands on a wheel that turns with the estimated steering, fingers that pull the paddles, live display, mirrors that work, a head that leans and looks at the apex. | ![TV camera](docs/tv.jpg) **Like television.** Trackside cameras held by an operator, long lens, shallow focus, broadcast picture and graphics. |
| ![Monaco](docs/monaco.jpg) **Where it happened.** The real coast, hills and buildings around the circuit, the sky and the light of that hour. | ![Las Vegas at night](docs/vegas.jpg) **Day, sunset, night.** Floodlights, lit windows, rays of low sun. |
| ![Driver in the cockpit](docs/driver.jpg) **Close up.** Drivers, suspension that works, dirt and rubber that build up until the flag. | ![Aerodynamics](docs/aero.jpg) **The air.** Pressure and wake together, or wool threads, each with its scale and what it means. |
| ![Rain](docs/rain.jpg) **Rain.** Every drop on the visor is simulated: it sticks, runs, meets others. | ![Pit stop](docs/pits.jpg) **The pits.** Each team in its garage, the four tyres that change on the clock of the real stop. |

## Everything it does

- **Replay**: pick a season and a race, scrub forwards and backwards, slow down to 0.1×, jump to any lap. Ten cameras, and each can be turned: drag to look around, pinch or scroll to get closer, double tap to go back. The faster the car, the more the camera makes you feel it.
- **The whole weekend**: practice, qualifying, sprint qualifying and sprint of every race since 2018, 762 sessions. Qualifying opens on the pole lap, with Q1, Q2 and Q3, the standings by time as they were at that moment, ideal laps, and a 3D duel of anybody against the pole.
- **It tells you what is going on**: red flags, laps to the grid, starts called off, standing and rolling restarts, the break between Q1 and Q2, a driver in his garage. Always with the time left and a button that goes on.
- **Two looks**: a model on a dark table, made to read the race, or *Photo* (key <kbd>P</kbd>), made to be there. Pause, and the picture refines itself like a photograph.
- **Drivers and cockpits**: helmet, suit, gloves, wheel, pedals and belts, seen from inside and from outside. Lights, gears and numbers on the wheel come from the telemetry.
- **Real places**: the buildings around all 34 circuits stand where they stand, with their real plan and height (OpenStreetMap), each as a kind of building of its town: palazzi with shutters and glazed bays in Monaco, limestone in Baku, brick flats with sun blinds in Madrid, halls with shed roofs, offices behind fins, towers with setbacks, arenas. Behind the windows there are furnished rooms. Garages of every team where its cars stop. Light of the real hour: day, sunset with rays, night under the floodlights.
- **What lies between**: the real streets around every circuit, with their lines and pavements, street lamps, parked cars, parks, woods, car parks and pools, all where they are on the map. At night the lamps and the shop signs light the ground and the walls near them. Roofs have their machines, skylights, solar panels and terraces.
- **Close up**: trees with branches and leaves near the camera, blades of grass at the edge of the road, stones and raked furrows in the gravel, carbon with its weave, flakes in the paint, tyres that grain as the stint goes on, rims lit by hot brakes.
- **The trees of the place**: umbrella pines, cypresses and palms in Monaco, palms in Miami and the Gulf, spruce in the Ardennes, avenues of trees along the streets.
- **Water where it stays**: puddles last in the dips and on the low side of the road, taken from the shape of the real track, while the racing line dries and widens; drops on the lens of the trackside cameras.
- **Sea, lakes and hills**: the shore of every circuit near the water is the real one, from Monaco to Baku, with waves, the web of light in the shallows, weathered quays, rock armour, yachts moored at floating piers and boats under way with their wake. Detail is spent near the track and fades with distance. The mountains behind have their real height. The dark look shows the coast as on a chart.
- **Harbours with a life**: yachts, sailing boats and open boats with people on board, at their berths and under way, jet skis, wakes that break up by themselves.
- **The buildings one remembers**: the stadium inside the Miami circuit, the arena on Yas Island and the sphere of screens in Las Vegas are at their real place and size. The sphere shows contents made for this site: a helmet that turns towards the car you follow, a tyre, a flag, a planet, fireworks.
- **Four qualities, Low to Ultra, and Auto**, measured apart for phones and computers: volumetric clouds and mist, reflections and bounced light traced on the image, soft shadows of the whole town, caustics in the harbours, cars heard in space and muffled by the buildings in between. *Graphics, in detail* in the menu sets motion blur, glow, grain, depth of field and the public one by one.
- **Made for 60 frames a second**: *Auto*, the default, measures the graphics card once and picks the quality. While the race runs the resolution follows the speed of the machine, and a temporal reconstruction rebuilds the full picture from the frames before, so it stays sharp with a third of the pixels drawn. Distant buildings lose only the details too small to be seen. Pause, and the picture refines itself at full resolution.
- **Kind to phones**: it keeps some room on the graphics card instead of using all of it, stops drawing when nothing moves, and has a battery saver at 30 frames. Settings shows what the machine is doing, live.
- **Materials with depth**: cut stone, clay tiles, slates, concrete, rock, steel, tyres and bark have normal, height and roughness maps, drawn by `tools/make_textures.py` like every other texture here.
- **The start**: engines at idle, revs up as the lights come on, the clutch at its biting point, tyres on the edge. Every car has the engine of its maker and a voice of its own, and leaves the grid straight before it bends. Revs on the grid and the slip of the clutch are estimated around the telemetry.
- **Hands at work**: gloves with fingers, seams and ribs, wrists that follow the forearm. The thumb presses the limiter, the wing and the radio when the data says so, and sets the brake balance before a corner. On the straights a hand leaves the grip to turn a knob. Every team has a wheel of its own shape and layout, all of our design.
- **Full stands**: a public in the colours of the place, on the seats, on the terraces and behind the fences. It gets to its feet when your car goes by, with small flags and balloons, and opens its umbrellas when it rains. Marshals in orange stand along the barriers, kites fly over the beach and hot-air balloons far away on a calm day.
- **Streets that are lived in**: pavements at the level of the road, cafés, parasols, scooters, tents and platforms of the guests, kiosks, lamps, flags and crowd barriers beside every city circuit.
- **Cameras that keep clear**: no camera ends up inside a house, a stand, a wall or a tunnel. They come closer, or rise.
- **Track edges built like the real ones**: corrugated steel rails on posts, painted tyre stacks, strapped energy-absorbing blocks, catch fences with their cables, marshal posts, cranes, screens, corner numbers, and the television cameras standing where the TV view is taken from.
- **Cars that live through the race**: every wheel follows its own bumps, kerbs and banking; the hands correct the steering; dust, specks and rubber build up from the first lap to the last. In the rain the drops are simulated.
- **Aerodynamics** (key <kbd>F</kbd>): two views. *Aero* with the pressure on the bodywork and the tyres, the load on each axle, the drag, and the dirty air left behind drawn as one volume, with what the car ahead takes away; *Tufts*, rows of wool threads glued all over the car as in a test. A panel measures what slipstream and DRS are worth in km/h on every straight.
- **Liveries**: original designs for every team and season, in its colours: blades, splinters, dots, lines of speed, ribbons, contour lines.
- **Tyres that age**: the tread opens and turns grey with the laps, and towards the end it is covered with the rubber picked up from the road.
- **Pit stops**: jacks, wheel guns and the four tyres that change, on the clock of the real stop, with compound and time standing still.
- **Rain, rubber and accidents**: wet asphalt with real reflections, puddles and rings from the drops, beads that the air drags back along the bodywork, the visor and the driver's suit, spray, a line of rubber that builds up during the race, spins, contacts and retirements where the data shows them.
- **One driver at a time, or as many as you want**: choose a driver and every panel is about him: lap against his best, strategy, lap times, tyres and temperatures, contacts, radio, messages of race control. Add others with the + in the standings, Shift + click, or *Add driver* in any panel, and they are compared. Click him again and he is let go: the camera stays where it is and you turn freely around the track.
- **Drawing** (key <kbd>D</kbd>): pen, highlighter, lines, straight and hand-drawn arrows, shapes, spotlight, numbered markers, text, and a ruler that gives metres and seconds. Over the 3D view, its graphics and every chart. A drawing stays on the screen, lies on the track, or follows a car. Everything can be moved, changed and undone, with mouse and keyboard. The camera stays still while you draw; the hand tool (<kbd>H</kbd>) moves it.
- **Sound**: engines simulated live by [EAEngineSim](https://github.com/gabrielevierti/eaenginesim) from the same revs, gear and throttle shown on the dials, placed in space, with distance, Doppler, the intake above the driver and the exhaust at the back each heard from where the camera is, and the echo of walls and tunnels. Separate volumes for engines, radio and the rest, each with its own mute (<kbd>M</kbd> mutes everything), for those who talk over a race.
- **Team radio in step with the race**: messages of the drivers you follow start by themselves at their moment, with a panel that shows driver, team and the track of the clip. Pause the race and the radio pauses; scrub into a message and it starts from there. Choose a driver and his last message plays again.
- **Race story**: every overtake, pit stop, incident and odd fact of the race, found automatically. One click takes you there with the right camera.
- **For video makers** (key <kbd>C</kbd>): 16:9, 9:16 and 1:1 frames, graphics and drawings in the picture, 4K stills, recording with sound, a list of saved shots, and a link to any moment.
- **Finished videos**: *Export a video* in the same tools makes an .mp4 one frame at a time, in 1080p, 1440p or 4K at 30 or 60 frames a second, with sound, with or without graphics, for one moment or for the whole list of saved shots. It is smooth on any machine, because no frame is in a hurry. It needs a browser with WebCodecs (Chrome, Edge, recent Safari).
- **Analysis**: race pace, positions, gaps, strategy stint by stint, overlaid traces of any laps, delta, 3D duel, corner by corner, lap statistics, CSV export.
- **On now**: while a race is run the home page opens with it, with the live order and lap. The 3D replay follows a few hours after the flag.
- **Home page**: championship standings, next race, season numbers and the best moments of each race.

## New races add themselves

The [Update races](.github/workflows/update-races.yml) job runs every day, and every three hours on Sunday and Monday. When the data source publishes a race, the job builds it, finds its moments, updates the home page, commits everything to `data/` and republishes the site. It uses no third-party actions and keeps its own schedule alive. If something breaks, the site stays as it was and the run shows as failed in the Actions tab, and GitHub sends an email to the owner. If the official classification is not out yet the race appears with the order on track, and is completed later. New seasons are picked up the same way.

To check for a race right away: **Actions → Update races → Run workflow**.

## Run it on your computer

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. The races are already in `data/`. To build them yourself:

```bash
pip install numpy scipy pyyaml
python3 tools/build_data.py --update                                      # new races only
node tools/moments.mjs                                                    # moments of the races that miss them
python3 tools/build_data.py --year 2026 --only "Italian Grand Prix" --force   # rebuild one race
```

## What is measured and what is estimated

**Measured** (about 4 samples per second for each car): position along the track, speed, engine rpm, gear, throttle, brake, DRS; lap and sector times, tyres, stops, flags, weather, official classification. Track shape and elevation come from the cars' GPS.

**Estimated**, and marked as such in the site:

- *Lateral position on track.* Public data snaps every car to the same line. Side-by-side running, grid slots and racing lines are reconstructed, and cars are kept apart from each other: gaps and order are real, the side of an overtake is not.
- *Accidents*: when, where and who come from the data and from race control. How the car moved is a reconstruction.
- *A few laps with broken positions*: when a car's position disagrees with its official sector times, the lap is redrawn to match them ([`js/repair.js`](js/repair.js)).
- *Wheel and steering angle, G, power, brake force, downforce, drag, grip, wheel loads*: from real speed, curvature, gradient, air density and wind, with one car model per rule era ([`js/physics.js`](js/physics.js)). Good for comparing two drivers, not as absolute values.
- *Tyre and brake temperatures*: a heat model fed with speed, path, loads, compound and the real temperature of air and track. Teams do not publish theirs. Good for comparing wheels, stints and laps, not as absolute values.
- *Instants between two samples*: speed is smoothed without overshooting, and the moment of each gear change is worked out from the revs on both sides of it ([`js/drive.js`](js/drive.js)). Dials and engine sound read the same values.
- *Track wetness*: from recorded rain, temperature and fitted tyres.
- *The picture of the air*: pressure, vortices and wake are drawn with the rules of a simple flow over the shape of the car. It is not a CFD simulation.
- *Active wings since 2026*: not in the public data. The page opens them once per flat-out straight and closes them at the brakes.
- *Track width* where no public survey exists (street circuits and a few others).
- *Order of practice and qualifying*: worked out from the lap times, without grid penalties. The pole time matches the official one in all 194 races.
- *Hands of the driver*: limiter, wing, radio and gears follow the data. Brake balance, engine maps and drinks are invented.
- *Engine sound*: a simulation, not recordings. The engine data of each maker is approximate.
- Run-off, pits, landmarks and car shapes are illustrative and carry no branding.

**Team radio**: original clips from the public TracingInsights archive, about 14,000 messages. The site plays them from there and holds no copies. 2022 and some races are missing.

**Live order**: read by the visitor's browser from a public ESPN feed that is not documented and may stop. In that case the page only says that the race is on. Live car positions are not public, so there is no live 3D.

Two races are missing because the source has no usable telemetry: Bahrain 2018 and Australia 2018.

## Structure

| Path | Content |
|---|---|
| `index.html`, `css/`, `js/` | the site, plain ES modules with no build step |
| `js/race.js` | data format, time model, track geometry |
| `js/world.js`, `places.js`, `shaders.js`, `post.js` | circuit, landmarks, light, picture |
| `js/car.js`, `lanes.js`, `view.js`, `tv.js` | cars, how they share the road, cameras |
| `js/real.js` | the photorealistic look: sky, ground, woods, floodlights |
| `js/land.js`, `boats.js` | sea, lakes, quays, hills; boats and piers |
| `js/streets.js`, `arch.js`, `city.js` | the buildings: plans from the map, kinds of architecture, windows with rooms; the pit garages |
| `js/side.js` | marshal posts, cranes, screens, camera towers, corner numbers, covers |
| `js/look.js` | turning and zooming every camera |
| `js/sponsors.js` | the names on cars and walls: Sector 4, the other projects of its author, and twelve companies invented for this site |
| `js/gestures.js` | what the hands of a driver do besides steering, and when |
| `js/crowd.js`, `js/near.js` | the public, and what stands between the barriers and the houses of a city circuit |
| `js/edge.js` | steel rails, tyre walls, energy-absorbing blocks, catch fences |
| `js/ride.js` | bumps, suspension, hands of the driver |
| `js/drops.js` | drops on the visor |
| `js/driver.js`, `js/helmet.js` | driver, steering wheel and cockpit; the view from inside the helmet |
| `js/bcast.js`, `js/tv.js`, `js/director.js` | television graphics, trackside cameras, and who chooses between them, the helicopter and the car |
| `js/clouds.js` | clouds crossed by rays, a few rows of sky at a time, and the shadows they carry over the land |
| `js/stands.js` | grandstands: seats, frames, roofs, and where they go when the map has none |
| `js/town.js`, `towng.js` | streets, gardens, pools painted on the ground from the map; lamps, parked cars, hedges, the light of the night |
| `js/film.js`, `mp4.js` | the export of finished videos, and the .mp4 file written by hand |
| `js/wood.js`, `verge.js` | trees with leaves near the camera; grass and stones at the edge of the road |
| `js/pace.js`, `slim.js` | quality by itself and dynamic resolution, geometry by distance |
| `js/aero.js`, `tufts.js`, `volume.js`, `wake.js` | air flow, wool threads, the wake as a volume, slipstream and DRS |
| `js/autos.js` | the ordinary cars parked along the streets |
| `js/pitstop.js` | stops: times from the telemetry, equipment, tyre change |
| `js/fx.js`, `crash.js` | spray, sparks, tyre marks, accidents |
| `js/events.js`, `moments.js`, `story.js` | overtakes, stops, incidents and the race story |
| `js/draw.js` | drawing on the picture and on the charts |
| `js/creator.js` | tools for video makers |
| `js/physics.js`, `drive.js`, `stints.js` | estimated channels, temperatures, revs and gears between samples, stints and stops |
| `js/hud.js`, `deck.js` | on-screen graphics |
| `js/audio.js`, `mixer.js`, `engine/` | sound in space, volumes, engine simulator |
| `js/radio.js` | team radio tied to the clock of the race |
| `js/home.js`, `onair.js` | home page, the race under way |
| `js/analysis.js`, `telemetry.js`, `charts.js` | panels and charts |
| `js/text.js` | every piece of interface text |
| `data/` | one package of about 1 MB per race, written by the tools |
| `tools/build_data.py` | from public data to race packages and home page numbers |
| `tools/moments.mjs` | the moments of each race shown on the home page |
| `tools/radio.py` | team radio index |
| `tools/to_json.py` | text version of the packages, for hosts that do not serve binary files |

## Sources and licences

[TracingInsights](https://github.com/TracingInsights) (Apache-2.0), [F1DB](https://github.com/f1db/f1db) (CC BY 4.0), [TUMFTM racetrack-database](https://github.com/TUMFTM/racetrack-database) (LGPL-3.0), [f1-circuits](https://github.com/bacinger/f1-circuits) (MIT), [three.js](https://threejs.org) (MIT), [Archivo](https://github.com/Omnibus-Type/Archivo) (OFL). Sector 4 code: [MIT](LICENSE).

Buildings (`data/city/`): © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. `tools/buildings.py` downloads them once per circuit; the job that adds the races runs it by itself for new circuits.

Streets, woods, parks and lamps (`data/road/`): © OpenStreetMap contributors, ODbL, from `tools/roads.py`, downloaded in the same way. Parked cars are drawn, not surveyed.

Water (`data/land/`): © OpenStreetMap contributors, ODbL. Heights: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS open data (SRTM, EU-DEM, NED and others). Both come from `tools/land.py`. Boats, parasols and quays are drawn, not surveyed.

Unofficial project, not affiliated with Formula 1, the FIA or any team.
