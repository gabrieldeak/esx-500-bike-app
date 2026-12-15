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

## Sequence (captured from the official e-Health app, 2026-12-15, Android HCI snoop log)

```
f2 c1 00 b3                          device info request; the bike answers d1 (below)
f2 c3 07 01 00 00 00 00 00 00 bd     start          (02 = pause/stop)
f2 c3 07 04 LL 00 00 00 00 00 CS     set level LL, sent ONCE per change; the bike reports it within ~70 ms
f2 c3 07 00 00 00 00 00 00 00 bc     plain status request, ~1–2 per second; the bike answers with a d3 data packet
```

Device info reply seen: `f2 d1 0c 01 01 18 00 00 20 00 00 00 00 00 00 09`. 0x20 = 32 matches e-Health's top level;
0x18 = 24 is unknown. e-Health offers levels 1–32 and the bike reports 1 as its lowest.

The app first used qdomyos-zwift's sequence (`c0`, `c1 05 01 ff ff ff ff`, `c4 …`, then `c3 07 04 LL … ff ff` every 200 ms).
The bike showed the level but the brake barely changed: level 8 in e-Health felt harder than 10 in this app.
Re-sending the set-level command nonstop is the suspected cause, so the app now copies e-Health
(and repeats the command only if the bike hasn't reported the level after 2 s).

## Data packet on fff1 (20 bytes)

| Byte(s) | Meaning |
|---|---|
| 3, 4 | elapsed minutes, seconds |
| 7–8 | kcal (big-endian) |
| 9–10 | power W (big-endian) |
| 11 | heart rate (0 = none) |
| 12–13 | speed ×10 km/h (big-endian) |
| 15 | current resistance level |
| 17 | cadence rpm |

QZ also has a power table for the ESX 500 (resistance 0..10 × cadence 30..100), which could be used to estimate watts.

## Background

- The official app is Sportstech "e-Health" (`com.yuedongsports.google.e_health`, v5.0.0), built in Flutter.
  Its logic lives in `libapp.so` inside the arm64 split APK, which was not decompiled. QZ already had the protocol.
- `tools/ble-probe.html` is the read-only GATT probe used to find the services above.
