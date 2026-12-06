# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

One plain-JS web app shipped three ways: a PWA on GitHub Pages (Chrome on Android), a Capacitor wrapper on iPad, and Bluefy on iPad as a fallback. The wrapper does not make the design language native.

## Users

One person: the owner of a Sportstech ESX 500 ergometer, in the UK. It is a personal tool, not a public product. The owner rides with a Samsung Galaxy S24 Ultra or an iPad and develops the app on a Mac.

The job is to ride the console's P1–P12 workout programs again after the official Sportstech e-Health app dropped them, then log the ride.

## Product Purpose

The app drives the bike's resistance through the console's twelve programs over Bluetooth. It shows the program and live ride data, and records the ride as a FIT file for Garmin Connect and Strava.

A ride succeeds when the program runs to the end without touching the phone, the levels match what the owner expects from the console, and the ride ends up on Garmin Connect and Strava.

## Positioning

It brings back the console's own P1–P12 programs on this specific bike, using the bike's vendor Bluetooth protocol (not FTMS). General trainer apps don't offer that.

## Operating Context

- **During a ride:** the device sits in the bike's tablet holder, about an arm's length away. The owner glances at it while pedalling and taps it only now and then (pause, next segment, a two-tap stop), sometimes with sweaty fingers.
- **Before a ride:** connect the bike, and optionally a Garmin HRM 200 chest strap. Pick a program, length and level range.
- **After a ride:** save/share the FIT file, import it at connect.garmin.com (which can pass it on to Strava), or upload it at strava.com/upload/select.
- The bike accepts one Bluetooth connection at a time, so e-Health must be closed.

## Capabilities and Constraints

- **Programs:** P1–P12, 16 segments each, with shapes copied by eye from the console's printed icons. Intensity 1..8 maps linearly onto the Easiest..Hardest level range (bike levels 0..23). The bike's real top level is not confirmed yet.
- **Readouts:** time left, target level, bike level, cadence, power, speed and heart rate. Heart rate comes from the HR strap when connected, otherwise from the bike's hand grips.
- **Recording and sync:** 1 Hz samples go into a FIT file (indoor cycling). There is no direct Strava upload: Strava's API needs a paid subscription (owner's finding, 2026-12-06). Garmin and Strava imports are manual, from the saved FIT file.
- **Offline:** the app must open and run a full ride with no internet. Only importing the FIT file needs a connection.
- **Resilience:** a bike dropout pauses the ride and reconnects automatically. The ride in progress is saved every 15 s, so a reload or closed tab offers to resume.
- **Stack limits:** no framework. The free Apple signing on the iPad build expires every 7 days.

## Brand Commitments

- **Never claim to be official:** the app is never presented as a Sportstech or e-Health product, only as made to work with the ESX 500.
- **It should feel like the bike's console:** program names P1–P12, the stepped level graph, and the console's black, white and Sportstech-style red.

## Evidence on Hand

- Bike protocol notes: `docs/protocol.md`, based on qdomyos-zwift's Sportstech driver.
- Tested on the real bike: connect, set level, P1–P12 programs, level graph, readouts.
- Not yet tested on the real bike: Garmin/Strava import of the FIT file, HR strap, dropout reconnect, resume after reload.
- There are no users, testimonials or official Sportstech assets, and future work must not invent any.

## Product Principles

1. **The ride comes first.** Everything needed mid-ride is readable at arm's length and reachable without scrolling, on the device it runs on.
2. **Hands-off by default.** Once started, the program runs itself. Taps are for exceptions, and an accidental tap must not end or lose a ride.
3. **Faithful to the console.** The programs and their feel match the bike's own console, not a generic trainer app.
4. **Nothing gets lost.** A finished ride is kept until it is saved as a FIT file, a ride in progress survives a reload, and offline use never blocks a workout.
5. **Personal, not a product.** Prefer simple setup the owner understands over features built for strangers.

## Accessibility & Inclusion

No specific needs were stated. Readability at arm's length under exertion is the working requirement: large tabular numbers, high contrast, and touch targets of at least 44px (52px for ride controls on touch screens).
