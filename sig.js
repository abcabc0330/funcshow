// funcshow syntax signature — the Python skeleton, pinned to the top-right of the stage.
//
// Every demo page teaches exactly one Python construct. A child watching the
// 3D machine has no way to know WHICH construct they are looking at unless we
// show it. This module puts that construct in the corner of the viewport, in
// the same shape they would type it, so the machine and the code are visible
// at the same time.
//
// The badge is deliberately terse: the skeleton plus one line saying what the
// thing does. It is a label on the exhibit, not a tutorial — the page body
// already carries the explanation.
//
// Usage (no markup needed, just an attribute on the module script):
//   <script type="module" src="sig.js" data-sig="for" data-vars="x in items"></script>
//   <script type="module" src="sig.js" data-sig="for" data-vars="i in range(5)"></script>
//   <script type="module" src="sig.js" data-sig="while" data-vars="count < 5"></script>
//
// Or call it yourself when the page knows better than the markup:
//   Sig.show({ key:'for', vars:'x in items', note:'one item per turn' })

(function () {
  const CSS = `
  .sig{
    position:absolute;top:14px;right:14px;z-index:30;
    background:rgba(11,16,24,.88);border:1px solid #2c374b;border-radius:10px;
    padding:9px 13px 10px;max-width:min(46vw,330px);
    font-family:"SF Mono",Menlo,monospace;
    backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);
    pointer-events:none;
    box-shadow:0 6px 22px rgba(0,0,0,.35);
    animation:sigIn .45s cubic-bezier(.2,.8,.3,1) both;
  }
  @keyframes sigIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
  .sig .siglbl{
    font-size:9.5px;letter-spacing:.11em;text-transform:uppercase;
    color:#7d8aa0;margin-bottom:5px;
  }
  .sig .sigcode{
    font-size:14px;line-height:1.5;color:#e8edf6;white-space:pre-wrap;word-break:break-word;
  }
  .sig .sigcode .kw{color:#c792ea;font-weight:700}
  .sig .sigcode .var{color:#e8edf6}
  .sig .sigcode .fn{color:#82aaff}
  .sig .sigcode .num{color:#f78c6c}
  .sig .sigcode .str{color:#c3e88d}
  .sig .signote{
    font-size:11px;color:#93a0b8;margin-top:5px;line-height:1.45;
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
  }
  /* the small screens put the side panel under the stage; the badge would
     cover the machine, so shrink it rather than move it */
  @media(max-width:780px){
    .sig{top:9px;right:9px;padding:7px 10px 8px;max-width:56vw;border-radius:8px}
    .sig .sigcode{font-size:12px}
    .sig .signote{display:none}
  }
  @media(max-width:430px){
    .sig .sigcode{font-size:11px}
    .sig .siglbl{font-size:8.5px;margin-bottom:3px}
  }
  `;

  // Each entry is the skeleton a child would actually type, split into
  // tokens so the keywords can be coloured the same way as the code boxes.
  const SHAPES = {
    'for-in': {
      label: 'for … in',
      code: [
        {t:'kw', v:'for'}, {t:'var', v:' x '}, {t:'kw', v:'in'}, {t:'var', v:' items'},
        {t:'var', v:':\n    '}, {t:'fn', v:'body'}, {t:'var', v:'(x)'}
      ],
      note: 'One trip round the loop per item. When the tray is empty, it stops.'
    },
    'for-range': {
      label: 'for … in range()',
      code: [
        {t:'kw', v:'for'}, {t:'var', v:' i '}, {t:'kw', v:'in'}, {t:'fn', v:' range'},
        {t:'var', v:'('}, {t:'num', v:'5'}, {t:'var', v:'):\n    '},
        {t:'fn', v:'body'}, {t:'var', v:'(i)'}
      ],
      note: 'Counts 0,1,2,3,4 — starts at zero, stops one before the number.'
    },
    'while': {
      label: 'while',
      code: [
        {t:'kw', v:'while'}, {t:'var', v:' '}, {t:'fn', v:'condition'},
        {t:'var', v:':\n    '}, {t:'fn', v:'body'}, {t:'var', v:'()'}
      ],
      note: 'Checks the condition first. True → one more turn. False → stop.'
    },
    'if-else': {
      label: 'if / else',
      code: [
        {t:'kw', v:'if'}, {t:'var', v:' '}, {t:'fn', v:'condition'},
        {t:'var', v:':\n    '}, {t:'fn', v:'this way'},
        {t:'var', v:'\n'}, {t:'kw', v:'else'}, {t:'var', v:':\n    '},
        {t:'fn', v:'that way'}
      ],
      note: 'Two tracks, one switch. The condition throws it one way or the other.'
    },
    'match-case': {
      label: 'match / case',
      code: [
        {t:'kw', v:'match'}, {t:'var', v:' value:\n    '},
        {t:'kw', v:'case'}, {t:'var', v:' '}, {t:'num', v:'1'}, {t:'var', v:': '},
        {t:'fn', v:'…'}, {t:'var', v:'\n    '},
        {t:'kw', v:'case'}, {t:'var', v:' '}, {t:'num', v:'2'}, {t:'var', v:': '},
        {t:'fn', v:'…'}, {t:'var', v:'\n    '},
        {t:'kw', v:'case'}, {t:'var', v:' _: '}, {t:'fn', v:'everything else'}
      ],
      note: 'A mail sorter: read the label, drop it in the matching slot.'
    },
    'func': {
      label: 'def',
      code: [
        {t:'kw', v:'def'}, {t:'var', v:' '}, {t:'fn', v:'name'}, {t:'var', v:'('},
        {t:'var', v:'arg'}, {t:'var', v:'):\n    '}, {t:'kw', v:'return'},
        {t:'var', v:' '}, {t:'fn', v:'result'}
      ],
      note: 'A chute you build once. Every ride down gives back a value.'
    },
    'method': {
      label: 'method',
      code: [
        {t:'var', v:'value'}, {t:'var', v:'.'}, {t:'fn', v:'method'},
        {t:'var', v:'('}, {t:'var', v:'…'}, {t:'var', v:')'}
      ],
      note: 'The value does the work itself — the tool lives on the thing.'
    },
    'function': {
      label: 'function',
      code: [
        {t:'fn', v:'name'}, {t:'var', v:'('}, {t:'var', v:'arg'}, {t:'var', v:')'}
      ],
      note: 'A shared tool on the wall. Anyone can pick it up and use it.'
    },
    'list': {
      label: 'list',
      code: [
        {t:'var', v:'items'}, {t:'var', v:' = ['}, {t:'str', v:'"a"'},
        {t:'var', v:', '}, {t:'str', v:'"b"'}, {t:'var', v:', '},
        {t:'str', v:'"c"'}, {t:'var', v:']'}
      ],
      note: 'A numbered shelf. Position 0 is the first thing on it.'
    },
    'dict': {
      label: 'dict',
      code: [
        {t:'var', v:'d'}, {t:'var', v:' = {'}, {t:'str', v:'"key"'},
        {t:'var', v:': '}, {t:'num', v:'5'}, {t:'var', v:'}'},
        {t:'var', v:'\n'}, {t:'var', v:'d'}, {t:'var', v:'['}, {t:'str', v:'"key"'},
        {t:'var', v:']'}
      ],
      note: 'Named lockers, not numbered ones. Ask by name, get the value.'
    },
    'type': {
      label: 'type',
      code: [
        {t:'fn', v:'type'}, {t:'var', v:'('}, {t:'var', v:'value'}, {t:'var', v:')'}
      ],
      note: 'Every value has a shape — a number, text, a list. Ask a value and it tells you.'
    },
    'var': {
      label: 'variable',
      code: [
        {t:'var', v:'name'}, {t:'var', v:' = '}, {t:'var', v:'value'}
      ],
      note: 'A labelled box. The name is the sticker, the value is what is inside.'
    },
    'compare': {
      label: 'comparison',
      code: [
        {t:'var', v:'a'}, {t:'var', v:' '}, {t:'kw', v:'<'}, {t:'var', v:' '},
        {t:'var', v:'b'}, {t:'var', v:'  →  '}, {t:'kw', v:'True'},
        {t:'var', v:' / '}, {t:'kw', v:'False'}
      ],
      note: 'A seesaw. It never answers "how much" — only which side is heavier.'
    }
  };

  function build(key, vars, note) {
    const shape = SHAPES[key];
    if (!shape) return null;

    // When the page supplies its own variable names, splice them into the
    // skeleton instead of the generic placeholder. That way the badge matches
    // the actual code on the page rather than a lookalike.
    let codeHtml;
    if (vars) {
      codeHtml = `<span class="kw">${esc(shape.code.filter(c=>c.t==='kw').map(c=>c.v).join(' '))}</span>`;
      // rebuild: keyword run, then the supplied variables, then the trailing colon block
      const kws = shape.code.filter(c=>c.t==='kw').map(c=>c.v);
      if (key === 'for-in' || key === 'for-range') {
        codeHtml = `<span class="kw">for</span> <span class="var">${esc(vars)}</span><span class="var">:</span>\n    <span class="fn">body</span><span class="var">(x)</span>`;
      } else if (key === 'while') {
        codeHtml = `<span class="kw">while</span> <span class="fn">${esc(vars)}</span><span class="var">:</span>\n    <span class="fn">body</span><span class="var">()</span>`;
      } else if (key === 'if-else') {
        codeHtml = `<span class="kw">if</span> <span class="fn">${esc(vars)}</span><span class="var">:</span>\n    <span class="fn">this way</span>\n<span class="kw">else</span><span class="var">:</span>\n    <span class="fn">that way</span>`;
      } else if (key === 'method') {
        codeHtml = `<span class="var">value</span><span class="var">.</span><span class="fn">${esc(vars)}</span><span class="var">(…)</span>`;
      } else if (key === 'function') {
        codeHtml = `<span class="fn">${esc(vars)}</span><span class="var">(arg)</span>`;
      } else if (key === 'match-case' && vars) {
        // The page can supply its real case labels ("red,green,blue,_") so the
        // badge mirrors the actual match/case on the page, not a lookalike.
        const labels = String(vars).split(',').map(x=>x.trim()).filter(Boolean);
        const rows = labels.map(l=>{
          const isDefault = l==='_';
          const lit = isDefault ? '<span class="kw">_</span>'
                                : `<span class="str">&quot;${esc(l)}&quot;</span>`;
          return `    <span class="kw">case</span> ${lit}: <span class="fn">…</span>`;
        }).join('\n');
        codeHtml = `<span class="kw">match</span> <span class="var">value</span><span class="var">:</span>\n${rows}`;
      } else if (key === 'compare') {
        // the page supplies the actual expression ("a > b"); colour the
        // operator so the badge reads like the code box beside it
        const m = String(vars).match(/^(.+?)\s*([<>=!]=?|is not|is|in|not in)\s*(.+)$/);
        codeHtml = m
          ? `<span class="var">${esc(m[1])}</span> <span class="kw">${esc(m[2])}</span> <span class="var">${esc(m[3])}</span>  <span class="var">→</span>  <span class="kw">True</span><span class="var"> / </span><span class="kw">False</span>`
          : `<span class="var">${esc(vars)}</span>  <span class="var">→</span>  <span class="kw">True</span><span class="var"> / </span><span class="kw">False</span>`;
      } else if (key === 'var') {
        codeHtml = `<span class="var">${esc(vars)}</span>`;
      } else {
        codeHtml = shape.code.map(c=>`<span class="${c.t}">${esc(c.v)}</span>`).join('');
      }
    } else {
      codeHtml = shape.code.map(c=>`<span class="${c.t}">${esc(c.v)}</span>`).join('');
    }

    const n = note || shape.note;
    return `<div class="siglbl">${esc(shape.label)}</div>
      <div class="sigcode">${codeHtml}</div>
      ${n ? `<div class="signote">${esc(n)}</div>` : ''}`;
  }

  function esc(s) {
    return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  }

  let styleMounted = false;
  function ensureStyle() {
    if (styleMounted) return;
    const s = document.createElement('style');
    s.textContent = CSS;
    document.head.appendChild(s);
    styleMounted = true;
  }

  function mount(key, vars, note) {
    ensureStyle();
    const stage = document.getElementById('stage') || document.body;
    let el = document.querySelector('.sig');
    if (!el) {
      el = document.createElement('div');
      el.className = 'sig';
      stage.appendChild(el);
    }
    const html = build(key, vars, note);
    if (html === null) { el.remove(); return null; }
    el.innerHTML = html;
    return el;
  }

  window.Sig = {
    show(key, vars, note) { return mount(key, vars, note); },
    hide() { const el = document.querySelector('.sig'); if (el) el.remove(); },
    shapes: SHAPES
  };

  // Auto-mount from the script tag's own data attributes.
  // document.currentScript is only valid while this classic script is still
  // executing, so grab the reference now — by the time the DOMContentLoaded
  // callback runs it is already null.
  const __sigTag = document.currentScript;
  function boot() {
    const tag = __sigTag;
    if (!tag) return;
    const key = tag.dataset.sig;
    if (!key) return;
    mount(key, tag.dataset.vars, tag.dataset.note);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
