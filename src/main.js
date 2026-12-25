import * as THREE from 'three';
import { EYE, START, colliders, roomAt } from './layout.js';
import { buildScene } from './scene.js';
import { Controls } from './controls.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const touch = matchMedia('(pointer: coarse)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // static scene
renderer.shadowMap.needsUpdate = true;

const scene = buildScene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 400);
camera.rotation.order = 'YXZ';
const controls = new Controls(canvas, $('stick'), START, colliders());

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 80 : 65;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Eye height is adjustable and remembered between visits.
const clampEye = (v) => Math.min(EYE.max, Math.max(EYE.min, Math.round(v * 20) / 20));
const formatEye = (v) => `${v.toFixed(2)} m`;
let eye = EYE.default;
try {
  eye = clampEye(Number(localStorage.getItem('eye')) || EYE.default);
} catch { /* storage unavailable */ }
let cameraY = eye;
let noticeTimer = 0;

function setEye(value) {
  eye = clampEye(value);
  $('height').value = eye;
  $('height-value').textContent = formatEye(eye);
  try {
    localStorage.setItem('eye', eye);
  } catch { /* storage unavailable */ }
}
$('height').min = EYE.min;
$('height').max = EYE.max;
setEye(eye);
$('height').addEventListener('input', (e) => setEye(Number(e.target.value)));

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
  $('room').textContent = `Eye height ${formatEye(eye)}`;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('room').textContent = roomName; }, 1200);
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

let last = performance.now();
let roomName = '';
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  controls.update(dt);
  cameraY += (eye - cameraY) * (1 - Math.exp(-dt * 10));
  camera.position.set(controls.pos.x, cameraY, controls.pos.z);
  camera.rotation.set(controls.pitch, controls.yaw, 0);

  const name = roomAt(controls.pos.x, controls.pos.z)?.name ?? roomName;
  if (name !== roomName) $('room').textContent = roomName = name;
  renderer.render(scene, camera);
});

if (import.meta.env.DEV) window.house = { controls, renderer, camera };
