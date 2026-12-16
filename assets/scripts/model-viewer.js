import * as THREE from "https://esm.sh/three@0.170.0";
import { OrbitControls } from "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

function initModelViewer(container) {
  const assembledSrc = container.dataset.assembledSrc;
  const explodedSrc = container.dataset.explodedSrc;
  const stage = container.querySelector("[data-model-stage]");
  const statusEl = container.querySelector("[data-model-status]");
  const modeButtons = Array.from(container.querySelectorAll("[data-model-mode]"));
  const resetBtn = container.querySelector("[data-model-reset]");
  const rotateBtn = container.querySelector("[data-model-rotate]");

  if (!stage || !assembledSrc || !explodedSrc) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch {
    if (statusEl) {
      statusEl.textContent = "WebGL is unavailable in this browser. View the static renders below.";
    }
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
  const applyThemeBackground = () => {
    scene.background = new THREE.Color(darkMedia.matches ? 0x121212 : 0xf4f1ec);
  };
  applyThemeBackground();
  darkMedia.addEventListener("change", applyThemeBackground);

  const camera = new THREE.PerspectiveCamera(38, 16 / 10, 0.005, 50);

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(1.4, 2.2, 1.8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdfe8ff, 0.75);
  rimLight.position.set(-1.6, 1.0, -1.5);
  scene.add(rimLight);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.4;

  const stopAutoRotate = () => {
    if (controls.autoRotate) {
      controls.autoRotate = false;
      if (rotateBtn) rotateBtn.setAttribute("aria-pressed", "false");
    }
  };
  controls.addEventListener("start", stopAutoRotate);

  const resize = () => {
    const rect = stage.getBoundingClientRect();
    const width = Math.max(240, rect.width);
    const height = Math.max(320, rect.height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  resize();

  const loader = new GLTFLoader();
  const cache = new Map();
  let activeMode = container.dataset.initialMode === "exploded" ? "exploded" : "assembled";
  let currentGroup = null;
  let defaultCameraState = null;

  const frameObject = (object) => {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const center = sphere.center;
    const radius = Math.max(sphere.radius, 0.02);
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const dist = (radius / Math.sin(fovRad / 2)) * 1.15;

    const dir = new THREE.Vector3(-0.72, 0.42, -0.78).normalize();
    const pos = center.clone().addScaledVector(dir, dist);

    camera.near = Math.max(0.001, dist / 200);
    camera.far = dist * 40;
    camera.position.copy(pos);
    camera.updateProjectionMatrix();

    controls.target.copy(center);
    controls.minDistance = radius * 0.45;
    controls.maxDistance = radius * 6;
    controls.update();

    defaultCameraState = {
      position: pos.clone(),
      target: center.clone(),
    };
  };

  const setStatus = (msg, visible) => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.hidden = !visible;
  };

  const updateModeButtons = (mode) => {
    for (const btn of modeButtons) {
      btn.setAttribute("aria-pressed", btn.dataset.modelMode === mode ? "true" : "false");
    }
  };

  const loadMode = (mode) => {
    activeMode = mode;
    updateModeButtons(mode);
    const src = mode === "exploded" ? explodedSrc : assembledSrc;

    const activate = (root) => {
      if (activeMode !== mode) return;
      if (currentGroup) scene.remove(currentGroup);
      currentGroup = root;
      scene.add(currentGroup);
      frameObject(currentGroup);
      setStatus("", false);
    };

    if (cache.has(src)) {
      activate(cache.get(src));
      return;
    }

    setStatus(`Loading ${mode} 3D model...`, true);
    loader.load(
      src,
      (gltf) => {
        cache.set(src, gltf.scene);
        activate(gltf.scene);
      },
      undefined,
      () => {
        if (activeMode === mode) {
          setStatus("Failed to load 3D model. Check your connection or view the static renders below.", true);
        }
      },
    );
  };

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.modelMode;
      if (mode && mode !== activeMode) loadMode(mode);
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (!defaultCameraState) return;
      camera.position.copy(defaultCameraState.position);
      controls.target.copy(defaultCameraState.target);
      controls.update();
    });
  }

  if (rotateBtn) {
    rotateBtn.addEventListener("click", () => {
      controls.autoRotate = !controls.autoRotate;
      rotateBtn.setAttribute("aria-pressed", controls.autoRotate ? "true" : "false");
    });
  }

  const animate = () => {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  };
  animate();

  loadMode(activeMode);
}

for (const el of document.querySelectorAll("[data-model-viewer]")) {
  initModelViewer(el);
}
