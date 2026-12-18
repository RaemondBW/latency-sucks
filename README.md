<img src="assets/icon.svg" width="64" height="64" alt="">

# Latency Sucks

A Three.js arcade time trial on a 1.8 km fictional San Francisco waterfront course. The computer keyboard reacts immediately. The car responds after the selected network delay. Compare the same corners from different cities, aim for the turquoise boosts, and beat your best time.

## Play

[Play Latency Sucks on GitHub Pages](https://raemondbw.github.io/latency-sucks/) in a WebGL 2 browser. To play offline, save the page as HTML only or open a local build of `dist/index.html`.

- Hold **W** or **↑** to accelerate. Steer with **A/D** or **←/→**. Brake with **S** or **↓**.
- Press **R** to restart, **M** for sound, and **F** to toggle the enlarged view. Touch controls appear on phones.
- Select the location in the top right to pause and change city or delay mode. The clock starts on the first throttle press, including the initial delay. A change of settings during a run disqualifies it from personal bests.
- The bottom readout estimates how far the car would move at its current speed during one response delay. Browser storage keeps best times for each location and mode, with one shared zero-lag baseline.

## What the delay means

**Remote drive** is the default. The driver has a wired connection and the car uses 5G in San Francisco. The estimated input-to-visible-response delay includes the city-to-city round-trip time (RTT), one 28 ms cellular RTT for the car, and 75 ms for video processing. The local SF run skips the city-to-city hop. Manila totals about 260 ms, Mexico City 167 ms, and local SF 103 ms.

The 28 ms cellular proxy comes from the SF phone test below. The video budget assumes 20 ms for capture, 30 ms for encoding and 25 ms for decoding, within the illustrative ranges in [this teleoperation review, section 4.4](https://www.mdpi.com/1424-8220/24/12/3957). These totals are scenario estimates. Both the outgoing control and incoming video are covered by each RTT.

The game queues every control press and release for the combined delay at 240 physics steps per second. Fixed delays keep runs comparable. The model omits variable network jitter, packet loss, and actuator lag. Browser rendering and hardware add their own delay.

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
