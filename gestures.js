// Touch gestures shared by the pixel studio and Cartoon Studio (plain script: window.StudioGestures).
// Two fingers: pinch to zoom and drag to move the drawing, from any tool. A quick two-finger tap = undo, three = redo
// (like Procreate). When a second finger lands, the stroke the first finger started is cancelled, so pinching never
// leaves a stray dot. Pen and mouse pointers are left to the tools.
(() => {
  'use strict';
  const TAP_MS = 280, TAP_MOVE = 12;
  const TIP = 'Two fingers: pinch to zoom, drag to move. Tap with two fingers to undo, three to redo.';
  /**
   * attach(el, h): h = {
   *   cancelStroke(),              a second finger landed: undo what the first one started
   *   view(scale, dx, dy, cx, cy), pinch/pan step: zoom by `scale` around (cx, cy) (relative to el), then move by (dx, dy)
   *   end(),                       the gesture is over (snap the zoom)
   *   undo(), redo()               two- and three-finger taps
   *   tip(text)                    first touch on this device: show how gestures work
   * }
   * Returns { busy() }: true while two or more fingers are down (tools must ignore touches then).
   */
  function attach(el, h) {
    const pts = new Map();
    let g = null; // { t0, max, moved, last: { cx, cy, d } }
    const centroid = () => { let x = 0, y = 0; for (const p of pts.values()) { x += p.x; y += p.y; } const r = el.getBoundingClientRect(); return { cx: x / pts.size - r.left, cy: y / pts.size - r.top }; };
    const spread = () => { const a = [...pts.values()]; return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    const snap = () => { const c = centroid(); return { ...c, d: spread() }; };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (h.tip) { let seen = '1'; try { seen = localStorage.getItem('centralstudio.touchTip'); localStorage.setItem('centralstudio.touchTip', '1'); } catch {} if (!seen) h.tip(TIP); }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
      if (pts.size === 2 && !g) { h.cancelStroke && h.cancelStroke(); g = { t0: performance.now(), max: 2, moved: 0, last: snap() }; }
      else if (g) { g.max = Math.max(g.max, pts.size); g.last = snap(); }
      if (g) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (!g) return;
      e.stopPropagation(); e.preventDefault();
      if (pts.size < 2) return;
      const now = snap(), last = g.last;
      const scale = last.d > 0 && now.d > 0 ? now.d / last.d : 1;
      g.moved = Math.max(g.moved, ...[...pts.values()].map((q) => Math.hypot(q.x - q.x0, q.y - q.y0)));
      h.view && h.view(scale, now.cx - last.cx, now.cy - last.cy, now.cx, now.cy);
      g.last = now;
    }, true);
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (!g) return;
      e.stopPropagation();
      if (pts.size >= 2) { g.last = snap(); return; }
      if (pts.size === 1) { g.last = snap(); return; } // one finger left: wait for it (no drawing until all are up)
      const quick = performance.now() - g.t0 < TAP_MS && g.moved < TAP_MOVE;
      const n = g.max; g = null;
      h.end && h.end();
      if (quick && e.type === 'pointerup') { if (n === 2) h.undo && h.undo(); else if (n >= 3) h.redo && h.redo(); }
    };
    el.addEventListener('pointerup', up, true);
    el.addEventListener('pointercancel', up, true);
    // Safari's own page pinch would fight ours.
    for (const t of ['gesturestart', 'gesturechange']) el.addEventListener(t, (e) => e.preventDefault());
    return { busy: () => !!g };
  }
  /** Mouse wheel and trackpad: pinch (or Ctrl + wheel) zooms; two-finger scroll moves; a mouse wheel zooms. */
  function wheel(el, h) {
    let acc = 0;
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
      const mouse = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
      if (e.ctrlKey || e.metaKey || mouse) {
        acc += e.ctrlKey && !mouse ? e.deltaY * 4 : e.deltaY;
        if (Math.abs(acc) >= 40) { h.zoomStep(acc < 0 ? 1 : -1, cx, cy); acc = 0; }
      } else h.pan(-e.deltaX, -e.deltaY);
    }, { passive: false });
  }
  /** setPointerCapture that never throws (the pointer may already be gone). */
  function capture(el, e) { try { el.setPointerCapture(e.pointerId); } catch {} }
  window.StudioGestures = { attach, wheel, capture };
  window.capture = capture;
})();
