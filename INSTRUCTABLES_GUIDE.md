# Draft Instructables Guide: WaveCamAutomatonLab — Parametric Traveling-Wave Camshaft Kinetic Sculpture Kit

> **Publication status and honesty boundary:** This is a CAD-render-only draft for possible future Instructables entries. It deliberately makes **no claim** that any physical copy has been printed, assembled, photographed, measured, exhibited, or tested. All geometry, validation, motion, force-angle, and manufacturability statements are computational unless explicitly framed as a reader verification step. This draft contains no personal information, no machine-specific absolute paths, no submission claim, and no fabricated workshop evidence.

**Planning deadlines supplied for drafting:** Art and Sculpture — December 21; Made with Math — January 25. Contest names, eligibility, exact year, time zone, rules, and deadlines must be rechecked directly from official contest pages before any future manual submission. Nothing in this repository registers, uploads, enters, or submits anything.

## Concept in one sentence

Turn a hand crank into a visible traveling wave: eight phase-shifted eccentric cams lift eight flat-footed followers in sequence, making sine-wave motion appear as a mechanical sculpture rather than as a graph on a screen.

## Why this fits Art and Sculpture

The sculpture's form is inseparable from its motion. Repeated vertical rods become a changing silhouette; the spacing, height, color, and rhythm of the rods are compositional decisions. The mechanism is exposed rather than hidden, so the viewer can connect cause and effect: crank rotation produces cam rotation, cam phase offsets produce follower phase offsets, and those offsets produce a wave.

Artistic variables include:

1. eccentricity, which sets wave amplitude;
2. follower count and spacing, which set spatial sampling;
3. per-stage phase shift, which sets wavelength and propagation direction;
4. crank speed, which sets temporal rhythm;
5. open-frame proportions, which determine how clearly the mechanism reads as sculpture; and
6. color or surface treatment chosen independently by a builder, if any.

## Why this fits Made with Math

The machine is a physical-scale embodiment of a discrete harmonic wave. Its central equation is exact:

```text
y_k(theta) = e sin(theta - k Delta_phi)
```

where:

- `k` is the follower index;
- `e` is cam eccentricity in millimetres;
- `theta` is crank angle in radians;
- `Delta_phi` is the phase shift between adjacent stages; and
- `y_k` is follower lift about mid-stroke.

For the default 8-stage kit:

```text
Delta_phi = 2pi/8 = pi/4 radians = 45 degrees
phi_k = k pi/4
```

With stage spacing `p`, write the discrete spatial wave number as `k_wave`:

```text
k_wave = Delta_phi / p
```

The phase velocity is therefore exactly:

```text
v_p = omega / k_wave = omega p / Delta_phi
```

The same equation can be expressed in stages per second as `omega / Delta_phi` when the spacing unit is one stage.

## Learning outcomes

Readers will be able to:

- derive follower lift, velocity, acceleration, and jerk for constant crank speed;
- explain the difference between temporal frequency and spatial wave number;
- calculate phase velocity in millimetres per second and stages per second;
- interpret pressure angle as a binding-risk screening measure;
- relate cam eccentricity, cam radius, guide clearance, and structural wall thickness;
- generate deterministic binary STL and SVG artifacts locally;
- inspect watertightness and positive-volume evidence without overstating physical meaning; and
- maintain a strict boundary between software renders and physical evidence.

## Materials and tools

### Required for the digital lab

- A modern browser capable of HTML5 Canvas
- Node.js 20 or newer
- OpenSCAD 2021.01 or newer

### Optional for independent reader-directed fabrication

- An FDM printer and filament selected by the reader
- Slicer software
- Calipers or another independent measuring tool selected by the reader
- Hand tools appropriate to the reader's own fabrication plan
- Appropriate eye, hand, and workspace safety practices for any tools the reader chooses

No printer brand, filament brand, store, dimensional-fit outcome, quietness, durability, or assembly success is endorsed or promised.

## Step 1: Derive the traveling follower wave

At constant crank angular velocity `omega`:

```text
theta(t) = omega t + theta_0
y_k(t) = e sin(theta(t) - k Delta_phi)
```

The exact derivatives are:

```text
v_k(t) = dy/dt     =  e omega cos(theta - k Delta_phi)
a_k(t) = d2y/dt2   = -e omega^2 sin(theta - k Delta_phi)
j_k(t) = d3y/dt3   = -e omega^3 cos(theta - k Delta_phi)
```

Their magnitude bounds are:

```text
max |v| = e omega
max |a| = e omega^2
max |j| = e omega^3
```

The implementation reports these values in millimetres and seconds. It does not convert them into physical force, noise, torque, or wear claims because those depend on mass, friction, material, fabrication accuracy, lubrication, alignment, and other unmeasured factors.

## Step 2: Understand spatial sampling

A continuous sine wave exists mathematically, but the sculpture samples it at discrete follower positions. If stage `k` is centered at position `x_k = kp` in a local indexing coordinate, then:

```text
y(x_k,t) = e sin(omega t - k_wave x_k)
k_wave = Delta_phi / p
```

Adjacent samples therefore represent the same wave shifted by `Delta_phi`. A larger phase shift produces a shorter apparent spatial wavelength; a smaller phase shift produces a longer one. Because the followers are discrete samples, aliasing is possible for large phase shifts. That aliasing can be visually interesting, but it should be recognized as a sampling phenomenon.

**Interactive prompt:** compare 30, 45, 60, and 90 degrees per stage. Ask which motions appear to travel smoothly and which appear to reverse or strobe.

## Step 3: Derive the eccentric-cam lift

The computational cam is a circular disc of radius `R` whose center is offset from the shaft axis by eccentricity `e`. In the idealized vertical flat-face follower model, the topmost point of the rotating circular cam is:

```text
z_contact(theta) = R + e sin(theta)
```

after the phase offset is included for each stage. Subtracting the constant radius and mid-stroke offset gives the sculptural lift equation:

```text
y(theta) = e sin(theta)
```

For stage `k`, replace `theta` with `theta - k Delta_phi`:

```text
y_k(theta) = e sin(theta - k Delta_phi)
```

This idealization assumes continuous contact, negligible deformation, negligible friction, correct alignment, and a sufficiently large flat contact face. The draft does not claim those assumptions have been physically validated.

## Step 4: Screen pressure angle and binding risk

For an ideal flat face exactly normal to the follower translation direction, the geometric pressure angle is zero. Real mechanisms can still bind because of moment loading, friction, guide clearance, tolerances, surface roughness, and misalignment.

The project therefore reports a conservative radial-cam-equivalent pressure angle:

```text
tan(alpha) = |e cos(theta)| / (R + e sin(theta))
```

A conservative upper bound is:

```text
alpha_max <= atan(e / (R - e))
```

The design rule requires:

```text
alpha_max < 30 degrees
```

For the default `e = 4 mm` and `R = 15 mm`:

```text
atan(4/(15 - 4)) = approximately 19.983 degrees
```

This is a computational screening bound, not a measured no-binding guarantee. The studio plots the angle through a full rotation and draws the 30 degree screening limit.

## Step 5: Constrain the digital kit for desktop scale

The default computational design envelope includes:

- 8 cam stages;
- 15 mm stage pitch;
- 4 mm eccentricity;
- 15 mm cam radius;
- 7 mm cam thickness;
- a 4 mm radius shaft;
- FDM clearance of at least 0.35 mm;
- structural walls and ribs of at least 2.4 mm;
- a housing footprint below 180 × 180 mm; and
- a camshaft length at or below 180 mm.

Important derived checks include:

```text
cam embedment = R - shaft_radius - e
guide x web   = stage_pitch - (follower_x_thickness + 2 clearance)
guide y wall  = (guide_depth - (stem_y_width + 2 clearance)) / 2
```

The generator rejects configurations that violate these computational constraints. It still cannot know a reader's printer calibration, material shrinkage, slicer settings, or assembly method.

## Step 6: Inspect the kit architecture

The digital kit contains five printable-part concepts:

1. **Camshaft** — a continuous shaft with eccentric circular cam stages, phase-shifted in the CAD model, plus a square drive end.
2. **Follower rod** — a flat-plate slotted rod with a flat bottom contact foot and a wider top paddle, printed on its side. One rod is generated as the reusable STL; the default sculpture concept uses eight.
3. **Open-frame housing** — a base, end walls, lower side rails, open sides, four guide posts and pegs, and open-top bearing notches.
4. **Guide plate** — a removable flat-printed plate with follower channels and clearance holes for the housing pegs.
5. **Crank handle** — a flat-plate crank with a square through socket and integral grip profile, printed on its side.

The open frame keeps the mechanism visually legible. The guide channels are rectangular computational clearances around the follower stems. The bearing notches are open at the top so the shaft can be lowered into place in the CAD assembly concept.

No physical assembly sequence has been validated in this draft.

## Step 7: Understand the two computational representations

The project includes two independent geometry representations:

1. **OpenSCAD** uses cylinders, cubes, and CAD Boolean operations.
2. **Pure JavaScript** uses a ring-lofted camshaft mesh and exact rectilinear occupancy Boolean meshes for orthogonal parts.

The JavaScript representation is intentionally disclosed:

- the camshaft is lofted through stations whose cross-sections are circular or square;
- follower, housing, guide-plate, and crank shapes are axis-aligned rectilinear solids;
- print orientation is part of the parametric generator rather than a post-export byte edit; and
- the representations share design parameters and intent but are not asserted to be byte-identical or geometrically identical.

This distinction matters because validation evidence applies to the generated STL meshes, not automatically to every possible render or export path.

## Step 8: Generate deterministic geometry

Typical local generation command:

```sh
node scripts/generate.js --out=dist
```

A parametric example:

```sh
node scripts/generate.js --out=dist --stageCount=8 --camEccentricity=4 --phaseShift=0.7853981633974483
```

The user may choose another relative output directory. This guide intentionally avoids machine-specific absolute paths.

Generated artifacts include:

- `camshaft-*.stl`
- `followerRod-*.stl`
- `housingFrame-*.stl`
- `crankHandle-*.stl`
- `guidePlate-*.stl`
- `follower-rod-*.svg`
- `guide-plate-*.svg`
- `crank-template-*.svg`
- `manifest-*.json`

The SVG files are reference templates for inspection, plotting, or laser-layout adaptation. They are not asserted to be complete manufacturing drawings. The STL files carry the solid geometry.

## Step 9: Review mesh validation evidence

The JavaScript generator checks each exported STL mesh for:

- finite vertex coordinates;
- no degenerate triangles;
- no boundary edges;
- no non-manifold edge multiplicity;
- no non-manifold vertex links;
- one connected triangle component;
- positive signed volume;
- z minimum zero with positive planar bed contact;
- zero mm² of downward faces steeper than 45 degrees above z = 0.25 mm; and
- zero positive-volume inter-part collisions in a 24-pose assembly rotation sweep.

These are mesh facts. They do not establish physical printability on any particular printer, nor do they establish strength, safety, fit, or motion quality.

The manifest records triangle counts, volumes, bounding boxes, validation warnings, clearance checks, and kinematic bounds so the evidence is inspectable without rerunning the generator.

## Step 10: Run the deterministic test suite

Run:

```sh
node --test
```

The suite verifies:

- exact traveling-wave phase equations;
- phase-shifted stage equivalence;
- exact velocity, acceleration, and jerk derivatives;
- spatial wave number and phase velocity;
- conservative pressure-angle bounds below 30 degrees;
- FDM clearance at or above 0.35 mm;
- structural walls at or above 2.4 mm;
- guide-channel web and slot-wall constraints;
- part bounding boxes within the 180 × 180 mm bed envelope;
- watertight manifold topology;
- connected positive-volume meshes;
- deterministic binary STL bytes;
- exact encoded triangle counts and finite coordinates;
- deterministic SVG output; and
- project honesty and offline-web constraints.

A passing test run is reproducible computational evidence. It is not evidence that a physical object was made.

## Step 11: Use the kinetic studio for composition studies

The offline studio is in `web/index.html`. It can be opened directly or served locally with:

```sh
node scripts/serve.js
```

Suggested experiments:

1. Start with 8 followers and 45 degrees per stage.
2. Increase eccentricity and observe the wave envelope amplitude.
3. Reduce eccentricity and compare the pressure-angle margin.
4. Change follower count, then use the synchronization button for `360°/count`.
5. Hold follower count fixed while changing phase shift.
6. Increase crank speed and compare maximum acceleration and jerk.
7. Change stage pitch and observe phase velocity in millimetres per second.
8. Export SVG templates and compare their dimensions before any fabrication decision.
9. Export the STL kit and inspect the meshes in a slicer or mesh viewer.

**Suggested software-render figure:** capture a sequence at equal fractions of one crank revolution. Label every frame as a software render and include the exact parameter set in the caption.

## Step 12: Read the plots carefully

The lower-left studio plot is the discrete wave envelope. Points are follower stages; the connecting polyline is a visual aid, not a claim that material exists between followers.

The lower-right plot is the conservative equivalent pressure angle for one representative stage over one revolution. The red reference line marks 30 degrees. Because all stages share the same amplitude and radius but differ only in phase, their pressure-angle curves have the same magnitude envelope shifted in time.

The plots do not include friction, compliance, impact, backlash, or manufacturing error.

## Step 13: Optional reader-directed fabrication workflow

If a reader independently chooses to fabricate the design, a cautious workflow is:

1. Generate the STL files locally.
2. Read the JSON validation manifest.
3. Inspect each mesh in a slicer or mesh-analysis tool.
4. Confirm printer-specific clearances with a small independent test piece selected by the reader.
5. Choose orientation, support, material, and layer settings based on the reader's equipment and judgment.
6. Fabricate at the reader's own risk.
7. Measure shaft diameter, cam diameter, follower thickness, guide slots, bearing notches, crank socket, and overall spacing independently.
8. Adjust parameters if measurements reveal mismatch.
9. Assemble gradually and record actual binding, friction, impact, deformation, or failures truthfully.
10. Separate computational predictions from measured outcomes in any write-up.

The CAD envelope keeps the default crank sweep about 4.44 mm above the housing base plane through a full revolution, so the concept does not require a table edge or riser. This guide still does not promise that the crank will turn freely, that followers will not impact the guide plate, that the square drive will transmit a particular torque, or that any particular clearance will fit on any particular machine.

## Step 14: Assembly concept, clearly labeled as unverified

The computational assembly concept is:

- the housing rests on a tabletop-scale rectangular base;
- the camshaft is lowered into open bearing notches in the two end walls;
- eccentric cams sit below their corresponding follower rods;
- follower feet contact the cams in the idealized kinematic model;
- follower stems pass upward through guide channels; and
- the crank socket engages the square drive end, with the crank sweep modeled to remain above the tabletop plane.

No physical assembly sequence, fastening method, retention method, lubrication choice, wear behavior, or safety margin has been validated in this draft. A future physical build should revise this section only with exact, truthful observations and evidence that actually exists.

## Step 15: Honest visual documentation rules

A reproducible software-render caption should include:

```text
stage count, eccentricity, cam radius, stage pitch, phase shift,
crank angle or time value, omega, mesh quality, software version,
and the explicit label "software render"
```

A physical photograph caption, if one is truthfully produced later, should additionally include fabrication process, material category, measured deviations, assembly method, and whether the image was staged or captured during ordinary operation.

Do not use a software render as a substitute for a physical photograph without labeling it clearly. Do not crop or edit a render in a way that makes it appear to be workshop evidence.

## Step 16: Safety and scope limits

The digital model is small and hand-cranked in concept, but this draft has no physical measurements. A future builder remains responsible for evaluating pinch points, sharp edges, structural failure, small-part hazards, material choice, tool safety, and supervision needs. Nothing here is a safety certification.

The project is not a precision machine-tool design, not a load-bearing mechanism, and not a validated toy. It is a parametric kinetic-sculpture CAD/software study.

## Draft conclusion

WaveCamAutomatonLab turns a phase-shifted sine equation into a mechanism whose moving silhouette is the equation. Eccentricity becomes amplitude, stage spacing becomes spatial sampling, phase shift becomes wave number, and crank speed becomes temporal rhythm. By keeping generation deterministic and local, the project makes its mathematical claims inspectable. By refusing to convert software validation into fabricated physical evidence, the entry can remain technically ambitious, visually clear, and honest.

## Pre-publication checklist

Before any future publication, verify every item again:

- [ ] All images are labeled as CAD/software renders unless they are genuine physical photographs.
- [ ] No sentence asserts successful fabrication unless it actually occurred and is documented.
- [ ] No sentence asserts assembly success, fit, durability, quietness, smooth motion, or safety without physical evidence.
- [ ] No personal information appears in images, manifests, metadata, captions, or filenames.
- [ ] No machine-specific absolute file paths appear in the published text.
- [ ] Exact parameters are stated for each figure.
- [ ] The difference between ideal flat-face pressure angle and the conservative equivalent screening angle remains explicit.
- [ ] The difference between OpenSCAD geometry and JavaScript STL geometry remains explicit.
- [ ] Mesh validation is described as computational evidence only.
- [ ] Contest eligibility, deadline, year, time zone, and rules are rechecked directly from official contest pages before any manual submission.
- [ ] Nothing has been automatically registered, uploaded, submitted, or entered by the software.
