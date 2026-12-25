import * as THREE from 'three';
import { Apartment, Probes, loadAssets } from './apartment.js';
import { Sound } from './audio.js';
import { Cat } from './cat.js';
import { Clock, MODES } from './clock.js';
import { Controls } from './controls.js';
import { Steam, buildDroplets, buildLaser } from './effects.js';
import { Environment } from './environment.js';
import { Interactions } from './interact.js';
import { ITEMS, Items } from './items.js';
import { CURTAINS, EYE, FURNITURE, LAUNDRY, PLANTS, PLAYER_RADIUS, ROOMS, START, colliders, roomAt } from './layout.js';
import { LAMP_GROUPS, Lighting } from './lighting.js';
import { ARRIVALS, Minimap } from './minimap.js';
import { buildMirrors } from './mirrors.js';
import { Music } from './music.js';
import { buildPlants } from './plants.js';
import { buildScreens } from './screens.js';
import { read, write } from './storage.js';
import { STORIES } from './stories.js';
import { buildCurtains, buildLaundry } from './textiles.js';
import { CatView, TopView, Tour } from './views.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const touch = matchMedia('(pointer: coarse)').matches;
const quality = read('quality', touch ? 'low' : 'high') === 'low' ? 'low' : 'high';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 1200);
camera.rotation.order = 'YXZ';
const walls = colliders();
const controls = new Controls(canvas, $('stick'), START, walls);
const lighting = new Lighting();
const clock = new Clock(lighting);
const sound = new Sound();
const top = new TopView();
const tour = new Tour();
const catView = new CatView();
let mode = 'walk'; // walk, top or cat

// Resolution follows the measured frame rate.
const maxRatio = Math.min(devicePixelRatio, quality === 'high' ? 1.75 : 1.25);
let ratio = maxRatio;
function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  const tall = camera.aspect < 1;
  camera.fov = { walk: tall ? 80 : 65, top: 38, cat: tall ? 95 : 82 }[mode];
  camera.near = mode === 'cat' ? 0.012 : 0.05;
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

let toastTimer = 0;
function toast(text, ms = 1900) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, ms);
}

let cardTimer = 0;
function card([title, text]) {
  const [h, p] = $('card').children;
  h.textContent = title;
  p.textContent = text;
  $('card').hidden = false;
  clearTimeout(cardTimer);
  cardTimer = setTimeout(() => { $('card').hidden = true; }, 7000);
}

let wheel = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (mode === 'top') {
    top.zoom(e.deltaY * (e.deltaMode === 1 ? 0.03 : 0.001));
    return;
  }
  if (!controls.active) return;
  // Accumulate so trackpads do not jump through the whole range.
  wheel += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  const steps = Math.trunc(wheel / 50);
  if (!steps) return;
  wheel -= steps * 50;
  setEye(eye - Math.sign(steps) * 0.05);
  toast(`Eye height ${formatEye(eye)}`, 1200);
}, { passive: false });

let entered = false;
function setActive(active) {
  controls.active = active;
  controls.release();
  $('intro').hidden = active;
  $('hud').hidden = !active;
  if (active && !entered) {
    entered = true;
    $('enter').textContent = 'Keep walking';
    $('lead').hidden = true;
    $('tools').hidden = $('hunt').hidden = false;
  }
}

async function enter() {
  setActive(true);
  sound.start();
  if (touch || mode !== 'walk') return;
  try {
    await canvas.requestPointerLock();
  } catch {
    // Dragging still works without pointer lock.
  }
}

function openMenu() {
  if (document.pointerLockElement) document.exitPointerLock();
  setActive(false);
}

$('enter').addEventListener('click', enter);
$('menu').addEventListener('click', openMenu);
let switching = false; // leaving pointer lock on purpose
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && !switching) setActive(false);
  switching = false;
});

$('quality').value = quality;
$('quality').addEventListener('change', (e) => {
  write('quality', e.target.value);
  location.reload();
});

function fade(action) {
  $('fade').classList.add('on');
  setTimeout(() => {
    action();
    requestAnimationFrame(() => $('fade').classList.remove('on'));
  }, 230);
}

canvas.addEventListener('webglcontextlost', () => toast('The graphics card took a break. Please reload the page.', 1e6));

async function start() {
  const [assets, cat] = await Promise.all([
    loadAssets(renderer, quality, (p) => { $('progress').value = p; }),
    Cat.load(quality),
  ]);
  const apartment = new Apartment(assets, quality);
  scene.add(apartment.root);

  const plants = buildPlants(PLANTS);
  for (const plant of [...plants.children]) apartment.adopt(plant, plant.userData.room, plant.userData.room === 'balcony' ? 0.9 : 0);
  const curtains = buildCurtains(CURTAINS);
  for (const c of curtains) apartment.adopt(c, c.userData.room, 0.3, true);
  const laundry = buildLaundry(LAUNDRY);
  apartment.adopt(laundry, 'balcony', 0.7);
  scene.add(plants, laundry, ...curtains);
  const items = new Items(apartment);

  const environment = new Environment(assets.skies);
  scene.add(environment.group);
  const mirrors = quality === 'high' ? buildMirrors(apartment, [plants, laundry, ...curtains, environment.group], cat) : { objects: [], update() {} };
  if (mirrors.objects.length) scene.add(...mirrors.objects);

  cat.settle(apartment);
  scene.add(cat.root);

  const at = (name) => apartment.parts.get(name).getWorldPosition(new THREE.Vector3());
  const laser = buildLaser();
  const screens = buildScreens(apartment);
  const music = new Music(sound, at('record_player'));
  const machines = { washer: false, coffee: 0, fan: false, fanSpeed: 0 };
  const steam = new Steam([
    { at: new THREE.Vector3(5.24, 0.5, 2.98), on: () => true },
    { at: at('coffee_machine').add(new THREE.Vector3(-0.08, 0.14, 0)), on: () => machines.coffee > 0 },
  ]);
  scene.add(laser, steam.group);

  const interactions = new Interactions(apartment, curtains);
  const droplets = buildDroplets(apartment.parts.get('balcony_door'));
  scene.add(droplets.group);
  const probes = new Probes(renderer, scene, apartment, quality === 'high' ? 128 : 64);
  probes.hidden.push(cat.root, laser, steam.group, ...mirrors.objects, environment.rain, droplets.group, droplets.sliding);

  for (const t of interactions.targets) {
    if (t.kind === 'lamp') t.on = () => lighting.lamps[t.object.userData.group].on;
    else if (t.kind === 'tv') t.on = () => screens.tv.on;
    else if (t.kind === 'monitor') t.on = () => screens.computer.on;
    else if (t.kind === 'record') t.on = () => music.playing;
    else if (t.kind === 'washer') t.on = () => machines.washer;
    else if (t.kind === 'fan') t.on = () => machines.fan;
  }

  // Closed doors stop the visitor and the cat; the bathroom door has a cat flap.
  function updateBarriers() {
    const closed = interactions.closed();
    controls.rects = [...walls, ...closed.map((m) => m.rect)];
    for (const m of interactions.movers) {
      if (m.rect && m.name !== 'door_wc') cat.nav.block(m.name, closed.includes(m) ? m.rect : null);
    }
  }

  const people = () => [controls.pos, { x: cat.brain.x, z: cat.brain.z, radius: 0.26 }];
  const uses = {
    lamp(t, p) {
      const { group } = t.object.userData;
      lighting.setLamp(group, !lighting.lamps[group].on);
      sound.click(p);
    },
    hinge(t, p) {
      if (!interactions.toggle(t, people())) return toast('Someone is standing in the doorway');
      if (t.object.userData.sound === 'fridge') sound.fridge(p, t.open);
      else sound.door(p, t.open);
      return updateBarriers();
    },
    slide(t, p) {
      if (!interactions.toggle(t, people())) return toast('Someone is standing in the doorway');
      sound.slide(p);
      return updateBarriers();
    },
    curtain(t, p) {
      interactions.toggle(t);
      sound.cloth(p);
    },
    tv(t, p) {
      screens.tv.on = !screens.tv.on;
      sound.click(p);
    },
    monitor(t, p) {
      screens.computer.on = !screens.computer.on;
      sound.click(p);
    },
    record: () => music.toggle(),
    washer(t, p) {
      machines.washer = !machines.washer;
      sound.click(p);
      sound.hum('washer', p, machines.washer);
    },
    fan(t, p) {
      machines.fan = !machines.fan;
      sound.click(p);
    },
    coffee(t, p) {
      if (machines.coffee > 0) return;
      machines.coffee = 14;
      sound.coffee(p);
      toast('One espresso, coming up');
    },
    bowls(t, p) {
      sound.pour(p);
      cat.brain.dinner();
      toast('Dinner time! Someone heard that.');
    },
    story: (t) => card(STORIES[t.object.userData.id]),
    item(t) {
      items.collect(t.object.userData.id);
      sound.found(items.complete);
      showHunt();
      toast(items.complete ? "All five! You can now see through the cat's eyes (C)." : `${t.label} found, ${items.found.size} of ${ITEMS.length}`, items.complete ? 5000 : 2600);
    },
  };

  function showHunt() {
    const left = ITEMS.length - items.found.size;
    $('hunt').textContent = left
      ? `The cat has lost ${ITEMS.length} things around the apartment. Found: ${items.found.size} of ${ITEMS.length}.`
      : 'You found everything the cat had lost. ';
    if (!left) {
      const again = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Hide them again' });
      again.addEventListener('click', () => {
        items.reset();
        if (mode === 'cat') setMode('walk');
        showHunt();
      });
      $('hunt').append(again);
    }
    const button = document.querySelector('[data-do="cat"]');
    button.disabled = !!left;
    button.title = left ? 'Find the five lost things first' : '';
  }

  const ray = new THREE.Raycaster();
  function use(x, y) {
    ray.setFromCamera(new THREE.Vector2(x, y), camera);
    const found = interactions.pick(ray.ray);
    const purr = cat.hit(ray.ray);
    if (purr !== null && purr < 4 && (!found || purr < found.distance)) {
      cat.call();
      return;
    }
    if (found) uses[found.target.kind]?.(found.target, ray.ray.at(found.distance, new THREE.Vector3()));
  }

  function setMode(next) {
    if (next === mode) next = 'walk';
    if (next !== 'walk') tour.stop();
    fade(() => {
      mode = next;
      catView.ready = false;
      controls.frozen = mode !== 'walk';
      const above = mode === 'top';
      lighting.fill = above ? 0.12 : 0;
      for (const o of [...apartment.hiddenFromAbove, laundry, environment.group]) o.visible = !above;
      scene.background = above ? new THREE.Color(0xe9e2d3) : null;
      $('leave').hidden = mode === 'walk';
      $('dot').hidden = mode !== 'walk' || touch;
      resize();
      mark();
    });
    if (next === 'top' && document.pointerLockElement) {
      switching = true;
      document.exitPointerLock();
    }
    if (next === 'top') toast('Drag to turn, click a room to go there', 3500);
  }

  function travel(id) {
    tour.stop();
    fade(() => {
      const { x, z, yaw } = ARRIVALS[id];
      controls.pos = { x, z };
      controls.velocity = { x: 0, z: 0 };
      controls.yaw = yaw;
      controls.pitch = -0.08;
      if (mode !== 'walk') setMode('walk');
    });
  }

  function photo() {
    // Read the pixels in the same task that draws them.
    renderer.render(scene, camera);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `cozy-home-${clock.text.replace(':', '')}.jpg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    }, 'image/jpeg', 0.94);
    sound.shutter();
    $('fade').classList.add('on');
    setTimeout(() => $('fade').classList.remove('on'), 60);
    toast('Photo saved');
  }

  let laserOn = false;
  const actions = {
    time() {
      clock.setMode(MODES[(MODES.indexOf(clock.mode) + 1) % MODES.length]);
      toast(`Time of day: ${{ auto: 'automatic' }[clock.mode] ?? clock.mode}`);
    },
    rain: () => toast(clock.toggleRain() ? 'Rain is coming' : 'The rain stops'),
    laser() {
      laserOn = !laserOn;
      toast(laserOn ? 'Laser on: point it at the floor' : 'Laser off');
    },
    sound() {
      sound.mute(!sound.muted);
      toast(sound.muted ? 'Sound off' : 'Sound on');
    },
    top: () => setMode('top'),
    tour() {
      if (tour.active) {
        tour.stop();
        return;
      }
      if (mode !== 'walk') setMode('walk');
      for (const m of interactions.movers) if (m.rect) m.open = true;
      updateBarriers();
      tour.start(controls);
      toast('Guided tour. Move to take over.');
    },
    photo,
    cat() {
      if (items.complete) setMode('cat');
      else toast(`Find the five lost things first (${items.found.size} of ${ITEMS.length})`);
    },
  };

  const label = (name, text, pressed) => {
    const b = document.querySelector(`[data-do="${name}"]`);
    if (text) b.lastElementChild.textContent = text;
    if (pressed !== undefined) b.setAttribute('aria-pressed', pressed);
  };
  function mark() {
    label('time', `Time: ${{ auto: 'automatic' }[clock.mode] ?? clock.mode}`);
    label('rain', '', lighting.rainTarget > 0.5);
    label('laser', '', laserOn);
    label('sound', `Sound: ${sound.muted ? 'off' : 'on'}`);
    label('top', '', mode === 'top');
    label('cat', '', mode === 'cat');
    label('tour', '', tour.active);
  }

  const SHORTCUTS = { KeyT: 'time', KeyR: 'rain', KeyL: 'laser', KeyN: 'sound', KeyV: 'top', KeyG: 'tour', KeyP: 'photo', KeyC: 'cat' };
  for (const b of document.querySelectorAll('[data-do]')) {
    b.addEventListener('click', () => {
      actions[b.dataset.do]();
      mark();
      // These make sense only with the menu out of the way.
      if (['laser', 'top', 'tour', 'photo', 'cat'].includes(b.dataset.do)) enter();
    });
  }
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !entered) return;
    if (e.code === 'Escape') {
      if (controls.active) openMenu();
      return;
    }
    const digit = Number(e.code.match(/^Digit([1-9])$/)?.[1]);
    if (controls.active && digit && ROOMS[digit - 1]) travel(ROOMS[digit - 1].id);
    else if (controls.active && e.code === 'KeyE' && mode === 'walk') use(0, 0);
    else if (controls.active && e.code === 'KeyM') $('map').toggleAttribute('hidden');
    else if (SHORTCUTS[e.code]) {
      actions[SHORTCUTS[e.code]]();
      mark();
    }
  });
  $('leave').addEventListener('click', () => {
    setMode('walk');
    enter();
  });

  controls.onTap = (x, y) => {
    const u = (x / innerWidth) * 2 - 1;
    const v = 1 - (y / innerHeight) * 2;
    if (mode === 'walk') use(u, v);
    else if (mode === 'top') {
      ray.setFromCamera(new THREE.Vector2(u, v), camera);
      const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      const room = p && roomAt(p.x, p.z);
      if (room) travel(room.id);
    }
  };
  controls.onDrag = (dx, dy) => { if (mode === 'top') top.drag(dx, dy); };
  controls.onPinch = (k) => { if (mode === 'top') top.zoom(k); };

  const minimap = new Minimap($('map'), travel);
  showHunt();
  mark();

  lighting.apply();
  environment.update(lighting.state, 0);
  apartment.updateGlow(lighting);
  // Two passes: the second one sees reflections from the first.
  for (let pass = 0; pass < 2; pass++) {
    probes.refresh('living');
    while (probes.step());
  }

  let last = performance.now();
  let exposure = 0;
  let sinceProbe = 0;
  let sinceHover = 0;
  let sinceMap = 0;
  let walked = 0;
  let roomText = '';
  let nextRoom = 0;
  const parts = Object.fromEntries(['washer_drum', 'record_disc', 'record_arm', 'ceiling_fan'].map((n) => [n, apartment.parts.get(n)]));
  const aim = new THREE.Vector3();
  const app = { apartment, camera, cat, clock, controls, curtains, environment, interactions, items, lamps: LAMP_GROUPS, laser, machines, lightDirty: false, lighting, music, probes, renderer, scene, screens, setMode, tour, travel, use, get mode() { return mode; } };

  function glide(dt, time) {
    if (tour.active) {
      if (controls.touched) tour.stop();
      else tour.update(dt, controls);
      if (!tour.active) mark();
    }
    controls.touched = false;
    $('caption').hidden = !tour.active || !tour.caption;
    if (tour.active && $('caption').textContent !== tour.caption) $('caption').textContent = tour.caption;

    cameraY += (eye - cameraY) * (1 - Math.exp(-dt * 10));
    if (mode === 'top') top.apply(camera);
    else if (mode === 'cat') catView.apply(camera, cat, dt);
    else {
      // A slight sway while walking.
      const speed = Math.hypot(controls.velocity.x, controls.velocity.z);
      const sway = Math.sin(walked * 4.4) * 0.006 * Math.min(1, speed);
      camera.position.set(controls.pos.x, cameraY + sway, controls.pos.z);
      camera.rotation.set(controls.pitch, controls.yaw, 0);
      walked += speed * dt;
      const stride = speed > 2 ? 0.95 : 0.68;
      if (walked - controls.lastStep > stride && speed > 0.3) {
        controls.lastStep = walked;
        sound.step(roomAt(controls.pos.x, controls.pos.z)?.floor, speed > 2);
      }
    }
    cat.root.visible = mode !== 'cat';
    camera.updateMatrixWorld();

    if (parts.washer_drum && machines.washer) parts.washer_drum.rotation.z = time * 3.4;
    if (music.playing) parts.record_disc.rotation.y = -time * 3.5;
    parts.record_arm.rotation.y += ((music.playing ? -0.42 : 0) - parts.record_arm.rotation.y) * (1 - Math.exp(-dt * 3));
    machines.fanSpeed += ((machines.fan ? 7 : 0) - machines.fanSpeed) * (1 - Math.exp(-dt * 0.8));
    parts.ceiling_fan.rotation.y += machines.fanSpeed * dt;
    machines.coffee = Math.max(0, machines.coffee - dt);
    steam.update(time, camera);
    // A light breeze when the balcony door is open.
    const breeze = interactions.movers.find((m) => m.name === 'balcony_door').open ? 1 : 0.15;
    laundry.rotation.x = 0;
    for (const c of curtains) if (c.userData.room === 'living') c.children.forEach((m, i) => { if (m.scale.y !== 1) m.rotation.x = Math.sin(time * 0.9 + i * 1.7) * 0.012 * breeze; });
  }

  renderer.setAnimationLoop((now) => {
    const real = (now - last) / 1000;
    const dt = Math.min(real, 0.1);
    const time = now / 1000;
    last = now;
    controls.update(dt);
    const eyeAt = mode === 'cat' ? cat.brain : controls.pos;
    const room = roomAt(eyeAt.x, eyeAt.z);

    const gliding = clock.update(dt, mode === 'top' ? 'all' : room?.id);
    if (interactions.update(dt)) {
      for (const t of interactions.movers) if (t.kind === 'curtain') lighting.curtains[t.object.userData.room] = 1 - t.t;
      app.lightDirty = true;
    }
    const changing = lighting.update(dt) || gliding || app.lightDirty;
    app.lightDirty = false;
    environment.update(lighting.state, time);
    droplets.update(lighting.state, time);
    apartment.updateGlow(lighting);
    for (const s of Object.values(screens)) s.update(dt, time);

    // Reflections follow the light: quickly after a change, slowly with the sun.
    sinceProbe += dt;
    if (!probes.busy && sinceProbe > (changing ? 0.05 : 1.2)) {
      sinceProbe = 0;
      probes.refresh(room?.id ?? 'living', false);
      if (!changing || Math.random() < 0.3) probes.refresh(ROOMS[nextRoom++ % ROOMS.length].id, false);
    }
    probes.step();

    glide(dt, time);
    const b = probes.brightness;
    let bright = b[room?.id ?? 'living'] ?? 0.2;
    // The living room gets darker toward the entrance, away from its window.
    if (room?.id === 'living' && b.kitchen) bright += (Math.min(bright, b.kitchen) - bright) * THREE.MathUtils.smoothstep(eyeAt.z, 3.2, 5.8);
    const goal = lighting.exposure(mode === 'top' ? 0.16 : bright);
    exposure = exposure ? exposure + (goal - exposure) * (1 - Math.exp(-dt * 3)) : goal;
    renderer.toneMappingExposure = exposure;
    mirrors.update(mode === 'top' ? null : room?.id);

    const { x, y, z } = camera.position;
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    laser.visible = laserOn && mode === 'walk' && Interactions.surface(ray.ray, FURNITURE, aim);
    if (laser.visible) laser.position.copy(aim).addScaledVector(ray.ray.direction, -0.02);
    const still = Math.hypot(controls.velocity.x, controls.velocity.z) < 0.2;
    const visitor = { x: controls.pos.x, y: mode === 'walk' ? y : 1.4, z: controls.pos.z, still: still && mode === 'walk' };
    cat.update(dt, { visitor, hour: lighting.hour, laser: laser.visible && aim.y < 1 ? laser.position : null, dark: lighting.state.dark, probes, sound });
    items.update(dt);
    sound.listen(x, y, z, mode === 'walk' ? controls.yaw : top.yaw);
    const airy = interactions.movers.find((m) => m.name === 'balcony_door').open;
    sound.rain(lighting.rain, room?.id === 'balcony' ? 1 : airy && room?.id === 'living' ? 0.5 : 0.12);

    sinceHover += dt;
    if (sinceHover > 0.1) {
      sinceHover = 0;
      const text = `${mode === 'top' ? 'The whole apartment' : room?.name ?? 'Home'} · ${clock.text}`;
      if (text !== roomText) $('room').textContent = roomText = text;
      const found = controls.active && !touch && mode === 'walk' && !tour.active ? interactions.pick(ray.ray) : null;
      const purr = controls.active && mode === 'walk' ? cat.hit(ray.ray) : null;
      const petting = purr !== null && purr < 4 && (!found || purr < found.distance);
      $('prompt').hidden = touch || (!found && !petting);
      if (!$('prompt').hidden) $('prompt').textContent = petting ? 'Call the cat' : interactions.describe(found.target);
      $('dot').classList.toggle('aim', !$('prompt').hidden);
    }
    sinceMap += dt;
    if (sinceMap > 0.06 && controls.active) {
      sinceMap = 0;
      minimap.update({ ...controls.pos, yaw: controls.yaw }, cat.brain);
    }

    renderer.render(scene, camera);
    if (real < 0.5) govern(real);
  });

  if (import.meta.env.DEV) window.house = app;
  $('dot').hidden = touch;
  $('loading').hidden = true;
  $('enter').disabled = false;
  document.documentElement.dataset.ready = '1';
}

start().catch((error) => {
  console.error(error);
  $('loading').textContent = 'The apartment could not be loaded. Please reload the page.';
});
