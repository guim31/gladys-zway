# Z-Way for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) integration for **Z-Way** (Z-Wave.Me: RaZberry, UZB,
Z-Station, Wiren Board...): the Z-Wave devices of your Z-Way controller in Gladys, in local, with their
commands, the presses of your remotes and your Z-Way scenes.

> **For those who keep their Z-Wave network on Z-Way.** Gladys drives Z-Wave natively through Z-Wave JS
> UI, and [sescandell/gladys-zwavejs](https://github.com/sescandell/gladys-zwavejs) does it as an external
> integration: both replace Z-Way on the controller. This one leaves Z-Way, its network, its rules and its
> scenes as they are.

> **Developed without the hardware: feedback welcome.** Tested against a real Z-Way 5.0.1 server (the
> official amd64 package, in a container) with the virtual devices of its apps, but without a Z-Wave
> controller nor real Z-Wave devices. Please report what works and what does not in the
> [issues](https://github.com/guim31/gladys-zway/issues).

Not affiliated with Z-Wave.Me. Z-Way is a product of Z-Wave.Me; Z-Wave is a trademark of Silicon Labs.

## What it does

- One Gladys device per Z-Way element ("virtual device"), named as in Z-Way, its Z-Way room as a hint:
  switches, sirens, dimmers, shutters, RGB controllers, binary sensors (opening, motion, water leak,
  smoke, carbon monoxide, tamper, others), temperature, humidity, illuminance, UV, CO2, pressure and
  electricity sensors, thermostat set points, door locks (read-only unless allowed), batteries, Z-Way
  scenes (push button) and Z-Wave remotes (switchControl and Central Scene).
- Commands from Gladys to Z-Way; states read every 2 to 60 seconds, asking Z-Way only for the devices that
  changed (`/devices?since=`).
- Failed Z-Wave devices (`isFailed`) shown as unreachable.
- Scene trigger **Z-Way button pressed** (commands of Z-Wave remotes, Central Scene included), scene
  action **Activate a Z-Way scene** (by name), and a dashboard widget (failed devices, low batteries, open
  doors and windows, scene buttons).
- Texts and documentation in English, French, German and Spanish: [docs](docs/en.md).

## Requirements

- A Z-Way server (3.x or later) reachable from Gladys on its web port (8083 by default).
- A Z-Way user who sees the devices, or a token of the Z-Way interface.
- Gladys Assistant 5.1 or later.

## Installation

In Gladys: **Integrations → Install from GitHub**, then `https://github.com/guim31/gladys-zway`. Fill in
the address of Z-Way and the user and password (or a token), open the **Discovery** tab and add your
devices.

## How it works

The integration talks to the ZAutomation API of Z-Way (`/ZAutomation/api/v1`), the one its own web
interface uses:

- `POST /login` gives a session (`ZWAYSession` header), valid a week; a 401 later logs in again once. A
  token goes in `Authorization: Bearer <prefix>/<sid>`, which Z-Way makes permanent.
- `GET /devices` discovers the devices; then `GET /devices?since=<updateTime>` returns only those changed
  since the previous reading, or all of them with `structureChanged` when a device was added or removed
  (the integration then discovers again). Every 6 hours a full reading sends every value again to Gladys.
- `GET /devices/<id>/command/<on|off|exact|up|down|stop|open|close>` sends the commands.
- A press of a remote is a newer `updateTime` on its element (switchControl or Central Scene
  sensorDiscrete). Z-Way moves `updateTime` only when a metric changes: the same command twice in a row
  is seen once, and activating a Z-Way scene (toggleButton) shows nothing.

Z-Way pushes nothing to an HTTP client, and the Gladys sandbox opens no port: the integration reads on a
timer of its own, and Gladys never polls (`should_poll: false`).

## Limits

- Changes show within the chosen interval; Z-Way reports changes only (the same remote command twice in
  a row counts once) and counts time in seconds.
- Shutters report their position, not their movement.
- Not read yet: thermostat modes, color temperature, sensor probes without a Gladys type (seismic,
  acceleration...), Z-Way text and camera elements.
- Local network only: the remote access of Z-Wave.Me (find.z-wave.me) is not used.

## Development

```bash
npm install
npm test               # node --test, against the SDK's fake Gladys and a fake Z-Way
npm run lint
npm run format:check
```

The tests run the integration against an in-memory Z-Way (`test/helpers/fakeZway.js`) that answers like
the real one, fed with real answers of Z-Way 5.0.1: see [test/fixtures/zway](test/fixtures/zway/README.md).

Releases go through the Release workflow (Actions → Release), which bumps the version of
`package.json`, of the manifest and of its `docker_image` tag together.

## Credits

- [Z-Way](https://z-wave.me/z-way/) and its ZAutomation API, by Z-Wave.Me; its `AuthController.js` was read
  to follow the token format exactly (not copied).
- The Home Assistant integration [zwave_me](https://www.home-assistant.io/integrations/zwave_me/)
  (Apache-2.0) and its library [zwave-me-ws](https://github.com/Z-Wave-Me/zwave-me-ws), for the list of
  device types worth bringing.

- Cover: the Z-Wave.Me logo, as shipped in the web interface of Z-Way (`htdocs/lite/assets/img/logo`).

## License

[Apache-2.0](LICENSE).
