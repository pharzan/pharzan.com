---
layout: layout.vto
title: Fixing Stubborn First-Layer Issues on an Ender-3 S1 Pro Running Klipper
description: "A practical, data-driven Klipper bed-leveling guide for the Creality Ender-3 S1 Pro: diagnosing a +0.15 mm front-bed step, POM V-wheel ripples, X-axis twist compensation, 11x11 saved meshes, and commented G-code workflows."
bodyClass: me-page
date: 2026-12-27 00:55
tags: [3d-printing, ender-3-s1-pro, klipper, bed-leveling, calibration, hardware]
image: /assets/images/ender-s1-pro-bed-leveling-9x9-result.jpg
imageAlt: "All 9 first-layer calibration squares printed cleanly across the textured PEI bed of a Creality Ender-3 S1 Pro after tuning Klipper bed mesh and twist compensation"
---
# Fixing Stubborn First-Layer Issues on an Ender-3 S1 Pro Running Klipper

For a while, calibrating my **Creality Ender-3 S1 Pro** (running **Klipper**, **Mainsail**, **`klipper-macros`**, and a **Zero Y-Offset CR Touch mount** with `x_offset: -46.8, y_offset: 0`) felt like chasing ghosts.

I would level the bed, run a mesh, and print a 9-square first-layer test—only to get the same frustrating split: the rear and left squares stuck fine, while the center, front-center, and front-right squares peeled off or dragged. Lowering the Z-offset just made the other corners scrape.

<figure>
  <img class="wide-crop" src="/assets/images/ender-s1-pro-bed-leveling-before.jpg" alt="Early 9-square first-layer calibration print showing rear and left squares adhering while center, front-center, and front-right squares peel and drag" />
  <figcaption>Where we started: rear and left squares look clean, while center and front-right peel up—even with an active 5×5 bed mesh.</figcaption>
</figure>

Instead of blindly turning bed knobs and re-printing, I started reading Klipper's actual probe numbers and isolating one variable at a time. Here is everything I tried, what the data actually showed, the questions that unlocked the "aha" moments, and the exact workflow that finally got the first layer under control.

---

## The Repeatable Calibration Workflow

If you want the short version before diving into the diagnostics, this is the order that works—because each step depends on the one before it:

<figure>
  <svg viewBox="0 0 760 220" width="100%" role="img" aria-label="Flowchart of the 5-step Klipper bed calibration workflow: Preheat 60C, Screws Tilt Calculate, Axis Twist Compensation, 11x11 Bed Mesh, and Test Print with Live Z-Offset" style="display:block; margin: 1.5em 0; font-family: var(--font-mono);">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
      </marker>
    </defs>
    <rect x="1" y="1" width="758" height="218" fill="var(--code-bg)" stroke="var(--border)" stroke-width="1" />
    <!-- Step 1 -->
    <rect x="20" y="34" width="124" height="86" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="82" y="56" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">1. HEAT SOAK</text>
    <text x="82" y="76" text-anchor="middle" fill="var(--text)" font-size="11">M190 S60</text>
    <text x="82" y="94" text-anchor="middle" fill="var(--muted)" font-size="10">Wait 2–3 min</text>
    <text x="82" y="109" text-anchor="middle" fill="var(--muted)" font-size="10">for bed warp</text>
    <line x1="144" y1="77" x2="166" y2="77" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow)" />
    <!-- Step 2 -->
    <rect x="170" y="34" width="124" height="86" fill="var(--bg)" stroke="var(--border)" stroke-width="1.5" />
    <text x="232" y="56" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">2. CORNERS</text>
    <text x="232" y="76" text-anchor="middle" fill="var(--text)" font-size="11">SCREWS_TILT</text>
    <text x="232" y="94" text-anchor="middle" fill="var(--muted)" font-size="10">Dial knobs to</text>
    <text x="232" y="109" text-anchor="middle" fill="var(--muted)" font-size="10">00:00–00:02</text>
    <line x1="294" y1="77" x2="316" y2="77" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow)" />
    <!-- Step 3 -->
    <rect x="320" y="34" width="128" height="86" fill="var(--bg)" stroke="var(--border)" stroke-width="1.5" />
    <text x="384" y="56" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">3. X-TWIST</text>
    <text x="384" y="76" text-anchor="middle" fill="var(--text)" font-size="11">7-pt Calibrate</text>
    <text x="384" y="94" text-anchor="middle" fill="var(--muted)" font-size="10">Paper test +</text>
    <text x="384" y="109" text-anchor="middle" fill="var(--muted)" font-size="10">SAVE_CONFIG</text>
    <line x1="448" y1="77" x2="470" y2="77" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow)" />
    <!-- Step 4 -->
    <rect x="474" y="34" width="124" height="86" fill="var(--bg)" stroke="var(--border)" stroke-width="1.5" />
    <text x="536" y="56" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">4. 11x11 MESH</text>
    <text x="536" y="76" text-anchor="middle" fill="var(--text)" font-size="11">BED_MESH</text>
    <text x="536" y="94" text-anchor="middle" fill="var(--muted)" font-size="10">Probed once +</text>
    <text x="536" y="109" text-anchor="middle" fill="var(--muted)" font-size="10">SAVE_CONFIG</text>
    <line x1="598" y1="77" x2="620" y2="77" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow)" />
    <!-- Step 5 -->
    <rect x="624" y="34" width="116" height="86" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="682" y="56" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">5. PRINT</text>
    <text x="682" y="76" text-anchor="middle" fill="var(--text)" font-size="11">Auto-load mesh</text>
    <text x="682" y="94" text-anchor="middle" fill="var(--muted)" font-size="10">Live Z-offset</text>
    <text x="682" y="109" text-anchor="middle" fill="var(--muted)" font-size="10">±0.01 mm</text>
    <!-- Footer note -->
    <rect x="20" y="142" width="720" height="54" fill="var(--bg)" stroke="var(--border)" stroke-dasharray="4 3" stroke-width="1" />
    <text x="380" y="164" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="700">Why order matters: Klipper applies X-twist corrections DURING mesh probing.</text>
    <text x="380" y="183" text-anchor="middle" fill="var(--muted)" font-size="10">If you re-run AXIS_TWIST_COMPENSATION_CALIBRATE, always re-probe and save a fresh bed mesh afterward.</text>
  </svg>
</figure>

---

## Step 1: Read the Actual Probe Data Instead of Guessing

Instead of tweaking knobs blindly, I pulled the exact probe points Klipper recorded right before printing `bed mesh.gcode` from Moonraker's `gcode_store` (`GET /server/gcode_store`).

Here is what the adaptive `5×5` mesh saw:

| Row (Y) | X = 18.2 (Left) | X = 60.6 | X = 103.1 (Center) | X = 145.6 | X = 188.0 (Right) |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Rear (Y = 201.8)** | +0.030 | -0.014 | +0.008 | +0.032 | +0.026 |
| **Y = 155.9** | -0.012 | -0.044 | -0.006 | +0.011 | +0.115 |
| **Mid (Y = 110.0)** | -0.060 | -0.077 | **-0.004** | -0.022 | +0.030 |
| **Y = 64.1** | -0.082 | -0.095 | +0.015 | +0.058 | -0.010 |
| **Front (Y = 18.2)** | **+0.115** | **+0.048** | **+0.189** | **+0.142** | **+0.141** |

Every single point along the front row (`Y = 18.2`) jumped **`+0.14` to `+0.19 mm`** higher than `Y = 64.1`—a huge cliff in just 46 mm of Y travel.

My first suspect was the **heated bed cable** hitting the wall behind the printer when the bed moved all the way back (`Y = 15`). We tested that directly:

```gcode
G28                  ; Home all axes
G90                  ; Absolute positioning
G1 Z20 F600          ; Lift nozzle 20 mm clear of the bed
G1 Y15 F3000         ; Move bed toward the rear (nozzle near front edge)
G1 X150 Y18 F6000    ; Park over the front-right zone to inspect cable clearance
```

Everything behind the printer moved freely—no cable snag. Time to measure the Y-axis itself.

---

## Step 2: Isolate the `+0.15 mm` Front Step (5-Point Y-Line Probe)

To see whether the front edge was a gradual slope or a sharp step, I probed five points straight down the middle of the bed (`Y = 18, 35, 50, 65, 110`).

One gotcha we hit immediately: if you run `PROBE` back-to-back without lifting Z, Klipper throws **`Probe triggered prior to movement`**. Adding `G1 Z5 F600` after each `PROBE` fixes it—and you can paste the whole block into Mainsail's console at once (or wrap it in a `[gcode_macro]`):

```gcode
G28                  ; Home all axes
G90                  ; Absolute positioning
G1 Z5 F600           ; Lift to 5 mm before first move

G1 X150 Y18 F6000    ; Front row (CR Touch lands at X=103.2, Y=18.0)
PROBE                ; Measure bed Z at Y=18
G1 Z5 F600           ; Lift Z so probe pin clears before next XY move

G1 X150 Y35 F6000
PROBE                ; Measure bed Z at Y=35
G1 Z5 F600

G1 X150 Y50 F6000
PROBE                ; Measure bed Z at Y=50
G1 Z5 F600

G1 X150 Y65 F6000
PROBE                ; Measure bed Z at Y=65
G1 Z5 F600

G1 X150 Y110 F6000   ; Center of the bed
PROBE                ; Measure bed Z at Y=110
G1 Z10 F600          ; Park safely at 10 mm
```

*(Note: Because my CR Touch has `x_offset: -46.8`, commanding `X150` puts the **probe** at `X = 103.2`.)*

Here are the exact results—first as-is, and then **after cleaning the Y-axis V-slot groove and slightly loosening the Y-belt**:

| Y Position (Probe at X = 103.2) | Run 1 (Initial) | Run 2 (Cleaned Y-rail + looser belt) | Sample Spread |
| --- | ---: | ---: | ---: |
| `Y = 110.0` (Center) | `0.016381 mm` | `0.027631 mm` | `0.000–0.003 mm` |
| `Y = 65.0` | `0.017631 mm` | `0.035131 mm` | `0.003 mm` |
| `Y = 50.0` | `0.077631 mm` | `0.072631 mm` | `0.003 mm` |
| `Y = 35.0` | `0.155131 mm` | `0.155131 mm` | `0.003 mm` |
| `Y = 18.0` (Front) | `0.145131 mm` | `0.147631 mm` | `0.003 mm` |

Two things jumped out immediately:
1. **The CR Touch itself was rock-solid** (`0.000–0.003 mm` spread between samples).
2. **The spike didn't budge after cleaning or loosening the belt.** Belt tension acts horizontally (causing layer shifts or ringing, not Z bumps unless cranked tight enough to rock a loose carriage). The `+0.14 mm` step between `Y = 65` and `Y = 35` was baked into the mechanics.

<figure>
  <svg viewBox="0 0 720 260" width="100%" role="img" aria-label="Chart of the 5-point Y-line probe showing a sharp +0.14 mm step between Y=65 and Y=35 that a 5x5 mesh skips over" style="display:block; margin: 1.5em 0; font-family: var(--font-mono);">
    <rect x="1" y="1" width="718" height="258" fill="var(--code-bg)" stroke="var(--border)" stroke-width="1" />
    <text x="360" y="26" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="700">Y-Axis Profile at X=103.2: Why a 5×5 Mesh Missed the Step</text>
    <!-- Plot area: x=75..670, y=50..205 -->
    <!-- Gridlines -->
    <line x1="75" y1="65" x2="670" y2="65" stroke="var(--border)" stroke-dasharray="3 3" />
    <line x1="75" y1="110" x2="670" y2="110" stroke="var(--border)" stroke-dasharray="3 3" />
    <line x1="75" y1="155" x2="670" y2="155" stroke="var(--border)" stroke-dasharray="3 3" />
    <line x1="75" y1="200" x2="670" y2="200" stroke="var(--border)" stroke-width="1" />
    <line x1="75" y1="50" x2="75" y2="205" stroke="var(--border)" stroke-width="1" />
    <!-- Y-axis labels -->
    <text x="66" y="69" text-anchor="end" fill="var(--muted)" font-size="10">+0.16 mm</text>
    <text x="66" y="114" text-anchor="end" fill="var(--muted)" font-size="10">+0.10 mm</text>
    <text x="66" y="159" text-anchor="end" fill="var(--muted)" font-size="10">+0.04 mm</text>
    <text x="66" y="204" text-anchor="end" fill="var(--muted)" font-size="10">0.00 mm</text>
    <!-- Highlight transition band Y=35..65 (x=216..398) -->
    <rect x="216" y="50" width="182" height="150" fill="var(--accent)" fill-opacity="0.08" />
    <text x="307" y="62" text-anchor="middle" fill="var(--accent)" font-size="10" font-weight="700">SHARP STEP (+0.14 mm in 30 mm)</text>
    <!-- X positions: Y=18->113, Y=35->216, Y=50->307, Y=65->398, Y=110->650 -->
    <!-- Z positions: 0.145->76, 0.155->69, 0.078->127, 0.018->172, 0.016->173 -->
    <!-- Coarse 5x5 line (only probes Y=18 and Y=64) -->
    <line x1="113" y1="76" x2="398" y2="172" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="6 4" />
    <text x="200" y="150" fill="var(--muted)" font-size="10">5×5 skips Y=35..50</text>
    <!-- Actual probed profile -->
    <polyline points="113,76 216,69 307,127 398,172 650,173" fill="none" stroke="var(--accent)" stroke-width="2.5" />
    <!-- Points & labels -->
    <circle cx="113" cy="76" r="4.5" fill="var(--accent)" />
    <text x="113" y="96" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">0.145</text>
    <circle cx="216" cy="69" r="4.5" fill="var(--accent)" />
    <text x="216" y="90" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">0.155</text>
    <circle cx="307" cy="127" r="4.5" fill="var(--accent)" />
    <text x="322" y="122" text-anchor="start" fill="var(--text)" font-size="10" font-weight="700">0.078</text>
    <circle cx="398" cy="172" r="4.5" fill="var(--accent)" />
    <text x="398" y="191" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">0.018</text>
    <circle cx="650" cy="173" r="4.5" fill="var(--accent)" />
    <text x="650" y="191" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">0.016</text>
    <!-- X-axis labels -->
    <text x="113" y="222" text-anchor="middle" fill="var(--muted)" font-size="10">Y=18</text>
    <text x="216" y="222" text-anchor="middle" fill="var(--muted)" font-size="10">Y=35</text>
    <text x="307" y="222" text-anchor="middle" fill="var(--muted)" font-size="10">Y=50</text>
    <text x="398" y="222" text-anchor="middle" fill="var(--muted)" font-size="10">Y=65</text>
    <text x="650" y="222" text-anchor="middle" fill="var(--muted)" font-size="10">Y=110</text>
    <text x="360" y="244" text-anchor="middle" fill="var(--muted)" font-size="10">Bed moves along Y (Y=18 = nozzle near front edge, Y=110 = bed center)</text>
  </svg>
</figure>

---

## Step 3: Prove It With a Mesh-Off Paper Test (`BED_MESH_CLEAR`)

Before trusting the probe, I wanted to know: **did the bed physically rise by ~0.14 mm, or was the probe being fooled by carriage tilt?**

The cleanest way to tell is to turn off the bed mesh (`BED_MESH_CLEAR`) and find the exact Z where a sheet of copy paper (~0.10 mm thick) just starts to drag under the **nozzle**:

```gcode
BED_MESH_CLEAR       ; Disable active mesh compensation
G90                  ; Absolute positioning
G1 Z5 F600           ; Lift safely before XY move
G1 X103 Y110 F6000   ; Move NOZZLE to center (Y=110)
G1 Z0.15 F600        ; Step down 0.05 mm at a time until paper drags
M114                 ; Read exact X, Y, Z coordinates (or check Mainsail Toolhead)

G1 Z5 F600           ; Always lift before moving to the next spot!
G1 X103 Y18 F6000    ; Move NOZZLE to front-center (Y=18)
G1 Z0.20 F600        ; Step down 0.05 mm at a time until paper drags the same
M114                 ; Read exact Z here
```

My `M114` results:
- **Center (`X:103.000 Y:110.000`):** **`Z:0.050`**
- **Front (`X:103.000 Y:18.000`):** **`Z:0.200`**

Difference at the nozzle: **`+0.150 mm`**. Difference at the probe: **`+0.129 mm`**. That proved two things at once:
1. The CR Touch wasn't lying—the front edge really was ~0.14–0.15 mm higher.
2. My overall Z-offset was also ~0.07 mm too high (paper didn't drag at `Y = 110` until `Z = 0.050`, and `variables.cfg` had a `+0.020 mm` surface offset stacked on top).

---

## Step 4: POM V-Wheel Ripples & Why `9×9` Changed Everything

I bumped `[bed_mesh]` from `probe_count: 5,5` to `probe_count: 9, 9` (which Klipper's `ADAPTIVE=1` automatically shrinks for smaller prints and expands for full-bed prints).

When the `9×9` heightmap rendered, a hidden pattern jumped off the screen:

<figure>
  <img class="wide-crop" src="/assets/images/ender-s1-pro-heightmap-9x9.jpg" alt="9x9 Mainsail bed heightmap showing the red front ridge at Y=18-45 and repeating waves along both X and Y" />
  <figcaption>The 9×9 heightmap: the sharp red ridge along the front matches our Y-line probe, and repeating ~75 mm waves show up along both X and Y.</figcaption>
</figure>

### Key learnings from the 9×9 map
- **Tracking the right axes:** On an Ender-3 S1 Pro, the toolhead moves along **X** (left/right) and **Z** (height), while the bed moves along **Y** (back/front—`Y = 0` pushes the bed to the back so the nozzle sits over the front edge).
- **Why `~75 mm` waves appear:** A 24 mm Ender-3 POM V-wheel has a circumference of `π × 24 = 75.4 mm`. Slightly flat-spotted or over-tightened POM wheels create a repeating wave every ~75–80 mm—which a `5×5` grid (~46 mm spacing) skips right across, causing bicubic interpolation to overshoot.
- **Does probing 81–121 points wear out a CR Touch?** No. Unlike mechanical microswitches, the CR Touch uses a metal pin with an **optical sensor**, rated for hundreds of thousands of cycles. The only cost of dense probing is time (~2–3 minutes).

Switching to `9×9` immediately fixed the peeling squares—every single one of the 9 squares stuck cleanly:

<figure>
  <img class="wide-crop" src="/assets/images/ender-s1-pro-bed-leveling-9x9-result.jpg" alt="9-square first-layer test with 9x9 mesh where all 9 squares adhered cleanly, with only the right column slightly too close" />
  <figcaption>First print with the 9×9 mesh: all 9 squares stuck cleanly for the first time. Only the right column is still slightly too close.</figcaption>
</figure>

---

## Step 5: Leveling Corners & Auto-Loading an `11×11` Saved Mesh

With the `9×9` print adhering everywhere, two things remained: dialing in the bed corners and avoiding a 3-minute `11×11` probe before every print.

First, I ran `SCREWS_TILT_CALCULATE` at `60 °C` and adjusted the knobs until all four corners were within `00:00–00:01` (`0.067–0.082 mm` total spread):

<figure>
  <img class="wide-crop" src="/assets/images/ender-s1-pro-screws-tilt.png" alt="Mainsail Screws Tilt Adjust popup showing Front Left Base (0.073), Front Right 00:01 (0.082), Rear Right 00:01 (0.067), and Rear Left 00:00 (0.077)" />
  <figcaption>SCREWS_TILT_CALCULATE dialed in within 00:00–00:01 across all four corners.</figcaption>
</figure>

Next, I bumped `probe_count` to `11, 11` and probed **one master mesh** at `60 °C` after a 2–3 minute heat soak:

```gcode
M190 S60             ; Heat bed to 60°C and wait (let it heat-soak 2–3 min!)
G28                  ; Home all axes at temp
BED_MESH_CALIBRATE   ; Probe the full 11x11 mesh (121 points)
SAVE_CONFIG          ; Save to printer.cfg [bed_mesh default] and restart Klipper
```

The resulting `11×11` heightmap came out repeatable to the thousandth of a millimeter compared to `9×9` (`-0.112` to `+0.147 mm`, `0.259 mm` total range), hugging every wave cleanly:

<figure>
  <img class="wide-crop" src="/assets/images/ender-s1-pro-heightmap-11x11.jpg" alt="11x11 Mainsail bed heightmap ranging from -0.112 mm to +0.147 mm with tight wireframe tracking" />
  <figcaption>11×11 heightmap (-0.112 to +0.147 mm): tight wireframe tracking and balanced edges.</figcaption>
</figure>

### Zero-probe print starts (without touching Cura)
Because my Cura start G-code uses `klipper-macros` (`_PRINT_START_PHASE_INIT`, `_PRINT_START_PHASE_PROBING`, etc.), I didn't need to re-slice a single file. Adding two options to `[gcode_macro _km_options]` in `printer.cfg` handled everything automatically:

- **`variable_start_try_saved_surface_mesh: True`**: `_PRINT_START_PHASE_INIT` auto-loads the saved `11×11` `default` mesh (`Loaded mesh: default`), and `_PRINT_START_PHASE_PROBING` skips bed probing.
- **`variable_start_extruder_preheat_scale: 0.7`**: Preheats the nozzle to 70% of target temp (~140 °C for PLA) while the bed heats—cutting wait time without oozing.
- **`variable_start_clear_adjustments_at_end: True`** *(kept as default)*: Resets Mainsail's temporary Speed/Flow sliders back to 100% after each print so a slowed-down print doesn't carry over to the next one (while keeping your saved Z-offset intact in `variables.cfg`).

---

## Step 6: Why the Right Side Stayed Too Close (X-Axis Twist & Unprobed Edge)

Even with the saved `11×11` mesh loaded and corners leveled, the right column of squares still showed fine ridges from being slightly too close:

<figure>
  <img class="wide-crop" src="/assets/images/ender-s1-pro-bed-leveling-11x11-result.jpg" alt="9-square test print with 11x11 saved mesh showing clean adhesion everywhere, with slight over-squish ridges on the right side" />
  <figcaption>11×11 saved mesh print: solid adhesion everywhere, but the right side still shows slightly too much squish.</figcaption>
</figure>

When a denser mesh doesn't fix one side being consistently too close, **probing even more points (`15×15`) won't help**—it means the **probe and the nozzle are disagreeing** on that side of the bed.

### Why the probe can't fix X-axis twist by itself
My CR Touch sits **`46.8 mm` to the left of the nozzle**. Think of the toolhead carriage like a tiny seesaw: if the X-axis extrusion twists even a fraction of a degree as it moves right, the probe dips slightly while the nozzle lifts (or vice versa). The probe only knows where *it* touched the bed—it has no way to see where the *nozzle* is.

*(That's also why printers that probe directly with the nozzle—via a load cell, piezo sensors under the bed, or Voron Tap—never need twist compensation: zero offset between probe and nozzle means gantry twist can't separate them.)*

<figure>
  <svg viewBox="0 0 720 240" width="100%" role="img" aria-label="Diagram showing how a 46.8 mm horizontal offset between the CR Touch probe and nozzle acts like a seesaw when the X-axis extrusion twists" style="display:block; margin: 1.5em 0; font-family: var(--font-mono);">
    <rect x="1" y="1" width="718" height="238" fill="var(--code-bg)" stroke="var(--border)" stroke-width="1" />
    <text x="360" y="26" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="700">The "Seesaw" Effect: Why a 46.8 mm Probe Offset Needs Twist Compensation</text>
    <!-- Left side: Ideal (level X-beam) -->
    <rect x="20" y="44" width="325" height="176" fill="var(--bg)" stroke="var(--border)" stroke-width="1" />
    <text x="182" y="64" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">IDEAL (NO TWIST)</text>
    <rect x="90" y="88" width="185" height="20" fill="var(--code-bg)" stroke="var(--text)" stroke-width="1.5" />
    <text x="182" y="102" text-anchor="middle" fill="var(--muted)" font-size="10">X-Carriage</text>
    <!-- Probe & Nozzle -->
    <rect x="108" y="108" width="18" height="36" fill="var(--accent)" fill-opacity="0.25" stroke="var(--accent)" stroke-width="1.5" />
    <line x1="117" y1="144" x2="117" y2="164" stroke="var(--accent)" stroke-width="2" />
    <text x="117" y="180" text-anchor="middle" fill="var(--text)" font-size="10">Probe</text>
    <polygon points="242,108 262,108 252,148" fill="var(--muted)" fill-opacity="0.35" stroke="var(--text)" stroke-width="1.5" />
    <text x="252" y="180" text-anchor="middle" fill="var(--text)" font-size="10">Nozzle</text>
    <!-- Offset bracket -->
    <line x1="117" y1="126" x2="252" y2="126" stroke="var(--muted)" stroke-dasharray="3 2" />
    <text x="184" y="122" text-anchor="middle" fill="var(--muted)" font-size="9">46.8 mm</text>
    <!-- Bed line -->
    <line x1="45" y1="192" x2="320" y2="192" stroke="var(--text)" stroke-width="2" />
    <text x="182" y="209" text-anchor="middle" fill="var(--muted)" font-size="10">Probe Z == Nozzle Z</text>
    <!-- Right side: Twisted X-beam -->
    <rect x="375" y="44" width="325" height="176" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.2" />
    <text x="537" y="64" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">TWISTED X-EXTRUSION (RIGHT SIDE)</text>
    <g transform="rotate(6 537 98)">
      <rect x="445" y="88" width="185" height="20" fill="var(--code-bg)" stroke="var(--text)" stroke-width="1.5" />
      <text x="537" y="102" text-anchor="middle" fill="var(--muted)" font-size="10">Tilted Carriage</text>
      <rect x="463" y="108" width="18" height="36" fill="var(--accent)" fill-opacity="0.25" stroke="var(--accent)" stroke-width="1.5" />
      <line x1="472" y1="144" x2="472" y2="160" stroke="var(--accent)" stroke-width="2" />
      <polygon points="597,108 617,108 607,154" fill="var(--accent)" fill-opacity="0.4" stroke="var(--accent)" stroke-width="1.5" />
    </g>
    <text x="470" y="180" text-anchor="middle" fill="var(--text)" font-size="10">Probe higher</text>
    <text x="606" y="180" text-anchor="middle" fill="var(--accent)" font-size="10" font-weight="700">Nozzle lower!</text>
    <line x1="400" y1="192" x2="675" y2="192" stroke="var(--text)" stroke-width="2" />
    <text x="537" y="209" text-anchor="middle" fill="var(--muted)" font-size="10">Probe thinks bed is low → nozzle squishes too close</text>
  </svg>
</figure>

### Fixing it with 7-point `AXIS_TWIST_COMPENSATION_CALIBRATE`
My earlier 3-point twist calibration had returned `[-0.0017, +0.0083, -0.0067]`—too coarse to catch a twist right near the right end of the rail. Re-running with **7 points** (`SAMPLE_COUNT=7`) nailed it:

```gcode
G28
AXIS_TWIST_COMPENSATION_CALIBRATE SAMPLE_COUNT=7   ; Paper test at 7 X positions (X=30..185)
SAVE_CONFIG                                        ; Save twist offsets & restart
```

Look at the 7-point output from Klipper:

```text
AXIS_TWIST_COMPENSATION_CALIBRATE: Calibration complete,
offsets: [-0.0075, +0.0100, -0.0113, +0.0050, +0.0100, +0.0150, -0.0212],
mean z_offset: 0.007750
```

Points 1–6 (`X = 30..159`) stayed within `±0.015 mm`, and then Point 7 (`X = 185`, far right) dropped to **`-0.0212 mm`**—a **`0.036 mm` drop right at the right edge** (`+0.015` → `-0.021`). That matched the extra squish on the right column almost to the hundredth of a millimeter.

### The Final Breakthrough: Extending Probe Reach to `X = 203`
Even after saving the 7-point twist calibration and re-probing, the far-right squares (`X = 200`) were still slightly too tight. One quick 30-second paper test **with the saved mesh loaded** immediately isolated why:

```gcode
G28
BED_MESH_PROFILE LOAD=default   ; Load saved 11x11 mesh
G90
G1 Z5 F600
G1 X30 Y110 F6000               ; Left side (inside mesh)
G1 Z0.10 F600                   ; Check paper drag

G1 Z5 F600
G1 X170 Y110 F6000              ; Right-center (inside mesh) — matched X=30!

G1 Z5 F600
G1 X200 Y110 F6000              ; Far right (OUTSIDE X=188 mesh) — much tighter!
```

`X = 30` and `X = 170` felt identical—proving the 7-point twist compensation and `11×11` mesh were working properly. *Only* `X = 200` was tighter, because `x_offset: -46.8` combined with `position_max: 235` stopped the probe at **`X = 188.2`**, forcing Klipper to clamp Z flat past `X = 188`.

Instead of moving the CR Touch or adding a second probe, we checked how much physical X-axis travel remained past `235` safely by hand:

```gcode
G28
G90
G1 Z20 F600
G1 X235 F3000        ; Park at the stock software limit
M84                  ; Release steppers, then gently slide Sprite right by hand
```

Even with a 2–3 mm safety buffer before the right upright (and plenty of ribbon-cable slack), there was **`15 mm`** of free travel. Updating `[stepper_x]` `position_max: 250`, `[bed_mesh]` `mesh_max: 203, 220`, and `[axis_twist_compensation]` `calibrate_end_x: 200` extended probing all the way to **`X = 203`**—covering over **92%** of the `220×220` printable area cleanly (while keeping Cura's `220×220` bed size intact).

Re-probing the `11×11` mesh (`X = 10..203`, `Y = 10..220`) shifted the mesh range from `-0.112..+0.147 mm` to **`-0.108..+0.179 mm`** (`0.287 mm` total)—catching the exact **`+0.032 mm` upward lip** past `X = 188` that had been squishing the right column.

### Quick Cura tip for testing just the right side
Instead of waiting 23 minutes for a Raft-heavy multi-square print, drop a single cube from Cura's **Calibration Shapes** plugin, uncheck **Uniform Scaling**, scale it to **`25 × 190 × 0.2 mm`** along the right edge (or 5 `25 × 25 × 0.2 mm` squares), and set **Build Plate Adhesion Type → `None`**. It slices to 1 layer and prints in ~4–5 minutes.

<figure>
  <img class="wide-crop" src="/assets/images/ender-s1-pro-bed-leveling-final.jpg" alt="Clean direct-to-PEI first layer on the Ender-3 S1 Pro printed at 210 C nozzle, 65 C bed, 0.24 mm initial layer height, 120% line width, and 80 mm/s travel speed with the 11x11 X=10..203 saved mesh" />
  <figcaption>Clean direct-to-PEI first layer: 210 °C / 65 °C, 0.24 mm initial layer, 120% line width, 80 mm/s initial travel, and the 11×11 (X = 10..203) saved mesh.</figcaption>
</figure>

---

## Complete Working Settings Reference (Cura + Klipper + Mainsail)

### 1. Cura Machine Settings & Start/End G-Code

- **Dimensions:** `X (Width): 220.0 mm`, `Y (Depth): 220.0 mm`, `Z (Height): 270.0 mm`
- **Build plate shape:** Rectangular (`Origin at center`: unchecked, `Heated bed`: checked)
- **G-code flavor:** `Marlin`

**Start G-code** (uses `klipper-macros` phases—no changes needed when switching between adaptive and saved meshes):
```gcode
M190 S0
M109 S0
_PRINT_START_PHASE_INIT EXTRUDER={material_print_temperature_layer_0} BED={material_bed_temperature_layer_0} NOZZLE_SIZE={machine_nozzle_size}
_PRINT_START_PHASE_PREHEAT
_PRINT_START_PHASE_PROBING
_PRINT_START_PHASE_EXTRUDER
_PRINT_START_PHASE_PURGE
```

**End G-code:**
```gcode
PRINT_END
```

---

### 2. Cura Print Profile Settings (Direct-to-PEI PLA)

These are the exact Cura settings that produced the clean direct-to-PEI first layer above:

| Setting | Value | Why |
| --- | --- | --- |
| **Layer Height** | `0.20 mm` | Standard quality |
| **Initial Layer Height** | `0.24 mm` | Absorbs `±0.03 mm` variance without scraping or peeling |
| **Initial Layer Line Width** | `120%` (`0.48 mm`) | Pushes molten PLA firmly into textured PEI valleys |
| **Printing Temp (Initial / Normal)** | `210 °C` / `200 °C` | Extra flow on layer 1 for grip, cooler above for clean bridging |
| **Build Plate Temp (Initial / Normal)** | `65 °C` / `60 °C` | Stronger PEI adhesion on layer 1 |
| **Build Plate Adhesion** | `Brim` | Holds corners; enable **Brim Only on Outside** to keep inner slots clean |
| **Skin Overlap Percentage** | `20–25%` | Prevents pinholes where diagonal skin meets walls |
| **Combing Mode** | `Not in Skin` | Stops travel moves from dragging wisps across open holes |
| **Initial Layer Speed** | `20 mm/s` | Slow, reliable first-layer laydown |
| **Initial Layer Travel Speed** | `80 mm/s` | Down from `150 mm/s` so rapid moves don't snag small cutout corners |
| **Top/Bottom / Walls / Infill Speeds** | `35` / `50` / `70 mm/s` | Balanced speed (`Support Speed: 50 mm/s`) |
| **Infill** | `15%` Quarter Cubic (`0.48 mm` line width) | Rigid internal structure without long print times |
| **Retraction (Sprite Direct Drive)** | `0.8 mm` @ `40 mm/s` (`F2400`) | Clean retractions without heat creep |
| **Raft Air Gap** *(if using a raft)* | `0.18–0.20 mm` | Smooths out the bumpy bottom caused by Cura's `0.30 mm` default |

---

### 3. Klipper `printer.cfg` Reference

```ini
[stepper_x]
step_pin: PC2
dir_pin: PB9
enable_pin: !PC3
microsteps: 16
rotation_distance: 40
endstop_pin: !PA5
position_max: 250                  # +15 mm verified safe travel past stock 235
position_min: -5
position_endstop: -5
homing_speed: 50

[stepper_y]
step_pin: PB8
dir_pin: PB7
enable_pin: !PC3
microsteps: 16
rotation_distance: 40
endstop_pin: !PA6
position_endstop: -8
position_max: 235
position_min: -8
homing_speed: 50

[stepper_z]
step_pin: PB6
dir_pin: !PB5
enable_pin: !PC3
microsteps: 16
rotation_distance: 8
endstop_pin: probe:z_virtual_endstop
position_max: 270
position_min: -4

[bltouch]
sensor_pin: ^PC14
control_pin: PC13
x_offset: -46.8                    # Zero Y-Offset CR Touch mount
y_offset: 0
#z_offset: 0
probe_with_touch_mode: true
stow_on_each_sample: false
samples: 2
samples_result: median
samples_tolerance: 0.02
samples_tolerance_retries: 3

[bed_mesh]
speed: 120
mesh_min: 10, 10
mesh_max: 203, 220                 # Max probe X = 250 - 46.8 = 203.2
probe_count: 11, 11                # Dense enough to track ~75 mm POM-wheel waves
algorithm: bicubic
fade_start: 1.0
fade_end: 10.0
fade_target: 0

[axis_twist_compensation]
calibrate_start_x: 30
calibrate_end_x: 200
calibrate_y: 110

[safe_z_home]
home_xy_position: 164.3, 117.5
speed: 75
z_hop: 10
z_hop_speed: 5

[screws_tilt_adjust]
screw1: 67, 29
screw1_name: front left screw
screw2: 234, 29
screw2_name: front right screw
screw3: 234, 198
screw3_name: rear right screw
screw4: 67, 198
screw4_name: rear left screw
horizontal_move_z: 10
speed: 120
screw_thread: CW-M4

[gcode_macro _km_options]
variable_start_home_z_at_temp: True
variable_start_level_bed_at_temp: True
variable_start_try_saved_surface_mesh: True   # Auto-load saved 11x11 'default' mesh
variable_start_extruder_preheat_scale: 0.7    # Preheat nozzle to ~70% while bed heats
variable_start_purge_length: 30               # Slightly longer for better nozzle cleaning
variable_start_end_park_y: 230                # Don't hit the back of the printer
gcode:

[gcode_macro _km_mesh_if_needed]
gcode:
  {% if not printer.bed_mesh.profile_name %}
    BED_MESH_CALIBRATE ADAPTIVE=1
  {% endif %}
```

**Calibrated `SAVE_CONFIG` summary:**
- **`[bltouch]` `z_offset`:** `0.317`
- **`[input_shaper]`:** `mzv` @ `64.4 Hz` (X) / `ei` @ `53.2 Hz` (Y)
- **`[axis_twist_compensation]` (7-point):** `z_compensations = -0.007500, 0.010000, -0.011250, 0.005000, 0.010000, 0.015000, -0.021250`
- **`[bed_mesh default]`:** `11×11` (`X = 10.0..203.0`, `Y = 10.0..220.0`, range `-0.108` to `+0.179 mm`)

---

### 4. Mainsail & `variables.cfg` Reference

`klipper-macros` stores the active surface Z-offset in `~/printer_data/config/variables.cfg` (currently `-0.045 mm` for `default`):

```ini
[Variables]
bed_surfaces = {'active': 'default', 'available': {'default': {'offset': -0.045}}, 'endstop_z': 0.0, 'probe_z': 2.61}
```

Handy Mainsail console commands:
```gcode
M114                         ; Print current X, Y, Z coordinates
SET_SURFACE_ACTIVE           ; Show active bed surface and saved Z offset
SET_GCODE_OFFSET Z_ADJUST=-0.02  ; Nudge active surface Z offset down 0.02 mm
BED_MESH_CLEAR               ; Disable mesh temporarily for raw nozzle paper tests
SAVE_CONFIG                  ; Persist BLTouch, twist, or bed mesh calibration
```
