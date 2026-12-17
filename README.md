# ESX 500 Programs

P1–P12 workout programs for the Sportstech ESX 500 (Bluetooth name `EW-BK-…`).
One codebase runs as:

- **Web app**: Chrome on Android (installable), or Bluefy on iPad.
- **iPad app**: built with Capacitor and Xcode, using native Bluetooth.

The bike protocol (service `FFF0`, writes to `FFF2`, data on `FFF1`) comes from the open-source
[qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift) Sportstech driver.

## Folder layout

| Path | What it is |
|---|---|
| `src/main.ts` | All app logic (programs, Bluetooth, timer, graph, ride recording, FIT export). Edit this one. |
| `src/fit.ts` | Builds the FIT activity file. Tested by `npm test`. |
| `www/` | The built web app. `www/app.js` is generated from `src/main.ts`; don't edit it by hand. |
| `scripts/setup-ios.sh` | One-time iPad project setup. |
| `assets/icon-only.png` | App icon source. |
| `docs/protocol.md` | Bike Bluetooth protocol notes. |
| `tools/ble-probe.html` | Read-only GATT probe used to find the bike's services. |
| `.github/workflows/pages.yml` | Builds and deploys the web app to GitHub Pages on every push to `main`. |

## Development

```
npm install       # first time only
npm run build     # type-check, then src/main.ts → www/app.js (git-ignored; CI builds it for Pages)
npm run serve     # http://localhost:8080
```

`ios/`, `android/` and `www/app.js` are generated and not committed.

## Android: install the web app

Web Bluetooth needs HTTPS. GitHub Pages is free and deploys automatically:

1. Push this repo to GitHub (it must be public for free Pages).
2. In the repo's Settings → Pages, set Source to **GitHub Actions** (one time only).
   From then on, every push to `main` runs `.github/workflows/pages.yml`, which type-checks, tests and builds `src/main.ts` and publishes `www/`.
3. On the Android phone, open `https://<your-username>.github.io/<repo-name>/` in Chrome.
4. Open the ⋮ menu and choose **Add to Home screen** (or **Install app**).

When you change files later, also bump `VERSION` in `www/sw.js` so phones pick up the update.

To test on your Mac first: run `npm run serve`, then open `http://localhost:8080` in Chrome.

## iPad: the Bluefy option (no Mac needed)

Install **Bluefy – Web BLE Browser** from the App Store and open the same GitHub Pages URL in it.

## iPad: native app (free Apple ID)

You need Xcode (from the Mac App Store), Node.js, and the iPad plus a USB cable.

```
cd esx-500-bike-app
npm run ios:setup
```

The script installs the packages, creates the Xcode project, adds the Bluetooth permission text,
and opens Xcode. Then:

1. Click **App** in the left sidebar, then the **Signing & Capabilities** tab.
2. For **Team**, choose your Personal Team. If it isn't listed, add your Apple ID under Xcode → Settings → Accounts.
3. If Xcode says the bundle identifier is taken, change `uk.home.esx500programs` to something unique.
4. Plug in the iPad, select it at the top of the window, and press ▶.
5. First time only, on the iPad: turn on Settings → Privacy & Security → Developer Mode (the iPad restarts).
   Then trust your Apple ID under Settings → General → VPN & Device Management.

**Every 7 days** the free signing expires. Plug the iPad in and double-click `scripts/update-ipad.command` (or a link to it on the Desktop): it finds the iPad, builds and installs without opening Xcode. From a terminal, `npm run ios:update` does the same.

Keep the app on screen during a workout. iPadOS pauses apps in the background, which would stop the program timer.

## Using it

1. Tap **Connect bike**, then pick `EW-BK-…`. Close the e-Health app first, because the bike accepts only one connection.
   Optional: tap **Connect HR strap** and pick your chest strap (e.g. Garmin HRM 200). Wet the pads first so it wakes up,
   and don't pair it in the system Bluetooth settings. Its heart rate replaces the bike's hand-grip value; if it drops,
   the app reconnects on its own.
2. Use **Test a level** to find the range your bike accepts, then set **Easiest** and **Hardest level**.
3. Pick a program and a length, then tap **Start**. The graph shows the actual levels.
   Tap a bar to see its level and time. Every program ends with a 1-minute cool-down at Easiest.
   Mid-ride, tap the program name (also in full screen) to ease or raise **Easiest** / **Hardest**.
4. When the program ends (or you tap **Stop** after at least a minute), the **Last ride** card offers
   **Save / share FIT**. Import that file into Garmin Connect or Strava: see `docs/activity-sync.md`.
   **Stop** and **Next** need two taps (Space / N / Esc work from a keyboard or remote). If the bike drops out, the ride pauses and reconnects by itself; if the app is closed
   mid-ride, it offers to resume next time.
