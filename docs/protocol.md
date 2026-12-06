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

## Sequence (from qdomyos-zwift `src/devices/sportstechbike/sportstechbike.cpp`)

Start-up (send each frame and wait up to about 300 ms for a reply):

```
f2 c0 00 b2
f2 c1 05 01 ff ff ff ff b5
f2 c4 0d 00 00 00 00 00 00 00 00 00 00 ff ff ff c0
f2 c3 07 01 00 00 00 00 ff ff bb
```

Status request with target resistance (QZ sends it every 200 ms; this app every 250 ms):

```
f2 c3 07 04 RR 00 00 00 ff ff CS     RR = level 0..23, CS = checksum
```

Byte 3 looks like a mode: 01 during start-up, 04 while running.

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
