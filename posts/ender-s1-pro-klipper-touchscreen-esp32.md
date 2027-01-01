---
layout: layout.vto
title: Reviving the Stock Ender-3 S1 Pro Touchscreen for Klipper
description: "How I turned the stock Creality Ender-3 S1 Pro DWIN T5L touchscreen into a responsive 12-page Klipper interface using an ESP32-C3 USB-UART bridge, a stdlib Python daemon on Armbian, UART display flashing, and a 3-part zero-hardware dovetail mount."
bodyClass: me-page
date: 2026-12-28 21:00
tags: [3d-printing, ender-3-s1-pro, klipper, esp32, dwin, hardware, cad, diy]
image: /assets/images/ender-screen-installed-live.jpg
imageAlt: "Stock Ender-3 S1 Pro DWIN touchscreen running the custom 12-page Klipper UI mid-print at 73%, mounted on the 3-part dovetail bracket alongside the USB camera and ESP32-C3"
---
# Reviving the Stock Ender-3 S1 Pro Touchscreen for Klipper

When you switch a **Creality Ender-3 S1 Pro** from Marlin to Klipper, the stock color touchscreen becomes a useless paperweight. Most people either throw it in a drawer and use Mainsail from a phone, or buy a Raspberry Pi + HDMI/DSI touchscreen.

Since I had already repurposed a cheap **S905L3A Android TV box** as my dedicated Armbian Klipper host ([see the companion post](/posts/armbian-klipper-android-tv-box/)), I wanted to bring the stock **DWIN T5L** touchscreen back to life with a custom **12-page Klipper UI**—without buying a new display and without needing an SD card every time I tweak a button or color.

Here is the full build: the architecture shift from standalone Wi-Fi to a rock-solid USB-UART bridge, flashing the DWIN display over UART, the hardware/firmware bugs we hit along the way, and the 3-part zero-hardware dovetail bracket that holds the screen, TV box, ESP32-C3, and USB camera together.

<figure>
  <img class="wide-crop" src="/assets/images/ender-screen-installed-live.jpg" alt="Stock Ender-3 S1 Pro DWIN touchscreen running the custom 12-page Klipper UI mid-print at 73%, mounted on the 3-part dovetail bracket alongside the USB camera and ESP32-C3" />
  <figcaption>Live mid-print on the Ender-3 S1 Pro: Active Print page showing 73% progress, 200 °C / 60 °C temps, live Z-offset, and speed/fan controls—mounted alongside the USB camera and ESP32-C3 bridge.</figcaption>
</figure>

---

## The Architecture Shift: Why We Killed Wi-Fi on the ESP32

My first prototype ran everything directly on an **ESP32-C3 SuperMini** over Wi-Fi: the microcontroller connected to my router, polled Moonraker's REST API, rendered the 12 pages, and drove the DWIN screen over UART.

In practice, it had two annoying flaws:
1. **Slow, blocking startup:** The screen sat on `Connecting Wi-Fi...` every time it powered up.
2. **Flaky wireless link:** Because the ESP32-C3 was already plugged into the Armbian box's USB port for power, routing printer telemetry through the Wi-Fi router and back to the box right next to it was pure overhead.

Flipping the architecture fixed both problems at once:

<figure>
  <svg viewBox="0 0 760 220" width="100%" role="img" aria-label="System architecture diagram: Armbian host running Klipper, Moonraker, ustreamer, and ender-screen.service connected over USB-CDC to ESP32-C3 bridge and UART1 to the DWIN T5L touchscreen" style="display:block; margin: 1.5em 0; font-family: var(--font-mono);">
    <defs>
      <marker id="arrow-arch" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
      </marker>
    </defs>
    <rect x="1" y="1" width="758" height="218" fill="var(--code-bg)" stroke="var(--border)" stroke-width="1" />
    <!-- Armbian Host -->
    <rect x="20" y="24" width="230" height="172" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="135" y="46" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">ARMBIAN HOST (192.168.1.200)</text>
    <rect x="34" y="58" width="202" height="32" fill="var(--code-bg)" stroke="var(--border)" stroke-width="1" />
    <text x="135" y="78" text-anchor="middle" fill="var(--text)" font-size="10">Klipper + Moonraker (:7125)</text>
    <rect x="34" y="98" width="202" height="32" fill="var(--code-bg)" stroke="var(--border)" stroke-width="1" />
    <text x="135" y="118" text-anchor="middle" fill="var(--text)" font-size="10">ustreamer (USB Webcam)</text>
    <rect x="34" y="138" width="202" height="44" fill="var(--code-bg)" stroke="var(--accent)" stroke-width="1" />
    <text x="135" y="157" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">ender-screen.service</text>
    <text x="135" y="173" text-anchor="middle" fill="var(--muted)" font-size="9">Python stdlib daemon</text>

    <!-- USB-CDC Link -->
    <line x1="250" y1="160" x2="338" y2="160" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow-arch)" />
    <text x="294" y="148" text-anchor="middle" fill="var(--muted)" font-size="9">USB-CDC</text>
    <text x="294" y="176" text-anchor="middle" fill="var(--muted)" font-size="9">/dev/ttyACM0</text>

    <!-- Printer Mainboard -->
    <line x1="250" y1="74" x2="338" y2="74" stroke="var(--border)" stroke-width="1.5" marker-end="url(#arrow-arch)" />
    <text x="294" y="64" text-anchor="middle" fill="var(--muted)" font-size="9">CH340 USB</text>
    <rect x="342" y="48" width="170" height="52" fill="var(--bg)" stroke="var(--border)" stroke-width="1.5" />
    <text x="427" y="71" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Ender-3 S1 Pro</text>
    <text x="427" y="88" text-anchor="middle" fill="var(--muted)" font-size="9">STM32 Mainboard</text>

    <!-- ESP32-C3 Bridge -->
    <rect x="342" y="128" width="170" height="68" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="427" y="149" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">ESP32-C3 SuperMini</text>
    <text x="427" y="166" text-anchor="middle" fill="var(--text)" font-size="10">Pure USB ↔ UART1</text>
    <text x="427" y="182" text-anchor="middle" fill="var(--muted)" font-size="9">Wi-Fi &amp; BLE disabled</text>

    <!-- UART1 Link -->
    <line x1="512" y1="160" x2="578" y2="160" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow-arch)" />
    <text x="545" y="148" text-anchor="middle" fill="var(--muted)" font-size="9">115200</text>
    <text x="545" y="176" text-anchor="middle" fill="var(--muted)" font-size="9">GPIO6/7</text>

    <!-- DWIN Screen -->
    <rect x="582" y="120" width="158" height="76" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="661" y="144" text-anchor="middle" fill="var(--accent)" font-size="11" font-weight="700">DWIN T5L Screen</text>
    <text x="661" y="163" text-anchor="middle" fill="var(--text)" font-size="10">DGUS II (v43 20)</text>
    <text x="661" y="180" text-anchor="middle" fill="var(--muted)" font-size="9">2.3 ms round-trip</text>
  </svg>
</figure>

- **On the ESP32-C3 (`esp32-c3-usb-bridge`):** Wi-Fi and BLE are completely off (`btStop()`). It boots in ~400 ms into a transparent 115200-baud USB-CDC ↔ UART bridge.
- **On the Armbian host (`ender-screen.service`):** A zero-dependency stdlib Python daemon auto-discovers `/dev/serial/by-id/usb-Espressif*`, speaks the `5A A5` DWIN DGUS II protocol over `termios`, polls local Moonraker (`127.0.0.1:7125`) over loopback, and handles all 12 UI pages with a **~2.3 ms** DWIN round-trip time.

<figure>
  <img class="wide-crop" src="/assets/images/ender-screen-esp32-wiring.jpg" alt="ESP32-C3 SuperMini wired directly to the back of the Ender-3 S1 Pro DWIN T5L display (+5V, RX2, TX2, GND)" />
  <figcaption>ESP32-C3 SuperMini wired directly to the back of the Ender-3 S1 Pro DWIN T5L display (<code>+5V</code>, <code>RX2</code>, <code>TX2</code>, <code>GND</code>).</figcaption>
</figure>

---

## Designing & Flashing a Custom 12-Page DWIN UI

The Ender-3 S1 Pro screen uses DWIN's **T5L DGUS II** engine (`480×800` portrait canvas). Instead of hand-hex-editing DGUS tables, I built the UI pipeline from:

1. **Background PNGs** (`page0_boot.png` through `page11_webcam.png`) laid out in FigCraft.
2. **`ui/project.yaml`**, defining every `return_key` touch box (`VP 0x2000`) and text/graphics VP (`0x1100..0x6000`).
3. **`dwin-go`**, compiling the assets into `out/DWIN_SET/` (`13_touch.bin`, `14_display.bin`, `22_init.bin`, font bins, and `.icl` image packs).
4. **`ui/uart_flash.py`**, which streams `32 KB` blocks to staging VP `0x8000` and triggers T5L flash writes via `0x00AA`—so I can update touch hitboxes or display descriptors **over UART** without pulling the microSD card out of the back of the screen.

> **Source & design files:** [GitHub repository (pharzan/ender-s1-pro-klipper-screen)](https://github.com/pharzan/ender-s1-pro-klipper-screen) · [ender-screen.fig](/assets/files/ender-screen/ender-screen.fig) (Figma) · [ender-screen.figcraft](/assets/files/ender-screen/ender-screen.figcraft) (FigCraft source)

<section
  class="dwin-prototype"
  data-dwin-prototype
  data-asset-base="/assets/images/ender-screen-ui"
  aria-label="Interactive 12-page Ender-3 S1 Pro Klipper touchscreen prototype"
>
  <div class="dwin-prototype-stage">
    <div class="dwin-prototype-bezel">
      <img
        data-dwin-screen
        src="/assets/images/ender-screen-ui/page1.png"
        alt="Ender-3 S1 Pro DWIN UI — Page 01: Home Dashboard"
      />
      <div class="dwin-prototype-hotspots" data-dwin-hotspots-layer></div>
    </div>
  </div>
  <div class="dwin-prototype-controls">
    <select class="dwin-prototype-select" data-dwin-select aria-label="Select UI screen"></select>
    <div class="dwin-prototype-group" role="group" aria-label="Page navigation">
      <button type="button" class="dwin-prototype-btn" data-dwin-prev>Prev</button>
      <button type="button" class="dwin-prototype-btn" data-dwin-next>Next</button>
    </div>
    <button type="button" class="dwin-prototype-btn" data-dwin-hotspots aria-pressed="false">Show hotspots</button>
    <button type="button" class="dwin-prototype-btn" data-dwin-home>Home</button>
    <span class="dwin-prototype-hint">Tap the screen to navigate all 12 pages</span>
  </div>
</section>
<script defer src="/assets/scripts/dwin-prototype.js"></script>

### Real DWIN Quirks We Had to Solve

- **Webcam frames froze `VP 0x6000`:** DWIN's built-in `0x5A08` hardware JPEG overlay decoded 2–6 sharp `320×176` frames and then locked up the display controller (and blinked between frames). We switched the default renderer to wire-rate-paced (`9.5 KB/s` vs `11.5 KB/s` 115200-baud ceiling) **horizontal-RLE `basic_graphics` (`VP 0x4000`)** at `56×32`—zero blink, zero freezes.
- **Orange `SHUTDOWN` alert + tap-to-Macros:** When Klipper entered `shutdown` after an MCU disconnect, Moonraker rejected every G-code tap with `HTTP 400`, while the screen header still cheerfully said `STANDBY` in green. We patched DWIN Description Pointer `SP = 0x5000` onto `VP 0x1100` in `14_display.bin` and flashed slot 14 over UART. Now Python switches the header color to **orange (`0xFB82`)** and text to `SHUTDOWN` whenever Klipper isn't `ready`—and tapping the header jumps straight to **Macros → FW Restart**.
- **Interactive `SCREWS_TILT_CALCULATE`:** Klipper's `screws_tilt_adjust` object reports results keyed as `"screw1".."screw4"` with `"adjust"` (not `"rear_left"` / `"adjustment"`). Mapping `screw1..4` from `configfile.settings`, running `SCREWS_TILT_CALCULATE` in a background thread (`120 s` timeout), and expanding `13_touch.bin` hitboxes over the 4 colored dots on the 3D bed diagram made both the cards and the bed dots interactive.

---

## Hardware & Firmware Debugging War Stories

Two bugs cost hours before yielding to simple, methodical checks:

1. **The dead `GPIO20` pin:** After reconnecting the ESP32-C3, the screen sat stuck on `"Connecting to ESP32..."`—the baked-in `22_init.bin` splash text—and every DWIN version probe timed out. Adding a quick `DIAG` command that sampled `INPUT_PULLDOWN` and `INPUT_PULLUP` with the screen unplugged caught it immediately:
   ```text
   GPIO6:  float=1 pd=0 pu=1   <-- healthy
   GPIO7:  float=1 pd=0 pu=1   <-- healthy
   GPIO20: float=0 pd=0 pu=0   <-- shorted to GND
   ```
   Moving `ScreenSerial` from `Serial0` (`GPIO20/21`) to `Serial1` (`GPIO6/7`) brought `DWIN version v43 20` right back.
2. **The "clever" auto-flip hang:** Earlier, I added TX/RX auto-detection that flipped `GPIO6 ↔ GPIO7` if `unansweredUsbTx >= 14` and `(now - lastValidScrMs) > 2500`. That looked harmless until the screen sat idle on Z-Offset for >2.5 seconds: the very next 14-byte write triggered the flip **200 µs later**—before the 115200-baud frame even reached the screen—leaving the display deaf to touches. Removing auto-detection completely, hardcoding `RX=GPIO6, TX=GPIO7`, and adding a 10-second host keepalive (`VP 0x0014`) cured the hangs for good.

---

## The 3D-Printed 3-Part Split Dovetail Mount

To tidy up the printer front-left corner, I designed a bracket (`screen-wide-split`) that mounts the **DWIN screen**, the **Armbian Android TV box**, the **ESP32-C3** (in an underside spring clip), and the **USB camera** on one rigid unit—using **zero extra hardware** beyond the printer's three M4 corner screws.

<img class="wide-crop" src="/assets/images/ender-screen-mount-assembly.png" alt="Full CAD assembly render showing the Ender-3 S1 Pro screen, TV box pocket, camera arm, and ESP32-C3 mounted together" />

Splitting the earlier tall single-piece bracket into three flat-printing pieces dropped the maximum Z print height from **`147.5 mm` down to `70.0 mm`**, eliminated tall support towers (using 45° arches and corbels), and joined everything with **`0.20 mm` clearance vertical blind dovetails**:

| Part | Print Orientation | Bounding Box (mm) | Volume |
| --- | --- | --- | ---: |
| **1. Base** (printer mount, TV box tray, sockets) | Flat on tray bottom | `122.4 × 137.0 × 70.0` | `98.2 cm³` |
| **2. Screen deck** (keyholes, ESP32 clip, 2 tenons) | Flat on display face | `90.0 × 79.6 × 46.0` | `54.3 cm³` |
| **3. Camera arm** (arm, swivel post, tenon) | Flat on arm underside | `142.3 × 53.7 × 42.0` | `70.2 cm³` |

<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:12px; margin:1.5em 0;">
  <figure style="margin:0;">
    <img src="/assets/images/ender-screen-mount-assembled.png" alt="Assembled 3-part split dovetail bracket render" />
    <figcaption>Assembled 3-part bracket</figcaption>
  </figure>
  <figure style="margin:0;">
    <img src="/assets/images/ender-screen-mount-exploded.png" alt="Exploded view showing the vertical blind dovetail joints with 0.20 mm clearance" />
    <figcaption>Exploded blind dovetail joints (0.20 mm gap)</figcaption>
  </figure>
</div>

<figure>
  <img class="wide-crop" src="/assets/images/ender-screen-installed-overview.jpg" alt="Top-down view of the Ender-3 S1 Pro showing the printed 3-part split dovetail bracket holding the Android TV box, DWIN touchscreen, and camera arm clear of the heated bed" />
  <figcaption>Finished installation on the Ender-3 S1 Pro: the 3-part bracket tucks the Android TV box, DWIN touchscreen, and camera arm neatly beside the bed with full clearance.</figcaption>
</figure>

Pair this with [the modular camera mount guide](/posts/ender-s1-pro-camera-mount/) and [the Klipper bed-leveling workflow](/posts/ender-s1-pro-klipper-bed-leveling/), and the whole Ender-3 S1 Pro front end becomes a self-contained Klipper workstation.
