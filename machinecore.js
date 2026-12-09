// funcshow · machine core
// Shared by workshop.html and boss.html so both drive the SAME 19 machines.
// Usage:
//   import * as Core from './machinecore.js';
//   const rig = Core.create(THREE, scene, renderer);
//   const a = rig.build('CUT');   // { dur, update(p) }
//   rig.clear();                  // wipe before building the next one
import * as THREE from 'three';


// ---------- shared materials ----------
const MAT = {
  steel:  new THREE.MeshStandardMaterial({ color:0x8f9dab, metalness:0.96, roughness:0.26, envMapIntensity:1.25 }),
  steel2: new THREE.MeshStandardMaterial({ color:0x5d6a7c, metalness:0.9,  roughness:0.4,  envMapIntensity:1.1  }),
  dark:   new THREE.MeshStandardMaterial({ color:0x232c3c, metalness:0.72, roughness:0.46, envMapIntensity:0.9  }),
  rubber: new THREE.MeshStandardMaterial({ color:0x141a24, metalness:0.1,  roughness:0.92 }),
  floor:  new THREE.MeshStandardMaterial({ color:0x1d2739, metalness:0.55, roughness:0.55, envMapIntensity:0.7 }),
  amber:  new THREE.MeshStandardMaterial({ color:0xf5a11d, metalness:0.62, roughness:0.3,  envMapIntensity:1.15 }),
  green:  new THREE.MeshStandardMaterial({ color:0x24b45c, metalness:0.45, roughness:0.36, envMapIntensity:0.9  }),
  blue:   new THREE.MeshStandardMaterial({ color:0x2f9dd1, metalness:0.58, roughness:0.3, envMapIntensity:0.95 }),
  red:    new THREE.MeshStandardMaterial({ color:0xf04a4a, metalness:0.45, roughness:0.36, envMapIntensity:1.0  }),
  white:  new THREE.MeshStandardMaterial({ color:0xeef3fa, metalness:0.3,  roughness:0.42, envMapIntensity:1.0  }),
};
const glow = (hex) => new THREE.MeshStandardMaterial({
  color:hex, emissive:hex, emissiveIntensity:1.35, metalness:0.35, roughness:0.3,
  envMapIntensity:0.8 });

// ---------- floor: a soft disc that catches shadows ----------
// built lazily because the core is a module and has no scene until create()
function buildStage(scene){
  const floor = new THREE.Mesh(new THREE.CircleGeometry(26, 96), MAT.floor);
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -0.01;
  floor.receiveShadow = true;
  scene.add(floor);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.55, 4.78, 128),
    new THREE.MeshBasicMaterial({ color:0x3a4a63, side:THREE.DoubleSide, transparent:true, opacity:0.9 })
  );
  ring.rotation.x = -Math.PI/2;
  ring.position.y = 0.015;
  scene.add(ring);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(4.8, 6.4, 128),
    new THREE.MeshBasicMaterial({ color:0x4cc9f0, side:THREE.DoubleSide, transparent:true,
      opacity:0.045, blending:THREE.AdditiveBlending, depthWrite:false })
  );
  halo.rotation.x = -Math.PI/2;
  halo.position.y = 0.012;
  scene.add(halo);

  return { floor, ring, halo };
}

// ---------- block factory: rounded, bevelled, shadow-casting ----------
// A real rounded box: build it once with bevel, reuse everywhere.
function roundedBoxGeo(size = 1, radius = 0.09, segments = 4){
  const h = size/2 - radius;
  const g = new THREE.BoxGeometry(size, size, size, 1, 1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  // clamp every vertex into a rounded shell (cheap but smooth)
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos, i);
    const cx = THREE.MathUtils.clamp(v.x, -h, h);
    const cy = THREE.MathUtils.clamp(v.y, -h, h);
    const cz = THREE.MathUtils.clamp(v.z, -h, h);
    const d = new THREE.Vector3(v.x-cx, v.y-cy, v.z-cz);
    if(d.lengthSq() > 0){
      d.normalize().multiplyScalar(radius);
      v.set(cx+d.x, cy+d.y, cz+d.z);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const blockGeo = roundedBoxGeo(1, 0.075, 4);
const edgeGeo  = new THREE.EdgesGeometry(blockGeo, 32);
const EDGE_MAT = new THREE.LineBasicMaterial({
  color:0xffffff, transparent:true, opacity:0.13 });

function block(x, y, z, mat, sx=1, sy=1, sz=1){
  const g = new THREE.Group();
  const m = new THREE.Mesh(blockGeo, mat);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  const e = new THREE.LineSegments(edgeGeo, EDGE_MAT);
  e.scale.set(sx, sy, sz);
  g.add(m); g.add(e);
  g.position.set(x, y, z);
  return g;
}

// ---------- labels: put the actual value on the block ----------
// A block you can't read is just a box. Every block carries its own value.
const _labelCache = new Map();
function makeLabel(text){
  const key = String(text);
  if(_labelCache.has(key)) return _labelCache.get(key);

  const pad = 6;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = 'bold 44px "SF Mono", Menlo, monospace';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(key).width) + pad * 2;
  const h = 64;
  c.width = Math.max(w, 32);
  c.height = h;
  const g = c.getContext('2d');
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(6,10,16,0.72)';
  const r = 12;
  g.beginPath();
  g.moveTo(r,0); g.lineTo(c.width-r,0); g.quadraticCurveTo(c.width,0,c.width,r);
  g.lineTo(c.width,h-r); g.quadraticCurveTo(c.width,h,c.width-r,h);
  g.lineTo(r,h); g.quadraticCurveTo(0,h,0,h-r);
  g.lineTo(0,r); g.quadraticCurveTo(0,0,r,0);
  g.fill();
  g.fillStyle = '#f2f7ff';
  g.fillText(key, c.width/2, h/2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent:true, depthWrite:false });
  const out = { mat, aspect: c.width / c.height };
  _labelCache.set(key, out);
  return out;
}

// Attach a floating value label above a block group.
function labelBlock(g, text, scale, lift){
  if(text === undefined || text === null || text === '') return g;
  const L = makeLabel(text);
  const sp = new THREE.Sprite(L.mat.clone());
  const s = scale || 0.9;
  sp.scale.set(s * L.aspect, s, 1);
  // float clear of the block so nothing hides the number
  sp.position.set(0, lift === undefined ? 1.05 : lift, 0);
  sp.renderOrder = 20;
  sp.material.depthTest = false;
  g.add(sp);
  g.userData.label = sp;
  return g;
}

// every mesh added by a machine should cast + receive shadows
function polish(obj){
  obj.traverse(o=>{
    if(o.isMesh){ o.castShadow = true; o.receiveShadow = true; }
  });
  return obj;
}

// ---------- machine container (supplied by the rig at runtime) ----------
let machine = null;    // set by createRig()

// ---------- 19 archetype builders ----------
// each returns {update(progress 0..1), total duration ms}

// ---------- reading the real input ----------
// Every machine used to ship its own hard-coded blocks, so the 3D never matched
// what the page said the input was. These helpers parse the actual Python
// literal and hand the builders the real thing.

function lit(s){
  if(s == null) return null;
  try { return JSON.parse(s); } catch(e){}
  try { return eval('(' + s + ')'); } catch(e){ return null; }
}

// Turn any input literal into an array of "things the machine handles".
// A string becomes its characters, a list its items, a set its members.
function itemsOf(s){
  const v = lit(s);
  if(v === null) return [];
  if(typeof v === 'string') return v.split('');
  if(Array.isArray(v)) return v.map(x => typeof x === 'string' ? x : String(x));
  if(v instanceof Set) return [...v].map(String);
  return [String(v)];
}

// How many units the machine should show (capped so it still looks good).
function countOf(s, cap){
  const n = itemsOf(s).length;
  if(!n) return 1;
  return Math.min(n, cap || 6);
}

// A number's magnitude mapped to a display height, always positive.
function heightOf(s, cap){
  const v = Number(s);
  if(!isFinite(v)) return 1;
  const a = Math.abs(v);
  return Math.min(0.6 + a * 0.42, cap || 3.2);
}

// Two containers for the set machines (A op B).
function pairOf(args){
  return [itemsOf(args[0]), itemsOf(args[1])];
}


function buildCUT(input){
  // One block per character of the real string. The blade cuts between them.
  const chars = itemsOf(input && input[0]);
  const n = Math.max(2, Math.min(chars.length || 4, 8));
  const blocks = [];
  const gap = Math.min(1.15, 7.2 / n);
  for(let i=0;i<n;i++){
    const b = block((i-(n-1)/2)*gap, 0.6, 0, MAT.blue, 0.85, 1, 0.85);
    labelBlock(b, chars[i] === undefined ? '' : chars[i], 0.72, 1.0);
    machine.add(b); blocks.push(b);
  }
  // a real cleaver: wide blade, thick spine, wooden handle
  const blade = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color:0xdfe6ee, metalness:0.92, roughness:0.22, envMapIntensity:2.0 });
  // suspension: two thin rods so the blade visibly hangs from above
  const rodMat = new THREE.MeshStandardMaterial({ color:0x9aa8b8, metalness:0.95, roughness:0.3 });
  const rod1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,3.0,10), rodMat);
  rod1.position.set(-1.35, 2.2, 0);
  const rod2 = rod1.clone(); rod2.position.x = 1.35;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.16), MAT.steel2);
  rail.position.set(0, 3.72, 0);
  const body  = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.62, 0.11), steel);
  body.position.y = 0.0;
  // bevelled cutting edge along the bottom
  const edge  = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.045), steel);
  edge.position.set(0, -0.38, 0);
  // thick spine on top
  const spine = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 0.2), MAT.steel2);
  spine.position.y = 0.33;
  // handle sticking up out of the spine
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.5, 16),
    new THREE.MeshStandardMaterial({ color:0x6b4a2f, metalness:0.1, roughness:0.75 }));
  grip.position.set(0.0, 1.05, 0);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.16,16), MAT.steel2);
  ferrule.position.set(0.0, 0.38, 0);
  blade.add(body); blade.add(edge); blade.add(spine); blade.add(grip); blade.add(ferrule);
  blade.position.set(0, 4.6, 0);
  machine.add(blade);
  // the rail + rods live in the scene, not on the blade, so they stay put
  machine.add(rod1); machine.add(rod2); machine.add(rail);

  return { dur: 1500, update(p){
    const drop = p < .45 ? p/.45 : (p < .7 ? 1 : 1-(p-.7)/.3);
    blade.position.y = 4.6 - drop*3.35;
    // after the cut, halves drift apart
    if(p > .55){
      const s = Math.min(1,(p-.55)/.45);
      blocks.forEach((b,i)=>{
        const side = i < n/2 ? -1 : 1;
        b.position.x += side * s * 0.35;
        b.position.y = 0.6 + s*0.15;
      });
    }
  }};
}

function buildGLUE(input){
  // One block per item in the real list being joined.
  const items = itemsOf(input && input[1]);
  const n = Math.max(2, Math.min(items.length || 4, 6));
  const gap = Math.min(1.45, 6.4 / n);
  const parts = [];
  for(let i=0;i<n;i++){
    const b = block((i-(n-1)/2)*gap, 0.6, 0, MAT.blue, 0.9, 0.9, 0.9);
    labelBlock(b, items[i] === undefined ? '' : items[i], 0.72, 1.0);
    machine.add(b); parts.push(b);
  }
  const bottle = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55,0.62,1.5,20), MAT.amber);
  const tip  = new THREE.Mesh(new THREE.ConeGeometry(0.2,0.5,16), MAT.steel);
  tip.position.y = -0.95;
  bottle.add(body); bottle.add(tip);
  bottle.position.set(0, 4.4, 0);
  machine.add(bottle);

  return { dur: 1500, update(p){
    bottle.position.y = p < .4 ? 4.4 - (p/.4)*2.3 : (p < .6 ? 2.1 : 2.1 + ((p-.6)/.4)*2.3);
    if(p > .5){
      const s = Math.min(1,(p-.5)/.5);
      parts.forEach((b,i)=>{
        const target = (i-(parts.length-1)/2)*0.95;
        b.position.x = b.position.x + (target - b.position.x)*s;
        b.position.y = 0.6 + Math.sin(s*Math.PI)*0.12;
      });
    }
  }};
}

function buildMEASURE(input){
  // The tape must run over exactly the things being measured.
  const items = itemsOf(input && input[0]);
  const n = Math.max(1, Math.min(items.length || 5, 8));
  const gap = Math.min(1.6, 9.0 / n);
  const blocks = [];
  for(let i=0;i<n;i++){
    const b = block((i-(n-1)/2)*gap, 0.5, 0, MAT.blue, 0.9, 1, 0.9);
    labelBlock(b, items[i] === undefined ? '' : items[i], 0.62, 1.0);
    machine.add(b); blocks.push(b);
  }
  const tape = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 1.1), MAT.amber);
  tape.position.set(0, 1.55, 0);
  machine.add(tape);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45,0.55,0.75), MAT.steel);
  head.position.set(0, 1.55, 0);
  machine.add(head);

  const rowHalf = ((n-1)/2) * gap;
  const startX = -rowHalf - 0.8;
  const endX   =  rowHalf + 0.8;
  return { dur: 1400, update(p){
    const end = startX + p * (endX - startX);
    tape.position.x = (startX + end)/2;
    tape.scale.x = Math.max(0.01, end - startX);
    head.position.x = end;
    blocks.forEach((b)=>{
      b.children[0].material = (end > b.position.x) ? glow(0x22c55e) : MAT.blue;
    });
  }};
}

function buildFIND(){
  const n = 6;
  const blocks = [];
  for(let i=0;i<n;i++){
    const b = block(-3.75 + i*1.5, 0.55, 0, MAT.blue, 0.9, 1.1, 0.9);
    machine.add(b); blocks.push(b);
  }
  const lens = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.62,0.62,0.16,24), glow(0x4cc9f0));
  glass.rotation.x = Math.PI/2;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.16,1.1), MAT.steel);
  handle.position.z = 0.85;
  lens.add(glass); lens.add(handle);
  lens.position.set(-4.4, 1.9, 0);
  machine.add(lens);

  return { dur: 1600, update(p){
    // sweep left to right, stop on block index 2, then pulse
    let x;
    if(p < .75){ x = -4.4 + (p/.75)*6.4; }
    else { x = 2.0; }
    lens.position.x = x;
    lens.rotation.z = Math.sin(p*Math.PI*6)*0.12;
    blocks.forEach((b,i)=>{
      const near = Math.abs(b.position.x - x) < 0.6;
      b.children[0].material = near ? glow(0x22c55e) : MAT.blue;
    });
  }};
}

function buildREPLACE(){
  const b = block(0, 0.7, 0, MAT.blue, 1.6, 1.4, 1.6);
  machine.add(b);
  const press = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 1.9), MAT.steel);
  const stem  = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), MAT.dark);
  stem.position.y = 0.95;
  press.add(plate); press.add(stem);
  press.position.set(0, 5.0, 0);
  machine.add(press);

  return { dur: 1400, update(p){
    const drop = p < .42 ? p/.42 : (p < .62 ? 1 : 1-(p-.62)/.38);
    press.position.y = 5.0 - drop*2.9;
    // the block changes colour when the stamp lands
    if(p > .5) b.children[0].material = glow(0x22c55e);
    else b.children[0].material = MAT.blue;
  }};
}

function buildCASE(){
  const n = 5;
  const blocks = [];
  for(let i=0;i<n;i++){
    const b = block(-2.8 + i*1.4, 0.6, 0, MAT.blue, 0.85, 0.85, 0.85);
    machine.add(b); blocks.push(b);
  }
  const lever = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), MAT.steel);
  arm.position.y = 1.6;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), MAT.amber);
  knob.position.y = 3.3;
  lever.add(arm); lever.add(knob);
  lever.position.set(3.9, 0.2, 0);
  machine.add(lever);

  return { dur: 1500, update(p){
    lever.rotation.z = Math.sin(p*Math.PI)*0.75;
    blocks.forEach((b,i)=>{
      const s = Math.max(0, Math.min(1, (p - i*0.1)*2.2));
      b.position.y = 0.6 + s*0.55;
      b.children[0].material = s > .6 ? glow(0x22c55e) : MAT.blue;
    });
  }};
}

function buildTRIM(){
  const b = block(0, 0.75, 0, MAT.blue, 3.6, 1.5, 1.4);
  machine.add(b);
  const mkScraper = (side)=>{
    const g = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 1.7), MAT.steel);
    const grip  = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.5), MAT.dark);
    grip.position.y = 1.2;
    g.add(blade); g.add(grip);
    g.position.set(side*5.0, 0.9, 0);
    return g;
  };
  const left = mkScraper(-1), right = mkScraper(1);
  machine.add(left); machine.add(right);

  return { dur: 1400, update(p){
    const s = p < .6 ? p/.6 : 1;
    left.position.x  = -5.0 + s*2.6;
    right.position.x =  5.0 - s*2.6;
    if(p > .55){
      const t = Math.min(1,(p-.55)/.45);
      b.scale.x = 3.6*(1 - t*0.42);
    }
  }};
}

function buildGATE(input){
  // One thing walks up to the gate: the actual value being tested.
  const items = itemsOf(input && input[0]);
  const n = Math.max(1, Math.min(items.length || 1, 5));
  const blocks = [];
  for(let i=0;i<n;i++){
    const b = block(-4.6, 0.55 + i*0.9, 0, MAT.blue, 0.8, 0.8, 0.8);
    labelBlock(b, items[i] === undefined ? '' : items[i], 0.6, 0.75);
    machine.add(b); blocks.push(b);
  }
  const frame = new THREE.Group();
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.0, 0.3), MAT.steel);
  l.position.x = -1.0;
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.0, 0.3), MAT.steel);
  r.position.x = 1.0;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.3, 0.3), MAT.steel);
  top.position.y = 1.5;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.25), MAT.red);
  bar.position.y = 1.2;
  frame.add(l); frame.add(r); frame.add(top); frame.add(bar);
  frame.position.set(0, 1.5, 0);
  machine.add(frame);

  return { dur: 1700, update(p){
    // gate lifts in the middle of the run
    const open = p > .35 && p < .8 ? Math.min(1,(p-.35)/.15) : (p>=.8 ? Math.max(0,1-(p-.8)/.2) : 0);
    bar.position.y = 1.2 + open*1.6;
    bar.material = open > .5 ? glow(0x22c55e) : MAT.red;
    blocks.forEach((b,i)=>{
      const start = -4.6, end = 4.6;
      const t = Math.max(0, Math.min(1, (p - i*0.12)/0.7));
      b.position.x = start + (end-start)*t;
      b.position.y = 0.55 + i*0.9 + Math.sin(t*Math.PI)*0.3;
      if(t >= .99) b.children[0].material = glow(0x22c55e);
    });
  }};
}

function buildSORT(input){
  // One column per real element, height taken from the element's own value.
  // This is the whole point: [1,2,3] must show three columns, not five.
  const raw = (input && input[0]) || '[3,1,2]';
  const vals = itemsOf(raw).map(x => Number(x)).filter(v => isFinite(v));
  const nums = vals.length ? vals : [3,1,2];

  const n = Math.min(nums.length, 7);
  const gap = Math.min(1.4, 8.0 / Math.max(n,1));
  const order = nums.slice().sort((a,b)=>a-b);

  const blocks = nums.slice(0,n).map((v,i)=>{
    const h = heightOf(String(v), 3.0);
    const b = block((i-(n-1)/2)*gap, h/2, 0, MAT.blue, 0.95, h, 0.95);
    b.userData.h = h;
    b.userData.v = v;
    labelBlock(b, String(v), 0.78, h/2 + 0.5);
    machine.add(b); return b;
  });

  return { dur: 1600, update(p){
    const s = p < .3 ? 0 : Math.min(1,(p-.3)/.7);
    const eased = s<.5 ? 2*s*s : 1-Math.pow(-2*s+2,2)/2;
    blocks.forEach((b,i)=>{
      const rank = order.indexOf(b.userData.v);
      const from = (i-(n-1)/2)*gap;
      const to   = ((rank<0?i:rank)-(n-1)/2)*gap;
      b.position.x = from + (to-from)*eased;
      b.position.y = b.userData.h/2 + Math.sin(eased*Math.PI)*0.5;
      b.children[0].material = s > .95 ? glow(0x22c55e) : MAT.blue;
    });
  }};
}

function buildPOUR(input){
  // args are [container, newItem]; show the container's real contents
  const existing = itemsOf(input && input[0]);
  const incoming = itemsOf(input && input[1]);
  const bin = new THREE.Group();
  const w = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 2.0), MAT.steel);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 2.0), MAT.steel);
  b1.position.set(-1.2, 0.75, 0);
  const b2 = b1.clone(); b2.position.x = 1.2;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.2), MAT.steel);
  back.position.set(0, 0.75, -0.9);
  bin.add(w); bin.add(b1); bin.add(b2); bin.add(back);
  machine.add(bin);

  // what the container already holds
  const shown = existing.slice(0, 4);
  shown.forEach((it, i) => {
    const b = block(-0.8 + i*0.55, 0.45, 0.1, MAT.blue, 0.4, 0.4, 0.4);
    labelBlock(b, it, 0.42, 0.5);
    machine.add(b);
  });

  const hopper = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.28, 1.5, 22, 1, true), MAT.amber);
  cone.material = MAT.amber.clone(); cone.material.side = THREE.DoubleSide;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 8, 28), MAT.steel);
  lip.rotation.x = Math.PI/2; lip.position.y = 0.75;
  hopper.add(cone); hopper.add(lip);
  hopper.position.set(0, 4.6, 0);
  machine.add(hopper);

  const drop = block(0, 4.0, 0, glow(0x22c55e), 0.75, 0.75, 0.75);
  labelBlock(drop, incoming[0] === undefined ? '' : incoming[0], 0.55, 0.7);
  drop.visible = false;
  machine.add(drop);

  return { dur: 1500, update(p){
    hopper.position.y = p < .35 ? 4.6 - (p/.35)*1.1 : 3.5 + Math.sin((p-.35)*8)*0.05;
    hopper.rotation.y = -p*0.6;   // clockwise, consistent site-wide
    if(p > .45){
      drop.visible = true;
      const t = Math.min(1,(p-.45)/.4);
      drop.position.y = 3.2 - t*2.0;
      drop.rotation.y = -t*3;     // clockwise
      drop.visible = t < .98;
    }
  }};
}

function buildCLAW(){
  const items = [0,1,2].map(i=>{
    const b = block(-2.0 + i*2.0, 0.6, 0, MAT.blue, 1.1, 1.2, 1.1);
    machine.add(b); return b;
  });
  const claw = new THREE.Group();
  const armY = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 0.3), MAT.steel);
  armY.position.y = 1.7;
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.9), MAT.dark);
  const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.16), MAT.steel);
  f1.position.set(-0.42, -0.6, 0); f1.rotation.z = 0.22;
  const f2 = f1.clone(); f2.position.x = 0.42; f2.rotation.z = -0.22;
  claw.add(armY); claw.add(head); claw.add(f1); claw.add(f2);
  claw.position.set(0, 5.6, 0);
  machine.add(claw);

  const target = items[1];
  return { dur: 1700, update(p){
    let y, grabbing=false;
    if(p < .3){ y = 5.6 - (p/.3)*2.9; }
    else if(p < .45){ y = 2.7; grabbing=true; }
    else if(p < .85){ y = 2.7 + ((p-.45)/.4)*2.9; grabbing=true; }
    else { y = 5.6; }
    claw.position.y = y;
    const open = grabbing ? 0.0 : 0.25;
    claw.children[3].rotation.z = -0.22 - open;
    claw.children[2].rotation.z =  0.22 + open;
    if(grabbing && p > .38){
      target.position.y = Math.max(0.6, y - 1.0);
      target.children[0].material = glow(0x22c55e);
    }
  }};
}

function buildDRAWER(){
  const cab = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 1.4), MAT.dark);
  shell.position.y = 1.3;
  cab.add(shell);
  const drawers = [];
  for(let i=0;i<3;i++){
    const d = new THREE.Group();
    const face = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.68, 0.16), MAT.steel);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.12), MAT.amber);
    knob.position.set(0, 0, 0.15);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.5, 0.9), MAT.dark);
    inner.position.z = -0.5;
    d.add(face); d.add(knob); d.add(inner);
    d.position.set(0, 2.05 - i*0.82, 0.72);
    cab.add(d); drawers.push(d);
  }
  machine.add(cab);

  return { dur: 1600, update(p){
    drawers.forEach((d,i)=>{
      const t = Math.max(0, Math.min(1, (p - i*0.22)/0.4));
      const out = Math.sin(t*Math.PI);
      d.position.z = 0.72 + out*0.95;
    });
  }};
}

function buildSETOP(){
  const ringGeo2 = new THREE.TorusGeometry(1.9, 0.16, 12, 48);
  const a = new THREE.Mesh(ringGeo2, glow(0x4cc9f0));
  a.position.set(-1.15, 2.2, 0);
  const b = new THREE.Mesh(ringGeo2, glow(0xf59e0b));
  b.position.set(1.15, 2.2, 0);
  machine.add(a); machine.add(b);

  const shared = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), glow(0x22c55e));
  shared.position.set(0, 2.2, 0);
  shared.scale.setScalar(0.01);
  machine.add(shared);

  return { dur: 1500, update(p){
    const s = p < .5 ? p/.5 : 1;
    a.position.x = -3.4 + s*2.25;
    b.position.x =  3.4 - s*2.25;
    a.rotation.y = -p*2.2; b.rotation.y = -p*2.2;   // both clockwise
    if(p > .6){
      const t = Math.min(1,(p-.6)/.4);
      shared.scale.setScalar(0.01 + t*0.99);
      shared.material.emissiveIntensity = 0.6 + Math.sin(t*Math.PI)*1.4;
    }
  }};
}

function buildSCALE(){
  const pivot = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.22, 0.5), MAT.steel);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.0, 0.3), MAT.dark);
  post.position.y = -1.5;
  pivot.add(beam); pivot.add(post);
  pivot.position.set(0, 4.2, 0);
  machine.add(pivot);

  const mkPan = (x)=>{
    const g = new THREE.Group();
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 0.22, 20), MAT.amber);
    const wire = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), MAT.steel);
    wire.position.y = 0.55;
    g.add(pan); g.add(wire);
    g.position.set(x, -1.1, 0);
    return g;
  };
  const lp = mkPan(-2.7), rp = mkPan(2.7);
  pivot.add(lp); pivot.add(rp);

  const wL = block(-2.7, 2.4, 0, MAT.blue, 0.7, 0.7, 0.7);
  const wR = block( 2.7, 2.4, 0, MAT.blue, 0.7, 0.7, 0.7);
  machine.add(wL); machine.add(wR);

  return { dur: 1500, update(p){
    const tilt = Math.sin(p*Math.PI)*0.32;
    pivot.rotation.z = tilt;
    lp.position.y = -1.1 + Math.sin(p*Math.PI)*0.0;
    rp.position.y = -1.1;
    wL.position.y = 4.2 - 1.1 + Math.sin(tilt)*0 + 0.55;
    wR.position.y = 4.2 - 1.1 + 0.55;
    wL.position.x = -2.7*Math.cos(tilt);
    wR.position.x =  2.7*Math.cos(tilt);
  }};
}

function buildMOLD(args){
  // The block carries its real value so the conversion reads as
  // "this exact value went in, a reshaped one came out".
  const inVal = (args && args[0] !== undefined) ? args[0] : '';
  const press = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 2.4), MAT.dark);
  const die = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.4), MAT.steel);
  die.position.y = -0.75;
  press.add(top); press.add(die);
  press.position.set(0, 4.8, 0);
  machine.add(press);

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 2.4), MAT.dark);
  base.position.y = 0.25;
  machine.add(base);

  const input = block(0, 1.2, 0, MAT.blue, 1.5, 1.3, 1.5);
  labelBlock(input, String(inVal).replace(/^"|"$/g,''), 0.72, 1.35);
  machine.add(input);

  return { dur: 1600, update(p){
    const drop = p < .4 ? p/.4 : (p < .6 ? 1 : 1-(p-.6)/.4);
    press.position.y = 4.8 - drop*2.6;
    if(p > .5){
      const t = Math.min(1,(p-.5)/.5);
      // the block becomes a different shape: flatter and green
      input.scale.set(1.5 + t*0.6, 1.3*(1 - t*0.55), 1.5 + t*0.6);
      input.position.y = 1.2*(1 - t*0.4);
      input.children[0].material = glow(0x22c55e);
    } else {
      input.scale.set(1.5,1.3,1.5);
      input.children[0].material = MAT.blue;
    }
  }};
}

function buildDECODE(){
  const lens = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.14, 32), glow(0x4cc9f0));
  glass.rotation.x = Math.PI/2;
  const rimT = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.11, 10, 40), MAT.steel);
  lens.add(glass); lens.add(rimT);
  lens.position.set(0, 2.4, 0);
  machine.add(lens);

  const inB  = block(-5.2, 1.3, 0, MAT.blue, 0.9, 0.9, 0.9);
  const outB = block( 5.2, 1.3, 0, glow(0x22c55e), 0.9, 0.9, 0.9);
  outB.visible = false;
  machine.add(inB); machine.add(outB);

  return { dur: 1600, update(p){
    lens.rotation.z = p*3.4;
    if(p < .55){
      inB.position.x = -5.2 + (p/.55)*5.2;
      inB.visible = true; outB.visible = false;
      inB.scale.setScalar(1 - Math.max(0,(p-.42)/.13)*0.7);
    } else {
      inB.visible = false;
      outB.visible = true;
      const t = Math.min(1,(p-.55)/.45);
      outB.position.x = 0 + t*5.2;
      outB.scale.setScalar(0.3 + t*0.7);
      outB.rotation.y = -t*2.4;   // clockwise
    }
  }};
}

function buildPAD(){
  const b = block(0, 0.7, 0, MAT.blue, 1.6, 1.4, 1.4);
  machine.add(b);
  const pads = [];
  for(let i=0;i<2;i++){
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.4, 1.4), MAT.amber);
    p.position.set(i? 4.0 : -4.0, 0.7, 0);
    machine.add(p); pads.push(p);
  }
  return { dur: 1400, update(p){
    const s = p < .6 ? p/.6 : 1;
    pads[0].position.x = -4.0 + s*2.6;
    pads[1].position.x =  4.0 - s*2.6;
    b.scale.x = 1.6 + s*1.6;
    if(s > .9){ b.children[0].material = glow(0x22c55e); }
  }};
}

function buildFUNNEL(){
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.32, 1.6, 24, 1, true),
    new THREE.MeshStandardMaterial({ color:0xf59e0b, metalness:.4, roughness:.45,
      side:THREE.DoubleSide }));
  funnel.position.set(0, 3.4, 0);
  machine.add(funnel);

  const a = [], b = [], out = [];
  for(let i=0;i<3;i++){
    const s = block(-5.4 + i*0.0, 4.4 - i*1.1, 0, MAT.blue, 0.6,0.6,0.6);
    s.position.set(-5.4, 4.6 - i*0.9, 0);
    machine.add(s); a.push(s);
    const t = block(5.4, 4.6 - i*0.9, 0, MAT.amber, 0.6,0.6,0.6);
    machine.add(t); b.push(t);
    const o = block(0, 0.6 + i*0.75, 0, glow(0x22c55e), 0.62,0.62,0.62);
    o.visible = false;
    machine.add(o); out.push(o);
  }

  return { dur: 1800, update(p){
    const feed = Math.min(1, p/0.45);
    a.forEach((s,i)=>{ s.position.x = -5.4 + feed*(5.4 - 0.9); });
    b.forEach((s,i)=>{ s.position.x =  5.4 - feed*(5.4 - 0.9); });
    if(p > .45){
      const t = Math.min(1,(p-.45)/.55);
      a.forEach(s=>s.visible=false);
      b.forEach(s=>s.visible=false);
      out.forEach((o,i)=>{
        o.visible = t > i*0.18;
        const k = Math.max(0, Math.min(1,(t - i*0.18)/0.5));
        o.position.y = 2.2 - k*1.4;
        o.rotation.y = -k*3;   // clockwise
      });
    }
  }};
}

function buildCOPY(){
  const a = block(-1.4, 0.75, 0, MAT.blue, 1.3,1.4,1.3);
  const b = block( 1.4, 0.75, 0, glow(0x22c55e), 1.3,1.4,1.3);
  b.visible = false;
  machine.add(a); machine.add(b);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.9,20,16),
    new THREE.MeshBasicMaterial({ color:0x22c55e, transparent:true, opacity:0 }));
  flash.position.set(0, 1.2, 0);
  machine.add(flash);

  return { dur: 1400, update(p){
    a.rotation.y = -p*2.0;   // clockwise
    if(p > .4){
      const t = Math.min(1,(p-.4)/.6);
      b.visible = true;
      b.scale.setScalar(0.2 + t*0.8);
      b.position.x = 0 + t*1.4;
      b.rotation.y = -t*2.0;   // clockwise
      flash.material.opacity = Math.sin(t*Math.PI)*0.7;
      flash.scale.setScalar(0.6 + t*1.6);
    }
  }};
}

const BUILDERS = {
  CUT:buildCUT, GLUE:buildGLUE, MEASURE:buildMEASURE, FIND:buildFIND,
  REPLACE:buildREPLACE, CASE:buildCASE, TRIM:buildTRIM, GATE:buildGATE,
  SORT:buildSORT, POUR:buildPOUR, CLAW:buildCLAW, DRAWER:buildDRAWER,
  SETOP:buildSETOP, SCALE:buildSCALE, MOLD:buildMOLD, DECODE:buildDECODE,
  PAD:buildPAD, FUNNEL:buildFUNNEL, COPY:buildCOPY,
};
// ---------- public API ----------
function createRig(THREE, scene, renderer){
  const rig = {};
  rig.THREE = THREE;
  rig.scene = scene;
  rig.MAT = MAT;
  rig.glow = glow;
  rig.block = block;
  rig.polish = polish;
  rig.builders = BUILDERS;

  rig.stage = buildStage(scene);

  rig.machine = new THREE.Group();
  scene.add(rig.machine);
  // the builders close over this module-level var, so point it at the rig
  machine = rig.machine;

  const _add = rig.machine.add.bind(rig.machine);
  rig.machine.add = function(){
    const objs = Array.prototype.slice.call(arguments);
    objs.forEach(function(o){ polish(o); });
    return _add.apply(null, objs);
  };

  rig.clear = function(){
    while(rig.machine.children.length){
      const c = rig.machine.children.pop();
      c.traverse(function(o){
        if(o.geometry && o.geometry !== blockGeo && o.geometry !== edgeGeo) o.geometry.dispose();
      });
    }
    rig.machine.position.set(0,0,0);
    rig.machine.rotation.set(0,0,0);
    rig.machine.scale.setScalar(1);
  };

  // input = the real argument list, e.g. ['"a,b,c"', '","']
  rig.build = function(arch, input){
    const fn = BUILDERS[arch];
    if(!fn) return null;
    return fn(input || []);
  };

  return rig;
}

export { createRig as create, buildStage, MAT, glow, block, BUILDERS, roundedBoxGeo };
