// Aquascape environment: lighting cycles, terrain, driftwood, anemones, swaying plants,
// bubbles, plankton motes, surface ripples, and dynamic algae/water clarity

import { clamp, lerp, lerpColor, nextId, rand, randInt, noise1D, TAU } from './utils.js';

// Keyframe lighting themes across a 0..24 hour cycle
const TIME_KEYFRAMES = [
  {
    hour: 0, // Deep Midnight (Bioluminescent)
    top: '#041226',
    mid: '#061c36',
    deep: '#030c1a',
    surfaceGlow: '#4cc9f0',
    rayColor: 'rgba(130, 210, 255, 0.08)',
    causticAlpha: 0.14,
    biolum: 1.0,
    sandTint: '#1b2b3b',
    sandLight: '#283f54',
    ambientDarkness: 0.42,
  },
  {
    hour: 6, // Dawn
    top: '#1f5578',
    mid: '#113c5c',
    deep: '#071d33',
    surfaceGlow: '#ffb4a2',
    rayColor: 'rgba(255, 208, 178, 0.14)',
    causticAlpha: 0.24,
    biolum: 0.45,
    sandTint: '#5b5b5c',
    sandLight: '#8a7e72',
    ambientDarkness: 0.16,
  },
  {
    hour: 11, // Sunlit Morning / Midday
    top: '#1888a8',
    mid: '#0c5c7a',
    deep: '#062d42',
    surfaceGlow: '#b8f2ff',
    rayColor: 'rgba(202, 248, 255, 0.17)',
    causticAlpha: 0.34,
    biolum: 0.08,
    sandTint: '#8d7d64',
    sandLight: '#c4b18e',
    ambientDarkness: 0.0,
  },
  {
    hour: 17.5, // Golden Hour
    top: '#24667a',
    mid: '#124259',
    deep: '#082033',
    surfaceGlow: '#ffd180',
    rayColor: 'rgba(255, 212, 138, 0.18)',
    causticAlpha: 0.3,
    biolum: 0.28,
    sandTint: '#7a6450',
    sandLight: '#b38d66',
    ambientDarkness: 0.08,
  },
  {
    hour: 20.5, // Twilight
    top: '#13244a',
    mid: '#0c1c3d',
    deep: '#050e24',
    surfaceGlow: '#9b8cff',
    rayColor: 'rgba(165, 148, 255, 0.11)',
    causticAlpha: 0.17,
    biolum: 0.78,
    sandTint: '#2b344c',
    sandLight: '#435070',
    ambientDarkness: 0.3,
  },
  {
    hour: 24, // Wrap to Midnight
    top: '#041226',
    mid: '#061c36',
    deep: '#030c1a',
    surfaceGlow: '#4cc9f0',
    rayColor: 'rgba(130, 210, 255, 0.08)',
    causticAlpha: 0.14,
    biolum: 1.0,
    sandTint: '#1b2b3b',
    sandLight: '#283f54',
    ambientDarkness: 0.42,
  },
];

export const LIGHTING_PRESETS = {
  auto: null,
  realtime: 'realtime',
  morning: 11.2,
  golden: 17.4,
  twilight: 20.4,
  midnight: 1.0,
};

export const BIOME_THEMES = {
  reef: {
    id: 'reef',
    label: 'Tropical Reef',
    waterBlend: null,
    waterStrength: 0,
    sandBlend: null,
    sandStrength: 0,
    biolumBoost: 0,
    rayTint: null,
  },
  zen: {
    id: 'zen',
    label: 'Zen Moss Pond',
    waterBlend: '#0b4a40',
    waterStrength: 0.44,
    sandBlend: '#3b5741',
    sandStrength: 0.48,
    biolumBoost: 0.12,
    rayTint: 'rgba(205, 255, 224, 0.15)',
  },
  abyss: {
    id: 'abyss',
    label: 'Abyssal Ruins',
    waterBlend: '#071534',
    waterStrength: 0.52,
    sandBlend: '#25344b',
    sandStrength: 0.56,
    biolumBoost: 0.46,
    rayTint: 'rgba(147, 197, 253, 0.12)',
  },
  kelp: {
    id: 'kelp',
    label: 'Kelp Cathedral',
    waterBlend: '#1d5342',
    waterStrength: 0.42,
    sandBlend: '#9c7c48',
    sandStrength: 0.42,
    biolumBoost: 0.08,
    rayTint: 'rgba(254, 240, 138, 0.17)',
  },
};

export class AquariumEnvironment {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.waterSurfaceY = 46;
    this.time = 0;

    // Day/night cycle (in hours 0..24), biome theme, surface weather & Wave Maker
    this.lightingMode = 'auto';
    this.biomeTheme = 'reef'; // reef | zen | abyss | kelp
    this.cycleHour = 11.5; // Start in gorgeous sunlit morning
    this.cycleSpeed = 0.08; // ~5 mins per full 24h cycle at 1x speed
    this.weatherMode = 'calm'; // calm | rain | sakura
    this.waveMaker = false;
    this.raindrops = [];
    this.petals = [];
    this.currentStreaks = [];
    this.decorItems = []; // User-placed Decor Studio props!

    // Rare Magical Public-Aquarium Ocean Events (whale | bloom | spawning)
    this.oceanEvent = null;
    this.oceanEventCooldown = rand(55, 110);
    this.eventParticles = [];

    // Ecosystem water health
    this.algaeLevel = 6; // 0..100
    this.waterClarity = 96; // 0..100
    this.oxygenLevel = 95; // 0..100
    this.temperatureC = 25.2;

    // Visual elements
    this.plants = [];
    this.rocks = [];
    this.pebbles = [];
    this.anemones = [];
    this.bubbles = [];
    this.motes = [];
    this.algaeSpots = [];
    this.ripples = [];
    this.godRays = [];
    this.bgRidges = [];
    this.clam = null;
    this.driftwood = null;
    this.aeratorPos = { x: 0, y: 0 };
    this.aeratorTimer = 0;
    this.oxygenBoostTimer = 0;

    this.rebuildLayout(width, height);
  }

  getFloorY(x) {
    const nx = x / Math.max(1, this.width);
    // Raised sand bed so all bottom creatures & decor sit clearly ABOVE the bottom dock!
    const base = this.height - Math.max(165, this.height * 0.195);
    const dune1 = Math.sin(nx * Math.PI * 2.1 + 0.5) * 15;
    const dune2 = Math.cos(nx * Math.PI * 4.3 - 0.8) * 6.5;
    return base + dune1 + dune2;
  }

  rebuildLayout(viewportW, viewportH) {
    // Grand panoramic public-aquarium world (wider & taller than viewport for zoom/pan & exhibit stroll!)
    const width = Math.max(2200, Math.round(viewportW * 1.75));
    const height = Math.max(980, Math.round(viewportH * 1.28));
    this.width = width;
    this.height = height;
    this.waterSurfaceY = 56;

    // Distant silhouette ridges (raised to match elevated sand bed)
    this.bgRidges = [
      { depth: 0.25, colorAlpha: 0.22, points: this._genRidgePoints(0.68, 52, 1.6) },
      { depth: 0.5, colorAlpha: 0.32, points: this._genRidgePoints(0.75, 38, 3.1) },
    ];

    // God rays across the full panoramic surface
    this.godRays = [];
    const rayCount = Math.max(9, Math.floor(width / 210));
    for (let i = 0; i < rayCount; i++) {
      this.godRays.push({
        baseX: (i + 0.5) / rayCount * width + rand(-75, 75),
        width: rand(85, 195),
        angle: rand(0.14, 0.27),
        phase: rand(0, TAU),
        speed: rand(0.16, 0.38),
        strength: rand(0.55, 1.0),
      });
    }

    // Driftwood arch on left-center reef
    const dwX = width * 0.26;
    const dwY = this.getFloorY(dwX) + 8;
    this.driftwood = {
      x: dwX,
      y: dwY,
      scale: clamp(width / 1600, 1.05, 1.45),
    };

    // Secondary sunken stone archway on right-center reef for grand public-aquarium scale
    const archX = width * 0.74;
    this.stoneArch = {
      x: archX,
      y: this.getFloorY(archX) + 12,
      scale: clamp(width / 1700, 0.95, 1.35),
    };

    // Rocks distributed across the panoramic floor
    this.rocks = [];
    const rockSpecs = [
      { rx: 0.06, w: 122, h: 58, hue: 205, moss: true },
      { rx: 0.13, w: 78, h: 42, hue: 215, moss: true },
      { rx: 0.34, w: 88, h: 44, hue: 198, moss: true },
      { rx: 0.48, w: 118, h: 56, hue: 210, moss: true },
      { rx: 0.55, w: 74, h: 40, hue: 195, moss: false },
      { rx: 0.67, w: 96, h: 48, hue: 204, moss: true },
      { rx: 0.85, w: 112, h: 54, hue: 212, moss: true },
      { rx: 0.94, w: 128, h: 62, hue: 208, moss: true },
    ];
    for (const r of rockSpecs) {
      const x = width * r.rx;
      const y = this.getFloorY(x) + 10;
      this.rocks.push({
        x,
        y,
        w: r.w,
        h: r.h,
        hue: r.hue,
        moss: r.moss,
        seed: rand(0, 100),
      });
    }

    // Pebbles scattered along panoramic sand bed
    this.pebbles = [];
    const pebbleCount = Math.floor(width / 24);
    for (let i = 0; i < pebbleCount; i++) {
      const x = rand(18, width - 18);
      const y = this.getFloorY(x) + rand(8, Math.max(28, height * 0.068));
      this.pebbles.push({
        x,
        y,
        rx: rand(3.5, 11.5),
        ry: rand(2.2, 5.8),
        rot: rand(-0.35, 0.35),
        shade: rand(-18, 22),
        warm: Math.random() < 0.45,
      });
    }

    // Giant Pearl Clam (center-right)
    const clamX = width * 0.61;
    this.clam = {
      x: clamX,
      y: this.getFloorY(clamX) + 6,
      openAmount: 0.25,
      phase: rand(0, TAU),
      bubbleCooldown: rand(4, 9),
      scale: 1.12,
    };

    // Three Lush Sea Anemones across the panoramic tank (Clownfish territories!)
    this.anemones = [
      this._createAnemone(width * 0.49, this.getFloorY(width * 0.49) - 14, '#ff6b9d', '#ffd6e7', 24),
      this._createAnemone(width * 0.14, this.getFloorY(width * 0.14) - 8, '#38d9a9', '#c3fae8', 19),
      this._createAnemone(width * 0.84, this.getFloorY(width * 0.84) - 10, '#f59f00', '#fff3bf', 20),
    ];

    // Twin Aerator bubble stones (far left & right-center)
    this.aeratorPos = {
      x: width * 0.055,
      y: this.getFloorY(width * 0.055) - 10,
    };
    this.aeratorPos2 = {
      x: width * 0.92,
      y: this.getFloorY(width * 0.92) - 10,
    };

    // Lush swaying aquatic flora across the entire panoramic reef
    this.plants = [];
    const plantZones = [
      { x: 0.03, type: 'kelp', count: 6, layer: 'back', h: [260, 460], hue: 146 },
      { x: 0.09, type: 'sword', count: 4, layer: 'mid', h: [110, 185], hue: 132 },
      { x: 0.17, type: 'cabomba', count: 5, layer: 'back', h: [190, 320], hue: 158 },
      { x: 0.28, type: 'sword', count: 3, layer: 'mid', h: [90, 150], hue: 124 },
      { x: 0.36, type: 'kelp', count: 5, layer: 'back', h: [220, 380], hue: 150 },
      { x: 0.44, type: 'seafan', count: 2, layer: 'back', h: [130, 195], hue: 332 },
      { x: 0.56, type: 'cabomba', count: 4, layer: 'back', h: [180, 290], hue: 162 },
      { x: 0.68, type: 'seafan', count: 2, layer: 'back', h: [125, 185], hue: 286 },
      { x: 0.78, type: 'sword', count: 4, layer: 'mid', h: [105, 175], hue: 135 },
      { x: 0.88, type: 'kelp', count: 7, layer: 'back', h: [260, 470], hue: 148 },
      { x: 0.95, type: 'kelp', count: 6, layer: 'mid', h: [220, 410], hue: 140 },
    ];
    for (const z of plantZones) {
      for (let i = 0; i < z.count; i++) {
        const px = clamp(z.x * width + rand(-48, 48), 20, width - 20);
        const py = this.getFloorY(px) + (z.layer === 'back' ? -2 : 8);
        const baseH = rand(z.h[0], z.h[1]);
        this.plants.push({
          x: px,
          y: py,
          type: z.type,
          layer: z.layer,
          baseHeight: baseH,
          growthScale: rand(0.88, 1.06),
          height: baseH,
          width: z.type === 'sword' ? rand(20, 32) : z.type === 'kelp' ? rand(10, 16) : rand(15, 24),
          hue: z.hue + rand(-12, 12),
          phase: rand(0, TAU),
          swaySpeed: rand(0.75, 1.35),
          segments: z.type === 'kelp' ? 10 : 6,
          bend: 0,
          bendVel: 0,
          biolum: z.type === 'seafan' || Math.random() < 0.24,
        });
      }
    }

    // Floating plankton / marine snow motes across panoramic volume
    if (this.motes.length < 110) {
      this.motes = [];
      for (let i = 0; i < 145; i++) {
        this.motes.push({
          x: rand(0, width),
          y: rand(this.waterSurfaceY + 14, height - 70),
          r: rand(0.9, 2.6),
          vx: rand(-5, 6),
          vy: rand(-4, 3),
          phase: rand(0, TAU),
          glow: Math.random() < 0.38,
          hue: rand(165, 215),
        });
      }
    }

    for (const spot of this.algaeSpots) {
      spot.x = clamp(spot.x, 12, width - 12);
      spot.y = clamp(spot.y, this.waterSurfaceY + 15, height - 30);
    }
  }

  _genRidgePoints(baseRatio, amp, freq) {
    const pts = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = t * this.width;
      const y =
        this.height * baseRatio +
        Math.sin(t * Math.PI * freq * 2 + 0.7) * amp +
        Math.cos(t * Math.PI * freq * 4.2) * (amp * 0.45);
      pts.push({ x, y });
    }
    return pts;
  }

  _createAnemone(x, y, baseColor, tipColor, tentacleCount) {
    const tentacles = [];
    for (let i = 0; i < tentacleCount; i++) {
      const frac = i / (tentacleCount - 1) - 0.5;
      tentacles.push({
        angle: -Math.PI / 2 + frac * 1.65 + rand(-0.08, 0.08),
        length: rand(34, 58),
        phase: rand(0, TAU),
        width: rand(4.5, 7.5),
      });
    }
    return { x, y, baseColor, tipColor, tentacles };
  }

  getLighting() {
    let h;
    if (this.lightingMode === 'auto') {
      h = ((this.cycleHour % 24) + 24) % 24;
    } else if (this.lightingMode === 'realtime') {
      const now = new Date();
      h = now.getHours() + now.getMinutes() / 60;
    } else {
      h = LIGHTING_PRESETS[this.lightingMode] ?? 11.2;
    }

    let a = TIME_KEYFRAMES[0];
    let b = TIME_KEYFRAMES[1];
    for (let i = 0; i < TIME_KEYFRAMES.length - 1; i++) {
      if (h >= TIME_KEYFRAMES[i].hour && h <= TIME_KEYFRAMES[i + 1].hour) {
        a = TIME_KEYFRAMES[i];
        b = TIME_KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.hour - a.hour);
    const t = clamp((h - a.hour) / span, 0, 1);
    const smoothT = t * t * (3 - 2 * t);

    const biome = BIOME_THEMES[this.biomeTheme] || BIOME_THEMES.reef;
    let top = lerpColor(a.top, b.top, smoothT);
    let mid = lerpColor(a.mid, b.mid, smoothT);
    let deep = lerpColor(a.deep, b.deep, smoothT);
    let sandTint = lerpColor(a.sandTint, b.sandTint, smoothT);
    let sandLight = lerpColor(a.sandLight, b.sandLight, smoothT);

    if (biome.waterBlend && biome.waterStrength > 0) {
      top = lerpColor(top, biome.waterBlend, biome.waterStrength * 0.85);
      mid = lerpColor(mid, biome.waterBlend, biome.waterStrength);
      deep = lerpColor(deep, biome.waterBlend, biome.waterStrength * 0.7);
    }
    if (biome.sandBlend && biome.sandStrength > 0) {
      sandTint = lerpColor(sandTint, biome.sandBlend, biome.sandStrength);
      sandLight = lerpColor(sandLight, biome.sandBlend, biome.sandStrength * 0.8);
    }

    return {
      hour: h,
      biome: biome.id,
      top,
      mid,
      deep,
      surfaceGlow: lerpColor(a.surfaceGlow, b.surfaceGlow, smoothT),
      rayColor: biome.rayTint || (smoothT < 0.5 ? a.rayColor : b.rayColor),
      causticAlpha: lerp(a.causticAlpha, b.causticAlpha, smoothT),
      biolum: clamp(lerp(a.biolum, b.biolum, smoothT) + biome.biolumBoost, 0, 1.15),
      sandTint,
      sandLight,
      ambientDarkness: clamp(lerp(a.ambientDarkness, b.ambientDarkness, smoothT) + (biome.id === 'abyss' ? 0.14 : 0), 0, 0.55),
    };
  }

  getTimeOfDayLabel() {
    const h = this.getLighting().hour;
    if (h >= 5 && h < 8.5) return 'Dawn';
    if (h >= 8.5 && h < 15.5) return 'Sunlit Day';
    if (h >= 15.5 && h < 19) return 'Golden Hour';
    if (h >= 19 && h < 21.5) return 'Twilight';
    return 'Bioluminescent Night';
  }

  addRipple(x, strength = 1.0) {
    this.ripples.push({
      x: clamp(x, 12, this.width - 12),
      radius: 4,
      maxRadius: 65 + strength * 75,
      alpha: clamp(0.55 * strength, 0.2, 0.9),
      speed: 75 + strength * 45,
    });
  }

  spawnBubble(x, y, radius = null, vy = null) {
    if (this.bubbles.length > 130) return;
    const r = radius ?? rand(1.8, 5.8);
    this.bubbles.push({
      x: x + rand(-4, 4),
      y,
      r,
      vy: vy ?? -(36 + r * 9 + rand(0, 18)),
      wobblePhase: rand(0, TAU),
      wobbleAmp: rand(8, 22),
      alpha: rand(0.35, 0.72),
    });
  }

  triggerOxygenSurge() {
    this.oxygenBoostTimer = 4.5;
    this.oxygenLevel = clamp(this.oxygenLevel + 18, 0, 100);
  }

  getCurrentVx(x, y) {
    if (!this.waveMaker) return 0;
    const depthFactor = 1 - clamp((y - this.waterSurfaceY) / Math.max(1, this.height - this.waterSurfaceY), 0, 0.72);
    return 44 * depthFactor;
  }

  fertilizeNear(x, boost = 1.0) {
    for (const p of this.plants) {
      if (Math.abs(p.x - x) < 260) {
        p.growthScale = clamp((p.growthScale || 1) + 0.045 * boost, 0.75, 1.42);
        p.height = p.baseHeight * p.growthScale;
      }
    }
  }

  trimOvergrownPlants() {
    let trimmed = 0;
    for (const p of this.plants) {
      if ((p.growthScale || 1) > 1.04) {
        p.growthScale = 0.88;
        p.height = p.baseHeight * p.growthScale;
        trimmed++;
      }
    }
    return trimmed;
  }

  addDecor(kind, x) {
    const cx = clamp(x, 85, this.width - 85);
    const cy = this.getFloorY(cx) + 4;
    if (kind === 'anemone') {
      const palettes = [
        ['#ff6b9d', '#ffd6e7'],
        ['#38d9a9', '#c3fae8'],
        ['#a78bfa', '#ede9fe'],
        ['#f59f00', '#fff3bf'],
      ];
      const [baseColor, tipColor] = palettes[this.anemones.length % palettes.length];
      this.anemones.push(this._createAnemone(cx, cy - 12, baseColor, tipColor, 20));
      return { id: nextId('dec'), kind: 'anemone', x: cx, y: cy };
    }
    const item = {
      id: nextId('dec'),
      kind, // treasure_chest | stone_lantern | shipwreck | crystal_cluster
      x: cx,
      y: cy,
      scale: 1.0,
      phase: rand(0, TAU),
      bubbleTimer: rand(2, 5),
    };
    this.decorItems.push(item);
    return item;
  }

  getDecorAt(x, y) {
    for (let i = this.decorItems.length - 1; i >= 0; i--) {
      const d = this.decorItems[i];
      if (Math.hypot(x - d.x, y - (d.y - 36)) < 68) return d;
    }
    return null;
  }

  moveDecor(item, x) {
    item.x = clamp(x, 75, this.width - 75);
    item.y = this.getFloorY(item.x) + 4;
  }

  removeDecor(id) {
    const idx = this.decorItems.findIndex((d) => d.id === id);
    if (idx !== -1) this.decorItems.splice(idx, 1);
  }

  triggerOceanEvent(kind = null) {
    const types = ['whale', 'bloom', 'spawning'];
    const chosen = kind || types[Math.floor(Math.random() * types.length)];
    if (chosen === 'whale') {
      const fromLeft = Math.random() < 0.5;
      this.oceanEvent = {
        type: 'whale',
        x: fromLeft ? -340 : this.width + 340,
        y: rand(this.waterSurfaceY + 130, this.height * 0.44),
        dir: fromLeft ? 1 : -1,
        speed: rand(56, 74),
        scale: rand(1.05, 1.32),
        timer: 42,
        duration: 42,
      };
    } else if (chosen === 'bloom') {
      this.oceanEvent = { type: 'bloom', timer: 24, duration: 24 };
      for (let i = 0; i < 65; i++) {
        this.eventParticles.push({
          kind: 'bloom',
          x: rand(0, this.width),
          y: rand(this.waterSurfaceY + 25, this.height - 170),
          vx: rand(14, 34),
          vy: rand(-5, 5),
          r: rand(1.5, 4.0),
          phase: rand(0, TAU),
          hue: rand(182, 218),
          life: rand(14, 24),
        });
      }
    } else {
      this.oceanEvent = { type: 'spawning', timer: 22, duration: 22 };
    }
    this.oceanEventCooldown = rand(150, 240);
    return chosen;
  }

  disturbPlantsNear(x, y, vx, radius = 55) {
    for (const p of this.plants) {
      const dx = x - p.x;
      if (Math.abs(dx) < radius && y < p.y && y > p.y - p.height - 20) {
        const proximity = 1 - Math.abs(dx) / radius;
        p.bendVel += clamp(vx * 0.012, -2.5, 2.5) * proximity;
      }
    }
  }

  cleanArea(x, y, radius = 70, amount = 1.0) {
    let cleaned = 0;
    for (let i = this.algaeSpots.length - 1; i >= 0; i--) {
      const s = this.algaeSpots[i];
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < radius + s.radius * 0.5) {
        s.opacity -= 0.14 * amount;
        s.radius = Math.max(4, s.radius - 1.8 * amount);
        cleaned += 0.35;
        if (s.opacity <= 0.04) {
          this.algaeSpots.splice(i, 1);
          cleaned += 1;
        }
      }
    }
    if (cleaned > 0) {
      this.algaeLevel = clamp(this.algaeLevel - cleaned * 1.15, 0, 100);
      this.waterClarity = clamp(this.waterClarity + cleaned * 0.9, 15, 100);
    }
    return cleaned;
  }

  addAlgaeSpot(biasEdges = true) {
    if (this.algaeSpots.length >= 42) return;
    let x, y;
    if (biasEdges && Math.random() < 0.72) {
      const side = Math.random();
      if (side < 0.35) {
        x = rand(10, Math.min(180, this.width * 0.16));
        y = rand(this.waterSurfaceY + 28, this.height - 55);
      } else if (side < 0.7) {
        x = rand(Math.max(this.width - 180, this.width * 0.84), this.width - 10);
        y = rand(this.waterSurfaceY + 28, this.height - 55);
      } else {
        x = rand(30, this.width - 30);
        y = rand(this.height - 135, this.height - 32);
      }
    } else {
      x = rand(40, this.width - 40);
      y = rand(this.waterSurfaceY + 40, this.height - 55);
    }
    this.algaeSpots.push({
      x,
      y,
      radius: rand(18, 46),
      opacity: rand(0.18, 0.42),
      hue: rand(96, 138),
      lobes: Array.from({ length: 5 }, () => ({
        ang: rand(0, TAU),
        dist: rand(0.2, 0.65),
        r: rand(0.42, 0.8),
      })),
    });
  }

  update(dt, fishCount, cleanerPower = 0) {
    this.time += dt;

    // Advance auto day/night clock
    if (this.lightingMode === 'auto') {
      this.cycleHour = (this.cycleHour + dt * this.cycleSpeed) % 24;
    }

    // Subtle temperature drift
    this.temperatureC = 25.0 + Math.sin(this.time * 0.04) * 0.4;

    // Natural algae accumulation vs. cleaner fish & plants
    const bioload = Math.max(0.25, fishCount * 0.065);
    const naturalClean = 0.09 + cleanerPower * 0.14;
    const netAlgaeRate = bioload - naturalClean;
    this.algaeLevel = clamp(this.algaeLevel + netAlgaeRate * dt * 0.55, 0, 100);

    // Sync visible algae spots with algaeLevel
    const targetSpots = Math.floor(this.algaeLevel * 0.36);
    if (this.algaeSpots.length < targetSpots && Math.random() < dt * 0.8) {
      this.addAlgaeSpot(true);
    } else if (this.algaeSpots.length > targetSpots + 2 && Math.random() < dt * 0.6) {
      this.algaeSpots.pop();
    }

    // Water clarity follows algae inversely with gentle lag
    const targetClarity = clamp(100 - this.algaeLevel * 0.72, 22, 100);
    this.waterClarity = lerp(this.waterClarity, targetClarity, dt * 0.25);

    // Oxygen slowly balances around aerator + plant health
    const targetO2 = clamp(97 - fishCount * 0.38 + (this.oxygenBoostTimer > 0 ? 15 : 0), 55, 100);
    this.oxygenLevel = lerp(this.oxygenLevel, targetO2, dt * 0.15);

    // Twin Aerator bubble streams
    const bubbleRate = this.oxygenBoostTimer > 0 ? 0.055 : 0.22;
    if (this.oxygenBoostTimer > 0) this.oxygenBoostTimer = Math.max(0, this.oxygenBoostTimer - dt);
    this.aeratorTimer += dt;
    while (this.aeratorTimer >= bubbleRate) {
      this.aeratorTimer -= bubbleRate;
      this.spawnBubble(this.aeratorPos.x + rand(-8, 8), this.aeratorPos.y);
      if (this.aeratorPos2 && Math.random() < 0.65) {
        this.spawnBubble(this.aeratorPos2.x + rand(-8, 8), this.aeratorPos2.y);
      }
      if (this.oxygenBoostTimer > 0) {
        this.spawnBubble(rand(this.width * 0.06, this.width * 0.94), this.height - 65, rand(1.4, 3.6));
      }
    }

    // Giant clam animation & pearl bubbles
    if (this.clam) {
      this.clam.phase += dt * 0.55;
      this.clam.openAmount = 0.25 + (Math.sin(this.clam.phase) * 0.5 + 0.5) * 0.55;
      this.clam.bubbleCooldown -= dt;
      if (this.clam.bubbleCooldown <= 0 && this.clam.openAmount > 0.62) {
        this.clam.bubbleCooldown = rand(5, 11);
        for (let i = 0; i < 4; i++) {
          this.spawnBubble(this.clam.x + rand(-10, 10), this.clam.y - 12, rand(2.2, 5.2));
        }
      }
    }

    // Update plants spring bend + gradual living growth + Wave Maker lean!
    const currentLean = this.waveMaker ? 0.34 : 0;
    for (const p of this.plants) {
      const spring = -(p.bend - currentLean) * 6.2 - p.bendVel * 3.1;
      p.bendVel += spring * dt;
      p.bend = clamp(p.bend + p.bendVel * dt, -1.2, 1.35);

      // Living plants slowly grow taller over time (fertilized faster when nutrients recycle!)
      if (p.baseHeight && p.type !== 'seafan') {
        const maxH = Math.max(120, p.y - this.waterSurfaceY - 26);
        p.growthScale = clamp((p.growthScale || 1) + dt * 0.0018, 0.78, 1.42);
        p.height = Math.min(maxH, p.baseHeight * p.growthScale);
      }
    }

    // Update interactive Decor Studio props (e.g. Treasure Chest bubbles!)
    for (const d of this.decorItems) {
      d.phase += dt * 0.65;
      if (d.kind === 'treasure_chest') {
        d.bubbleTimer -= dt;
        if (d.bubbleTimer <= 0 && Math.sin(d.phase) > 0.3) {
          d.bubbleTimer = rand(3.5, 7);
          for (let k = 0; k < 5; k++) {
            this.spawnBubble(d.x + rand(-18, 18), d.y - 26, rand(2.2, 5.2));
          }
        }
      }
    }

    // Wave Maker current streamlines
    if (this.waveMaker) {
      if (this.currentStreaks.length < 22 && Math.random() < dt * 7) {
        this.currentStreaks.push({
          x: rand(24, 160),
          y: rand(this.waterSurfaceY + 35, this.height * 0.72),
          len: rand(65, 160),
          speed: rand(165, 270),
          alpha: rand(0.12, 0.26),
        });
      }
    }
    for (let i = this.currentStreaks.length - 1; i >= 0; i--) {
      const s = this.currentStreaks[i];
      s.x += s.speed * dt;
      s.alpha *= Math.pow(0.75, dt);
      if (s.x > this.width + 60 || s.alpha < 0.02) this.currentStreaks.splice(i, 1);
    }

    // Update bubbles (drifted by Wave Maker current too!)
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y += b.vy * dt;
      b.x += (Math.sin(this.time * 2.8 + b.wobblePhase) * b.wobbleAmp + this.getCurrentVx(b.x, b.y) * 0.85) * dt;
      if (b.y <= this.waterSurfaceY + 2) {
        if (b.r > 4.2 && Math.random() < 0.35) {
          this.addRipple(b.x, 0.25);
        }
        this.bubbles.splice(i, 1);
      }
    }

    // Update floating plankton motes
    const currentDrift = Math.sin(this.time * 0.22) * 6 + (this.waveMaker ? 28 : 0);
    for (const m of this.motes) {
      m.x += (m.vx + currentDrift + noise1D(this.time * 0.25 + m.phase) * 5) * dt;
      m.y += (m.vy + Math.sin(this.time * 0.6 + m.phase) * 3.5) * dt;
      if (m.x < -10) m.x = this.width + 10;
      if (m.x > this.width + 10) m.x = -10;
      if (m.y < this.waterSurfaceY + 8) m.y = this.height - 65;
      if (m.y > this.height - 55) m.y = this.waterSurfaceY + 14;
    }

    // Update surface ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += r.speed * dt;
      r.alpha *= Math.pow(0.22, dt);
      if (r.radius >= r.maxRadius || r.alpha < 0.02) {
        this.ripples.splice(i, 1);
      }
    }

    // Surface weather updates (Gentle Rain & Floating Sakura Petals)
    if (this.weatherMode === 'rain') {
      if (this.raindrops.length < 28 && Math.random() < dt * 22) {
        this.raindrops.push({
          x: rand(12, this.width - 12),
          y: -12,
          vy: rand(260, 380),
          vx: -32,
          len: rand(11, 18),
        });
      }
    }
    for (let i = this.raindrops.length - 1; i >= 0; i--) {
      const d = this.raindrops[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y >= this.waterSurfaceY + 2) {
        if (Math.random() < 0.65) this.addRipple(d.x, rand(0.22, 0.45));
        this.raindrops.splice(i, 1);
      }
    }

    if (this.weatherMode === 'sakura') {
      if (this.petals.length < 18 && Math.random() < dt * 2.2) {
        this.petals.push({
          x: rand(15, this.width - 15),
          y: -10,
          vx: rand(6, 18),
          vy: rand(16, 28),
          rot: rand(0, TAU),
          spin: rand(-1.4, 1.4),
          size: rand(4.5, 7.5),
          phase: rand(0, TAU),
          floating: false,
          life: rand(18, 30),
        });
      }
    }
    for (let i = this.petals.length - 1; i >= 0; i--) {
      const p = this.petals[i];
      p.life -= dt;
      if (!p.floating) {
        p.x += (p.vx + Math.sin(this.time * 2.1 + p.phase) * 14) * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        if (p.y >= this.waterSurfaceY + 2) {
          p.y = this.waterSurfaceY + 2;
          p.floating = true;
          this.addRipple(p.x, 0.2);
        }
      } else {
        p.x += (8 + Math.sin(this.time * 1.1 + p.phase) * 5) * dt;
        p.y = this.waterSurfaceY + 2 + Math.sin(p.x * 0.014 + this.time * 1.7) * 2.6;
        p.rot += p.spin * 0.15 * dt;
      }
      if (p.life <= 0 || p.x > this.width + 25 || (this.weatherMode !== 'sakura' && p.life < 10)) {
        this.petals.splice(i, 1);
      }
    }

    // Rare Magical Ocean Events
    if (!this.oceanEvent) {
      this.oceanEventCooldown -= dt;
      if (this.oceanEventCooldown <= 0) {
        const chosen = this.triggerOceanEvent();
        this.lastTriggeredEvent = chosen;
      }
    } else {
      const ev = this.oceanEvent;
      ev.timer -= dt;
      if (ev.type === 'whale') {
        ev.x += ev.dir * ev.speed * dt;
        ev.y += Math.sin(this.time * 0.45) * 6 * dt;
        if ((ev.dir > 0 && ev.x > this.width + 420) || (ev.dir < 0 && ev.x < -420) || ev.timer <= 0) {
          this.oceanEvent = null;
        }
      } else if (ev.type === 'spawning') {
        if (Math.random() < dt * 14 && this.eventParticles.length < 110 && this.anemones.length > 0) {
          const an = this.anemones[Math.floor(Math.random() * this.anemones.length)];
          this.eventParticles.push({
            kind: 'spore',
            x: an.x + rand(-28, 28),
            y: an.y - rand(16, 44),
            vx: rand(-8, 12),
            vy: -rand(16, 30),
            r: rand(2.0, 3.8),
            phase: rand(0, TAU),
            hue: rand(310, 355),
            life: rand(12, 20),
          });
        }
        if (ev.timer <= 0) this.oceanEvent = null;
      } else if (ev.timer <= 0) {
        this.oceanEvent = null;
      }
    }

    for (let i = this.eventParticles.length - 1; i >= 0; i--) {
      const ep = this.eventParticles[i];
      ep.life -= dt;
      ep.x += (ep.vx + Math.sin(this.time * 1.6 + ep.phase) * 10 + this.getCurrentVx(ep.x, ep.y) * 0.4) * dt;
      ep.y += ep.vy * dt;
      if (ep.x > this.width + 20) ep.x = -20;
      if (ep.life <= 0 || ep.y < this.waterSurfaceY + 4) {
        this.eventParticles.splice(i, 1);
      }
    }
  }
}
