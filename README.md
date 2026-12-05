# WaveCamAutomatonLab — Parametric Traveling-Wave Camshaft Kinetic Sculpture Kit

A zero-dependency, local-only parametric design and visualization project for a hand-cranked traveling-wave kinetic automaton. The default kit uses an 8-stage phase-shifted eccentric camshaft:

```text
phi_k = k * 2*pi / 8
y_k(theta) = e * sin(theta - k * Delta_phi)
```

It combines:

- a smooth computational camshaft mesh with 8 eccentric cam stages;
- slotted reciprocating follower rods with flat contact feet;
- an open-frame tabletop housing with 8 guide channels and bearing drop-in notches;
- a square-socket crank handle matched to a square drive end, with a shortened sweep that stays above the tabletop plane in the CAD envelope;
- exact traveling-wave kinematics, acceleration, jerk, phase velocity, and conservative pressure-angle checks;
- pure JavaScript binary STL generation with watertight manifold validation;
- parametric OpenSCAD source;
- an offline HTML5 Canvas kinetic studio; and
- deterministic SVG laser/plotting reference templates.

No npm package installation, CDN, cloud service, account, or network access is required.

## Quick start

Run the deterministic test suite:

```sh
node --test
```

Generate STL, SVG, and a validation manifest:

```sh
node scripts/generate.js --out=dist
```

Open the kinetic studio directly in a browser:

```text
web/index.html
```

Alternatively serve the folder locally:

```sh
node scripts/serve.js
```

Then open the printed localhost address. The server only serves files from this project directory.

## Parametric generation examples

```sh
node scripts/generate.js --out=dist --stageCount=8 --camEccentricity=4 --phaseShift=0.7853981633974483
```

```sh
node scripts/generate.js --out=dist --stageCount=7 --camRadius=16 --stagePitch=15 --fdmClearance=0.4
```

The configuration is intentionally constrained. The generator rejects FDM clearance below 0.35 mm, structural walls below 2.4 mm, guide-channel webs below the structural minimum, pressure-angle bounds at or above 30 degrees, crank sweeps that violate the 4 mm tabletop-clearance envelope, and parts that exceed the 180 × 180 mm bed envelope.

## Outputs

The generator writes five binary STL parts, each already oriented for support-free printing:

- `camshaft-*.stl` — one continuous-neck, phase-shifted eccentric camshaft with a square drive end, printed vertically on its retaining-flange end;
- `followerRod-*.stl` — one flat-plate slotted follower rod printed on its side; print or fabricate one per stage if independently building;
- `housingFrame-*.stl` — support-free open frame with base, end walls, bearing notches, and four guide-plate posts and pegs;
- `guidePlate-*.stl` — removable flat-printed guide plate with follower channels and peg clearance holes;
- `crankHandle-*.stl` — flat-plate crank with a vertical through socket and integral grip profile.

It also writes:

- `follower-rod-*.svg`, `guide-plate-*.svg`, and `crank-template-*.svg` — deterministic vector reference templates;
- `manifest-*.json` — canonically serialized parameters, kinematic bounds, clearance checks, bounding boxes, mesh statistics, and validation results. The committed manifest is regression-tested for byte-for-byte regeneration.

Every committed binary STL is parsed back from its exact bytes and checked for finite coordinates, one connected watertight manifold shell, zero boundary or non-manifold edges, zero degenerate triangles, positive volume, z minimum zero, positive planar bed contact, and zero mm² of downward faces steeper than 45 degrees above z = 0.25 mm. The assembly audit rotates the camshaft and crank through 24 poses while moving every follower on its exact lift curve and finds zero positive-volume inter-part collisions. Passing these computational checks is not a claim that a physical print or assembly succeeded.

## Interactive studio

The browser studio provides controls for:

- follower count from 4 through 8 within the default bed envelope;
- per-stage phase shift, including one-click `360°/count` synchronization;
- cam eccentricity, cam radius, stage pitch, crank speed, and FDM clearance;
- mesh quality and animation speed;
- animated follower motion and wave-envelope visualization;
- pressure-angle plotting against the 30 degree zero-binding screening limit;
- exact phase velocity, maximum acceleration, and maximum jerk readouts; and
- local SVG/STL export.

The animated canvas is a kinematic schematic, not a substitute for orthographic manufacturing drawings or slicer inspection.

## OpenSCAD

The parametric CAD source is:

```text
scad/wavecam_automaton_lab.scad
```

Set `part` to `assembly`, `camshaft`, `follower`, `housing`, or `crank`. The file uses no external OpenSCAD libraries.

The JavaScript STL generator uses a disclosed ring-lofted continuous-neck camshaft representation, exact rectilinear occupancy booleans for the plate and frame parts, and documented print-to-assembly transforms. The OpenSCAD assembly rotates the camshaft and crank by the same 20 degree display pose used to compute follower lift. OpenSCAD uses its own smooth cylinders and CAD booleans. The representations share parameters and intent but are independent computational representations.

## Repository layout

```text
src/          dependency-free kinematics, geometry, mesh, STL, and SVG modules
scripts/      local generation and static-file serving utilities
web/          offline HTML5 Canvas kinetic studio
scad/         parametric OpenSCAD source
tests/        deterministic node:test suite
INSTRUCTABLES_GUIDE.md
```

## Honesty boundary

This repository contains CAD/software artifacts only. It does not claim that a sculpture has been printed, assembled, photographed, measured, entered, or submitted. See `INSTRUCTABLES_GUIDE.md` for the strict publication-honesty checklist.
