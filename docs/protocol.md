# Sportstech ESX 500: Bluetooth protocol notes

## Device

- Advertised name: `EW-BK-4123`. The `EW-BK-` prefix comes from the Shanghai Electronics Way BLE module.
- The Device Information service (0x180A) holds placeholder strings ("Model Number", "Manufacturer Name"), so it is no use for identifying the bike.
- The bike does not use FTMS. It has a vendor service, `0000fff0-…`:
  - `fff1`: notify. The bike sends data here.
  - `fff2`: write / write-without-response. Commands go here.
- The bike stays silent until it receives the start-up sequence and then a steady stream of status requests.

## Framing

`F2 <cmd> <len> <payload…> <checksum>`. The checksum is the sum of every earlier byte, AND 0xFF.

## Sequence (copied from e-Health; iPad capture 2026-12-17, `ehealth-capture-2026-12-17.txt`)

```
f2 c1 00 b3                          device info request; the bike answers d1
f2 c3 07 00 00 00 00 00 00 00 bc     status request, every 1 s; the bike answers with a d3 data packet
f2 c3 07 01 00 00 00 00 00 00 bd     start; byte 18 of the data packet goes from 02 to 01
f2 c3 07 04 LL 00 00 00 00 00 CS     set level LL, once per change; the bike reports it in byte 15 within ~100 ms
f2 c3 07 02 00 00 00 00 00 00 be     stop
```

All writes are write-with-response. Until the bike reports running (byte 18 = 1) it sends 0 power and speed and
ignores the level, so the app re-sends start every 3 s until it does. The 2026-12-15 attempt sent start 300 ms after
connecting without checking, and the bike stayed dead.

In the capture, e-Health at level 1 gave ~40–50 W at ~75 rpm, level 8 ~170 W at ~69 rpm, level 16 ~245 W at ~64 rpm.

qdomyos-zwift's sequence (`c0`, `c1 05 01 ff ff ff ff`, `c4 …`, then `c3 07 04 LL 00 00 00 ff ff` every 250 ms)
also works, but the brake felt much lighter than in e-Health.

## Data packet on fff1 (20 bytes)

| Byte(s) | Meaning |
|---|---|
| 3, 4 | elapsed minutes, seconds |
| 5–6 | distance, probably in units of 10 m (big-endian; fits the 2026-12-17 capture) |
| 7–8 | kcal (big-endian) |
| 9–10 | power W (big-endian) |
| 11 | heart rate (0 = none) |
| 12–13 | speed ×10 km/h (big-endian) |
| 15 | current resistance level |
| 17 | cadence rpm |
| 18 | state: 1 = running, 2 = stopped |

QZ also has a power table for the ESX 500 (resistance 0..10 × cadence 30..100), which could be used to estimate watts.

## Background

- The official app is Sportstech "e-Health" (`com.yuedongsports.google.e_health`, v5.0.0), built in Flutter.
  Its logic lives in `libapp.so` inside the arm64 split APK, which was not decompiled. QZ already had the protocol.
- `tools/ble-probe.html` is the read-only GATT probe used to find the services above.
