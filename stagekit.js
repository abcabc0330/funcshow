// Shared stage helper for the single-device pages.
//
// Every device page had its own hand-tuned camera: a fixed position, a fixed
// target, and a floor that was almost exactly the same colour as the
// background. The result was the same everywhere -- the device floated in the
// upper half of a tall stage with a big empty band underneath, and the floor
// was invisible.
//
// This module fixes both without touching each page's geometry:
//   * addGround()  -- a subtle grid so the floor actually reads as a floor
//   * fitStage()   -- frame the camera on the real content bounds

import * as THREE from 'three';

// A grid that sits just above the floor plane. Without it the floor is
// indistinguishable from the background and the lower stage looks empty.
export function addGround(scene, opts = {}) {
  const size = opts.size || 60;
  const colorA = opts.colorA !== undefined ? opts.colorA : 0x2c3a54;
  const colorB = opts.colorB !== undefined ? opts.colorB : 0x27354d;
  const grid = new THREE.GridHelper(size, size, colorA, colorB);
  grid.position.y = opts.y !== undefined ? opts.y : 0.005;
  grid.material.transparent = true;
  grid.material.opacity = opts.opacity !== undefined ? opts.opacity : 0.38;
  scene.add(grid);
  return grid;
}

// Mobile / low-power devices pay far more for real-time soft shadows than a
// desktop GPU does: the shadow map is a second render pass over every
// casting mesh, and PCFSoft adds a multi-tap blur on top. On a phone that is
// the single most expensive thing on screen.
//
// Rather than bake shadows (a big, risky change across every page), detect a
// small / touch screen and quietly step the shadow down: a cheaper PCF filter
// and a half-size map. Desktops keep the full soft shadow untouched, so
// nothing visual changes for the majority of visitors.
export function isSmallScreen(){
  const touch = (navigator.maxTouchPoints || 0) > 0;
  const narrow = Math.min(innerWidth, innerHeight) <= 820;
  return touch && narrow;
}

// Call once after the renderer + shadow-casting light exist. Safe to call with
// a null light -- it just sets the renderer's shadow filter.
export function applyShadowQuality(renderer, light){
  if(!renderer.shadowMap || !renderer.shadowMap.enabled) return;
  if(!isSmallScreen()) return;              // desktop: leave exactly as authored
  const THREE_OK = !!renderer.shadowMap;
  if(!THREE_OK) return;
  // PCF (not PCFSoft): one tap instead of a multi-tap blur.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if(light && light.shadow && light.shadow.mapSize){
    const s = light.shadow.mapSize;
    const half = Math.max(512, Math.floor(s.x / 2));
    s.set(half, half);
    if(light.shadow.map){                   // map already allocated -> free it
      light.shadow.map.dispose();
      light.shadow.map = null;
    }
  }
}

// Frame the camera so the actual content fills the stage.
//
// The stage is tall and these devices are wide, so we always fit the width and
// then pull the aim point down a little: looking straight at the rig centre
// parks it high in the frame because the floor stretches away below it.
export function fitStage(camera, controls, scene, opts = {}) {
  const box = new THREE.Box3();
  scene.traverse(o => {
    if (!o.isMesh && !o.isLine && !o.isSprite) return;
    if (!o.visible) return;
    // The ground plane and the grid are effectively infinite; including them
    // would blow the bounds out to the horizon and zoom the device into a dot.
    if (o.geometry && (o.geometry.type === 'PlaneGeometry')) return;
    if (o.type === 'GridHelper' || (o.parent && o.parent.type === 'GridHelper')) return;
    box.expandByObject(o);
  });
  if (box.isEmpty()) return;

  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());

  // ---- solve the camera by projecting the real content, not by guessing ----
  // A bounding box alone is not enough: a box sitting close to the camera at
  // low height projects far lower on screen than its y coordinate suggests, so
  // it ends up cropped even when the bounds "fit". So we place a candidate
  // camera, project every mesh, measure the worst overflow, and repeat.
  const pitch = opts.pitch !== undefined ? opts.pitch : 0.46;

  const pts = [];
  scene.traverse(o => {
    if (!o.isMesh && !o.isLine && !o.isSprite) return;
    if (!o.visible) return;
    if (o.geometry && o.geometry.type === 'PlaneGeometry') return;
    if (o.type === 'GridHelper' || (o.parent && o.parent.type === 'GridHelper')) return;
    const v = new THREE.Vector3();
    o.getWorldPosition(v);
    pts.push(v);
    // also sample the box corners so tall/small parts are not missed
    if (o.geometry && o.geometry.boundingBox === null) o.geometry.computeBoundingBox();
    if (o.geometry && o.geometry.boundingBox) {
      const bb = o.geometry.boundingBox;
      for (const cx of [bb.min.x, bb.max.x])
      for (const cy of [bb.min.y, bb.max.y])
      for (const cz of [bb.min.z, bb.max.z]) {
        pts.push(new THREE.Vector3(cx, cy, cz).applyMatrix4(o.matrixWorld));
      }
    }
  });
  if (!pts.length) return;

  const center = new THREE.Vector3();
  pts.forEach(p => center.add(p));
  center.multiplyScalar(1 / pts.length);

  const baseFov = camera.fov;
  let dist = Math.max(size.x, size.y, 4) * 1.6;
  let aimY = center.y;

  // Shrink distance until everything lands inside a safe margin.
  const MARGIN = 0.94;   // use 94% of the viewport
  for (let iter = 0; iter < 26; iter++) {
    camera.fov = baseFov;
    camera.updateProjectionMatrix();

    camera.position.set(
      center.x,
      aimY + Math.sin(pitch) * dist,
      center.z + Math.cos(pitch) * dist
    );
    camera.lookAt(center.x, aimY, center.z);
    camera.updateMatrixWorld(true);

    let maxX = 0, maxY = 0;
    for (const p of pts) {
      const s = p.clone().project(camera);
      maxX = Math.max(maxX, Math.abs(s.x));
      maxY = Math.max(maxY, Math.abs(s.y));
    }
    const over = Math.max(maxX, maxY);
    if (over <= MARGIN && over > MARGIN * 0.86) break;
    // scale the distance by how far off we are
    dist *= over / MARGIN;
  }

  controls.target.set(center.x, aimY, center.z);
  camera.lookAt(center.x, aimY, center.z);
  controls.update();
}
