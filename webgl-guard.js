// webgl-guard.js — never let a missing WebGL context white-screen a lesson.
//
// Why this exists: on machines where the GPU is blocklisted, a remote desktop
// session is active, or hardware acceleration is switched off, Chromium fails
// to create a WebGL context. `new THREE.WebGLRenderer()` then throws, the whole
// ES module stops executing, and the child gets a blank stage with no
// explanation. The 3D is the lesson, so it cannot be silently missing.
//
// Two jobs:
//   1. detectWebGL()  — cheap probe, safe to call before importing three
//   2. showFallback() — replace the stage with a plain-language panel that
//                       tells the user how to turn WebGL back on, and keeps
//                       the lesson readable in text form.

export function detectWebGL() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl') ||
               c.getContext('experimental-webgl');
    if (!gl) return { ok: false, reason: 'no-context' };
    // A context that exists but cannot draw is just as broken.
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    return { ok: true, renderer: String(renderer || '') };
  } catch (e) {
    return { ok: false, reason: 'threw', error: String(e && e.message || e) };
  }
}

// Build a readable stand-in for the stage.
//   stageEl  — the container the canvas would have lived in
//   title    — the device name, e.g. "The Splitter · split"
//   origin/func/code — the same three lines the flow panel shows
export function showFallback(stageEl, opts = {}) {
  if (!stageEl) return;
  const title = opts.title || 'This device';
  const origin = opts.origin || '';
  const func = opts.func || '';
  const code = opts.code || '';

  stageEl.innerHTML = '';
  stageEl.style.display = 'flex';
  stageEl.style.alignItems = 'center';
  stageEl.style.justifyContent = 'center';
  stageEl.style.padding = '24px';

  const box = document.createElement('div');
  box.style.cssText = [
    'max-width:520px',
    'font:15px/1.65 -apple-system,"Segoe UI",system-ui,sans-serif',
    'color:#e6edf7',
    'background:#1b2434',
    'border:1px solid #2b3852',
    'border-radius:14px',
    'padding:26px 28px',
  ].join(';');

  box.innerHTML = `
    <div style="font-size:20px;font-weight:700;margin-bottom:10px">
      3D is switched off in this browser
    </div>
    <p style="margin:0 0 16px;color:#93a3ba">
      ${title} needs WebGL to draw its moving parts. Your browser is blocking it,
      so the machine cannot be shown. The lesson still works — here it is in words.
    </p>
    ${code ? `
      <div style="background:#0f1420;border:1px solid #263449;border-radius:10px;
                  padding:14px 16px;font:13px/1.7 ui-monospace,Menlo,monospace;
                  margin-bottom:16px">
        ${origin ? `<div style="color:#93a3ba">origin &nbsp; <b style="color:#e6edf7">${escapeHtml(origin)}</b></div>` : ''}
        ${func ? `<div style="color:#93a3ba">func &nbsp;&nbsp;&nbsp; <b style="color:#4cc9f0">${escapeHtml(func)}</b></div>` : ''}
        <div style="color:#93a3ba">code &nbsp;&nbsp;&nbsp; <b style="color:#f59e0b">${escapeHtml(code)}</b></div>
      </div>` : ''}
    <div style="font-size:14px;color:#93a3ba">
      <b style="color:#e6edf7">To get the 3D back:</b>
      <ul style="margin:8px 0 0;padding-left:20px">
        <li>Turn on <b>hardware acceleration</b> in your browser settings</li>
        <li>Reload the page</li>
        <li>If you are on a remote desktop, try a local browser instead</li>
      </ul>
    </div>
  `;
  stageEl.appendChild(box);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
