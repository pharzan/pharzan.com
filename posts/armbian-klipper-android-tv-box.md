---
layout: layout.vto
title: Turning a Cheap S905L3A Android TV Box Into a Dedicated Klipper Host
description: "How I booted Armbian Debian 12 on a Kinhank Super Console X2 Pro (Amlogic S905L3A / 5800-2AMBA04) without a reset button or working UART, fixed its RTL8822CS SDIO Wi-Fi lockups, and migrated Klipper, Moonraker, Mainsail, ustreamer, and auto-detecting ADXL345."
bodyClass: me-page
date: 2026-12-28 20:50
tags: [linux, armbian, klipper, 3d-printing, hardware, embedded, amlogic, diy]
image: /assets/images/kinhank-super-console-x2-pro.jpg
imageAlt: "AliExpress listing image for the Kinhank Super Console X2 Pro Android TV box showing the front status LEDs, side microSD slot, and two USB-A ports"
---
# Turning a Cheap S905L3A Android TV Box Into a Dedicated Klipper Host

I bought a **Kinhank Super Console X2 Pro** Android TV box a while ago and it wasn't as fun as I thought it would be, so it was sitting in a drawer gathering dust. Raspberry Pis are expensive these days and I needed something to run Klipper on so my laptop wouldn't be tied to the Ender-3 S1 Pro while it printed (and later I used it to [revive the printer's stock screen too](/posts/ender-s1-pro-klipper-touchscreen-esp32/)).

Here is what's actually inside the box:

- **Board:** `5800-2AMBA04`
- **SoC:** Amlogic **S905L3A** (`meson-g12a` family, quad-core Cortex-A53)
- **Memory / Storage:** `2 GB` DDR3, `8 GB` eMMC, microSD slot (`JB03`)
- **I/O:** 100M Ethernet, `RTL8822CS` SDIO Wi-Fi, 2× USB-A, HDMI

<figure>
  <img class="wide-crop" src="/assets/images/kinhank-super-console-x2-pro.jpg" alt="AliExpress listing image for the Kinhank Super Console X2 Pro Android TV box showing the front status LEDs, side microSD slot, and two USB-A ports" />
  <figcaption>The Kinhank Super Console X2 Pro from the listing—complete with classic typos ("8GB FALSH", "Mail-G31") and an S905X2 badge, though the actual <code>5800-2AMBA04</code> board inside uses the S905L3A variant.</figcaption>
</figure>

---

## Why Previous Attempts Failed

I had actually tried putting Linux on this box **several times before**—hunting for the right image and trying to coax the bootloader into starting from microSD—and failed every time. This time I decided to bring AI into the loop to see if we could debug the boot chain and find a way.

What I tried that hadn't worked:

1. **No hidden boot/reset switch:** Unlike most Amlogic TV boxes, this board didn't have the usual recessed reset button inside the AV jack to force microSD boot.
2. **Silent `JM01` UART pads:** I soldered three wires (`GND`, `RX`, `TX`) to the `JM01` header and verified my CH340G USB-TTL adapter with an `RX↔TX` loopback (`LOOPBACK_OK_98765`), while keeping `VCC` disconnected so it wouldn't back-power the board, but `JM01` stayed at **0 bytes** (likely unpopulated series resistors or disabled UART in the factory bootloader).

<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:12px; margin:1.5em 0;">
  <figure style="margin:0;">
    <img src="/assets/images/kinhank-5800-2amba04-pcb-top.jpg" alt="Top of the 5800-2AMBA04 PCB showing JM01 UART pads, RTL8822CS Wi-Fi module, SiliconGo 8 GB eMMC, CXMT DDR3, and JB03 microSD slot" />
    <figcaption>Top of the <code>5800-2AMBA04</code> PCB: <code>JM01</code> UART pads (top-left), <code>RTL8822CS</code> Wi-Fi module, SiliconGo 8 GB eMMC, CXMT DDR3, and <code>JB03</code> microSD slot.</figcaption>
  </figure>
  <figure style="margin:0;">
    <img src="/assets/images/kinhank-5800-2amba04-pcb-bottom.jpg" alt="Underside of the 5800-2AMBA04 PCB" />
    <figcaption>Underside of the <code>5800-2AMBA04</code> PCB.</figcaption>
  </figure>
</div>

On my own, I had only managed to reach the Android boot/recovery menu (which even listed a LibreELEC option), but I hadn't figured out how to get from that Android screen into booting a custom Linux image.

---

## The Custom Image Required

With Amlogic `S905L3A` boxes, a generic ARM64 ISO won't boot—you need an image with Amlogic's `meson-g12a` device tree and chainloaded `u-boot.ext`:

- **Base OS image:** `ophub` **Armbian Debian 12 (Bookworm) `aarch64` server** build for Amlogic **`s905l3a`** (kernel `6.1.159` / `6.1.194-ophub`), flashed to microSD (`BOOT` + `ROOTFS`).
- **Required `BOOT` partition files:**
  - `u-boot-e900v22c.bin` copied to `u-boot.ext`
  - Rename `extlinux/extlinux.conf.bak` to `extlinux/extlinux.conf` pointing to `/dtb/amlogic/meson-g12a-s905l3a-e900v22c.dtb`
  - **`cfgload`** (copied from `s905_autoscript`)—the missing piece that stock U-Boot actually looks for

---

## Cracking the Boot Chain Over Network ADB

I plugged the box into wired Ethernet (`192.168.1.74`) and gave AI access over **network ADB** (`:5555`). Because the box shipped with a **`userdebug` Android 9** build (`google/walleye/walleye`), it exposed **root ADB** right over the network:

1. **Connect over root ADB:**
   ```bash
   adb connect 192.168.1.74:5555
   adb root
   ```
2. **Confirm the exact SoC & back up the stock DTB:** Reading `/proc/device-tree` confirmed `meson-g12a` (`S905L3A`), and we pulled `/dev/dtb` (`262,144` bytes) as a clean backup before touching anything.
3. **Read the stock U-Boot environment (`/dev/block/env`):** This revealed why every previous microSD attempt had been ignored—stock U-Boot's `bootcmd` checks `mmc 0:1` (microSD) and USB for **`cfgload`**, *not* `s905_autoscript`.
4. **Stage `cfgload` on the microSD `BOOT` partition:** We copied `s905_autoscript` → `cfgload` alongside `u-boot.ext` (`u-boot-e900v22c.bin`) and `extlinux/extlinux.conf`.
5. **Reboot into Armbian (`adb reboot`):** On the very next boot, stock U-Boot picked up `cfgload`, chainloaded `u-boot.ext`, and **Armbian Debian 12 (Bookworm)** came up with OpenSSH ready on wired Ethernet (`192.168.1.239`).

<figure>
  <svg viewBox="0 0 760 150" width="100%" role="img" aria-label="Amlogic S905L3A microSD boot chain: Stock U-Boot loads cfgload from mmc 0:1, chains u-boot.ext, reads extlinux.conf, and boots Armbian Debian 12" style="display:block; margin: 1.5em 0; font-family: var(--font-mono);">
    <defs>
      <marker id="arrow-boot" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
      </marker>
    </defs>
    <rect x="1" y="1" width="758" height="148" fill="var(--code-bg)" stroke="var(--border)" stroke-width="1" />
    <rect x="20" y="34" width="144" height="80" fill="var(--bg)" stroke="var(--border)" stroke-width="1.5" />
    <text x="92" y="58" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">Stock U-Boot</text>
    <text x="92" y="76" text-anchor="middle" fill="var(--muted)" font-size="9">Checks mmc 0:1</text>
    <text x="92" y="92" text-anchor="middle" fill="var(--muted)" font-size="9">before Android eMMC</text>
    <line x1="164" y1="74" x2="194" y2="74" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow-boot)" />

    <rect x="198" y="34" width="150" height="80" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="273" y="58" text-anchor="middle" fill="var(--accent)" font-size="10" font-weight="700">cfgload</text>
    <text x="273" y="76" text-anchor="middle" fill="var(--text)" font-size="9">(copied from</text>
    <text x="273" y="92" text-anchor="middle" fill="var(--text)" font-size="9">s905_autoscript)</text>
    <line x1="348" y1="74" x2="378" y2="74" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow-boot)" />

    <rect x="382" y="34" width="166" height="80" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="465" y="58" text-anchor="middle" fill="var(--accent)" font-size="10" font-weight="700">u-boot.ext</text>
    <text x="465" y="76" text-anchor="middle" fill="var(--text)" font-size="9">u-boot-e900v22c.bin</text>
    <text x="465" y="92" text-anchor="middle" fill="var(--muted)" font-size="9">+ extlinux.conf</text>
    <line x1="548" y1="74" x2="578" y2="74" stroke="var(--accent)" stroke-width="1.5" marker-end="url(#arrow-boot)" />

    <rect x="582" y="34" width="158" height="80" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.5" />
    <text x="661" y="58" text-anchor="middle" fill="var(--accent)" font-size="10" font-weight="700">Armbian Bookworm</text>
    <text x="661" y="76" text-anchor="middle" fill="var(--text)" font-size="9">Debian 12 (aarch64)</text>
    <text x="661" y="92" text-anchor="middle" fill="var(--muted)" font-size="9">OpenSSH on eth0</text>
  </svg>
</figure>

---

## Fixing the `RTL8822CS` Wi-Fi Lockups

Out of the box, `wlan0` didn't come up because the `e900v22c` DTB didn't enable the 32 kHz PWM clock for the `RTL8822CS` SDIO module. Patching `pwm@19000` (`wifi32k` → `sdio-pwrseq`) in `/boot/dtb/amlogic/meson-g12a-s905l3a-e900v22c-wifi.dtb` brought `wlan0` up on static IP `192.168.1.200`.

At idle it stayed connected fine, so it looked done at first. Under any real traffic (even a ~25 KB burst over SSH, `apt-get`, or a 20 MB `scp`), `wlan0` locked up completely until a power cycle. Turning off deep power-save (`disable_lps_deep=y`), capping the SDIO bus at 50 MHz, and moving to `6.1.194-ophub` didn't stop it. Trying kernel `6.12.121` halted in the older 2022 `u-boot-e900v22c.bin`, so I had to restore `6.1.159` from `/ddbr/backup/6.1.159`.

The real cause was that `6.1.x-ophub`'s in-tree `rtw88_sdio` driver was missing `host->max_req_size` RX clamping (Amlogic G12A's `sd@ffe03000` uses `amlogic,dram-access-quirk` with a 1536-byte internal SRAM buffer) and `__skb_pad` TX zeroing.

What fixed it for good:

1. Copied the out-of-tree `lwfinger/rtw88` source onto the box over wired LAN, rebuilt `/usr/src/linux-headers-6.1.194-ophub/scripts/mod/modpost` natively for Bookworm's glibc, and compiled/installed `rtw_core.ko`, `rtw_sdio.ko`, `rtw_8822c.ko`, and `rtw_8822cs.ko`.
2. Blacklisted the in-tree `rtw88_*` modules in `/etc/modprobe.d/blacklist-rtw88-intree.conf` and kept `options rtw_core disable_lps_deep=y` in `/etc/modprobe.d/rtw88.conf`.
3. Dropped `sd@ffe03000`'s `max-frequency` in `meson-g12a-s905l3a-e900v22c-wifi.dtb` from 50 MHz (`0x2faf080`) down to 25 MHz (`0x17d7840`).

After rebooting, a 100 MB upload and 100 MB download SHA-256 test over `wlan0` finished with zero drops and persisted across reboots. (If upgrading to kernel `6.6+` later, the fix is upstream, so `/etc/modprobe.d/blacklist-rtw88-intree.conf` should be removed.)

One Armbian rule to keep in mind: don't click "Update System Packages" in Mainsail. PackageKit ignores `apt-mark hold`, and Armbian intentionally holds four boot-critical packages (`armbian-bsp-cli-odroidn2-current`, `u-boot-tools`, `initramfs-tools`, and `initramfs-tools-core`). Run `apt-get upgrade` over SSH instead.

---

## The Full Klipper Stack & Quality-of-Life Tweaks

With Armbian stable on `192.168.1.200`, I migrated my entire Ender-3 S1 Pro setup off my workstation:

1. **Core stack:** `klipper`, `moonraker`, `mainsail`, `nginx`, and `klipper-macros` running under `systemd`. I initially ran `octoeverywhere` for remote access too, but later replaced it with Tailscale so I can just reach the box directly on my private network.
2. **USB Webcam (`ustreamer`):** Configured `ustreamer.service` for my `Suyin HD Camera` (`1280×720 @ 15fps`) behind nginx's `/webcam/` proxy so Mainsail and the DWIN screen share one feed.
3. **PolKit / PackageKit cleanup:** Installed `packagekit` and refreshed Moonraker's update cache (`POST /machine/update/refresh?name=system`) to clear the Mainsail PolicyKit warnings.
4. **Auto-detecting ADXL345 accelerometer:** Klipper refuses to start if `[mcu adxl]` is in `printer.cfg` while the USB accelerometer is unplugged. Adding a `udev` rule (`/etc/udev/rules.d/99-klipper-adxl.rules`), `/usr/local/bin/sync-klipper-adxl.sh`, and an `ExecStartPre` hook in `klipper.service` toggles `adxl_active.cfg` automatically depending on whether the Mellow Fly-ADXL345 (`usb-Klipper_rp2040_*`) is plugged in.

From there, the box had a clean USB port left over—which became the host for the [ESP32-C3 + stock DWIN touchscreen setup](/posts/ender-s1-pro-klipper-touchscreen-esp32/).
