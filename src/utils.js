// Core math, color, noise, and naming utilities for Aurelia Living Aquarium

export const TAU = Math.PI * 2;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function rand(min = 0, max = 1) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function angleDiff(a, b) {
  let d = (b - a + Math.PI) % TAU - Math.PI;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hsl(h, s, l, a = 1) {
  const hh = ((h % 360) + 360) % 360;
  return `hsla(${hh.toFixed(1)}, ${clamp(s, 0, 100).toFixed(1)}%, ${clamp(l, 0, 100).toFixed(1)}%, ${clamp(a, 0, 1).toFixed(3)})`;
}

export function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(lerp(a.r, b.r, t));
  const g = Math.round(lerp(a.g, b.g, t));
  const bl = Math.round(lerp(a.b, b.b, t));
  return `rgb(${r}, ${g}, ${bl})`;
}

export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

export function shiftHexHue(hex, hueShift = 0, satShift = 0, lightShift = 0, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  const c = rgbToHsl(r, g, b);
  return hsl(c.h + hueShift, c.s + satShift, c.l + lightShift, alpha);
}

// Lightweight smooth 1D value noise for organic water currents & sway
export function noise1D(x) {
  const xi = Math.floor(x);
  const xf = x - xi;
  const u = xf * xf * (3 - 2 * xf);
  const h = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  return lerp(h(xi), h(xi + 1), u) * 2 - 1;
}

const NAME_PREFIXES = [
  'Coral', 'Azure', 'Nori', 'Pebble', 'Mizu', 'Lumi', 'Sora', 'Koi', 'Pearl',
  'Zeph', 'Pip', 'Echo', 'Bloop', 'Aurelia', 'Finn', 'Mochi', 'Tide', 'Vesper',
  'Nami', 'Kelp', 'Shimmer', 'Drift', 'Opal', 'Caspian', 'Saffron', 'Indigo',
  'Bubbles', 'Glimmer', 'Sol', 'Kiko', 'Yuzu', 'Rivulet', 'Marina', 'Cove',
  'Beryl', 'Tango', 'Nimbus', 'Kai', 'Sable', 'Clover', 'Puddle', 'Breeze',
];

const NAME_SUFFIXES = [
  '', '', '', ' II', ' Jr.', ' Fin', ' Belle', ' Ray', ' Spark', ' Dew', ' Wave',
];

let uidCounter = 1;
export function nextId(prefix = 'e') {
  return `${prefix}_${Date.now().toString(36)}_${(uidCounter++).toString(36)}`;
}

export function generateFishName() {
  return pick(NAME_PREFIXES) + pick(NAME_SUFFIXES);
}

export function formatTimeClock(date = new Date()) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
