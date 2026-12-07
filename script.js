const btn = document.getElementById('light-btn');
const cv = document.getElementById('cloth');
const ctx = cv.getContext('2d');

btn.addEventListener('click', (e) => {
    if (isOverCloth(e.clientX, e.clientY)) return;
    const on = document.body.classList.toggle('light');
    btn.setAttribute('aria-pressed', String(on));
});

let W = 0;
let H = 0;
const ROD_Y = 36;
const PAD_X = 24;
const COLS = 18;
const ROWS = 24;
const GRAV = 0.42;
const DAMP = 0.985;
const ITERS = 8;

let panels = [];

const GRAB_R = 78;
const drag = {
    active: false,
    panel: null,
    x: 0,
    y: 0,
    lx: 0,
    ly: 0,
    hits: []
};

function isOverCloth(x, y) {
    for (const p of panels) {
        let minX = Infinity, maxX = -Infinity, minY = infinity, maxY = -Infinity;
        for (let i = 0; i < p.pts.length; i++) {
            const pt = p.pts[i];
            if (pt.x < minX) minX = pt.x;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.y < minY) minY = pt.y;
            if (pt.y > maxY) maxY = pt.y;
        }
        if (x >= minX && x<= maxX && y >= minY && y <=maxY) return true;
    }
    return false;
}

 function makePanel(side) {
  const half = (W - PAD_X * 2) / 2;
  const startX = side === 'L' ? PAD_X : W / 2 + 2;
  const spanW = half - 2;
  const spanH = H - ROD_Y - 10;
  const dx = spanW / (COLS - 1);
  const dy = spanH / (ROWS - 1);

  const pts = [];
  const links = [];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = startX + c * dx;
      const y = ROD_Y + r * dy;
      const isOuter = (side === 'L' && c === 0) || (side === 'R' && c === COLS - 1);
      pts.push({
        x,
        y,
        ox: x,
        oy: y,
        pinY: r === 0,
        pinX: r === 0 && isOuter
      });
    }
  }

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (c < COLS - 1) links.push([i, i + 1, dx]);
      if (r < ROWS - 1) links.push([i, i + COLS, dy]);
    }
  }

  return { side, pts, links, dx, dy };
}
 function setup() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  panels = [makePanel('L'), makePanel('R')];
}

 function pickPanel(x, y) {
  let best = null;
  let bestDist = GRAB_R;

  for (const p of panels) {
    for (let i = 0; i < p.pts.length; i++) {
      const d = Math.hypot(p.pts[i].x - x, p.pts[i].y - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
  }
  return best;
}

window.addEventListener('pointerdown', (e) => {
  const p = pickPanel(e.clientX, e.clientY);
  if(!p) return;
  drag.active = true;
  drag.panel = p;
  drag.x = drag.lx = e.clientX;
  drag.y = drag.ly = e.clientY;
  drag.hits = [];

  for (let i = 0; i < p.pts.length; i++) {
    const pt = p.pts[i];
    const d = Math.hypot(pt.x - drag.x, pt.y - drag.y);
    if (d < GRAB_R) {
      drag.hits.push({
        pt,
        w: 1 - d / GRAB_R,
        dx: pt.x - drag.x,
        dy: pt.y - drag.y
      });
    }
  }
});

window.addEventListener('pointermove', (e) => {
  if (!drag.active) return;
  drag.lx = drag.x;
  drag.ly = drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
});

function endDrag() {
  drag.active = false;
  drag.panel = null;
  drag.hits = [];
}

window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

function stepPanel(p, t) {
  const { pts, links, dx } = p;

  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (pt.pinX && pt.pinY) continue;

    const vx = (pt.x - pt.ox) * DAMP;
    const vy = (pt.y - pt.oy) * DAMP;
    pt.ox = pt.x;
    pt.oy = pt.y;

    const sway = Math.sin(t * 0.0014 + pt.y * 0.012 + pt.x * 0.005) * 0.035;

    if (!pt.pinX) pt.x += vx + sway;
    if (!pt.pinY) pt.y += vy + GRAV;
  }

  if (drag.active && drag.panel === p) {
    const mvx = drag.x - drag.lx;
    for (let i = 0; i < drag.hits.length; i++) {
      const h = drag.hits[i];
      const pt = h.pt;
      if (!pt.pinX) pt.x += (drag.x + h.dx - pt.x) * (0.45 * h.w);
      if (!pt.pinY) pt.y += (drag.y + h.dy - pt.y) * (0.45 * h.w);
    }
    if (Math.abs(mvx) > 0.2) {
      for (let c = 0; c < COLS; c++) {
        const topPt = pts[c];
        if (!topPt.pinX) {
          const distX = Math.abs(topPt.x - drag.x);
          const pull = Math.max(0, 1 - distX / (W * 0.45));
          topPt.x += mvx * pull * 0.55;
        }
      }
    }
  }

  for (let k = 0; k < ITERS; k++) {
    for (let i = 0; i < links.length; i++) {
      const [ai, bi, rest] = links[i];
      const a = pts[ai];
      const b = pts[bi];
      const ddx = b.x - a.x;
      const ddy = b.y - a.y;
      const dist = Math.hypot(ddx, ddy) || 0.0001;
      const diff = (rest - dist) / dist;

      const aFixed = a.pinX && a.pinY;
      const bFixed = b.pinX && b.pinY;
      if (aFixed && bFixed) continue;

      const ox = ddx * diff * 0.5;
      const oy = ddy * diff * 0.5;

      if (!a.pinX) a.x -= bFixed ? ox * 2 : ox;
      if (!a.pinY) a.y -= bFixed ? oy * 2 : oy;
      if (!b.pinX) b.x += aFixed ? ox * 2 : ox;
      if (!b.pinY) b.y += aFixed ? oy * 2 : oy;
    }

    const minX = p.side === 'L' ? PAD_X : W * 0.48;
    const maxX = p.side === 'L' ? W * 0.52 : W - PAD_X;
    const minGap = dx * 0.18;

    for (let c = 0; c < COLS; c++) {
      const pt = pts[c];
      pt.y = ROD_Y;
      if (pt.x < minX) pt.x = minX;
      if (pt.x > maxX) pt.x = maxX;
    }

    for (let c = 0; c < COLS - 1; c++) {
      const a = pts[c];
      const b = pts[c + 1];
      if (b.x - a.x < minGap) {
        const mid = (a.x + b.x) * 0.5;
        if (!a.pinX) a.x = mid - minGap * 0.5;
        if (!b.pinX) b.x = mid + minGap * 0.5;
      }
    }
  }
}
 function drawPanel(p) {
  const { pts } = p;
  ctx.fillStyle = '#eab308';

  for (let r = 0; r < ROWS - 1; r++) {
    for (let c = 0; c < COLS - 1; c++) {
      const tl = pts[r * COLS + c];
      const tr = pts[r * COLS + c + 1];
      const br = pts[(r + 1) * COLS + c + 1];
      const bl = pts[(r + 1) * COLS + c];

      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function loop(t) {
  ctx.clearRect(0, 0, W, H);
  for (const p of panels) {
    stepPanel(p, t);
    drawPanel(p);
  }
  requestAnimationFrame(loop);
}

setup();
requestAnimationFrame(loop);