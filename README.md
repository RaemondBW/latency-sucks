<img src="assets/icon.svg" width="64" height="64" alt="">

# Latency Sucks

Race a zero-lag rival and overtake seven other AI drivers on a 1.8 km fictional San Francisco waterfront course built in Three.js. The computer keyboard reacts immediately. The car responds after the selected network delay. Compare the same corners from different cities, aim for the turquoise boosts, and beat your best time.

## Play

[Play Latency Sucks on GitHub Pages](https://raemond.com/latency-sucks/) in a WebGL 2 browser. To play offline, save the page as HTML only or open a local build of `dist/index.html`.

- Tap and release **W**, **↑**, or the touch accelerator to start the countdown. When all five red lights go out, press again and hold to accelerate. If you press too soon, release and press again.
- Steer with **A/D** or **←/→**. On mobile, drag the left joystick sideways. Move it farther to turn harder and lift your thumb to center it. Brake with **S** or **↓**.
- Press **R** to restart, **M** to mute or unmute, and **F** to toggle the enlarged view. Touch controls appear on phones. Audio starts on your first driving input and remembers your mute setting.
- Select the location in the top right to pause and change city or delay mode. A change of settings during a run disqualifies it from personal bests.
- The bottom readout estimates how far the car would move at its current speed during one response delay. Browser storage keeps best times for each location, mode and camera configuration, with one shared zero-lag baseline.

## On the track

You drive the orange car. Seven AI drivers are already up the road, each with a different color, pace and preferred line. Some take the turquoise boost pads. The **PASSED** counter credits you once per driver when you clear their car. You can pass all seven in a clean run.

The first throttle press starts the lights. After a short randomized pause on the fifth red light, the race clock, the teal **RIVAL** beside you and the seven drivers ahead all start at lights-out, even if you are still on the grid.

In Remote mode, the start signal travels through the car camera and video pipeline. Only a fresh accelerator press after lights-out reaches your screen can launch the car. The opening gap includes the video delay, your reaction time, the control link and the actuator. Even zero-lag mode requires a reaction.

Only you and the rival race for the finish time. The rival has no simulated delay. It targets all four boosts, looks for passing lanes through traffic, and varies its passing distance and cornering line each run. Blue exhaust trails indicate a boost.

The rival follows its own race plan all the way to the finish. It keeps pushing when you fall behind and uses the same drag as your car. It carries boost speed through sweeping bends, lifts off the throttle for tight turns and brakes to avoid rear-ending you.

All nine cars can collide. A hard wall hit can take away up to 78% of your speed. A heavy side impact slows both cars. If you rear-end a slower driver, you take the penalty and push them forward.

Hard crashes cancel boost and reduce engine power for up to one second. You can still steer and brake. The red warning above the speedometer shows how much speed you lost, and the bar fills as power returns. Boost pads work again at full power.

The track ends in a ramp over the bay. Your results appear as soon as you cross the line. The jump and splash play behind the results, and a trailing rival’s time fills in when it finishes. Press **R** or select **Race again** to restart immediately.

## What the delay means

**Remote drive** is the default. Open the location menu and select **Camera & controls** to adjust the car's response and the video feed. Settings persist locally. The default estimate is about 315 ms for Manila, 221 ms for Mexico City and 158 ms for San Francisco.

The driver is wired and the car uses 5G in San Francisco. The model adds a 28 ms regional cellular round trip to the city-to-city ping, skipping the city hop for SF. It divides the resulting network time evenly between the two directions.

1. **Control.** Each press or release takes one network leg plus 15 ms of simulated actuation to reach the car. Physics runs at 240 Hz.
2. **Capture.** The camera samples the car and track at 30 or 60 FPS. At 30 FPS the next frame can take up to 33.3 ms, averaging 16.7 ms. The game captures on a schedule, so this wait varies with the timing of each input.
3. **Video.** Each snapshot waits for sensor readout (10 ms), encoding (30 ms), the return network leg, a jitter buffer (30 ms), decoding (20 ms) and display (8 ms). The monitor, speedometer, checkpoint cues and sound follow delivered frames. The jump and splashdown follow the same video delay.

For example, Manila's 185.4 ms combined network RTT gives about 107.7 ms from input to actuation and an average 207.4 ms from actuation to visible feedback. The menu displays their sum. Try increasing only the jitter buffer by 100 ms to see how much harder it is to steer with older images.

The adjustable stage delays are illustrative estimates. See [this teleoperation review, section 4.4](https://www.mdpi.com/1424-8220/24/12/3957) for the components of real systems. The game simulates timing with snapshots of vehicle state. It does not run a video codec, randomize network conditions or simulate packet loss. Browser refresh and device performance can add further delay.

**Ping only** uses the original historical RTT measurements below, without extra video or cellular overhead.

| Driver location | RTT in ms, rounded for display |
| --- | ---: |
| [San Francisco, local 5G](https://cellularspeedtests.com/share/1505/t-mobile-5g-speedtest-1505/) | 28 |
| [New York](https://wondernetwork.com/pings/New%20York/San%20Francisco) | 62 |
| [Mexico City](https://wondernetwork.com/pings/Mexico%20City/San%20Francisco) | 64 |
| [Tokyo](https://wondernetwork.com/pings/Tokyo/San%20Francisco) | 104 |
| [London](https://wondernetwork.com/pings/London/San%20Francisco) | 134 |
| [Sydney](https://wondernetwork.com/pings/Sydney/San%20Francisco) | 143 |
| [Manila](https://wondernetwork.com/pings/Manila/San%20Francisco) | 157 |
| [Singapore](https://wondernetwork.com/pings/Singapore/San%20Francisco) | 173 |

Each remote value is the median of 24 hourly WonderNetwork server-to-server averages ending December 18, 2026 at 17:47 as reported by the source. The raw averages are stored newest first in [tests/pings.json](tests/pings.json). The links show rolling measurements that can change. The local preset is a single published November 27, 2025 T-Mobile 5G phone test in San Francisco against a San Jose server. It is a regional proxy. Endpoints, carriers, and access technologies vary, so these are illustrative scenarios.

**Light speed** computes the round trip along a great-circle route between city centers at the vacuum speed of light. The model uses a 6,371 km Earth radius and divides twice the route distance by 299.792458 km/ms. It assumes zero separation for a local driver. Fiber transmission, indirect routes, and network equipment add delay in practice.

**Zero lag** queues no artificial delay. Use this to learn the course.

## Develop and build

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The build creates a self-contained `dist/index.html`. On pushes to `main`, [GitHub Actions](.github/workflows/pages.yml) runs the tests, builds the game and publishes `dist/` to GitHub Pages. No server, API keys, external fonts, or base path configuration are required.

The original geometry and room illustration are created in this project. Three.js and bundled font license notices are included in the generated HTML.

## Sound credits

The following CC0 recordings from Freesound were trimmed, filtered and mixed for the game. All four clips are embedded in the offline build.

- [Car Crash by squareal](https://freesound.org/people/squareal/sounds/237375/) provides the crunch on hard hits.
- [Metal impact by qubodup](https://freesound.org/people/qubodup/sounds/859154/) adds weight to barrier hits.
- [Car door closing by metrostock99](https://freesound.org/people/metrostock99/sounds/345065/) supplies the short body thump.
- [Metal scrape on concrete by Rvgerxini](https://freesound.org/people/Rvgerxini/sounds/488901/) plays as you scrape along a wall.
