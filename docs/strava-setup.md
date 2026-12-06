# Strava setup (one time)

Uploading to Strava works in the web app (GitHub Pages, in Chrome on Android). The iPad app only offers **Save / share FIT**.

1. Go to <https://www.strava.com/settings/api> and create an app. Name and website can be anything.
2. Set **Authorization Callback Domain** to your GitHub Pages domain, e.g. `gabrieldeak.github.io`
   (no `https://`, no path). For testing on your Mac with `npm run serve`, `localhost` always works too.
3. In the app, open the **Strava** section, paste the **Client ID** and **Client Secret**, and tap **Connect Strava**.
4. On Strava's page, leave **Upload your activities** ticked and tap **Authorize**. You land back in the app, connected.

Do steps 3 and 4 on each phone or browser you use. The secret and tokens stay in that browser's storage.
**Disconnect** forgets the tokens on that device. To revoke access everywhere, go to strava.com → Settings → My Apps.

## Garmin Connect

Garmin has no upload API for individuals. After a ride, tap **Save / share FIT**, then go to
<https://connect.garmin.com> → ☁ (Import Data) and choose the file.
