(() => {
  const W = 480;
  const H = 800;

  const NAV = [
    { label: "Home Dashboard", area: [0, 704, 80, 800], to: 1 },
    { label: "Print Files", area: [80, 704, 160, 800], to: 3 },
    { label: "Move & Extrude", area: [160, 704, 240, 800], to: 6 },
    { label: "Leveling (Bed Screws)", area: [240, 704, 320, 800], to: 7 },
    { label: "Webcam", area: [320, 704, 400, 800], to: 11 },
    { label: "Macros & System", area: [400, 704, 480, 800], to: 10 },
  ];

  const LEVEL_TABS = [
    { label: "Bed Screws", area: [16, 14, 160, 62], to: 7 },
    { label: "Z-Offset", area: [168, 14, 312, 62], to: 8 },
    { label: "Bed Mesh", area: [320, 14, 464, 62], to: 9 },
  ];

  const PAGES = [
    {
      id: 0,
      name: "Boot Splash",
      hotspots: [{ label: "Home Dashboard", area: [0, 0, 480, 800], to: 1 }],
    },
    {
      id: 1,
      name: "Home Dashboard",
      hotspots: [
        { label: "ESP32 Status", area: [256, 10, 464, 66], to: 2 },
        ...NAV,
      ],
    },
    {
      id: 2,
      name: "ESP32 Status",
      hotspots: [{ label: "Home Dashboard", area: [14, 12, 146, 64], to: 1 }],
    },
    {
      id: 3,
      name: "Print Files",
      hotspots: [
        { label: "File Preview", area: [20, 92, 460, 180], to: 4 },
        { label: "File Preview", area: [20, 192, 460, 280], to: 4 },
        { label: "File Preview", area: [20, 292, 460, 380], to: 4 },
        { label: "File Preview", area: [20, 392, 460, 480], to: 4 },
        { label: "File Preview", area: [20, 492, 460, 580], to: 4 },
        ...NAV,
      ],
    },
    {
      id: 4,
      name: "File Preview",
      hotspots: [
        { label: "Print Files", area: [14, 12, 130, 64], to: 3 },
        { label: "Active Print", area: [20, 620, 460, 696], to: 5 },
        { label: "Print Files", area: [20, 712, 460, 772], to: 3 },
      ],
    },
    {
      id: 5,
      name: "Active Print",
      hotspots: [
        { label: "Home Dashboard", area: [248, 588, 460, 680], to: 1 },
        ...NAV,
      ],
    },
    {
      id: 6,
      name: "Move & Extrude",
      hotspots: [...NAV],
    },
    {
      id: 7,
      name: "Level — Bed Screws",
      hotspots: [...LEVEL_TABS, ...NAV],
    },
    {
      id: 8,
      name: "Level — Z-Offset",
      hotspots: [...LEVEL_TABS, ...NAV],
    },
    {
      id: 9,
      name: "Level — Bed Mesh",
      hotspots: [...LEVEL_TABS, ...NAV],
    },
    {
      id: 10,
      name: "Macros & System",
      hotspots: [...NAV],
    },
    {
      id: 11,
      name: "Webcam",
      hotspots: [
        { label: "Home Dashboard", area: [14, 12, 126, 64], to: 1 },
        ...NAV,
      ],
    },
  ];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function initPrototype(root) {
    const base = (root.dataset.assetBase || "/assets/images/ender-screen-ui").replace(/\/+$/, "");
    const imgEl = root.querySelector("[data-dwin-screen]");
    const hotspotsEl = root.querySelector("[data-dwin-hotspots-layer]");
    const selectEl = root.querySelector("[data-dwin-select]");
    const prevBtn = root.querySelector("[data-dwin-prev]");
    const nextBtn = root.querySelector("[data-dwin-next]");
    const hotspotsBtn = root.querySelector("[data-dwin-hotspots]");
    const homeBtn = root.querySelector("[data-dwin-home]");

    if (!imgEl || !hotspotsEl) return;

    let currentId = 1;

    if (selectEl) {
      selectEl.innerHTML = "";
      for (const page of PAGES) {
        const opt = document.createElement("option");
        opt.value = String(page.id);
        opt.textContent = `${pad2(page.id)} — ${page.name}`;
        selectEl.appendChild(opt);
      }
    }

    function render(pageId) {
      const page = PAGES[pageId] || PAGES[1];
      currentId = page.id;

      imgEl.src = `${base}/page${page.id}.png`;
      imgEl.alt = `Ender-3 S1 Pro DWIN UI — Page ${pad2(page.id)}: ${page.name}`;

      if (selectEl) {
        selectEl.value = String(page.id);
      }

      hotspotsEl.innerHTML = "";
      for (const spot of page.hotspots) {
        const [x1, y1, x2, y2] = spot.area;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dwin-prototype-hotspot";
        btn.style.left = `${(x1 / W) * 100}%`;
        btn.style.top = `${(y1 / H) * 100}%`;
        btn.style.width = `${((x2 - x1) / W) * 100}%`;
        btn.style.height = `${((y2 - y1) / H) * 100}%`;
        btn.title = `Go to ${spot.label}`;
        btn.setAttribute("aria-label", `Go to ${spot.label}`);
        btn.addEventListener("click", () => render(spot.to));
        hotspotsEl.appendChild(btn);
      }
    }

    if (selectEl) {
      selectEl.addEventListener("change", () => {
        const next = Number.parseInt(selectEl.value, 10);
        if (!Number.isNaN(next)) render(next);
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        render((currentId - 1 + PAGES.length) % PAGES.length);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        render((currentId + 1) % PAGES.length);
      });
    }

    if (hotspotsBtn) {
      hotspotsBtn.addEventListener("click", () => {
        const active = root.classList.toggle("show-hotspots");
        hotspotsBtn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }

    if (homeBtn) {
      homeBtn.addEventListener("click", () => render(1));
    }

    render(1);

    // Preload the remaining screens so page transitions are instant
    for (const page of PAGES) {
      if (page.id === 1) continue;
      const preload = new Image();
      preload.src = `${base}/page${page.id}.png`;
    }
  }

  document.querySelectorAll("[data-dwin-prototype]").forEach(initPrototype);
})();
