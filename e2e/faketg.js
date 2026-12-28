(() => {
  const btn = () => { const b = { h: null, text: '', visible: false,
    setText(t) { b.text = t; }, show() { b.visible = true; }, hide() { b.visible = false; },
    onClick(f) { b.h = f; }, offClick() { b.h = null; }, showProgress() {}, hideProgress() {} }; return b; };
  const net = () => localStorage.getItem('net') !== 'off';
  const cs = {};
  const P = 'cloud_';
  const op = (fn) => (...a) => { const cb = a.pop(); if (!net()) return; setTimeout(() => cb(null, fn(...a)), 5); };
  cs.setItem = op((k, v) => { localStorage.setItem(P + k, v); return true; });
  cs.getItem = op((k) => localStorage.getItem(P + k) ?? '');
  cs.getItems = op((ks) => Object.fromEntries(ks.map((k) => [k, localStorage.getItem(P + k) ?? ''])));
  cs.removeItem = op((k) => { localStorage.removeItem(P + k); return true; });
  cs.getKeys = op(() => Object.keys(localStorage).filter((k) => k.startsWith(P)).map((k) => k.slice(P.length)));
  window.Telegram = { WebApp: {
    initData: 'x', MainButton: btn(), BackButton: btn(), CloudStorage: cs,
    isVersionAtLeast: () => true, ready() {}, expand() {},
    enableClosingConfirmation() {}, disableClosingConfirmation() {}, enableVerticalSwipes() {}, disableVerticalSwipes() {},
    showAlert(m, cb) { window.__alerts = [...(window.__alerts || []), m]; cb && cb(); },
    showConfirm(m, cb) { cb(true); },
  } };
})();
