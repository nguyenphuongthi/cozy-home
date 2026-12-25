import * as THREE from 'three';
import { Apartment, Probes, loadAssets } from './apartment.js';
import { Sound } from './audio.js';
import { Cat } from './cat.js';
import { Controls } from './controls.js';
import { Environment } from './environment.js';
import { CURTAINS, EYE, LAUNDRY, PLANTS, START, colliders, roomAt } from './layout.js';
import { LAMP_GROUPS, Lighting } from './lighting.js';
import { buildMirrors } from './mirrors.js';
import { buildPlants } from './plants.js';
import { read, write } from './storage.js';
import { buildCurtains, buildLaundry } from './textiles.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const touch = matchMedia('(pointer: coarse)').matches;
const quality = read('quality', touch ? 'low' : 'high') === 'low' ? 'low' : 'high';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 1200);
camera.rotation.order = 'YXZ';
const rects = colliders();
const controls = new Controls(canvas, $('stick'), START, rects);
const lighting = new Lighting();
const sound = new Sound();

// Resolution follows the measured frame rate.
const maxRatio = Math.min(devicePixelRatio, quality === 'high' ? 1.75 : 1.25);
let ratio = maxRatio;
function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 80 : 65;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const governor = { frames: 0, time: 0, good: 0 };
function govern(dt) {
  governor.frames++;
  governor.time += dt;
  if (governor.time < 1.5) return;
  const fps = governor.frames / governor.time;
  const target = touch ? 30 : 58;
  governor.frames = governor.time = 0;
  if (fps < target * 0.88 && ratio > 0.65) {
    ratio = Math.max(0.65, ratio * 0.87);
    governor.good = 0;
    resize();
  } else if (fps > target * 0.98 && ratio < maxRatio && ++governor.good > 5) {
    ratio = Math.min(maxRatio, ratio * 1.08);
    governor.good = 0;
    resize();
  }
}

// Eye height is adjustable and remembered between visits.
const clampEye = (v) => Math.min(EYE.max, Math.max(EYE.min, Math.round(v * 20) / 20));
const formatEye = (v) => `${v.toFixed(2)} m`;
let eye = clampEye(Number(read('eye', EYE.default)) || EYE.default);
let cameraY = eye;
let noticeTimer = 0;
let roomName = '';

function setEye(value) {
  eye = clampEye(value);
  $('height').value = eye;
  $('height-value').textContent = formatEye(eye);
  write('eye', eye);
}
$('height').min = EYE.min;
$('height').max = EYE.max;
setEye(eye);
$('height').addEventListener('input', (e) => setEye(Number(e.target.value)));

function notice(text, ms = 1200) {
  $('room').textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('room').textContent = roomName; }, ms);
}

let wheel = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!controls.active) return;
  // Accumulate so trackpads do not jump through the whole range.
  wheel += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  const steps = Math.trunc(wheel / 50);
  if (!steps) return;
  wheel -= steps * 50;
  setEye(eye - Math.sign(steps) * 0.05);
  notice(`Eye height ${formatEye(eye)}`);
}, { passive: false });

function setActive(active) {
  controls.active = active;
  controls.release();
  $('intro').hidden = active;
  $('room').hidden = !active;
  $('menu').hidden = !active || !touch;
  $('dot').hidden = !active || touch;
}

$('enter').addEventListener('click', async () => {
  setActive(true);
  sound.start();
  if (touch) return;
  try {
    await canvas.requestPointerLock();
  } catch {
    // Dragging still works without pointer lock.
  }
});
$('menu').addEventListener('click', () => setActive(false));
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) setActive(false);
});
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && controls.active) setActive(false);
});

$('quality').value = quality;
$('quality').addEventListener('change', (e) => {
  write('quality', e.target.value);
  location.reload();
});

async function start() {
  const [assets, cat] = await Promise.all([
    loadAssets(renderer, quality, (p) => { if ($('progress')) $('progress').value = p; }),
    Cat.load(quality),
  ]);
  const apartment = new Apartment(assets, quality);
  scene.add(apartment.root);

  const plants = buildPlants(PLANTS);
  for (const plant of [...plants.children]) apartment.adopt(plant, plant.userData.room, plant.userData.room === 'balcony' ? 0.9 : 0);
  const curtains = buildCurtains(CURTAINS);
  for (const c of curtains) apartment.adopt(c, c.userData.room, 0.12);
  const laundry = buildLaundry(LAUNDRY);
  apartment.adopt(laundry, 'balcony', 0.7);
  scene.add(plants, laundry, ...curtains);

  const environment = new Environment(assets.skies);
  scene.add(environment.group);
  const mirrors = quality === 'high' ? buildMirrors(apartment) : { objects: [], update() {} };
  if (mirrors.objects.length) scene.add(...mirrors.objects);

  cat.settle(apartment);
  scene.add(cat.root);

  const probes = new Probes(renderer, scene, apartment, quality === 'high' ? 128 : 64);
  probes.hidden.push(cat.root, ...mirrors.objects, environment.rain);
  lighting.apply();
  environment.update(lighting.state, 0);
  apartment.updateGlow(lighting);
  // Two passes: the second one sees reflections from the first.
  for (let pass = 0; pass < 2; pass++) {
    probes.refresh('living');
    while (probes.step());
  }

  const ray = new THREE.Raycaster();
  controls.onTap = (x, y) => {
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
    if ((cat.hit(ray.ray) ?? 9) < 4) cat.call();
  };

  let last = performance.now();
  let exposure = 0;
  let probeWait = 0;
  let wasMoving = false;
  renderer.setAnimationLoop((now) => {
    const real = (now - last) / 1000;
    const dt = Math.min(real, 0.1);
    last = now;
    controls.update(dt);
    const room = roomAt(controls.pos.x, controls.pos.z);

    const moving = lighting.update(dt);
    environment.update(lighting.state, now / 1000);
    if (moving || app.lightDirty) {
      apartment.updateGlow(lighting);
      probeWait += dt;
      if (probeWait > 0.25) {
        probeWait = 0;
        app.lightDirty = false;
        probes.refresh(room?.id ?? 'living', false);
      }
    } else if (wasMoving) probes.refresh(room?.id ?? 'living');
    wasMoving = moving || app.lightDirty;
    probes.step();

    cameraY += (eye - cameraY) * (1 - Math.exp(-dt * 10));
    camera.position.set(controls.pos.x, cameraY, controls.pos.z);
    camera.rotation.set(controls.pitch, controls.yaw, 0);
    const goal = lighting.exposure(probes.brightness[room?.id ?? 'living'] ?? 0.2);
    exposure = exposure ? exposure + (goal - exposure) * (1 - Math.exp(-dt * 3)) : goal;
    renderer.toneMappingExposure = exposure;
    mirrors.update(room?.id);

    const { x, y, z } = camera.position;
    const still = Math.hypot(controls.velocity.x, controls.velocity.z) < 0.2;
    cat.update(dt, { visitor: { x, y, z, still }, hour: lighting.hour, laser: null, dark: lighting.state.dark, probes, sound });
    sound.listen(x, y, z, controls.yaw);

    const name = room?.name ?? roomName;
    if (name !== roomName) $('room').textContent = roomName = name;
    renderer.render(scene, camera);
    if (real < 0.5) govern(real);
  });

  const app = { apartment, camera, cat, controls, curtains, environment, lamps: LAMP_GROUPS, lightDirty: false, lighting, probes, renderer, scene };
  if (import.meta.env.DEV) window.house = app;
  $('loading').hidden = true;
  $('enter').disabled = false;
  document.documentElement.dataset.ready = '1';
}

start().catch((error) => {
  console.error(error);
  $('loading').textContent = 'The apartment could not be loaded. Please reload the page.';
});
