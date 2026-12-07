 const btn = document.getElementById('light-btn');
const cv = document.getElementById('cloth');
const ctx = cv.getContext('2d');

let W = 0;
let H = 0;
const ROD_Y = 36;
const PAD_X = 24;
const COLS = 14;
const ROWS = 16;
const GRAV = 0.45;
const DAMP = 0.975;
const ROD_DAMP = 0.72;
const ITERS = 5;
const GRAB_R = 85;

let panels = [];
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
  for (let p = 0; p < panels.length; p++) {
    const pts = panels[p].pts;
    const hitR = Math.max(panels[p].dx, panels[p].dy) * 0.75;
    const hitR2 = hitR * hitR;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      if (dx * dx + dy * dy < hitR2) return true;
    }
  }
  return false;
}

btn.addEventListener('click', (e) => {
  if (isOverCloth(e.clientX, e.clientY)) return;
  const on = document.body.classList.toggle('light');
  btn.setAttribute('aria-pressed', String(on));
});

function makePanel(side) {
  const half = (W - PAD_X * 2) / 2;
  const startX = side === 'L' ? PAD_X : W / 2 + 2;
  const spanW = half - 2;
  const spanH = H - ROD_Y - 12;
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
      if (c < COLS - 1) links.push([i, i + 1, dx, 1]);
      if (r < ROWS - 1) links.push([i, i + COLS, dy, 0]);
    }
  }

  return { side, pts, links, dx, dy };
}

function setup() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth;
  H = window.innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  panels = [makePanel('L'), makePanel('R')];
}

function pickPanel(x, y) {
  let best = null;
  let bestD2 = GRAB_R * GRAB_R;

  for (let p = 0; p < panels.length; p++) {
    const pts = panels[p].pts;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = panels[p];
      }
    }
  }
  return best;
}

window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#light-btn') && !isOverCloth(e.clientX, e.clientY)) return;

  const p = pickPanel(e.clientX, e.clientY);
  if (!p) return;

  drag.active = true;
  drag.panel = p;
  drag.x = drag.lx = e.clientX;
  drag.y = drag.ly = e.clientY;
  drag.hits = [];
  document.body.style.cursor = 'grabbing';

  for (let i = 0; i < p.pts.length; i++) {
    const pt = p.pts[i];
    const d = Math.sqrt((pt.x - drag.x) ** 2 + (pt.y - drag.y) ** 2);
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
  if (!drag.active) {
    document.body.style.cursor = isOverCloth(e.clientX, e.clientY) ? 'grab' : '';
    return;
  }
  drag.lx = drag.x;
  drag.ly = drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
});

function endDrag() {
  drag.active = false;
  drag.panel = null;
  drag.hits = [];
  document.body.style.cursor = '';
}

window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

function stepPanel(p, t) {
  const { pts, links, dx } = p;

  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (pt.pinX && pt.pinY) continue;

    const damp = pt.pinY ? ROD_DAMP : DAMP;
    const vx = (pt.x - pt.ox) * damp;
    const vy = (pt.y - pt.oy) * damp;
    pt.ox = pt.x;
    pt.oy = pt.y;

    if (!pt.pinX) {
      const sway = pt.pinY ? 0 : Math.sin(t * 0.0014 + pt.y * 0.012 + pt.x * 0.005) * 0.025;
      pt.x += vx + sway;
    }
    if (!pt.pinY) pt.y += vy + GRAV;
  }

  if (drag.active && drag.panel === p) {
    const mvx = drag.x - drag.lx;
    for (let i = 0; i < drag.hits.length; i++) {
      const h = drag.hits[i];
      const pt = h.pt;
      if (!pt.pinX) pt.x += (drag.x + h.dx - pt.x) * (0.48 * h.w);
      if (!pt.pinY) pt.y += (drag.y + h.dy - pt.y) * (0.48 * h.w);
    }

    if (Math.abs(mvx) > 0.15) {
      for (let c = 0; c < COLS; c++) {
        const topPt = pts[c];
        if (!topPt.pinX) {
          const distX = Math.abs(topPt.x - drag.x);
          const pull = Math.max(0, 1 - distX / (W * 0.5));
          topPt.x += mvx * pull * 0.65;
        }
      }
    }
  }

  const minX = p.side === 'L' ? PAD_X : W * 0.48;
  const maxX = p.side === 'L' ? W * 0.52 : W - PAD_X;
  const minGap = dx * 0.18;

  for (let k = 0; k < ITERS; k++) {
    for (let i = 0; i < links.length; i++) {
      const l = links[i];
      const a = pts[l[0]];
      const b = pts[l[1]];
      const rest = l[2];
      const isH = l[3];

      const ddx = b.x - a.x;
      const ddy = b.y - a.y;
      const dist = Math.sqrt(ddx * ddx + ddy * ddy) || 0.0001;

      if (isH && dist < rest) continue;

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
  const { pts, dx } = p;
  const lit = document.body.classList.contains('light');
  const baseL = lit ? 54 : 44;

  for (let r = 0; r < ROWS - 1; r++) {
    const rowOff = r * COLS;
    const nextOff = (r + 1) * COLS;
    for (let c = 0; c < COLS - 1; c++) {
      const tl = pts[rowOff + c];
      const tr = pts[rowOff + c + 1];
      const br = pts[nextOff + c + 1];
      const bl = pts[nextOff + c];

      const w = Math.abs(tr.x - tl.x);
      const fold = Math.min(1.15, w / dx);
      const tilt = (tr.y - tl.y) * 0.22;
      const shade = Math.max(24, Math.min(68, baseL * (0.5 + 0.56 * fold) + tilt));

      ctx.fillStyle = `hsl(46, 92%, ${shade | 0}%)`;
      ctx.beginPath();
      ctx.moveTo(tl.x - 0.5, tl.y - 0.5);
      ctx.lineTo(tr.x + 0.6, tr.y - 0.5);
      ctx.lineTo(br.x + 0.6, br.y + 0.6);
      ctx.lineTo(bl.x - 0.5, bl.y + 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.strokeStyle = lit ? '#181715' : '#524e46';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let c = 0; c < COLS; c += 2) {
    const pt = pts[c];
    ctx.moveTo(pt.x + 4, ROD_Y - 1);
    ctx.ellipse(pt.x, ROD_Y - 1, 4, 7, 0, 0, Math.PI * 2);
  }
  const last = pts[COLS - 1];
  ctx.moveTo(last.x + 4, ROD_Y - 1);
  ctx.ellipse(last.x, ROD_Y - 1, 4, 7, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function loop(t) {
  ctx.clearRect(0, 0, W, H);
  for (let i = 0; i < panels.length; i++) {
    stepPanel(panels[i], t);
    drawPanel(panels[i]);
  }
  requestAnimationFrame(loop);
}

window.addEventListener('resize', setup);
setup();
requestAnimationFrame(loop);