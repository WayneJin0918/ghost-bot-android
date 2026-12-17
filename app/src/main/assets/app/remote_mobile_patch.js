/* Mobile UX enhancer injected when Ghost Bot Android loads a remote the-harness Host */
(function () {
  if (window.__ghostMobilePatched) return;
  window.__ghostMobilePatched = true;

  var meta = document.querySelector('meta[name="viewport"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    document.head.appendChild(meta);
  }
  meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

  var style = document.createElement('style');
  style.textContent = [
    '@media (max-width: 780px) {',
    '  .side, aside.side { position: fixed !important; left: 0; top: 0; bottom: 0; z-index: 90 !important; transform: translateX(-105%); transition: transform .22s ease; box-shadow: 8px 0 32px rgba(0,0,0,.22); }',
    '  body.gb-drawer-open .side, body.gb-drawer-open aside.side { transform: translateX(0); }',
    '  .pg-compose textarea, .composer textarea { font-size: 16px !important; }',
    '}',
    '#gb-mobile-bar { position: fixed; right: 12px; bottom: 84px; z-index: 99999; display: flex; gap: 6px; align-items: center; }',
    '#gb-mobile-bar button { border: 1px solid rgba(8,127,156,.35); background: rgba(255,255,255,.94); color: #087f9c; font: 600 12.5px/1 system-ui,sans-serif; padding: 8px 11px; border-radius: 999px; box-shadow: 0 4px 14px rgba(15,23,42,.16); backdrop-filter: blur(8px); }',
    '[data-theme="dark"] #gb-mobile-bar button { background: rgba(18,24,33,.92); color: #22d3ee; border-color: rgba(34,211,238,.35); }'
  ].join('\n');
  document.head.appendChild(style);

  var bar = document.createElement('div');
  bar.id = 'gb-mobile-bar';

  var menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.textContent = '☰ 侧栏';
  menuBtn.onclick = function () { document.body.classList.toggle('gb-drawer-open'); };

  var backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.textContent = '⇄ 切换模式';
  backBtn.onclick = function () {
    if (window.GhostBridge && window.GhostBridge.openLocalApp) {
      window.GhostBridge.openLocalApp('connect');
    }
  };

  bar.appendChild(menuBtn);
  bar.appendChild(backBtn);
  document.body.appendChild(bar);
})();
