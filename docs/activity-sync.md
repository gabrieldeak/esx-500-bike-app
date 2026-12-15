# Getting rides onto Garmin Connect and Strava

The app has no Strava or Garmin login. Strava's API needs a paid subscription to create an API app, and Garmin has
no upload API for individuals. Instead, every finished ride is kept on the device as a FIT file you hand over yourself.

1. After a ride (or after **Stop**, if you rode at least a minute), the **Last ride** card appears.
2. On the iPad app the FIT file is saved for you when the ride ends, in **Files › On My iPad › ESX 500**.
   On Android, tap **Save / share FIT**: it opens the share sheet or downloads the file.
   Sharing a FIT to the Garmin Connect *app* opens it as a course/route, not an activity, so use the import below.
3. Pick one:
   - **Garmin Connect:** go to <https://connect.garmin.com>, choose ☁ **Import Data**, and pick the file.
     If your Garmin account is linked to Strava (Garmin Connect → Settings → Connected Apps → Strava),
     the ride usually reaches Strava from there too. Check with one ride, since imported files may not always sync.
   - **Strava directly:** go to <https://www.strava.com/upload/select> and pick the same file. This works on a free account.

The app asks before a new ride replaces a last ride that hasn't been saved.
