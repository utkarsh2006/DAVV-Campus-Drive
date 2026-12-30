import * as THREE from 'three';
import { S, toWorld, buildings, roads, grounds, boundaryWall, frontWall, playArea } from '../data/campusMap.js';
import { places } from '../data/places.js';

const solids = [];               // rotated rectangles the rider cannot enter
const FLOOR = 3.4;
const rad = d => d * Math.PI / 180;
const wp = ([px, py]) => toWorld(px, py);
const area = playArea.map(wp);

const inRect = (x, z, s, pad) => {
  const dx = x - s.x, dz = z - s.z, c = Math.cos(s.a), n = Math.sin(s.a);
  return Math.abs(dx * c + dz * n) < s.w / 2 + pad && Math.abs(-dx * n + dz * c) < s.d / 2 + pad;
};
const inPoly = (x, z, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};
export const blocked = (x, z) => !inPoly(x, z, area) || solids.some(s => inRect(x, z, s, 0.6));

// deterministic random so the campus looks the same on every visit
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const speckle = (base, dots, n) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { g.fillStyle = dots[i % dots.length]; g.fillRect(rnd() * w, rnd() * h, 2, 2 + rnd() * 3); }
};
const cache = new Map();
const flat = color => {
  if (!cache.has(color)) cache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  return cache.get(color);
};

export function buildWorld(scene) {
  solids.length = 0; seed = 7;
  const labels = [];
  const add = (geo, material, x, y, z, ry = 0, shadow = true, parent = scene) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const box = (w, h, d, color, x, y, z, ry = 0, parent = scene) =>
    add(new THREE.BoxGeometry(w, h, d), flat(color), x, y, z, ry, true, parent);

  // ---------- sky and light ----------
  scene.background = canvasTex(8, 512, g => {
    const sky = g.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#4f8fd0'); sky.addColorStop(0.55, '#a9cdea'); sky.addColorStop(1, '#e9e3d2');
    g.fillStyle = sky; g.fillRect(0, 0, 8, 512);
  });
  scene.fog = new THREE.Fog('#cfd9d6', 160, 650);
  scene.add(new THREE.HemisphereLight('#dcecff', '#6b6040', 1.5));
  const sun = new THREE.DirectionalLight('#ffe9c4', 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 260 });
  scene.add(sun, sun.target);

  // ---------- ground ----------
  const soil = canvasTex(256, 256, speckle('#7d8f4e', ['#6c8040', '#92a05c', '#a39766', '#60763a'], 2600), [120, 120]);
  add(new THREE.PlaneGeometry(1800, 1800), new THREE.MeshStandardMaterial({ map: soil, roughness: 1 }), 0, 0, 0, 0, false).rotation.x = -Math.PI / 2;

  // ---------- roads ----------
  const asphalt = new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, speckle('#55575a', ['#47494c', '#66686b', '#707070'], 900), [2, 2]), roughness: 0.95 });
  const segments = [];
  roads.forEach((r, ri) => {
    const w = r.w * S, y = 0.04 + ri * 0.002;
    r.pts.map(wp).forEach((p, i, all) => {
      add(new THREE.CircleGeometry(w / 2, 20), asphalt, p.x, y, p.z, 0, false).rotation.x = -Math.PI / 2;
      const q = all[i + 1];
      if (!q) return;
      const len = Math.hypot(q.x - p.x, q.z - p.z), ry = Math.atan2(q.x - p.x, q.z - p.z);
      const cx = (p.x + q.x) / 2, cz = (p.z + q.z) / 2;
      segments.push({ x: cx, z: cz, w, d: len, a: -ry, p, q, main: !r.outer && r.w > 11 });
      add(new THREE.BoxGeometry(w, 0.04, len), asphalt, cx, y - 0.02, cz, ry, false);
      if (r.median) {
        box(0.9, 0.22, Math.max(1, len - 3), '#4e8a3a', cx, 0.12, cz, ry);
      } else if (r.w >= 12) {
        for (let t = 3; t < len - 2; t += 6) {
          const k = t / len;
          add(new THREE.BoxGeometry(0.18, 0.02, 2.4), flat('#f1ead0'), p.x + (q.x - p.x) * k, y + 0.02, p.z + (q.z - p.z) * k, ry, false);
        }
      }
    });
  });

  // ---------- buildings ----------
  const facade = color => canvasTex(128, 128, g => {   // one window bay, one floor
    speckle(color, ['#00000012', '#ffffff18'], 260)(g, 128, 128);
    g.fillStyle = '#f4efe2'; g.fillRect(30, 34, 68, 66);
    g.fillStyle = '#2f4650'; g.fillRect(35, 39, 58, 56);
    g.fillStyle = '#8fb4c4'; g.fillRect(37, 41, 25, 22);
    g.fillStyle = '#f4efe2'; g.fillRect(62, 39, 4, 56); g.fillRect(35, 64, 58, 4);
    g.fillStyle = '#8a7a62'; g.fillRect(24, 24, 80, 9);      // chajja (sun shade)
    g.fillStyle = '#00000030'; g.fillRect(30, 33, 68, 6);
    g.fillStyle = '#c9bfa8'; g.fillRect(0, 118, 128, 10);    // floor band
  });
  const facades = new Map();
  const wallMat = color => {
    if (!facades.has(color)) facades.set(color, new THREE.MeshStandardMaterial({ map: facade(color), roughness: 0.9 }));
    return facades.get(color);
  };
  const block = (w, h, d, floors, color) => {
    const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv;
    const bays = [d, d, w, w, w, w];                         // face order: +x -x +y -y +z -z
    for (let i = 0; i < uv.count; i++) {
      const f = Math.floor(i / 4);
      uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(bays[f] / 3.2)), uv.getY(i) * floors);
    }
    const side = wallMat(color), top = flat('#a79c8a');
    return [geo, [side, side, top, top, side, side]];
  };

  buildings.forEach(b => {
    let front = null;
    b.parts.forEach((p, i) => {
      const c = toWorld(p.cx, p.cy), w = p.w * S, d = p.d * S, ry = -rad(p.a);
      const h = b.floors * FLOOR + i * 0.04;                 // offset stops roofs flickering
      const g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = ry; scene.add(g);
      const [geo, mats] = block(w, h, d, b.floors, b.color);
      add(geo, mats, 0, h / 2, 0, 0, true, g);
      box(w + 0.5, 0.35, d + 0.5, '#8d6f55', 0, 0.18, 0, 0, g);                  // plinth
      [[0, d / 2, w + 0.3, 0.3], [0, -d / 2, w + 0.3, 0.3], [w / 2, 0, 0.3, d], [-w / 2, 0, 0.3, d]]
        .forEach(([x, z, pw, pd]) => box(pw, 0.7, pd, '#cdbfa3', x, h + 0.35, z, 0, g));   // parapet
      if (w > 6 && d > 6) {
        add(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 12), flat('#2b2b2e'), w / 4, h + 0.7, -d / 4, 0, true, g); // water tank
        box(2.4, 1.8, 2.4, '#bfb29a', -w / 4, h + 0.9, -d / 4, 0, g);             // stair room
      }
      solids.push({ x: c.x, z: c.z, w, d, a: rad(p.a) });
      if (!front || c.z + d / 2 > front.z) front = { x: c.x, z: c.z + d / 2, w, g, d };
    });
    // entrance porch on the most southern wing
    const { g, d, w } = front, pw = Math.min(6, w * 0.8);
    box(pw, 0.35, 2.2, '#9b4a34', 0, 3, d / 2 + 1.1, 0, g);
    [-1, 1].forEach(s => box(0.3, 3, 0.3, '#efe8d6', s * (pw / 2 - 0.3), 1.5, d / 2 + 2, 0, g));
    box(Math.min(2.2, w * 0.5), 2.5, 0.15, '#4a3526', 0, 1.25, d / 2 + 0.08, 0, g);
  });
  // dome on the management institute
  const dome = toWorld(228, 1040);
  add(new THREE.CylinderGeometry(13, 13, 5, 32), wallMat('#e6d5ae'), dome.x, 2.5, dome.z);
  add(new THREE.SphereGeometry(13, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), flat('#9fb2c2'), dome.x, 5, dome.z).scale.y = 0.45;
  solids.push({ x: dome.x, z: dome.z, w: 22, d: 22, a: 0 });

  // ---------- grounds ----------
  const M = 8; // texture pixels per world unit
  const surface = (r, base, dots, draw) => {
    const c = toWorld(r.cx, r.cy), w = r.w * S, d = r.d * S;
    const tex = canvasTex(Math.round(w * M), Math.round(d * M), (g, cw, ch) => {
      speckle(base, dots, cw * ch / 90)(g, cw, ch);
      g.strokeStyle = '#f5f5ee'; g.lineWidth = 3; draw?.(g, cw, ch);
    });
    add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }), c.x, 0.07, c.z, -rad(r.a), false);
    return { c, w, d, ry: -rad(r.a) };
  };
  const goals = ({ c, w, ry }, gw, gh) => [-1, 1].forEach(s => {
    const g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = ry; scene.add(g);
    [-1, 1].forEach(k => box(0.18, gh, 0.18, '#ffffff', s * (w / 2 - 1), gh / 2, k * gw / 2, 0, g));
    box(0.18, 0.18, gw, '#ffffff', s * (w / 2 - 1), gh, 0, 0, g);
  });
  const lines = (g, w, h) => {
    g.strokeRect(8, 8, w - 16, h - 16);
    g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w / 2, h - 8); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, h * 0.15, 0, 7); g.stroke();
    g.strokeRect(8, h * 0.25, w * 0.14, h * 0.5); g.strokeRect(w - 8 - w * 0.14, h * 0.25, w * 0.14, h * 0.5);
  };
  const grass = ['#4f8a35', '#66a447', '#3f7a2c'];
  goals(surface(grounds.football, '#589a3c', grass, lines), 7, 2.6);
  goals(surface(grounds.hockey, '#4a9450', grass, lines), 4, 2);
  const bb = surface(grounds.basketball, '#b5523a', ['#a84a34', '#c05c42'], lines);
  [-1, 1].forEach(s => {
    const g = new THREE.Group(); g.position.set(bb.c.x, 0, bb.c.z); g.rotation.y = bb.ry; scene.add(g);
    box(0.25, 3.2, 0.25, '#444444', s * (bb.w / 2 - 0.5), 1.6, 0, 0, g);
    box(0.12, 1.1, 1.8, '#ffffff', s * (bb.w / 2 - 0.8), 3.4, 0, 0, g);
  });
  grounds.tennis.forEach(t => {
    const q = surface(t, '#2f7f9c', ['#2a748f', '#358aa8'], lines);
    box(0.12, 1, q.d * 0.9, '#e8e8e8', q.c.x, 0.55, q.c.z, q.ry);
  });
  // athletics track: red oval with lanes
  const tr = grounds.track, tc = toWorld(tr.cx, tr.cy), tw = tr.w * S, td = tr.d * S;
  const oval = (k, color, y) => {
    const m = add(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), flat(color), tc.x, y, tc.z, -rad(tr.a), false);
    m.scale.set(tw / 2 - k, 1, td / 2 - k);
  };
  oval(0, '#f0ead8', 0.08); oval(0.25, '#a8482e', 0.09);
  [2.5, 5, 7.5].forEach((k, i) => { oval(k, '#f0ead8', 0.1 + i * 0.02); oval(k + 0.2, '#a8482e', 0.11 + i * 0.02); });
  oval(10, '#5d9a40', 0.17);
  // cricket
  const cc = toWorld(grounds.cricket.cx, grounds.cricket.cy), cr = grounds.cricket.r * S;
  const disc = (r, color, y) => add(new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), flat(color), cc.x, y, cc.z, 0, false);
  disc(cr, '#f0ead8', 0.07); disc(cr - 0.35, '#63a344', 0.08); disc(cr * 0.5, '#70ae4e', 0.09);
  box(3, 0.04, 17, '#c9ad7a', cc.x, 0.11, cc.z);
  [-8, 8].forEach(z => [-0.3, 0, 0.3].forEach(x => box(0.07, 0.75, 0.07, '#f3e3b0', cc.x + x, 0.45, cc.z + z)));
  // pavilion beside the hockey ground
  const pv = toWorld(1555, 490);
  box(30, 0.5, 14, '#7a3b24', pv.x, 4.4, pv.z, -rad(10));
  for (let i = -2; i <= 2; i++) box(0.4, 4.4, 0.4, '#e8e0cc', pv.x + i * 6, 2.2, pv.z + i * 1.05);
  // central garden: paths, hedges, fountain, benches
  const gd = surface({ cx: 513, cy: 1014, w: 126, d: 192, a: 0 }, '#5fa043', grass);
  box(2.4, 0.04, gd.d, '#c8b28c', gd.c.x, 0.1, gd.c.z); box(gd.w, 0.04, 2.4, '#c8b28c', gd.c.x, 0.11, gd.c.z);
  [-1, 1].forEach(s => {
    box(0.8, 0.9, gd.d, '#2f6b2c', gd.c.x + s * gd.w / 2, 0.45, gd.c.z);
    [-30, -15, 15, 30].forEach(z => {
      box(0.7, 0.15, 2.4, '#7b5233', gd.c.x + s * 2.2, 0.55, gd.c.z + z);
      box(0.15, 0.6, 2.4, '#7b5233', gd.c.x + s * 2.55, 0.9, gd.c.z + z);
    });
  });
  add(new THREE.CylinderGeometry(4, 4.3, 0.8, 32), flat('#cfc6b4'), gd.c.x, 0.4, gd.c.z);
  add(new THREE.CylinderGeometry(3.5, 3.5, 0.1, 32), flat('#4f9fc0'), gd.c.x, 0.82, gd.c.z);
  add(new THREE.ConeGeometry(0.5, 2.2, 12), flat('#d9f1f7'), gd.c.x, 1.9, gd.c.z);
  solids.push({ x: gd.c.x, z: gd.c.z, w: 7, d: 7, a: 0 });

  // ---------- compound walls and main gate ----------
  const wall = (a, b) => {
    const p = wp(a), q = wp(b), len = Math.hypot(q.x - p.x, q.z - p.z), ry = Math.atan2(q.x - p.x, q.z - p.z);
    const x = (p.x + q.x) / 2, z = (p.z + q.z) / 2;
    box(0.5, 2.1, len, '#b0624a', x, 1.05, z, ry); box(0.75, 0.2, len, '#e3d7bd', x, 2.2, z, ry);
    solids.push({ x, z, w: 0.75, d: len, a: -ry });
  };
  boundaryWall.slice(1).forEach((p, i) => wall(boundaryWall[i], p));
  frontWall.forEach(([a, b]) => wall(a, b));
  const gate = toWorld(500, 1176);
  [-1, 1].forEach(s => {
    box(3, 9, 3, '#c9785a', gate.x + s * 9.5, 4.5, gate.z);
    box(3.6, 0.6, 3.6, '#efe5cc', gate.x + s * 9.5, 9.3, gate.z);
    solids.push({ x: gate.x + s * 9.5, z: gate.z, w: 3, d: 3, a: 0 });
    wall([500 + s * 22, 1176], [500 + s * 42, 1176]);
  });
  const board = canvasTex(1024, 128, g => {
    g.fillStyle = '#7c2d22'; g.fillRect(0, 0, 1024, 128);
    g.fillStyle = '#ffe9b0'; g.textAlign = 'center';
    g.font = 'bold 44px serif'; g.fillText('देवी अहिल्या विश्वविद्यालय, इंदौर', 512, 56);
    g.font = 'bold 36px Arial'; g.fillText('TAKSHASHILA CAMPUS', 512, 106);
  });
  const edge = flat('#7c2d22'), face = new THREE.MeshStandardMaterial({ map: board });
  add(new THREE.BoxGeometry(22, 2.8, 0.8), [edge, edge, edge, edge, face, face.clone()], gate.x, 8, gate.z);

  // ---------- trees and street lamps ----------
  const fields = [grounds.garden, grounds.botanical].map(g => g.poly.map(wp));
  const sports = [grounds.football, grounds.hockey, grounds.basketball, grounds.track, ...grounds.tennis]
    .map(r => ({ ...toWorld(r.cx, r.cy), w: r.w * S, d: r.d * S, a: rad(r.a) }));
  const clear = (x, z, pad) =>
    !segments.some(s => inRect(x, z, s, pad)) && !solids.some(s => inRect(x, z, s, pad + 1)) &&
    !sports.some(s => inRect(x, z, s, pad)) && Math.hypot(x - cc.x, z - cc.z) > cr + pad &&
    Math.hypot(x - gate.x, z - gate.z) > 22;
  const spots = [];
  for (let i = 0; i < 9000 && spots.length < 1300; i++) {
    const x = rnd() * 960 - 500, z = rnd() * 600 - 300;
    const botanical = inPoly(x, z, fields[1]);
    if (inPoly(x, z, fields[0]) || !clear(x, z, 2.5)) continue;
    if (!botanical && rnd() < 0.45) continue;
    spots.push({ x, z, s: 0.7 + rnd() * 0.7 });
  }
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  const scatter = (geo, color, list, y, sy = 1, colors) => {
    const mesh = new THREE.InstancedMesh(geo, colors ? flat('#ffffff').clone() : flat(color), list.length);
    list.forEach((t, i) => {
      dummy.position.set(t.x + (t.ox || 0), y * t.s, t.z); dummy.scale.set(t.s, t.s * sy, t.s);
      dummy.rotation.y = i; dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      if (colors) mesh.setColorAt(i, tint.set(colors[i % colors.length]));
    });
    mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
  };
  const leaves = ['#2f6a30', '#437d33', '#5a8c36', '#386f3f', '#6d8f2f'];
  scatter(new THREE.CylinderGeometry(0.22, 0.38, 3, 7), '#6b4a30', spots, 1.5);
  scatter(new THREE.IcosahedronGeometry(2.1, 1), null, spots, 4.2, 0.8, leaves);
  scatter(new THREE.IcosahedronGeometry(1.4, 1), null, spots.map(t => ({ ...t, ox: t.s })), 5.3, 0.85, leaves.slice(1));
  spots.forEach(t => solids.push({ x: t.x, z: t.z, w: 0.3, d: 0.3, a: 0 }));
  const lamps = [];
  segments.filter(s => s.main).forEach(s => {
    const n = Math.floor(s.d / 28);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, off = s.w / 2 + 1.2, dx = (s.q.x - s.p.x) / s.d, dz = (s.q.z - s.p.z) / s.d;
      const x = s.p.x + (s.q.x - s.p.x) * k - dz * off, z = s.p.z + (s.q.z - s.p.z) * k + dx * off;
      if (!solids.some(o => inRect(x, z, o, 0.5))) lamps.push({ x, z, s: 1 });
    }
  });
  scatter(new THREE.CylinderGeometry(0.1, 0.14, 6, 8), '#3b4042', lamps, 3);
  scatter(new THREE.SphereGeometry(0.35, 10, 8), '#fff0b8', lamps, 6.1);

  // ---------- name boards ----------
  places.forEach(p => {
    const tex = canvasTex(640, 96, g => {
      g.fillStyle = 'rgba(18,31,27,.82)'; g.roundRect(4, 4, 632, 88, 18); g.fill();
      g.fillStyle = '#fff4d8'; g.font = 'bold 36px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(p.name, 320, 50, 610);
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    const b = buildings.find(v => v.id === p.id);
    sprite.position.set(p.x, b ? b.floors * FLOOR + 3.5 : 6, p.z);
    sprite.scale.set(10, 1.5, 1); scene.add(sprite); labels.push(sprite);
  });

  return { sun, labels };
}
