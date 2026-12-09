// funcshow flow panel — origin / func / code, then result appears after a run
(function(){
  const CSS = `
  .flow{background:#0b1018;border:1px solid #2c374b;border-radius:8px;padding:10px 12px;
    font-family:"SF Mono",Menlo,monospace;font-size:12.5px;line-height:1.7}
  .flow .frow{display:flex;gap:8px;align-items:baseline}
  .flow .fk{flex:0 0 46px;color:#93a0b8;text-transform:uppercase;font-size:10px;letter-spacing:.05em}
  .flow .fv{flex:1;min-width:0;word-break:break-word;color:#e8edf6}
  .flow .fv.origin{color:#4cc9f0}
  .flow .fv.func{color:#f59e0b}
  .flow .fv.code{color:#c3e88d}
  .flow .fres{max-height:0;opacity:0;overflow:hidden;transition:max-height .45s ease,opacity .45s ease,
    margin .45s ease;border-top:1px dashed #2c374b;margin-top:0;padding-top:0}
  .flow .fres.show{max-height:120px;opacity:1;margin-top:8px;padding-top:8px}
  .flow .fres .fk{color:#22c55e}
  .flow .fres .fv{color:#22c55e;font-weight:800;font-size:14px}
  `;
  const style=document.createElement('style');style.textContent=CSS;document.head.appendChild(style);

  function mount(el){
    const origin=el.dataset.origin||'—';
    const func=el.dataset.func||'—';
    const code=el.dataset.code||'—';
    el.innerHTML=`
      <div class="frow"><span class="fk">origin</span><span class="fv origin">${esc(origin)}</span></div>
      <div class="frow"><span class="fk">func</span><span class="fv func">${esc(func)}</span></div>
      <div class="frow"><span class="fk">code</span><span class="fv code">${esc(code)}</span></div>
      <div class="fres"><div class="frow"><span class="fk">result</span><span class="fv"></span></div></div>
    `;
    return el;
  }
  function esc(s){return String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));}

  window.FlowPanel = {
    // show result inside the given .flow element (or the first one on the page)
    result(text, el){
      el = el || document.querySelector('.flow');
      if(!el) return;
      const box=el.querySelector('.fres');
      const val=el.querySelector('.fres .fv');
      if(!box||!val) return;
      val.textContent=text;
      box.classList.add('show');
    },
    reset(el){
      el = el || document.querySelector('.flow');
      if(!el) return;
      const box=el.querySelector('.fres');
      if(box) box.classList.remove('show');
    },
    set(prop, text, el){
      el = el || document.querySelector('.flow');
      if(!el) return;
      const node=el.querySelector('.fv.'+prop);
      if(node) node.textContent=text;
    }
  };

  // auto-mount on load
  function boot(){
    document.querySelectorAll('.flow').forEach(mount);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot);
  else boot();
})();
