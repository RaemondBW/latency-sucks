<img src="assets/icon.svg" width="64" height="64" alt="">

# Latency Sucks

Race a zero-lag AI on a 1.8 km fictional San Francisco waterfront course built in Three.js. The computer keyboard reacts immediately. The car responds after the selected network delay. Compare the same corners from different cities, aim for the turquoise boosts, and beat your best time.

## Play

[Play Latency Sucks on GitHub Pages](https://raemond.com/latency-sucks/) in a WebGL 2 browser. To play offline, save the page as HTML only or open a local build of `dist/index.html`.

- Hold **W** or **↑** to accelerate. Steer with **A/D** or **←/→**. Brake with **S** or **↓**.
- Press **R** to restart, **M** to mute or unmute, and **F** to toggle the enlarged view. Touch controls appear on phones. Audio starts on your first driving input and remembers your mute setting.
- Select the location in the top right to pause and change city or delay mode. The clock starts on the first throttle press, including the initial delay. A change of settings during a run disqualifies it from personal bests.
- The bottom readout estimates how far the car would move at its current speed during one response delay. Browser storage keeps best times for each location, mode and camera configuration, with one shared zero-lag baseline.

## Racing the AI

You drive the orange car. The teal rival starts at your first throttle press and uses the same acceleration, steering, barriers and boosts. It reads the road and acts immediately with no network, camera or actuation delay. Every restart randomizes its cruising speed, braking points, corner speeds and racing line. It sets up passes when closing in, defends the inside line and targets all four boost pads. Watch for blue exhaust trails when either car gets a boost.

Both cars appear in the same camera frame. Your screen shows the gap as of that frame. Both cars are solid. A side hit can push you off a boost and a rear-end hit transfers speed to the car ahead. Engine pitch follows revs and gear shifts. Hitting the other car produces a thump, while the barriers ring and scrape.

The first car across the line wins. The track ends in a ramp over the bay. Each car launches at its finishing speed and heading. Your clock and personal best lock at the line, and both times appear after splashdown. Press **R** at any time to race again.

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
