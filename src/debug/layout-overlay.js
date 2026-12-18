// Layout debug overlays: target rects, scale guides, shadow anchors.
// Split out of app.js in v3.1. Shared values arrive through init() once,
// and per-frame values (the current canvas context, debug flags) through bindFrame().

import { hotspots } from '../scene/config.js';

let debugTargets, gfx, layout, scaleGuides;
export function init(deps) {
  ({ debugTargets, gfx, layout, scaleGuides } = deps);
}
let DEBUG_LAYOUT, DEBUG_SCALE, cx, debugTarget, scaleGuideIndex;
export function bindFrame(f) {
  ({ DEBUG_LAYOUT, DEBUG_SCALE, cx, debugTarget, scaleGuideIndex } = f);
}

export function getDebugRect(name) {
  if (name.startsWith('hit.')) {
    const id = name.split('.')[1];
    const h = hotspots.find(s => s.id === id);
    return h?.hit || null;
  }
  if (name.startsWith('focus.')) {
    const id = name.split('.')[1];
    const h = hotspots.find(s => s.id === id);
    return h?.focus || null;
  }
  return layout[name] || null;
}

export function formatDebugLine(name, r) {
  const rounded = `{ x: ${Math.round(r.x)}, y: ${Math.round(r.y)}, w: ${Math.round(r.w)}, h: ${Math.round(r.h)} }`;
  if (name.startsWith('hit.'))   return `${name}: ${rounded}`;
  if (name.startsWith('focus.')) return `${name}: ${rounded}`;
  return r.w == null
    ? `${name}: { x: ${Math.round(r.x)}, y: ${Math.round(r.y)} },`
    : `${name}: ${rounded},`;
}

function drawHumanFigure(cx, x, floorY, scale, col, label, active) {
  // A 175cm person. All measurements relative to scale.
  // At scale=1.0, total height = 280px.
  const H    = 280 * scale;  // full height
  const head = 36  * scale;  // head radius
  const sh   = 54  * scale;  // shoulder width half
  const hip  = 32  * scale;  // hip width half
  const knee = floorY - H * 0.28;
  const waist= floorY - H * 0.52;
  const chest= floorY - H * 0.70;
  const neck = floorY - H * 0.82;
  const eye  = floorY - H * 0.93;
  const top  = floorY - H;

  cx.save();
  cx.strokeStyle = col;
  cx.fillStyle   = col;
  cx.lineWidth   = active ? 2.5 : 1.5;
  cx.globalAlpha = active ? 0.85 : 0.50;
  cx.setLineDash(active ? [] : [5, 4]);

  // Body outline
  cx.beginPath();
  cx.moveTo(x - sh, chest);
  cx.lineTo(x - hip, waist);
  cx.lineTo(x - hip * 0.8, floorY);
  cx.moveTo(x + hip * 0.8, floorY);
  cx.lineTo(x + hip, waist);
  cx.lineTo(x + sh, chest);
  cx.lineTo(x - sh, chest);
  cx.stroke();

  // Head
  cx.beginPath();
  cx.arc(x, neck - head * 0.6, head * 0.7, 0, Math.PI * 2);
  cx.stroke();

  // Horizontal guides — eye / shoulder / waist / knee
  const guides = [
    { y: eye,   lbl: 'eye'      },
    { y: chest, lbl: 'shoulder' },
    { y: waist, lbl: 'waist'    },
    { y: knee,  lbl: 'knee'     },
  ];
  cx.lineWidth = 0.8;
  cx.setLineDash([3, 6]);
  guides.forEach(g => {
    cx.beginPath();
    cx.moveTo(x - 120 * scale, g.y);
    cx.lineTo(x + 120 * scale, g.y);
    cx.stroke();
    cx.font = `${Math.round(11 * scale)}px monospace`;
    cx.fillText(g.lbl, x + 128 * scale, g.y + 4);
  });

  // Floor line
  cx.setLineDash([]);
  cx.lineWidth = active ? 2 : 1;
  cx.beginPath();
  cx.moveTo(x - 60 * scale, floorY);
  cx.lineTo(x + 60 * scale, floorY);
  cx.stroke();

  // Label
  cx.globalAlpha = 1;
  cx.font = `bold ${active ? 13 : 11}px monospace`;
  cx.fillStyle = col;
  cx.fillText(label, x - 40 * scale, top - 12);

  // Height annotation
  cx.font = '10px monospace';
  cx.fillStyle = col;
  cx.globalAlpha = 0.7;
  cx.fillText('175cm', x + 4, top + 10);

  cx.restore();
}

export function drawScaleGuides() {
  if (!DEBUG_SCALE) return;

  scaleGuides.forEach((g, i) => {
    drawHumanFigure(cx, g.x, g.floorY, g.scale, g.col, g.label, i === scaleGuideIndex);
  });

  // HUD
  const g = scaleGuides[scaleGuideIndex];
  cx.save();
  cx.fillStyle = 'rgba(0,0,0,.80)';
  cx.fillRect(22, 22, 820, 92);
  cx.font = '14px monospace';
  cx.fillStyle = g.col;
  cx.fillText(`SCALE GUIDE — ${g.label}  (scale: ${g.scale.toFixed(2)})`, 40, 50);
  cx.fillStyle = '#dff6ff';
  cx.fillText(`x: ${Math.round(g.x)}  floorY: ${Math.round(g.floorY)}`, 40, 72);
  cx.fillStyle = '#aaa';
  cx.fillText('P toggle  |  TAB cycle plane  |  arrows move  |  +/- scale  |  SHIFT+arrows = 10px', 40, 96);
  cx.restore();
}

export function drawDebugLayout() {
  if (!DEBUG_LAYOUT) return;

  const target = getDebugRect(debugTarget);
  if (!target) return;

  cx.save();

  debugTargets.forEach(name => {
    const r = getDebugRect(name);
    if (!r || r.x == null || r.y == null) return;
    const hasSize = r.w != null && r.h != null;
    const isActive = name === debugTarget;

    // hit.* = magenta, focus.* = cyan, layout = blue-white
    const isHit   = name.startsWith('hit.');
    const isFocus = name.startsWith('focus.');
    cx.strokeStyle = isActive
      ? 'rgba(255,255,120,.96)'
      : isHit   ? 'rgba(255,80,220,.7)'
      : isFocus ? 'rgba(80,220,255,.7)'
      : 'rgba(120,220,255,.28)';
    cx.fillStyle = isActive
      ? 'rgba(255,255,120,.10)'
      : isHit   ? 'rgba(255,80,220,.06)'
      : isFocus ? 'rgba(80,220,255,.06)'
      : 'rgba(120,220,255,.04)';
    cx.lineWidth = isActive ? 2 : 1;
    cx.setLineDash(isActive ? [] : isHit ? [4, 3] : isFocus ? [2, 4] : [6, 5]);

    if (hasSize) {
      cx.strokeRect(r.x, r.y, r.w, r.h);
      cx.fillRect(r.x, r.y, r.w, r.h);
      cx.font = '11px monospace';
      cx.fillStyle = isActive ? 'rgba(255,255,120,.96)' : cx.strokeStyle;
      cx.fillText(name, r.x + 4, r.y + 13);
    } else {
      cx.beginPath();
      cx.arc(r.x, r.y, isActive ? 8 : 5, 0, Math.PI * 2);
      cx.stroke();
      cx.font = '11px monospace';
      cx.fillStyle = isActive ? 'rgba(255,255,120,.96)' : cx.strokeStyle;
      cx.fillText(name, r.x + 10, r.y - 8);
    }
  });

  cx.setLineDash([]);
  cx.fillStyle = 'rgba(0,0,0,.76)';
  cx.fillRect(22, 22, 720, 92);
  cx.font = '14px monospace';
  cx.fillStyle = '#dff6ff';

  const val = getDebugRect(debugTarget);
  const text = formatDebugLine(debugTarget, val);

  cx.fillText(`DEBUG TARGET: ${debugTarget}`, 40, 50);
  cx.fillText(text, 40, 74);
  cx.fillText('` toggle  |  TAB target  |  arrows move  |  SHIFT+arrows resize  |  ALT = 10px  |  C copy', 40, 98);

  cx.restore();
}

export function drawShadowAnchorDebug() {
  if (!gfx.showShadowAnchors || !gfx.debug) return;
  cx.save();
  cx.font = 'bold 9px monospace';
  cx.textAlign = 'left';

  const anchors = [];
  if (layout.chair) {
    const r = layout.chair;
    const chx = r.x + r.w * 0.50, chy = r.y + r.h * 0.68;
    anchors.push({ x: chx,       y: chy + 9, label: 'chair-ao',  col: 'rgba(255,160,80,0.9)'  });
    anchors.push({ x: chx,       y: chy,     label: 'chair-a',   col: 'rgba(255,200,100,0.9)' });
    anchors.push({ x: chx + 125, y: chy - 37,label: 'chair-b',   col: 'rgba(255,200,100,0.9)' });
  }
  if (layout.lamp) {
    const r = layout.lamp;
    const lampX = r.x + r.w * 0.50, lampY = r.y + r.h * 0.97;
    anchors.push({ x: lampX, y: lampY,     label: 'lamp-a', col: 'rgba(120,220,255,0.9)' });
    anchors.push({ x: lampX, y: lampY + 6, label: 'lamp-b', col: 'rgba(120,220,255,0.9)' });
  }
  if (layout.hifi) {
    const r = layout.hifi;
    const hx = r.x + r.w * 0.50;
    anchors.push({ x: hx, y: r.y + r.h * 0.94, label: 'hifi-ao', col: 'rgba(160,255,120,0.9)' });
    anchors.push({ x: hx, y: r.y + r.h * 0.92, label: 'hifi-a',  col: 'rgba(180,255,140,0.9)' });
  }

  for (const a of anchors) {
    cx.strokeStyle = a.col;
    cx.fillStyle   = a.col;
    cx.lineWidth   = 1;
    cx.beginPath();
    cx.arc(a.x, a.y, 4, 0, Math.PI * 2);
    cx.stroke();
    cx.globalAlpha = 0.25;
    cx.fill();
    cx.globalAlpha = 0.85;
    cx.fillStyle   = a.col;
    cx.fillText(a.label, a.x + 7, a.y + 3);
    cx.globalAlpha = 1;
  }

  cx.restore();
}
