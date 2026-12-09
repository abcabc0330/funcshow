// safe-renderer.js — a drop-in replacement for `new THREE.WebGLRenderer()`.
//
// On a machine without WebGL, the plain constructor throws and the whole module
// dies, leaving a blank page. This wrapper catches that, shows a readable
// fallback in the stage, and returns a dummy renderer whose methods are no-ops
// so the rest of the page's code can keep running without exploding.

import * as THREE from 'three';
import { detectWebGL, showFallback } from './webgl-guard.js';

export function makeRenderer(stageEl, opts = {}) {
  const probe = detectWebGL();

  if (!probe.ok) {
    console.warn('[funcshow] WebGL unavailable:', probe.reason || probe.error || 'no context');
    showFallback(stageEl, opts);

    // A stand-in with the same surface area the pages actually use.
    const dummy = {
      __fallback: true,
      domElement: document.createElement('canvas'),
      shadowMap: { enabled: false, type: null },
      setPixelRatio() {},
      setSize() {},
      setClearColor() {},
      render() {},
      dispose() {},
      compile() {},
      setAnimationLoop() {},
      getContext() { return null; },
      getRenderTarget() { return null; },
      setRenderTarget() {},
      getSize(t) { return t || { width: 1, height: 1 }; },
      getDrawingBufferSize(t) { return t || { width: 1, height: 1 }; },
      clear() {},
      clearDepth() {},
      clearColor() {},
      copyFramebufferToTexture() {},
      initTexture() {},
      resetState() {},
      getPixelRatio() { return 1; },
      outputColorSpace: null,
      toneMapping: null,
      toneMappingExposure: 1,
      capabilities: { isWebGL2: false, getMaxAnisotropy() { return 1; } },
      properties: { get() { return {}; } },
      info: { memory: {}, render: {}, programs: [] },
    };
    return dummy;
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    ...(opts.rendererOptions || {}),
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  if (stageEl) stageEl.appendChild(renderer.domElement);
  return renderer;
}
