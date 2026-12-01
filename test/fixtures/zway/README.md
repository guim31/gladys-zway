# Z-Way fixtures

- `devices-virtual.json` and `locations.json`: real answers of `GET /ZAutomation/api/v1/devices` and
  `/locations` of a Z-Way 5.0.1 server (official `z-way-5.0.1-185-gef18db78_amd64.deb` package, run in a
  container without a Z-Wave controller), with the virtual devices of its apps: Dummy Device (switch,
  dimmer, door lock, motor, siren, valve), Virtual Device (JavaScript) sensors and scene button, Virtual
  Thermostat, plus the stock info widgets and the Battery Polling summary. Nothing private: a fresh
  install.
- `devices-zwave.json`: Z-Wave devices as Z-Way names them (`ZWayVDev_zway_<node>-<instance>-<command
class>...`), written for these tests on the structure of the real answers above and the probe types of
  the Z-Way documentation (no controller was available). Node numbers and values are made up.
