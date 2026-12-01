# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-01

### Added

- The Z-Wave devices of a Z-Way server (Z-Wave.Me) in Gladys, read locally
  through its ZAutomation API with a user and password or a token: switches,
  sirens, dimmers, shutters, RGB controllers, binary sensors (opening, motion,
  water leak, smoke, carbon monoxide, tamper), temperature, humidity,
  illuminance, UV, CO2, pressure and electricity sensors, thermostat set
  points, door locks (read-only unless allowed) and batteries.
- Readings of only the devices that changed (`?since=`), every 2 to 60
  seconds, with the Z-Way room of each device as a hint.
- Failed Z-Wave devices shown as unreachable.
- Scene trigger "Z-Way button pressed": the commands of Z-Wave remotes and
  wall controllers (switchControl and Central Scene), with the button number
  and the number of presses.
- Scene action "Activate a Z-Way scene", by name.
- Dashboard widget: failed devices, low batteries, open doors and windows, and
  up to four Z-Way scene buttons.
- Texts and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-zway/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-zway/releases/tag/v1.0.0
