// Living aquarium ecosystem simulation:
// Authentic species-specific AI (schooling, kelp perching, sand walking & gill flicks,
// Corydoras sand-sifting & surface air dashes, Betta bubble-nesting, glass-climbing snails,
// anemone symbiosis, shelter hiding from predators, courtship & genetics).

import { SPECIES, MUTATIONS, rollMutation } from './species.js';
import { clamp, dist, generateFishName, lerp, nextId, pick, rand, randInt, TAU } from './utils.js';

export class Fish {
  constructor(speciesId, x, y, options = {}) {
    const sp = SPECIES[speciesId] || SPECIES.neon_tetra;
    this.id = options.id || nextId('fish');
    this.speciesId = sp.id;
    this.species = sp;
    this.name = options.name || generateFishName();

    this.x = x;
    this.y = y;
    const initAngle = rand(-0.35, 0.35) + (Math.random() < 0.5 ? 0 : Math.PI);
    const initSpd = sp.speed * rand(0.45, 0.8);
    this.vx = Math.cos(initAngle) * initSpd;
    this.vy = Math.sin(initAngle) * initSpd * 0.4;
    this.facing = this.vx >= 0 ? 1 : -1;
    this.visualFacing = this.facing;
    this.pitchAngle = 0;

    // Genetics & visual identity
    this.mutation = options.mutation || rollMutation();
    this.hueShift = options.hueShift ?? rand(-14, 14);
    this.sizeGene = options.sizeGene ?? rand(0.9, 1.12);
    this.patternSeed = options.patternSeed ?? rand(0, 100);
    this.generation = options.generation ?? 1;
    this.parentNames = Array.isArray(options.parentNames) ? options.parentNames : null;

    // Lifecycle & vitals
    this.age = options.age ?? (options.stage === 'fry' ? 0 : options.stage === 'juvenile' ? 48 : rand(110, 195));
    this.lifespan = sp.lifespan * rand(0.88, 1.18);
    this.hunger = options.hunger ?? rand(14, 34);
    this.energy = options.energy ?? rand(75, 100);
    this.mood = 84;
    this.offspringCount = options.offspringCount ?? 0;
    this.mealsEaten = options.mealsEaten ?? 0;

    // Behavior state machine
    this.state = 'cruising';
    this.stateTimer = rand(1.5, 4);
    this.breedCooldown = options.breedCooldown ?? rand(18, 42);
    this.partnerId = null;
    this.preyId = null;
    this.targetX = x;
    this.targetY = y;
    this.waypointTimer = rand(0.2, 1.8);
    this.hoverTimer = 0;
    this.burstPhase = rand(0, TAU);

    // Species-authentic micro-behavior timers
    this.flareAmount = 0;
    this.startleTimer = 0;
    this.biteTimer = 0;
    this.sparCooldown = rand(8, 22);
    this.rivalId = null;
    this.camoAmount = 0; // Reef Octopus active chromatophore camouflage (0..1)
    this.inkCooldown = 0;
    this.puffAmount = 0; // Porcupine Puffer inflation (0..1)
    this.puffTimer = 0;
    this.clientId = null; // Cleaner Wrasse symbiotic client ID
    this.groomCooldown = rand(6, 16);
    this.specialTimer = rand(12, 34);
    this.gillFlick = 0;
    this.gillFlickTimer = rand(2.5, 5.5);
    this.walkPhase = rand(0, TAU);
    this.hitchedPlant = null;
    this.hitchHeightFrac = 0.55;
    this.hitchTimer = 0;
    this.snailClimbing = sp.bodyStyle === 'snail' && Math.random() < 0.5;
    this.snailParachuting = false;

    this.swimPhase = rand(0, TAU);
    this.speedRatio = 0.5;
    this.alive = true;
    this.causeOfDeath = null;

    // Circle of Life: vitality, overcrowding stress & graceful passing animation
    this.health = 100; // 0..100
    this.dyingTimer = 0; // > 0 when in graceful dying state
    this.rollAngle = 0; // smoothly rolls belly-up (0 -> Math.PI) when passing

    this._syncStage();
  }

  _syncStage() {
    if (this.age < 38) this.stage = 'fry';
    else if (this.age < 92) this.stage = 'juvenile';
    else if (this.age < this.lifespan * 0.85) this.stage = 'adult';
    else this.stage = 'elder';

    const stageScale =
      this.stage === 'fry'
        ? lerp(0.4, 0.6, this.age / 38)
        : this.stage === 'juvenile'
          ? lerp(0.6, 0.88, (this.age - 38) / 54)
          : this.stage === 'elder'
            ? 1.05
            : 1.0;

    const mutMult = (MUTATIONS[this.mutation] || MUTATIONS.normal).sizeMult;
    this.currentSize = this.species.baseSize * this.sizeGene * stageScale * mutMult;
  }

  getStateLabel() {
    switch (this.state) {
      case 'foraging': return 'Foraging';
      case 'courting': return 'Courting';
      case 'guarding': return 'Guarding eggs';
      case 'defending': return 'Defending territory!';
      case 'sparring': return 'Territorial sparring!';
      case 'stalking': return 'Ambush stalking';
      case 'hunting': return 'Striking prey!';
      case 'fleeing': return 'Fleeing to cover';
      case 'hiding': return 'Sheltering in cover';
      case 'resting': return 'Resting';
      case 'inspecting': return 'Curious';
      case 'perching': return 'Hitched on kelp';
      case 'surfacing': return 'Gulping surface air';
      case 'nesting': return 'Building bubble nest';
      case 'sifting': return 'Sifting sand';
      case 'walking': return 'Walking sand bed';
      case 'climbing': return 'Scrubbing glass';
      case 'parachuting': return 'Parasnailing down';
      case 'dying': return 'Passing naturally...';
      case 'scavenging': return 'Feasting on reef nutrients';
      case 'hiding_shell': return 'Tucked inside shell';
      case 'grazing': return 'Grazing live kelp';
      case 'camouflaged': return 'Camouflaged on rocks';
      case 'den_peeking': return 'Peeking from stone arch';
      case 'puffed': return 'Inflated spiky defense!';
      case 'grooming': return 'Running cleaning station';
      case 'chasing_wand': return 'Chasing glowing wand!';
      default:
        return this.species.schooling > 0.6 ? 'Schooling' : 'Cruising';
    }
  }

  getEmotionCue() {
    if (this.state === 'dying') return null;
    if (this.state === 'hunting' || this.state === 'stalking') return { kind: 'hunt', color: '#fb7185' };
    if (this.state === 'sparring' || this.state === 'defending') return { kind: 'clash', color: '#fbbf24' };
    if (this.state === 'fleeing') return { kind: 'startled', color: '#7dd3fc' };
    if (this.hunger >= 78 && this.species.diet !== 'filter') return { kind: 'hungry', color: '#fdba74' };
    return null;
  }

  serialize() {
    return {
      id: this.id,
      speciesId: this.speciesId,
      name: this.name,
      x: Math.round(this.x),
      y: Math.round(this.y),
      mutation: this.mutation,
      hueShift: Number(this.hueShift.toFixed(2)),
      sizeGene: Number(this.sizeGene.toFixed(3)),
      patternSeed: Number(this.patternSeed.toFixed(2)),
      generation: this.generation,
      parentNames: this.parentNames,
      age: Number(this.age.toFixed(1)),
      hunger: Number(this.hunger.toFixed(1)),
      offspringCount: this.offspringCount,
      mealsEaten: this.mealsEaten,
    };
  }
}

export class Ecosystem {
  constructor(env, onEvent = null) {
    this.env = env;
    this.onEvent = onEvent || (() => {});

    this.fishes = [];
    this.eggs = [];
    this.foods = [];
    this.remains = []; // Fallen fish nutrient morsels recycled by scavengers & predators!
    this.particles = [];

    this.predationEnabled = true;
    this.naturalLifespan = true;
    this.circleOfLife = true; // Overcrowding stress, graceful passing & scavenger recycling
    this.breederBoost = false;
    this.maxFish = 64;

    this.stats = {
      births: 0,
      predations: 0,
      mealsEaten: 0,
      rareMutations: 0,
      recycled: 0,
    };

    // Ecological history sampled for the live Circle-of-Life Population Graph
    this.popHistory = [];
    this.historySampleTimer = 0;

    this.recentTaps = [];
    this.schoolAnchors = {};
  }

  emit(type, payload) {
    this.onEvent(type, payload);
  }

  _getSchoolAnchor(speciesId, dt) {
    const sp = SPECIES[speciesId];
    const w = this.env.width;
    const topY = this.env.waterSurfaceY + 38;
    const botY = this.env.height - 115;
    const minY = lerp(topY, botY, sp.depthRange[0]);
    const maxY = lerp(topY, botY, sp.depthRange[1]);
    const marginX = Math.max(120, w * 0.14);

    let anchor = this.schoolAnchors[speciesId];
    if (!anchor) {
      anchor = {
        x: rand(marginX, Math.max(marginX + 40, w - marginX)),
        y: rand(minY, maxY),
        tx: rand(marginX, Math.max(marginX + 40, w - marginX)),
        ty: rand(minY, maxY),
        pauseTimer: 0,
      };
      this.schoolAnchors[speciesId] = anchor;
    }

    if (dt > 0) {
      if (anchor.pauseTimer > 0) {
        anchor.pauseTimer -= dt;
      } else {
        const dx = anchor.tx - anchor.x;
        const dy = anchor.ty - anchor.y;
        const d = Math.hypot(dx, dy);
        const spd = sp.speed * 0.62;
        if (d < 45) {
          const goRight = anchor.x < w * 0.5 ? Math.random() < 0.78 : Math.random() < 0.22;
          anchor.tx = goRight
            ? rand(w * 0.55, Math.max(w * 0.6, w - marginX))
            : rand(marginX, Math.max(marginX + 40, w * 0.45));
          anchor.ty = rand(minY, maxY);
          anchor.pauseTimer = rand(1.1, 3.0);
        } else {
          anchor.x += (dx / d) * spd * dt;
          anchor.y += (dy / d) * spd * 0.65 * dt;
        }
      }
      anchor.x = clamp(anchor.x, marginX, Math.max(marginX + 20, w - marginX));
      anchor.y = clamp(anchor.y, minY, maxY);
    }
    return anchor;
  }

  _pickNewWaypoint(fish) {
    const sp = fish.species;
    const w = this.env.width;
    const topY = this.env.waterSurfaceY + 34;
    const marginX = Math.max(105, w * 0.11);
    const usableRight = Math.max(marginX + 40, w - marginX);

    // Clownfish love weaving right through their home sea anemone!
    if (sp.bodyStyle === 'clown' && this.env.anemones.length > 0 && Math.random() < 0.62) {
      const home = this.env.anemones[Math.floor(fish.patternSeed) % this.env.anemones.length];
      fish.targetX = clamp(home.x + rand(-110, 110), marginX, usableRight);
      fish.targetY = clamp(home.y - rand(22, 105), topY + 25, this.env.getFloorY(fish.targetX) - 22);
      fish.waypointTimer = rand(3.2, 6.2);
      return;
    }

    // Seahorses cruise from one tall plant stem to another
    if (sp.bodyStyle === 'seahorse' && this.env.plants.length > 0 && Math.random() < 0.7) {
      const tallPlants = this.env.plants.filter((p) => p.type === 'kelp' || p.type === 'cabomba');
      if (tallPlants.length > 0) {
        const p = pick(tallPlants);
        fish.targetX = clamp(p.x + rand(-24, 24), marginX * 0.6, w - marginX * 0.6);
        fish.targetY = clamp(p.y - p.height * rand(0.35, 0.78), topY + 30, this.env.getFloorY(p.x) - 34);
        fish.waypointTimer = rand(5, 9);
        return;
      }
    }

    let tx;
    if (fish.x < w * 0.32) {
      tx = rand(w * 0.42, usableRight);
    } else if (fish.x > w * 0.68) {
      tx = rand(marginX, w * 0.58);
    } else {
      tx = rand(marginX, usableRight);
    }

    const floorAtTarget = this.env.getFloorY(tx) - Math.max(20, fish.currentSize * 0.7);
    const minY = lerp(topY, floorAtTarget, sp.depthRange[0]);
    const maxY = lerp(topY, floorAtTarget, sp.depthRange[1]);
    const ty = rand(minY, Math.max(minY + 12, maxY));

    fish.targetX = clamp(tx, marginX, usableRight);
    fish.targetY = clamp(ty, topY + 12, floorAtTarget - 6);
    fish.waypointTimer = rand(4.5, 9.5);
  }

  _findNearestShelter(fish) {
    // Clownfish always bolt straight into the nearest sea anemone!
    if (fish.species.bodyStyle === 'clown' && this.env.anemones.length > 0) {
      let best = this.env.anemones[0];
      let bestD = Infinity;
      for (const an of this.env.anemones) {
        const d = dist(fish.x, fish.y, an.x, an.y - 26);
        if (d < bestD) { bestD = d; best = an; }
      }
      return { x: best.x, y: best.y - 24 };
    }

    // Small fish & shrimp shelter inside tall kelp / cabomba groves or driftwood
    let best = null;
    let bestD = Infinity;
    for (const p of this.env.plants) {
      if (p.height < 90) continue;
      const sx = p.x;
      const sy = p.y - p.height * 0.45;
      const d = dist(fish.x, fish.y, sx, sy);
      if (d < bestD) { bestD = d; best = { x: sx, y: sy }; }
    }
    if (this.env.driftwood) {
      const dw = { x: this.env.driftwood.x, y: this.env.driftwood.y - 42 };
      const d = dist(fish.x, fish.y, dw.x, dw.y);
      if (d < bestD) best = dw;
    }
    return best;
  }

  _isInShelter(fish) {
    if (fish.species.bodyStyle === 'clown') {
      for (const an of this.env.anemones) {
        if (dist(fish.x, fish.y, an.x, an.y - 24) < 58) return true;
      }
    }
    for (const p of this.env.plants) {
      if (Math.abs(fish.x - p.x) < 28 && fish.y < p.y && fish.y > p.y - p.height) {
        return true;
      }
    }
    if (this.env.driftwood && dist(fish.x, fish.y, this.env.driftwood.x, this.env.driftwood.y - 42) < 62) {
      return true;
    }
    return false;
  }

  populateStarterTank() {
    const w = this.env.width;
    const h = this.env.height;
    const top = this.env.waterSurfaceY + 55;
    const bot = h - 130;

    const add = (speciesId, count, opts = {}) => {
      for (let i = 0; i < count; i++) {
        const sp = SPECIES[speciesId];
        const minY = lerp(top, bot, sp.depthRange[0]);
        const maxY = lerp(top, bot, sp.depthRange[1]);
        const fx = rand(w * 0.16, w * 0.84);
        const fy = sp.bodyStyle === 'axolotl' || sp.bodyStyle === 'shrimp' || sp.bodyStyle === 'crab'
          ? this.env.getFloorY(fx) - 14
          : rand(minY, maxY);
        const f = new Fish(speciesId, fx, fy, opts);
        this._pickNewWaypoint(f);
        this.fishes.push(f);
      }
    };

    // Grand Monterey-Bay-style panoramic starter reef featuring all 16 species!
    add('neon_tetra', 10);
    add('fancy_koi', 2);
    add('fancy_koi', 1, { stage: 'fry', age: 8 });
    add('clownfish', 3);
    add('siamese_betta', 2);
    add('angelfish', 2);
    add('angelfish', 1, { stage: 'juvenile', age: 44 });
    add('cory_catfish', 3);
    add('lionfish', 1);
    add('moon_jelly', 3);
    add('axolotl', 1);
    add('seahorse', 2);
    add('cherry_shrimp', 4);
    add('mystery_snail', 2);
    add('sea_turtle', 1);
    add('eagle_ray', 1);
    add('reef_shark', 1);
    add('hermit_crab', 2);
    add('moray_eel', 1);
    add('reef_octopus', 1);
    add('mandarin_dragonet', 2);
    add('pufferfish', 1);
    add('blue_tang', 2);
    add('cleaner_wrasse', 2);
  }

  spawnFish(speciesId, x = null, y = null, options = {}) {
    if (this.fishes.length >= this.maxFish + 8) return null;
    const sp = SPECIES[speciesId] || SPECIES.neon_tetra;
    const top = this.env.waterSurfaceY + 45;
    const bot = this.env.height - 115;
    const fx = x ?? rand(this.env.width * 0.16, this.env.width * 0.84);
    const fy = y ?? (
      sp.bodyStyle === 'axolotl' || sp.bodyStyle === 'shrimp' || sp.bodyStyle === 'crab'
        ? this.env.getFloorY(fx) - 16
        : rand(lerp(top, bot, sp.depthRange[0]), lerp(top, bot, sp.depthRange[1]))
    );

    const fish = new Fish(speciesId, fx, fy, options);
    this._pickNewWaypoint(fish);
    this.fishes.push(fish);

    if (fish.mutation !== 'normal') {
      this.stats.rareMutations++;
    }
    this.addParticleBurst(fx, fy, fish.mutation !== 'normal' ? '#fde047' : '#bae6fd', 7, 'sparkle');
    return fish;
  }

  dropFood(x, y, kind = 'flake', count = 1, source = 'user') {
    const surfaceY = this.env.waterSurfaceY + 4;
    const dropY = Math.max(surfaceY, Math.min(y, this.env.height - 165));
    const flakeColors = ['#f59e0b', '#fb923c', '#84cc16', '#f472b6', '#fbbf24'];
    const actualCount = kind === 'plankton' ? Math.max(count, 6) : count;

    for (let i = 0; i < actualCount; i++) {
      if (this.foods.length >= 85) this.foods.shift();
      const isPlankton = kind === 'plankton';
      const isMeat = kind === 'meat';
      const isKelp = kind === 'kelp';
      this.foods.push({
        id: nextId('food'),
        x: clamp(x + rand(isPlankton ? -36 : -24, isPlankton ? 36 : 24), 24, this.env.width - 24),
        y: clamp(dropY + rand(-8, isPlankton ? 24 : 12), surfaceY, this.env.height - 165),
        vx: rand(isPlankton ? -16 : -10, isPlankton ? 16 : 10),
        vy: isMeat ? rand(30, 44) : isKelp ? rand(18, 30) : isPlankton ? rand(3, 9) : rand(10, 19),
        kind, // 'flake' | 'kelp' | 'plankton' | 'meat'
        radius: isMeat ? 5.2 : isKelp ? 4.8 : isPlankton ? 2.1 : 3.2,
        nutrition: isMeat ? 52 : isKelp ? 36 : isPlankton ? 20 : 24,
        color: isKelp ? '#22c55e' : isMeat ? '#fb7185' : isPlankton ? '#fdba74' : pick(flakeColors),
        rot: rand(0, TAU),
        phase: rand(0, TAU),
        age: 0,
        settled: false,
      });
    }

    this.env.addRipple(x, kind === 'meat' ? 0.9 : kind === 'kelp' ? 0.72 : 0.55);
    if (source === 'user') {
      this.emit('food_dropped', { x, y: dropY, kind, count: actualCount });
    }
  }

  tapGlass(x, y) {
    const now = this.env.time;
    this.recentTaps = this.recentTaps.filter((t) => now - t < 2.2);
    this.recentTaps.push(now);
    const aggressiveTap = this.recentTaps.length >= 3;

    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 8,
      growRate: 95,
      alpha: 0.72,
      fadeRate: 1.5,
      color: aggressiveTap ? '#fca5a5' : '#bae6fd',
      kind: 'ring',
    });

    this.env.addRipple(x, aggressiveTap ? 1.1 : 0.5);

    for (const f of this.fishes) {
      if (f.species.bodyStyle === 'jelly' || f.species.bodyStyle === 'snail') continue;
      const d = dist(f.x, f.y, x, y);
      if (d < 230) {
        if (aggressiveTap || d < 72) {
          f.hitchedPlant = null;
          if (f.species.bodyStyle === 'octopus' && (f.inkCooldown || 0) <= 0) {
            this._releaseOctopusInk(f);
          }
          if (f.species.bodyStyle === 'puffer') {
            f.puffTimer = 5.5;
            this.emit('puffer_inflate', { fish: f });
          }
          const ang = Math.atan2(f.y - y, f.x - x);
          f.vx += Math.cos(ang) * f.species.maxSpeed * 0.92;
          f.vy += Math.sin(ang) * f.species.maxSpeed * 0.65;
          f.startleTimer = 1.7;
          f.state = 'fleeing';
        } else if (f.species.curiosity > 0.55) {
          const ang = Math.atan2(y - f.y, x - f.x);
          f.vx += Math.cos(ang) * 42;
          f.vy += Math.sin(ang) * 30;
          f.state = 'inspecting';
          f.stateTimer = 2.5;
        }
      }
    }

    this.emit('glass_tap', { x, y, aggressive: aggressiveTap });
  }

  _releaseOctopusInk(octo) {
    octo.inkCooldown = 22;
    octo.camoAmount = 0;
    for (let k = 0; k < 7; k++) {
      if (this.particles.length > 220) this.particles.shift();
      this.particles.push({
        x: octo.x + rand(-14, 14),
        y: octo.y + rand(-10, 10),
        vx: rand(-18, 18),
        vy: rand(-12, 8),
        size: rand(12, 22),
        growRate: 14,
        alpha: 0.62,
        fadeRate: 0.24,
        color: '#1e1b2e',
        kind: 'ink',
      });
    }
    this.emit('octopus_ink', { fish: octo });
  }

  addParticleBurst(x, y, color, count = 6, kind = 'dot') {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 200) this.particles.shift();
      const ang = rand(0, TAU);
      const spd = rand(12, 46);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'heart' ? 18 : 6),
        size: kind === 'heart' ? rand(5, 8) : rand(2.2, 5.2),
        growRate: 0,
        alpha: 0.92,
        fadeRate: kind === 'heart' ? 0.55 : 1.15,
        color,
        kind,
      });
    }
  }

  countSpecies(speciesId) {
    let n = 0;
    for (const f of this.fishes) {
      if (f.alive && f.speciesId === speciesId) n++;
    }
    for (const e of this.eggs) {
      if (e.speciesId === speciesId) n++;
    }
    return n;
  }

  rehomeFishById(fishId) {
    const idx = this.fishes.findIndex((f) => f.id === fishId);
    if (idx === -1) return null;
    const [removed] = this.fishes.splice(idx, 1);
    removed.alive = false;
    this.addParticleBurst(removed.x, removed.y, '#a5f3fc', 8, 'sparkle');
    return removed;
  }

  rehomeOneOfSpecies(speciesId, excludeId = null) {
    // Prefer rehoming non-selected, classic-variant adults first so players keep rare mutations
    const candidates = this.fishes.filter((f) => f.alive && f.speciesId === speciesId && f.id !== excludeId);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const aRare = a.mutation !== 'normal' ? 1 : 0;
      const bRare = b.mutation !== 'normal' ? 1 : 0;
      if (aRare !== bRare) return aRare - bRare;
      return b.age - a.age;
    });
    return this.rehomeFishById(candidates[0].id);
  }

  balanceOvercrowdedSpecies(excludeId = null) {
    let rehomedTotal = 0;
    for (const sp of Object.values(SPECIES)) {
      const cap = sp.maxNatural || 6;
      const living = this.fishes.filter((f) => f.alive && f.speciesId === sp.id);
      let excess = living.length - cap;
      while (excess > 0) {
        const rem = this.rehomeOneOfSpecies(sp.id, excludeId);
        if (!rem) break;
        rehomedTotal++;
        excess--;
      }
      // Also trim excess incubating eggs of already-capped species
      if (living.length >= cap) {
        this.eggs = this.eggs.filter((e) => e.speciesId !== sp.id);
      }
    }
    return rehomedTotal;
  }

  triggerCourtship(fishId) {
    const fish = this.fishes.find((f) => f.id === fishId && f.alive && f.state !== 'dying');
    if (!fish) return { ok: false, reason: 'Creature not found.' };
    if (fish.stage !== 'adult' && fish.stage !== 'elder') {
      return { ok: false, reason: `${fish.name} is still a ${fish.stage} and needs to grow up first!` };
    }
    const mate = this.fishes.find(
      (o) => o.alive && o.state !== 'dying' && o.id !== fish.id && o.speciesId === fish.speciesId && (o.stage === 'adult' || o.stage === 'elder')
    );
    if (!mate) {
      return { ok: false, reason: `Add another adult ${fish.species.name} to pair with ${fish.name}!` };
    }
    fish.state = 'courting';
    mate.state = 'courting';
    fish.partnerId = mate.id;
    mate.partnerId = fish.id;
    fish.stateTimer = 4.2;
    mate.stateTimer = 4.2;
    fish.breedCooldown = 0;
    mate.breedCooldown = 0;
    fish.hunger = Math.min(fish.hunger, 30);
    mate.hunger = Math.min(mate.hunger, 30);
    this.addParticleBurst((fish.x + mate.x) * 0.5, (fish.y + mate.y) * 0.5, '#fb7185', 7, 'heart');
    return { ok: true, fish, mate };
  }

  populatePreset(presetId) {
    const w = this.env.width;
    const top = this.env.waterSurfaceY + 55;
    const bot = this.env.height - 190;

    const add = (speciesId, count, opts = {}) => {
      for (let i = 0; i < count; i++) {
        const sp = SPECIES[speciesId];
        if (!sp) continue;
        const minY = lerp(top, bot, sp.depthRange[0]);
        const maxY = lerp(top, bot, sp.depthRange[1]);
        const fx = rand(w * 0.16, w * 0.84);
        const fy = sp.bodyStyle === 'axolotl' || sp.bodyStyle === 'shrimp' || sp.bodyStyle === 'crab'
          ? this.env.getFloorY(fx) - 16
          : rand(minY, maxY);
        const f = new Fish(speciesId, fx, fy, opts);
        this._pickNewWaypoint(f);
        this.fishes.push(f);
      }
    };

    this.fishes = [];
    this.eggs = [];
    this.foods = [];
    this.remains = [];

    if (presetId === 'zen') {
      add('fancy_koi', 4);
      add('fancy_koi', 1, { mutation: 'golden' });
      add('fancy_koi', 1, { mutation: 'albino', stage: 'juvenile', age: 45 });
      add('axolotl', 2);
      add('axolotl', 1, { mutation: 'golden' });
      add('siamese_betta', 2);
      add('cherry_shrimp', 6);
      add('mystery_snail', 3);
      add('cory_catfish', 3);
    } else if (presetId === 'abyss') {
      add('moon_jelly', 5, { mutation: 'luminous' });
      add('neon_tetra', 10, { mutation: 'luminous' });
      add('mandarin_dragonet', 3, { mutation: 'luminous' });
      add('reef_octopus', 2);
      add('moray_eel', 1);
      add('seahorse', 2, { mutation: 'luminous' });
      add('cleaner_wrasse', 2);
      add('hermit_crab', 3);
    } else if (presetId === 'predator') {
      add('reef_shark', 2);
      add('lionfish', 2);
      add('moray_eel', 2);
      add('eagle_ray', 2);
      add('pufferfish', 2);
      add('cleaner_wrasse', 3);
      add('neon_tetra', 14);
      add('blue_tang', 3);
      add('cherry_shrimp', 5);
      add('hermit_crab', 3);
    } else {
      // 'monterey' — Grand Monterey Bay Public Aquarium Reef
      this.populateStarterTank();
    }
  }

  getFishAt(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const f of this.fishes) {
      const hitRadius = Math.max(22, f.currentSize * 1.3);
      const d = dist(x, y, f.x, f.y);
      if (d < hitRadius && d < bestDist) {
        best = f;
        bestDist = d;
      }
    }
    return best;
  }

  getCleanerPower() {
    let p = 0;
    for (const f of this.fishes) {
      p += f.species.algaeCleaner * (f.stage === 'fry' ? 0.35 : 1);
    }
    return p;
  }

  getAverageHunger() {
    let sum = 0;
    let count = 0;
    for (const f of this.fishes) {
      if (f.species.diet === 'filter') continue;
      sum += f.hunger;
      count++;
    }
    return count > 0 ? sum / count : 0;
  }

  update(dt, pointerPos = null, diver = null) {
    const lighting = this.env.getLighting();
    const isNight = lighting.biolum > 0.62;
    const isDuskOrNight = lighting.biolum > 0.32;

    this._updateFood(dt);
    this._updateRemains(dt);
    this._updateEggs(dt);
    this._updateFishes(dt, isNight, isDuskOrNight, pointerPos, diver);
    this._updateParticles(dt);

    // Sample live population groups every 3.5s for the Circle-of-Life Graph
    this.historySampleTimer -= dt;
    if (this.historySampleTimer <= 0) {
      this.historySampleTimer = 3.5;
      let schoolers = 0, centerpieces = 0, cleaners = 0, predators = 0, megafauna = 0;
      for (const f of this.fishes) {
        if (!f.alive) continue;
        const bs = f.species.bodyStyle;
        if (bs === 'tetra' || bs === 'clown') schoolers++;
        else if (bs === 'cory' || bs === 'shrimp' || bs === 'snail' || bs === 'crab') cleaners++;
        else if (bs === 'lionfish' || bs === 'shark') predators++;
        else if (bs === 'turtle' || bs === 'ray' || bs === 'jelly') megafauna++;
        else centerpieces++;
      }
      this.popHistory.push({ schoolers, centerpieces, cleaners, predators, megafauna, total: this.fishes.length });
      if (this.popHistory.length > 48) this.popHistory.shift();
    }

    // Depth sort: background creatures & smaller fry behind larger foreground fish; snails slightly forward on glass
    this.fishes.sort((a, b) => {
      const az = a.species.bodyStyle === 'snail' && a.snailClimbing ? 1000 : a.currentSize;
      const bz = b.species.bodyStyle === 'snail' && b.snailClimbing ? 1000 : b.currentSize;
      return az - bz;
    });
  }

  _beginDying(fish, cause = 'old_age') {
    if (fish.state === 'dying') return;
    fish.state = 'dying';
    fish.causeOfDeath = cause;
    fish.dyingTimer = 4.6;
    fish.hitchedPlant = null;
    fish.partnerId = null;
    fish.preyId = null;
    this.env.spawnBubble(fish.x, fish.y - 4, 3.2);
    this.emit('fish_dying', { fish, cause });
  }

  _spawnRemainsFromFish(fish) {
    if (this.remains.length >= 16) this.remains.shift();
    const bites = clamp(Math.round(fish.currentSize / 6), 2, 7);
    this.remains.push({
      id: nextId('rem'),
      x: fish.x,
      y: fish.y,
      vy: 16,
      speciesName: fish.species.name,
      color: fish.species.palette.primary,
      bellyColor: fish.species.palette.belly,
      radius: clamp(fish.currentSize * 0.48, 7, 17),
      maxBites: bites,
      bitesLeft: bites,
      age: 0,
      settled: false,
      phase: rand(0, TAU),
    });
    this.addParticleBurst(fish.x, fish.y, '#e0f2fe', 6, 'dot');
  }

  _updateRemains(dt) {
    const t = this.env.time;
    for (let i = this.remains.length - 1; i >= 0; i--) {
      const r = this.remains[i];
      r.age += dt;
      const floorY = this.env.getFloorY(r.x) - 6;
      if (!r.settled) {
        r.x = clamp(r.x + Math.sin(t * 1.5 + r.phase) * 5 * dt, 26, this.env.width - 26);
        r.y += r.vy * dt;
        if (r.y >= floorY) {
          r.y = floorY;
          r.settled = true;
        }
      }
      // Natural slow decomposition fertilizes nearby plants & adds slight algae if untouched for 55s
      if (r.bitesLeft <= 0) {
        this.stats.recycled++;
        this.env.fertilizeNear?.(r.x, 1.0);
        this.addParticleBurst(r.x, r.y, '#86efac', 7, 'sparkle');
        this.remains.splice(i, 1);
      } else if (r.age > 55) {
        this.env.algaeLevel = clamp(this.env.algaeLevel + 2.2, 0, 100);
        this.stats.recycled++;
        this.env.fertilizeNear?.(r.x, 1.3);
        this.addParticleBurst(r.x, r.y, '#86efac', 5, 'sparkle');
        this.remains.splice(i, 1);
      }
    }
  }

  _findNearbyRemains(fish, maxRange = 280) {
    if (this.remains.length === 0) return null;
    const sp = fish.species;
    // Scavengers (shrimp, corys, snails), omnivores/axolotls, and hungry predators feast on fallen remains!
    const isScavenger = sp.diet === 'scavenger' || sp.bodyStyle === 'axolotl';
    const isPredator = sp.diet === 'predator' || sp.diet === 'carnivore_mild' || sp.diet === 'omnivore_hunter';
    if (!isScavenger && !(isPredator && fish.hunger > 34) && !(sp.diet === 'omnivore' && fish.hunger > 55)) {
      return null;
    }
    let best = null;
    let bestD = isScavenger ? maxRange * 1.45 : maxRange;
    for (const rem of this.remains) {
      if (rem.bitesLeft <= 0) continue;
      const d = dist(fish.x, fish.y, rem.x, rem.y);
      if (d < bestD) {
        bestD = d;
        best = rem;
      }
    }
    return best;
  }

  _nibbleRemains(fish, rem) {
    rem.bitesLeft = Math.max(0, rem.bitesLeft - 1);
    fish.hunger = clamp(fish.hunger - 34, 0, 100);
    fish.health = clamp(fish.health + 12, 0, 100);
    fish.mealsEaten++;
    fish.biteTimer = 0.38;
    this.stats.mealsEaten++;
    this.addParticleBurst(rem.x, rem.y, '#fde68a', 4, 'dot');
    this.emit('remains_eaten', { fish, rem });
  }

  _updateFood(dt) {
    const w = this.env.width;
    const t = this.env.time;
    for (let i = this.foods.length - 1; i >= 0; i--) {
      const f = this.foods[i];
      f.age += dt;
      const floorY = this.env.getFloorY(f.x) - 4;

      if (!f.settled) {
        const flowX = this.env.getCurrentVx ? this.env.getCurrentVx(f.x, f.y) : 0;
        f.x += (f.vx + flowX * 0.65 + Math.sin(t * 1.8 + f.phase) * 9) * dt;
        f.y += f.vy * dt;
        f.vx *= Math.pow(0.25, dt);
        f.x = clamp(f.x, 18, w - 18);
        if (f.y >= floorY) {
          f.y = floorY;
          f.settled = true;
        }
      } else if (f.age > 34) {
        this.env.algaeLevel = clamp(this.env.algaeLevel + 1.0, 0, 100);
        this.foods.splice(i, 1);
      }
    }
  }

  _updateEggs(dt) {
    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const e = this.eggs[i];
      e.age += dt;
      e.progress = clamp(e.age / e.hatchTime, 0, 1);

      const floorY = this.env.getFloorY(e.x) - 5;
      if (e.y < floorY) {
        e.y = Math.min(floorY, e.y + 12 * dt);
      }

      if (e.age >= e.hatchTime) {
        this.eggs.splice(i, 1);
        if (this.fishes.length < this.maxFish + 4) {
          const baby = this.spawnFish(e.speciesId, e.x, e.y - 6, {
            stage: 'fry',
            age: 0,
            hueShift: e.hueShift,
            sizeGene: e.sizeGene,
            mutation: e.mutation,
            generation: e.generation,
            parentNames: e.parentNames || null,
          });
          if (baby) {
            this.stats.births++;
            this.emit('egg_hatched', { fish: baby });
          }
        }
      }
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.3, dt);
      p.vy *= Math.pow(0.5, dt);
      if (p.growRate) p.size += p.growRate * dt;
      p.alpha -= p.fadeRate * dt;
      if (p.alpha <= 0.01) {
        this.particles.splice(i, 1);
      }
    }
  }

  _findAppetizingFood(fish, maxRange = 280) {
    if (fish.hunger <= 12 || this.foods.length === 0) return null;
    const sp = fish.species;
    let best = null;
    let bestScore = Infinity;
    const range = maxRange + fish.hunger * 3.4;
    for (const food of this.foods) {
      const fryPlankton = fish.stage === 'fry' && food.kind === 'plankton';
      const preferred = sp.foodPreference.includes(food.kind) || fryPlankton;
      // Biologically realistic strict diets: Sharks, Lionfish, Sea Turtles, Eagle Rays, Seahorses, Jellies NEVER eat wrong food!
      if (!preferred && (sp.strictDiet || fish.hunger < 68)) continue;
      const d = dist(fish.x, fish.y, food.x, food.y);
      const score = d * (preferred ? 0.7 : 1.4);
      if (d < range && score < bestScore) {
        bestScore = score;
        best = food;
      }
    }
    return best;
  }

  _consumeFood(fish, food) {
    const idx = this.foods.indexOf(food);
    if (idx !== -1) this.foods.splice(idx, 1);
    fish.hunger = clamp(fish.hunger - food.nutrition, 0, 100);
    fish.mealsEaten++;
    fish.biteTimer = 0.35;
    this.stats.mealsEaten++;
    this.addParticleBurst(food.x, food.y, '#e0f2fe', 4, 'dot');
    this.emit('fish_ate', { fish, food });
  }

  _updateFishes(dt, isNight, isDuskOrNight, pointerPos, diver = null) {
    const w = this.env.width;
    const topY = this.env.waterSurfaceY + 28;
    const fishById = new Map(this.fishes.map((f) => [f.id, f]));

    // Precompute living species counts for logistic overcrowding dynamics
    const speciesCounts = {};
    for (const f of this.fishes) {
      if (f.alive && f.state !== 'dying') {
        speciesCounts[f.speciesId] = (speciesCounts[f.speciesId] || 0) + 1;
      }
    }

    this._getSchoolAnchor('neon_tetra', dt);
    this._getSchoolAnchor('cory_catfish', dt);

    for (let i = 0; i < this.fishes.length; i++) {
      const f = this.fishes[i];
      if (!f.alive) continue;

      const sp = f.species;

      // Graceful Passing Animation (rolls belly-up, drifts down, becomes reef nutrients for scavengers!)
      if (f.state === 'dying') {
        f.dyingTimer -= dt;
        f.rollAngle = lerp(f.rollAngle, Math.PI, clamp(dt * 1.45, 0, 1));
        f.vx *= Math.pow(0.25, dt);
        const floorY = this.env.getFloorY(f.x) - 10;
        f.vy = lerp(f.vy, f.y < floorY ? 18 : 0, dt * 2.5);
        f.x = clamp(f.x + (f.vx + Math.sin(this.env.time * 2.2 + f.patternSeed) * 6) * dt, 26, w - 26);
        f.y = clamp(f.y + f.vy * dt, this.env.waterSurfaceY + 18, floorY);
        f.swimPhase += dt * 1.2;
        if (Math.random() < dt * 1.8) {
          this.env.spawnBubble(f.x, f.y - 4, rand(1.4, 2.8));
        }
        if (f.dyingTimer <= 0) {
          f.alive = false;
          this._spawnRemainsFromFish(f);
          this.emit('fish_passed', { fish: f, cause: f.causeOfDeath || 'old_age' });
        }
        continue;
      }

      f.age += dt;
      f._syncStage();
      f.breedCooldown = Math.max(0, f.breedCooldown - dt);
      f.startleTimer = Math.max(0, f.startleTimer - dt);
      f.biteTimer = Math.max(0, f.biteTimer - dt);
      f.sparCooldown = Math.max(0, (f.sparCooldown || 0) - dt);
      f.inkCooldown = Math.max(0, (f.inkCooldown || 0) - dt);
      f.groomCooldown = Math.max(0, (f.groomCooldown || 0) - dt);
      f.puffTimer = Math.max(0, (f.puffTimer || 0) - dt);
      if (sp.bodyStyle === 'puffer') {
        f.puffAmount = lerp(f.puffAmount || 0, f.puffTimer > 0 ? 1 : 0, clamp(dt * (f.puffTimer > 0 ? 5.5 : 1.6), 0, 1));
      }
      f.flareAmount = Math.max(0, f.flareAmount - dt * 1.15);
      f.stateTimer -= dt;
      f.specialTimer -= dt;

      // Hunger, Overcrowding Competition & Health
      const cap = sp.maxNatural || 6;
      const crowdRatio = (speciesCounts[f.speciesId] || 1) / cap;
      const crowdStress = this.circleOfLife && crowdRatio > 1.35 ? (crowdRatio - 1.35) : 0;

      const hungerRate = (sp.diet === 'filter' ? 0.12 : sp.diet === 'predator' ? 0.52 : 0.42) * (1 + crowdStress * 0.85);
      f.hunger = clamp(f.hunger + hungerRate * dt, 0, 100);
      if (sp.diet === 'filter') f.hunger = clamp(f.hunger - 0.16 * dt, 8, 40);

      // Health drains gently if starving or heavily overcrowded; regenerates when well-fed
      if (this.circleOfLife && (f.hunger >= 95 || crowdStress > 0.45)) {
        const drain = (f.hunger >= 95 ? 2.6 : 0) + (crowdStress > 0.45 ? crowdStress * (f.stage === 'elder' ? 2.4 : 1.1) : 0);
        f.health = clamp(f.health - drain * dt, 0, 100);
      } else if (f.hunger < 65 && this.env.waterClarity > 55) {
        f.health = clamp(f.health + 1.8 * dt, 0, 100);
      }

      // Algae grazers naturally tidy nearby algae & reduce hunger
      if (sp.algaeCleaner > 0.35 && Math.random() < dt * (sp.bodyStyle === 'snail' ? 1.4 : 0.55)) {
        const cleaned = this.env.cleanArea(f.x, f.y, sp.bodyStyle === 'snail' ? 54 : 46, sp.bodyStyle === 'snail' ? 0.55 : 0.28);
        if (cleaned > 0) {
          f.hunger = clamp(f.hunger - 5, 0, 100);
        }
      }

      const targetMood = clamp(100 - f.hunger * 0.6 - (100 - this.env.waterClarity) * 0.4 - crowdStress * 18, 10, 100);
      f.mood = lerp(f.mood, targetMood, dt * 0.3);

      // Natural Circle of Life passing (old age, starvation, or severe overcrowding die-off!)
      if (this.circleOfLife && f.health <= 0) {
        this._beginDying(f, crowdStress > 0.45 ? 'overcrowding' : 'starvation');
        speciesCounts[f.speciesId] = Math.max(0, (speciesCounts[f.speciesId] || 1) - 1);
        continue;
      }
      if (this.naturalLifespan && f.age >= f.lifespan) {
        this._beginDying(f, 'old_age');
        speciesCounts[f.speciesId] = Math.max(0, (speciesCounts[f.speciesId] || 1) - 1);
        continue;
      }

      // Specialized authentic real-world locomotion controllers!
      if (sp.bodyStyle === 'jelly') {
        this._stepJellyfish(f, dt, topY, w);
        continue;
      }
      if (sp.bodyStyle === 'snail') {
        this._stepSnail(f, dt, topY, w);
        continue;
      }
      if (sp.bodyStyle === 'axolotl') {
        this._stepAxolotl(f, dt, topY, w, pointerPos);
        continue;
      }
      if (sp.bodyStyle === 'seahorse') {
        this._stepSeahorse(f, dt, topY, w, fishById);
        continue;
      }
      if (sp.bodyStyle === 'shrimp') {
        this._stepShrimp(f, dt, topY, w);
        continue;
      }
      if (sp.bodyStyle === 'crab') {
        this._stepHermitCrab(f, dt, w);
        continue;
      }

      // Standard swimming fish AI
      let ax = 0;
      let ay = 0;
      const floorY = this.env.getFloorY(f.x) - Math.max(16, f.currentSize * 0.55);

      // 1. Predator Threat Detection -> FLEE STRAIGHT TO SHELTER!
      let nearestThreat = null;
      let nearestThreatDist = 185;
      if (this.predationEnabled && sp.predatorTier < 1.5) {
        for (const other of this.fishes) {
          if (!other.alive || other.id === f.id) continue;
          if (this._canEat(other, f) && (other.state === 'stalking' || other.state === 'hunting' || other.hunger > 48)) {
            const d = dist(f.x, f.y, other.x, other.y);
            if (d < nearestThreatDist) {
              nearestThreatDist = d;
              nearestThreat = other;
            }
          }
        }
      }

      // Porcupine Puffer inflates into a spiky balloon whenever a large predator passes close!
      if (sp.bodyStyle === 'puffer' && f.puffTimer <= 0) {
        for (const other of this.fishes) {
          if (!other.alive || other.id === f.id) continue;
          if (other.species.predatorTier >= 2.5 && dist(f.x, f.y, other.x, other.y) < 128) {
            f.puffTimer = 5.2;
            this.emit('puffer_inflate', { fish: f });
            break;
          }
        }
      }

      if (sp.bodyStyle === 'puffer' && f.puffTimer > 0) {
        f.state = 'puffed';
        f.vx *= Math.pow(0.3, dt);
        f.vy *= Math.pow(0.3, dt);
      } else if (nearestThreat || f.startleTimer > 0) {
        if (sp.bodyStyle === 'octopus' && nearestThreat && (f.inkCooldown || 0) <= 0) {
          this._releaseOctopusInk(f);
        }
        const shelter = sp.seeksShelter ? this._findNearestShelter(f) : null;
        if (shelter && dist(f.x, f.y, shelter.x, shelter.y) < 42 && nearestThreatDist > 68) {
          // Safely hidden inside kelp/anemone!
          f.state = 'hiding';
          f.vx *= Math.pow(0.25, dt);
          f.vy *= Math.pow(0.25, dt);
        } else {
          f.state = 'fleeing';
          if (nearestThreat) {
            const angAway = Math.atan2(f.y - nearestThreat.y, f.x - nearestThreat.x);
            ax += Math.cos(angAway) * 320;
            ay += Math.sin(angAway) * 240;
          }
          if (shelter) {
            const ds = dist(f.x, f.y, shelter.x, shelter.y) || 1;
            ax += ((shelter.x - f.x) / ds) * 185;
            ay += ((shelter.y - f.y) / ds) * 150;
          }
        }
      } else {
        // 2. Foraging for Food OR Scavenging Fallen Reef Remains!
        const bestFood = this._findAppetizingFood(f, 250);
        const nearbyRemains = !bestFood ? this._findNearbyRemains(f, 290) : null;
        if (bestFood) {
          f.state = 'foraging';
          const dx = bestFood.x - f.x;
          const dy = bestFood.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          ax += (dx / d) * 245;
          ay += (dy / d) * 215;

          if (d < f.currentSize * 0.85 + bestFood.radius + 6) {
            this._consumeFood(f, bestFood);
          }
        } else if (nearbyRemains) {
          f.state = 'scavenging';
          const dx = nearbyRemains.x - f.x;
          const dy = nearbyRemains.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          ax += (dx / d) * 215;
          ay += (dy / d) * 190;
          if (d < f.currentSize * 0.85 + nearbyRemains.radius + 8 && f.biteTimer <= 0) {
            this._nibbleRemains(f, nearbyRemains);
          }
        } else if (
          // 2b. Herbivorous Green Sea Turtle & Blue Regal Tang naturally graze live swaying kelp blades!
          (sp.bodyStyle === 'turtle' || sp.bodyStyle === 'tang') &&
          f.hunger > (sp.bodyStyle === 'turtle' ? 38 : 48) &&
          this.env.plants.length > 0
        ) {
          let bestKelp = null;
          let bestKD = 460;
          for (const p of this.env.plants) {
            if (p.type !== 'kelp' && p.type !== 'sword') continue;
            const d = dist(f.x, f.y, p.x, p.y - p.height * 0.72);
            if (d < bestKD) { bestKD = d; bestKelp = p; }
          }
          if (bestKelp) {
            f.state = 'grazing';
            const tx = bestKelp.x;
            const ty = bestKelp.y - bestKelp.height * 0.72;
            const dx = tx - f.x;
            const dy = ty - f.y;
            const d = Math.hypot(dx, dy) || 1;
            ax += (dx / d) * 145;
            ay += (dy / d) * 135;
            if (d < f.currentSize * 0.9 + 18 && f.biteTimer <= 0) {
              f.hunger = clamp(f.hunger - 26, 0, 100);
              f.biteTimer = 0.48;
              f.mealsEaten++;
              this.stats.mealsEaten++;
              bestKelp.growthScale = clamp((bestKelp.growthScale || 1) - 0.04, 0.75, 1.42);
              bestKelp.height = bestKelp.baseHeight * bestKelp.growthScale;
              this.addParticleBurst(tx, ty, '#4ade80', 5, 'dot');
              if (sp.bodyStyle === 'turtle') this.emit('turtle_graze', { fish: f });
            }
          } else {
            f.state = 'cruising';
          }
        } else if (
          // 2c. Symbiotic Bluestreak Cleaner Wrasse runs a Cleaning Station grooming large fish (even Sharks!)
          sp.bodyStyle === 'wrasse' &&
          (f.clientId || (f.groomCooldown <= 0 && f.hunger > 18))
        ) {
          let client = f.clientId ? fishById.get(f.clientId) : null;
          if (!client || !client.alive || client.state === 'dying' || dist(f.x, f.y, client.x, client.y) > 420) {
            client = this.fishes.find(
              (o) =>
                o.alive &&
                o.state !== 'dying' &&
                o.id !== f.id &&
                o.currentSize >= 28 &&
                o.species.bodyStyle !== 'jelly' &&
                dist(f.x, f.y, o.x, o.y) < 340
            );
            f.clientId = client ? client.id : null;
            if (client) f.stateTimer = 4.2;
          }
          if (client) {
            f.state = 'grooming';
            const tx = client.x - client.facing * client.currentSize * 0.35;
            const ty = client.y + Math.sin(this.env.time * 5.2 + f.patternSeed) * 12;
            const dx = tx - f.x;
            const dy = ty - f.y;
            const d = Math.hypot(dx, dy) || 1;
            ax += (dx / d) * 195;
            ay += (dy / d) * 175;
            if (d < client.currentSize * 0.9 + 18 && f.biteTimer <= 0) {
              f.biteTimer = 0.55;
              f.hunger = clamp(f.hunger - 18, 0, 100);
              client.health = clamp(client.health + 16, 0, 100);
              client.mood = clamp(client.mood + 12, 0, 100);
              this.addParticleBurst(tx, ty, '#67e8f9', 4, 'sparkle');
              if (f.stateTimer <= 0) {
                this.emit('wrasse_groom', { wrasse: f, client });
                f.clientId = null;
                f.groomCooldown = rand(18, 30);
                f.state = 'cruising';
              }
            }
          } else {
            f.state = 'cruising';
          }
        } else if (
          // 3. Natural Predation (Sharks, Lionfish, Eagle Rays hunting shrimp, & very hungry Angels/Bettas)
          this.predationEnabled &&
          sp.predatorTier >= 1.5 &&
          f.stage !== 'fry' &&
          f.hunger >= (sp.diet === 'predator' ? (isDuskOrNight ? 42 : 50) : sp.bodyStyle === 'ray' ? 54 : 70)
        ) {
          let prey = f.preyId ? fishById.get(f.preyId) : null;
          if (!prey || !prey.alive || !this._canEat(f, prey) || dist(f.x, f.y, prey.x, prey.y) > 400) {
            prey = this._findNearestPrey(f);
            f.preyId = prey ? prey.id : null;
          }
          if (prey) {
            const dx = prey.x - f.x;
            const dy = prey.y - f.y;
            const d = Math.hypot(dx, dy) || 1;
            const lunging = d < 125;
            f.state = lunging ? 'hunting' : 'stalking';
            // Real lionfish ambush: slow mesmerizing creep, then explosive vacuum lunge!
            const thrust = lunging ? 345 : 88;
            ax += (dx / d) * thrust;
            ay += (dy / d) * thrust * 0.85;

            if (d < f.currentSize * 0.72 + prey.currentSize * 0.5) {
              prey.alive = false;
              prey.causeOfDeath = 'predation';
              f.hunger = clamp(f.hunger - 58, 0, 100);
              f.mealsEaten++;
              f.biteTimer = 0.45;
              f.preyId = null;
              f.state = 'cruising';
              this.stats.predations++;
              this.addParticleBurst(prey.x, prey.y, '#fda4af', 9, 'dot');
              this.env.spawnBubble(prey.x, prey.y, 4.5);
              this.emit('predation', { predator: f, prey });
            }
          } else {
            f.state = 'cruising';
          }
        } else {
          // 4. Species-Authentic Real-Life Signature Behaviors:
          // Protective Parenting (Egg Guarding), Betta Sparring, Anemone Turf Defense, & Surfacing!
          f.preyId = null;

          // 4-pre-A: Devoted Egg-Guarding Parents (Angelfish, Clownfish, Betta)
          const myEgg =
            (sp.bodyStyle === 'angel' || sp.bodyStyle === 'clown' || sp.bodyStyle === 'betta')
              ? this.eggs.find((eg) => eg.parentIds && eg.parentIds.includes(f.id))
              : null;

          if (myEgg) {
            // Check for intruders creeping near our egg clutch!
            let intruder = null;
            let bestIntDist = 140;
            for (const other of this.fishes) {
              if (!other.alive || other.id === f.id || myEgg.parentIds.includes(other.id)) continue;
              if (other.species.bodyStyle === 'snail' || other.species.bodyStyle === 'jelly') continue;
              const de = dist(other.x, other.y, myEgg.x, myEgg.y);
              if (de < bestIntDist) {
                bestIntDist = de;
                intruder = other;
              }
            }
            if (intruder) {
              f.state = 'defending';
              f.flareAmount = clamp(f.flareAmount + dt * 3.5, 0, 1);
              const dx = intruder.x - f.x;
              const dy = intruder.y - f.y;
              const d = Math.hypot(dx, dy) || 1;
              ax += (dx / d) * 290;
              ay += (dy / d) * 230;
              if (d < f.currentSize + intruder.currentSize + 14) {
                // Chase off the egg-intruder with a bold nip!
                const pushAng = Math.atan2(intruder.y - myEgg.y, intruder.x - myEgg.x);
                intruder.vx += Math.cos(pushAng) * 180;
                intruder.vy += Math.sin(pushAng) * 120;
                intruder.startleTimer = 1.6;
                f.biteTimer = 0.35;
                this.addParticleBurst(intruder.x, intruder.y, '#bae6fd', 5, 'dot');
                if (f.sparCooldown <= 0) {
                  f.sparCooldown = 14;
                  this.emit('parent_defend', { parent: f, intruder });
                }
              }
            } else {
              // Hover lovingly over the eggs, gently fanning oxygenated water!
              f.state = 'guarding';
              const hoverX = myEgg.x + Math.sin(this.env.time * 1.4 + f.patternSeed) * 28;
              const hoverY = myEgg.y - 24 + Math.cos(this.env.time * 1.8) * 10;
              ax += (hoverX - f.x) * 2.8;
              ay += (hoverY - f.y) * 2.8;
            }
          } else if (f.state === 'sparring' && f.rivalId) {
            // 4-pre-B: Dramatic Crown Betta Territorial Sparring!
            const rival = fishById.get(f.rivalId);
            if (!rival || !rival.alive || f.stateTimer <= 0 || dist(f.x, f.y, rival.x, rival.y) > 220) {
              f.rivalId = null;
              f.state = 'cruising';
              f.sparCooldown = 26;
              this._pickNewWaypoint(f);
            } else {
              f.flareAmount = 1.0;
              const mx = (f.x + rival.x) * 0.5;
              const my = (f.y + rival.y) * 0.5;
              const ang = this.env.time * 3.8 + (f.id < rival.id ? 0 : Math.PI);
              const tx = mx + Math.cos(ang) * (f.currentSize * 1.7);
              const ty = my + Math.sin(ang) * (f.currentSize * 0.9);
              ax += (tx - f.x) * 3.6;
              ay += (ty - f.y) * 3.2;

              if (f.stateTimer < 0.7 && f.id < rival.id && dist(f.x, f.y, rival.x, rival.y) < f.currentSize * 2.4) {
                // Conclude spar with a dramatic chase lunge (non-lethal pecking order)
                const away = Math.atan2(rival.y - f.y, rival.x - f.x);
                rival.vx += Math.cos(away) * 195;
                rival.vy += Math.sin(away) * 110;
                rival.startleTimer = 1.8;
                rival.rivalId = null;
                rival.sparCooldown = 30;
                f.rivalId = null;
                f.sparCooldown = 30;
                f.biteTimer = 0.4;
                f.state = 'cruising';
                this.addParticleBurst(mx, my, '#f472b6', 6, 'dot');
                this.emit('territorial_spar', { winner: f, loser: rival });
              }
            }
          } else if (f.state === 'surfacing') {
            ay -= 210;
            ax += Math.sin(this.env.time * 2 + f.patternSeed) * 28;
            if (f.y <= this.env.waterSurfaceY + 24 || f.stateTimer <= 0) {
              this.env.addRipple(f.x, 0.42);
              this.env.spawnBubble(f.x, this.env.waterSurfaceY + 14, rand(1.8, 3.6));
              f.biteTimer = 0.35;
              f.vy = sp.bodyStyle === 'cory' ? 115 : 42;
              f.state = 'cruising';
              f.specialTimer = rand(26, 48);
            }
          } else if (f.state === 'nesting') {
            // Betta gently hovers right below surface blowing tiny shimmering bubble-nest clusters!
            const nestY = this.env.waterSurfaceY + 22;
            ay += (nestY - f.y) * 3.8;
            f.vx *= Math.pow(0.3, dt);
            if (Math.random() < dt * 2.6) {
              this.env.spawnBubble(f.x + f.facing * f.currentSize * 0.7, nestY - 6, rand(1.5, 2.8), -12);
              f.biteTimer = 0.2;
            }
            if (f.stateTimer <= 0) {
              f.state = 'cruising';
              f.specialTimer = rand(34, 58);
            }
          } else if (f.state === 'sifting') {
            // Corydoras nose-down sifting along the sand bed kicking up gentle silt!
            ay += (floorY - f.y) * 4.5;
            f.vx *= Math.pow(0.45, dt);
            f.pitchAngle = lerp(f.pitchAngle, 0.38, dt * 7);
            if (Math.random() < dt * 3.2) {
              this.addParticleBurst(f.x + f.facing * f.currentSize * 0.75, floorY + 2, 'rgba(214, 198, 165, 0.65)', 1, 'dot');
              this.env.cleanArea(f.x, floorY, 45, 0.35);
            }
            if (f.stateTimer <= 0) {
              f.state = 'cruising';
              f.specialTimer = rand(12, 24);
            }
          } else {
            // 4b. Courtship & Breeding (respects both global & per-species natural carrying capacity!)
            const rareReady = this.breederBoost && f.mutation !== 'normal';
            const speciesCap = sp.maxNatural || 6;
            const speciesPop = this.countSpecies(f.speciesId);
            const canBreed =
              f.stage === 'adult' &&
              f.hunger < (rareReady ? 58 : 44) &&
              f.mood > 60 &&
              f.breedCooldown <= 0 &&
              speciesPop < speciesCap &&
              this.fishes.length + this.eggs.length < this.maxFish;

            if (f.state === 'courting' && f.partnerId) {
              const partner = fishById.get(f.partnerId);
              if (!partner || !partner.alive || partner.partnerId !== f.id) {
                f.partnerId = null;
                f.state = 'cruising';
              } else {
                const d = dist(f.x, f.y, partner.x, partner.y);
                const mx = (f.x + partner.x) * 0.5;
                const my = (f.y + partner.y) * 0.5;
                const orbitAng = this.env.time * 2.2 + (f.id < partner.id ? 0 : Math.PI);
                const tx = mx + Math.cos(orbitAng) * (f.currentSize * 1.4);
                const ty = my + Math.sin(orbitAng) * (f.currentSize * 0.75);
                ax += (tx - f.x) * 2.6;
                ay += (ty - f.y) * 2.6;

                if (Math.random() < dt * 1.4) {
                  this.addParticleBurst(mx, my - 10, '#fb7185', 1, 'heart');
                }

                if (f.stateTimer <= 0 && d < 120) {
                  if (f.id < partner.id) {
                    this._layEggs(f, partner);
                  }
                  f.breedCooldown = sp.breedCooldown * rand(0.85, 1.25);
                  partner.breedCooldown = sp.breedCooldown * rand(0.85, 1.25);
                  f.partnerId = null;
                  partner.partnerId = null;
                  f.state = 'cruising';
                  partner.state = 'cruising';
                }
              }
            } else if (canBreed && Math.random() < dt * (rareReady ? 0.42 : 0.24)) {
              const mate = this._findMate(f);
              if (mate) {
                f.state = 'courting';
                mate.state = 'courting';
                f.partnerId = mate.id;
                mate.partnerId = f.id;
                f.stateTimer = 4.2;
                mate.stateTimer = 4.2;
                this.addParticleBurst((f.x + mate.x) * 0.5, (f.y + mate.y) * 0.5, '#fb7185', 3, 'heart');
              }
            } else if (f.specialTimer <= 0 && f.state === 'cruising') {
              // Trigger iconic real-life micro-behaviors!
              if (sp.bodyStyle === 'cory') {
                if (Math.random() < 0.32) {
                  f.state = 'surfacing'; // Famous Corydoras air-dash!
                  f.stateTimer = 3.5;
                } else {
                  f.state = 'sifting'; // Nose-down sand sifting!
                  f.stateTimer = rand(2.2, 3.8);
                }
              } else if (sp.bodyStyle === 'betta') {
                f.state = Math.random() < 0.65 ? 'nesting' : 'surfacing';
                f.stateTimer = f.state === 'nesting' ? rand(3.5, 5.5) : 3.5;
              } else if (sp.bodyStyle === 'koi' && Math.random() < 0.55) {
                f.state = 'surfacing'; // Gentle Koi surface kiss!
                f.stateTimer = 4.0;
              } else if (sp.bodyStyle === 'turtle') {
                f.state = 'surfacing'; // Sea Turtle glides up to breathe air!
                f.stateTimer = 6.5;
              } else {
                f.specialTimer = rand(18, 32);
              }
            } else if (sp.bodyStyle === 'eel' && !isDuskOrNight && f.hunger < 54 && this.env.stoneArch) {
              // Green Moray Eel rests peeking out of the Sunken Stone Archway during bright daylight!
              f.state = 'den_peeking';
              const denX = this.env.stoneArch.x + Math.sin(this.env.time * 0.4 + f.patternSeed) * 24;
              const denY = this.env.stoneArch.y - 52 + Math.cos(this.env.time * 0.7) * 8;
              ax += (denX - f.x) * 2.4;
              ay += (denY - f.y) * 2.4;
              f.vx *= Math.pow(0.45, dt);
              f.vy *= Math.pow(0.45, dt);
            } else if (isNight && sp.bioluminescent < 0.35 && f.hunger < 60 && sp.diet !== 'predator') {
              f.state = 'resting';
            } else if (f.state !== 'inspecting' || f.stateTimer <= 0) {
              f.state = 'cruising';
            }
          }
        }
      }

      // 5. Boids Schooling / Territorial Display
      let sepX = 0, sepY = 0;
      let aliX = 0, aliY = 0;
      let cohX = 0, cohY = 0;
      let schoolNeighbors = 0;

      for (const other of this.fishes) {
        if (!other.alive || other.id === f.id) continue;
        const dx = f.x - other.x;
        const dy = f.y - other.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.001) continue;

        const minSep = (f.currentSize + other.currentSize) * 1.25;
        if (d < minSep) {
          const push = (minSep - d) / minSep;
          sepX += (dx / d) * push * 135;
          sepY += (dy / d) * push * 110;
        }

        if (other.speciesId === f.speciesId && d < 175) {
          if (sp.schooling > 0.35) {
            aliX += other.vx;
            aliY += other.vy;
            cohX += other.x;
            cohY += other.y;
            schoolNeighbors++;
          } else if (sp.schooling < 0 && d < 165) {
            // Betta & Lionfish territorial fin flare & dramatic Betta sparring trigger!
            f.flareAmount = clamp(f.flareAmount + dt * 3.0, 0, 1);
            if (
              sp.bodyStyle === 'betta' &&
              f.stage === 'adult' &&
              other.stage === 'adult' &&
              f.sparCooldown <= 0 &&
              other.sparCooldown <= 0 &&
              f.state === 'cruising' &&
              other.state === 'cruising' &&
              d < 135
            ) {
              f.state = 'sparring';
              other.state = 'sparring';
              f.rivalId = other.id;
              other.rivalId = f.id;
              f.stateTimer = 2.8;
              other.stateTimer = 2.8;
            } else {
              sepX += (dx / d) * 72;
              sepY += (dy / d) * 50;
            }
          }
        }
      }

      // Clownfish fiercely defend their home sea anemone from wandering intruders!
      if (sp.bodyStyle === 'clown' && f.stage === 'adult' && f.state === 'cruising' && f.sparCooldown <= 0 && this.env.anemones.length > 0) {
        const home = this.env.anemones[Math.floor(f.patternSeed) % this.env.anemones.length];
        if (dist(f.x, f.y, home.x, home.y - 24) < 120) {
          const intruder = this.fishes.find(
            (o) =>
              o.alive &&
              o.speciesId !== 'clownfish' &&
              o.species.predatorTier < 2.2 &&
              o.species.bodyStyle !== 'jelly' &&
              o.species.bodyStyle !== 'snail' &&
              dist(o.x, o.y, home.x, home.y - 24) < 62
          );
          if (intruder) {
            const ang = Math.atan2(intruder.y - home.y, intruder.x - home.x);
            intruder.vx += Math.cos(ang) * 145;
            intruder.vy += Math.sin(ang) * 95;
            intruder.startleTimer = 1.2;
            f.biteTimer = 0.3;
            f.sparCooldown = 16;
            this.addParticleBurst(intruder.x, intruder.y, '#fed7aa', 4, 'dot');
            this.emit('anemone_defend', { clown: f, intruder });
          }
        }
      }

      // Curious fish gather eagerly around the visiting Scuba Diver during hand-feeding!
      if (diver && diver.active && (diver.phase === 'feeding' || diver.phase === 'waving') && sp.curiosity > 0.4 && f.state === 'cruising') {
        const dd = dist(f.x, f.y, diver.x + diver.facing * 45, diver.y + 8);
        if (dd > 65 && dd < 360) {
          ax += ((diver.x + diver.facing * 45 - f.x) / dd) * 44 * sp.curiosity;
          ay += ((diver.y + 8 - f.y) / dd) * 34 * sp.curiosity;
        }
      }

      ax += sepX;
      ay += sepY;
      if (schoolNeighbors > 0 && f.state === 'cruising') {
        const sWeight = sp.schooling;
        aliX /= schoolNeighbors;
        aliY /= schoolNeighbors;
        cohX = cohX / schoolNeighbors - f.x;
        cohY = cohY / schoolNeighbors - f.y;
        ax += (aliX - f.vx) * 0.78 * sWeight + cohX * 0.4 * sWeight;
        ay += (aliY - f.vy) * 0.65 * sWeight + cohY * 0.36 * sWeight;
      }

      // Dramatic Shark Baitball Split: schooling fish curve smoothly around passing Reef Sharks!
      if (sp.schooling > 0.5 && f.state === 'cruising') {
        for (const other of this.fishes) {
          if (!other.alive || other.species.bodyStyle !== 'shark') continue;
          const ds = dist(f.x, f.y, other.x, other.y);
          if (ds < 230 && ds > 1) {
            // Lateral swirl away from shark's swimming line!
            const push = (230 - ds) / 230;
            const awayX = (f.x - other.x) / ds;
            const awayY = (f.y - other.y) / ds;
            ax += (awayX * 220 - awayY * 140) * push;
            ay += (awayY * 220 + awayX * 120) * push;
          }
        }
      }

      // Gentle directional current from Wave Maker if enabled!
      if (this.env.waveMaker && this.env.getCurrentVx) {
        ax += this.env.getCurrentVx(f.x, f.y) * 0.55;
      }

      // Interactive Glowing Light Wand Toy: playful fish excitedly chase & swirl around the cursor orb!
      if (pointerPos && pointerPos.inside && pointerPos.wandActive && sp.curiosity >= 0.42 && f.state !== 'fleeing' && f.state !== 'puffed') {
        const dp = dist(f.x, f.y, pointerPos.x, pointerPos.y);
        if (dp < 360) {
          f.state = 'chasing_wand';
          if (dp > 34) {
            ax += ((pointerPos.x - f.x) / dp) * 195 * sp.curiosity;
            ay += ((pointerPos.y - f.y) / dp) * 165 * sp.curiosity;
          } else {
            // Playful swirl around the glowing orb!
            const orbit = this.env.time * 4 + f.patternSeed;
            ax += Math.cos(orbit) * 95;
            ay += Math.sin(orbit) * 75;
          }
        }
      } else if (
        // Gentle cursor curiosity for friendly species
        pointerPos &&
        pointerPos.inside &&
        pointerPos.x > 80 &&
        pointerPos.x < w - 80 &&
        sp.curiosity > 0.65 &&
        f.state === 'cruising'
      ) {
        const dp = dist(f.x, f.y, pointerPos.x, pointerPos.y);
        if (dp > 65 && dp < 210) {
          ax += ((pointerPos.x - f.x) / dp) * 32 * sp.curiosity;
          ay += ((pointerPos.y - f.y) / dp) * 24 * sp.curiosity;
        }
      }

      // Reef Octopus active chromatophore camouflage when hovering calmly near bottom/rocks!
      if (sp.bodyStyle === 'octopus') {
        const nearFloor = floorY - f.y < 85;
        const calm = (f.hoverTimer > 0 || f.state === 'resting' || f.state === 'hiding') && nearFloor;
        f.camoAmount = lerp(f.camoAmount || 0, calm ? 1 : 0, clamp(dt * 1.6, 0, 1));
        if (calm && f.camoAmount > 0.55) f.state = 'camouflaged';
      }

      // 6. Lifelike Aquarium Cruising: Roaming Waypoints, School Sweeps, & Natural Hover Pauses
      if (f.state === 'cruising') {
        if (sp.schooling >= 0.6 && this.schoolAnchors[f.speciesId]) {
          const anchor = this.schoolAnchors[f.speciesId];
          const offsetAng = f.patternSeed * 1.7 + this.env.time * 0.25;
          const spreadR = sp.bodyStyle === 'cory' ? 72 : 58;
          const tx = anchor.x + Math.cos(offsetAng) * spreadR;
          const ty = anchor.y + Math.sin(offsetAng * 1.3) * (spreadR * 0.45);
          const dx = tx - f.x;
          const dy = ty - f.y;
          const d = Math.hypot(dx, dy) || 1;
          const pull = clamp(d / 110, 0.2, 1.0);
          ax += (dx / d) * sp.speed * 1.25 * pull;
          ay += (dy / d) * sp.speed * 0.95 * pull;
        } else {
          if (f.hoverTimer > 0) {
            f.hoverTimer -= dt;
            ax += Math.sin(this.env.time * 1.2 + f.patternSeed) * 8;
            ay += Math.cos(this.env.time * 1.7 + f.patternSeed) * 10;
            f.vx *= Math.pow(0.28, dt);
            f.vy *= Math.pow(0.28, dt);
          } else {
            f.waypointTimer -= dt;
            const dTarget = dist(f.x, f.y, f.targetX, f.targetY);
            if (f.waypointTimer <= 0 || dTarget < 52) {
              const pauseChance =
                sp.bodyStyle === 'shark' || sp.bodyStyle === 'ray' || sp.bodyStyle === 'turtle'
                  ? 0.0 // Sharks, rays & turtles glide continuously like real pelagics!
                  : sp.bodyStyle === 'betta' || sp.bodyStyle === 'lionfish'
                    ? 0.55
                    : sp.bodyStyle === 'angel' || sp.bodyStyle === 'koi'
                      ? 0.42
                      : 0.25;
              if (dTarget < 55 && Math.random() < pauseChance) {
                f.hoverTimer = rand(1.1, 2.9);
              }
              this._pickNewWaypoint(f);
            }

            const dx = f.targetX - f.x;
            const dy = f.targetY - f.y;
            const d = Math.hypot(dx, dy) || 1;
            const arrival = clamp(d / 110, 0.35, 1.0);
            const strokePulse = 0.85 + 0.15 * Math.sin(this.env.time * 2.2 + f.burstPhase);
            // Clownfish authentic bouncy waddling swim gait!
            const waddleY = sp.bodyStyle === 'clown' ? Math.sin(f.swimPhase * 1.4) * 16 : 0;
            const desiredVx = (dx / d) * sp.speed * 0.88 * arrival * strokePulse;
            const desiredVy = (dy / d) * sp.speed * 0.72 * arrival * strokePulse + waddleY;
            ax += (desiredVx - f.vx) * 1.75;
            ay += (desiredVy - f.vy) * 1.65;
          }
        }
      } else if (f.state === 'resting') {
        ax += Math.sin(this.env.time * 0.7 + f.patternSeed) * 7;
        ay += Math.cos(this.env.time * 1.1 + f.patternSeed) * 6;
        f.vx *= Math.pow(0.32, dt);
        f.vy *= Math.pow(0.32, dt);
      }

      // 7. Depth Band & Early Curved Wall Avoidance
      const minPrefY = lerp(topY, floorY, sp.depthRange[0]);
      const maxPrefY = lerp(topY, floorY, sp.depthRange[1]);
      if (f.y < minPrefY && f.state !== 'foraging' && f.state !== 'surfacing' && f.state !== 'nesting') {
        ay += (minPrefY - f.y) * 1.4;
      }
      if (f.y > maxPrefY && f.state !== 'foraging' && f.state !== 'sifting') {
        ay -= (f.y - maxPrefY) * 1.6;
      }

      const softMarginX = Math.max(96, w * 0.095);
      if (f.x < softMarginX) {
        const edgeRatio = (softMarginX - f.x) / softMarginX;
        ax += 95 + edgeRatio * 260;
        if (f.targetX < softMarginX + 40) this._pickNewWaypoint(f);
      } else if (f.x > w - softMarginX) {
        const edgeRatio = (f.x - (w - softMarginX)) / softMarginX;
        ax -= 95 + edgeRatio * 260;
        if (f.targetX > w - softMarginX - 40) this._pickNewWaypoint(f);
      }

      if (f.y < topY + 8 && f.state !== 'surfacing' && f.state !== 'nesting') ay += (topY + 8 - f.y) * 7.0;
      if (f.y > floorY) ay -= (f.y - floorY) * 7.0;

      f.vx += ax * dt;
      f.vy += ay * dt;

      const targetMax =
        f.state === 'fleeing' || f.state === 'hunting' || (f.state === 'surfacing' && sp.bodyStyle === 'cory')
          ? sp.maxSpeed
          : f.state === 'foraging'
            ? sp.speed * 1.32
            : f.state === 'resting' || f.state === 'hiding'
              ? sp.speed * 0.3
              : sp.speed;

      const curSpeed = Math.hypot(f.vx, f.vy);
      if (curSpeed > targetMax) {
        const scale = lerp(curSpeed, targetMax, clamp(dt * 5.0, 0, 1)) / curSpeed;
        f.vx *= scale;
        f.vy *= scale;
      }

      f.vx *= Math.pow(0.86, dt);
      f.vy *= Math.pow(0.78, dt);

      f.x = clamp(f.x + f.vx * dt, 26, w - 26);
      f.y = clamp(f.y + f.vy * dt, this.env.waterSurfaceY + 14, floorY + 2);

      if (f.vx > 11) f.facing = 1;
      else if (f.vx < -11) f.facing = -1;
      f.visualFacing = lerp(f.visualFacing ?? f.facing, f.facing, clamp(dt * 7.5, 0, 1));

      if (f.state !== 'sifting') {
        const desiredPitch = Math.atan2(f.vy, Math.max(28, Math.abs(f.vx))) * 0.48;
        f.pitchAngle = lerp(f.pitchAngle, desiredPitch, clamp(dt * 5.5, 0, 1));
      }

      f.speedRatio = clamp(curSpeed / sp.maxSpeed, 0.08, 1.25);
      f.swimPhase += dt * (3.8 + f.speedRatio * 10.5);
      this.env.disturbPlantsNear(f.x, f.y, f.vx, 42);
    }

    this.fishes = this.fishes.filter((f) => f.alive);
  }

  // --- SPECIALIZED REAL-WORLD CREATURE CONTROLLERS ---

  _stepJellyfish(f, dt, topY, w) {
    const floorY = this.env.getFloorY(f.x) - 56;
    f.swimPhase += dt * 2.2;
    const pulseThrust = Math.max(0, Math.sin(f.swimPhase * 0.7));

    const marginX = Math.max(110, w * 0.12);
    if (!f.targetX || Math.abs(f.x - f.targetX) < 35) {
      f.targetX = rand(marginX, Math.max(marginX + 40, w - marginX));
    }
    const dirX = Math.sign(f.targetX - f.x);
    const driftX = dirX * 14 + Math.sin(this.env.time * 0.45 + f.patternSeed) * 8;
    f.vx = lerp(f.vx, driftX, dt * 0.55);
    f.vy += (-pulseThrust * 24 + 9.2) * dt;

    if (f.y < topY + 34) f.vy += 26 * dt;
    if (f.y > floorY - 38) f.vy -= 36 * dt;
    if (f.x < marginX) f.vx += 26 * dt;
    if (f.x > w - marginX) f.vx -= 26 * dt;

    f.vy = clamp(f.vy, -26, 17);
    f.x = clamp(f.x + f.vx * dt, 38, w - 38);
    f.y = clamp(f.y + f.vy * dt, topY + 20, floorY);

    // Moon Jellies passively catch drifting live brine plankton clouds on their tentacles!
    for (let i = this.foods.length - 1; i >= 0; i--) {
      const food = this.foods[i];
      if (food.kind === 'plankton' && dist(f.x, f.y + f.currentSize * 0.4, food.x, food.y) < f.currentSize * 1.15) {
        this._consumeFood(f, food);
        break;
      }
    }
    f.state = 'cruising';
  }

  _stepAxolotl(f, dt, topY, w, pointerPos) {
    const floorY = this.env.getFloorY(f.x) - 14;
    const marginX = Math.max(90, w * 0.1);

    // Periodic cute feathery gill flick!
    f.gillFlickTimer -= dt;
    if (f.gillFlickTimer <= 0) {
      f.gillFlick = 1.0;
      f.gillFlickTimer = rand(3.2, 6.2);
    }
    f.gillFlick = Math.max(0, f.gillFlick - dt * 3.8);

    // Check for food or fallen reef nutrients first
    const food = this._findAppetizingFood(f, 230);
    const rem = !food ? this._findNearbyRemains(f, 320) : null;
    if (food && f.state !== 'surfacing') {
      f.state = 'foraging';
      const dx = food.x - f.x;
      const dy = food.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx = lerp(f.vx, (dx / d) * f.species.maxSpeed * 0.72, dt * 3.5);
      f.vy = lerp(f.vy, (dy / d) * f.species.maxSpeed * 0.72, dt * 3.5);
      if (d < f.currentSize * 0.9 + food.radius + 6) {
        this._consumeFood(f, food);
      }
    } else if (rem && f.state !== 'surfacing') {
      f.state = 'scavenging';
      const dx = rem.x - f.x;
      const dy = rem.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx = lerp(f.vx, (dx / d) * f.species.speed * 1.25, dt * 3.2);
      f.vy = lerp(f.vy, (dy / d) * f.species.speed * 1.25, dt * 3.2);
      if (d < f.currentSize * 0.9 + rem.radius + 8 && f.biteTimer <= 0) {
        this._nibbleRemains(f, rem);
      }
    } else if (f.state === 'surfacing') {
      // Swim gracefully up to the surface for a breath of air!
      f.vy = lerp(f.vy, -72, dt * 3.5);
      f.vx = lerp(f.vx, Math.sin(this.env.time * 2 + f.patternSeed) * 28, dt * 2);
      if (f.y <= this.env.waterSurfaceY + 26 || f.stateTimer <= 0) {
        this.env.addRipple(f.x, 0.55);
        this.env.spawnBubble(f.x, this.env.waterSurfaceY + 14, 3.2);
        this.env.spawnBubble(f.x + 6, this.env.waterSurfaceY + 18, 2.2);
        f.biteTimer = 0.45;
        f.vy = 26;
        f.state = 'walking';
        f.specialTimer = rand(26, 44);
        this.emit('axolotl_gulp', { fish: f });
      }
    } else {
      // Trigger periodic surface air gulp
      if (f.specialTimer <= 0) {
        f.state = 'surfacing';
        f.stateTimer = 5.5;
      } else if (f.hoverTimer > 0) {
        f.hoverTimer -= dt;
        f.state = 'resting';
        f.vx *= Math.pow(0.15, dt);
        f.vy = lerp(f.vy, (floorY - f.y) * 2.5, dt * 4);
      } else {
        // Walk steadily across the sand bed!
        f.state = 'walking';
        if (Math.abs(f.x - f.targetX) < 35 || f.waypointTimer <= 0) {
          if (Math.random() < 0.48) f.hoverTimer = rand(2.2, 5.2);
          f.targetX = f.x < w * 0.5 ? rand(w * 0.48, w - marginX) : rand(marginX, w * 0.52);
          f.waypointTimer = rand(7, 13);
        }
        f.waypointTimer -= dt;
        const dir = Math.sign(f.targetX - f.x);
        const curBoost = pointerPos && pointerPos.inside && dist(f.x, f.y, pointerPos.x, pointerPos.y) < 160 ? 1.25 : 1.0;
        f.vx = lerp(f.vx, dir * 32 * curBoost, dt * 2.6);
        f.vy = lerp(f.vy, (floorY - f.y) * 3.2, dt * 4);
      }
    }

    f.x = clamp(f.x + f.vx * dt, 34, w - 34);
    f.y = clamp(f.y + f.vy * dt, this.env.waterSurfaceY + 18, floorY + 2);
    if (f.vx > 6) f.facing = 1;
    else if (f.vx < -6) f.facing = -1;
    f.visualFacing = lerp(f.visualFacing ?? f.facing, f.facing, clamp(dt * 6.5, 0, 1));
    f.pitchAngle = lerp(f.pitchAngle, clamp(f.vy * 0.008, -0.45, 0.35), dt * 5);

    const spd = Math.hypot(f.vx, f.vy);
    f.walkPhase += dt * (spd * 0.22);
    f.swimPhase += dt * (3.2 + clamp(spd * 0.09, 0, 6));
  }

  _stepSeahorse(f, dt, topY, w, fishById) {
    const floorY = this.env.getFloorY(f.x) - 34;

    // If hitched peacefully to a swaying kelp/cabomba stem!
    if (f.hitchedPlant) {
      const p = f.hitchedPlant;
      f.hitchTimer -= dt;
      f.state = 'perching';
      const frac = f.hitchHeightFrac;
      const swayBase = Math.sin(this.env.time * p.swaySpeed + p.phase) * 0.22 + p.bend;
      const stemX = p.x + Math.sin(this.env.time * p.swaySpeed * 1.15 + p.phase - frac * 2.2) * (14 * frac) + swayBase * (42 * frac * frac);
      const stemY = p.y - p.height * frac;

      f.x = lerp(f.x, stemX + f.facing * 6, dt * 7);
      f.y = lerp(f.y, stemY, dt * 7);
      f.vx = 0;
      f.vy = 0;
      f.swimPhase += dt * 3.6;

      // Detach if hungry & food nearby, or hitch timer finishes
      const nearbyFood = this._findAppetizingFood(f, 150);
      if (nearbyFood || f.hitchTimer <= 0) {
        f.hitchedPlant = null;
        this._pickNewWaypoint(f);
      }
      return;
    }

    // Foraging for nearby flakes/shrimp
    const food = this._findAppetizingFood(f, 190);
    if (food) {
      f.state = 'foraging';
      const dx = food.x - f.x;
      const dy = food.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx = lerp(f.vx, (dx / d) * f.species.maxSpeed * 0.85, dt * 3);
      f.vy = lerp(f.vy, (dy / d) * f.species.maxSpeed * 0.85, dt * 3);
      if (d < f.currentSize * 0.9 + food.radius + 5) {
        this._consumeFood(f, food);
      }
    } else {
      f.state = 'cruising';
      f.waypointTimer -= dt;
      const dTarget = dist(f.x, f.y, f.targetX, f.targetY);
      if (dTarget < 34 || f.waypointTimer <= 0) {
        // Look for a tall kelp/cabomba stem right here to curl tail onto!
        const nearbyPlant = this.env.plants.find(
          (p) => (p.type === 'kelp' || p.type === 'cabomba') && Math.abs(p.x - f.x) < 42 && f.y < p.y - 25 && f.y > p.y - p.height
        );
        if (nearbyPlant && Math.random() < 0.72) {
          f.hitchedPlant = nearbyPlant;
          f.hitchHeightFrac = clamp((nearbyPlant.y - f.y) / nearbyPlant.height, 0.3, 0.75);
          f.hitchTimer = rand(7, 15);
          this.emit('seahorse_perch', { fish: f });
          return;
        }
        this._pickNewWaypoint(f);
      }
      const dx = f.targetX - f.x;
      const dy = f.targetY - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx = lerp(f.vx, (dx / d) * f.species.speed, dt * 2.2);
      f.vy = lerp(f.vy, (dy / d) * f.species.speed * 0.85 + Math.sin(this.env.time * 2.2 + f.patternSeed) * 6, dt * 2.2);
    }

    f.x = clamp(f.x + f.vx * dt, 30, w - 30);
    f.y = clamp(f.y + f.vy * dt, topY + 20, floorY);
    if (f.vx > 5) f.facing = 1;
    else if (f.vx < -5) f.facing = -1;
    f.visualFacing = lerp(f.visualFacing ?? f.facing, f.facing, clamp(dt * 6, 0, 1));
    f.swimPhase += dt * 4.5;
  }

  _stepShrimp(f, dt, topY, w) {
    const floorY = this.env.getFloorY(f.x) - 10;
    const marginX = Math.max(60, w * 0.07);

    // Detect approaching big predators -> lightning backward tail-flick escape!
    let threat = null;
    if (this.predationEnabled) {
      for (const other of this.fishes) {
        if (!other.alive || other.id === f.id) continue;
        if (this._canEat(other, f) && dist(f.x, f.y, other.x, other.y) < 120) {
          threat = other;
          break;
        }
      }
    }

    if (threat || f.startleTimer > 0) {
      f.state = 'fleeing';
      if (threat) {
        const ang = Math.atan2(f.y - threat.y, f.x - threat.x);
        f.vx = lerp(f.vx, Math.cos(ang) * f.species.maxSpeed, dt * 7);
        f.vy = lerp(f.vy, Math.sin(ang) * f.species.maxSpeed * 0.7 - 35, dt * 7);
      }
    } else {
      const food = this._findAppetizingFood(f, 180);
      const rem = !food ? this._findNearbyRemains(f, 360) : null;
      if (food) {
        f.state = 'foraging';
        const dx = food.x - f.x;
        const dy = food.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        f.vx = lerp(f.vx, (dx / d) * f.species.speed * 1.4, dt * 4);
        f.vy = lerp(f.vy, (dy / d) * f.species.speed * 1.3, dt * 4);
        if (d < f.currentSize + food.radius + 6) this._consumeFood(f, food);
      } else if (rem) {
        f.state = 'scavenging';
        const dx = rem.x - f.x;
        const dy = rem.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        f.vx = lerp(f.vx, (dx / d) * f.species.speed * 1.35, dt * 4);
        f.vy = lerp(f.vy, (dy / d) * f.species.speed * 1.3, dt * 4);
        if (d < f.currentSize + rem.radius + 7 && f.biteTimer <= 0) this._nibbleRemains(f, rem);
      } else {
        // Scurry over sand, rocks & driftwood grazing biofilm, with cute swimming hops!
        f.state = 'cruising';
        f.waypointTimer -= dt;
        if (Math.abs(f.x - f.targetX) < 24 || f.waypointTimer <= 0) {
          f.targetX = rand(marginX, w - marginX);
          // Occasionally hop up onto driftwood or rock level!
          f.targetY = Math.random() < 0.28 ? this.env.getFloorY(f.targetX) - rand(28, 85) : this.env.getFloorY(f.targetX) - 10;
          f.waypointTimer = rand(3.5, 7.5);
        }
        const dx = f.targetX - f.x;
        const dy = f.targetY - f.y;
        const d = Math.hypot(dx, dy) || 1;
        f.vx = lerp(f.vx, (dx / d) * f.species.speed * 0.85, dt * 3);
        f.vy = lerp(f.vy, (dy / d) * f.species.speed * 0.85, dt * 3);
      }
    }

    // Fast natural shrimp breeding if colony has room under species cap
    const shrimpCap = f.species.maxNatural || 10;
    if (
      f.stage === 'adult' &&
      f.breedCooldown <= 0 &&
      f.hunger < 55 &&
      this.countSpecies('cherry_shrimp') < shrimpCap &&
      this.fishes.length < this.maxFish - 4 &&
      Math.random() < dt * 0.08
    ) {
      const mate = this._findMate(f);
      if (mate) {
        this._layEggs(f, mate);
        f.breedCooldown = f.species.breedCooldown;
        mate.breedCooldown = f.species.breedCooldown;
      }
    }

    f.x = clamp(f.x + f.vx * dt, 22, w - 22);
    f.y = clamp(f.y + f.vy * dt, topY + 24, floorY + 2);
    if (f.vx > 6) f.facing = 1;
    else if (f.vx < -6) f.facing = -1;
    f.visualFacing = lerp(f.visualFacing ?? f.facing, f.facing, clamp(dt * 8, 0, 1));
    f.pitchAngle = lerp(f.pitchAngle, clamp(f.vy * 0.008, -0.35, 0.35), dt * 6);
    f.swimPhase += dt * (6 + Math.hypot(f.vx, f.vy) * 0.14);
  }

  _stepSnail(f, dt, topY, w) {
    const floorY = this.env.getFloorY(f.x) - 8;
    const marginX = 42;

    // Fun real Mystery Snail behavior: "Parasnailing" — gently drifting down from high glass!
    if (f.snailParachuting) {
      f.state = 'parachuting';
      f.vx = Math.sin(this.env.time * 1.4 + f.patternSeed) * 8;
      f.vy = 22;
      f.x = clamp(f.x + f.vx * dt, marginX, w - marginX);
      f.y += f.vy * dt;
      if (f.y >= floorY) {
        f.y = floorY;
        f.snailParachuting = false;
        f.snailClimbing = false;
        f.specialTimer = rand(25, 45);
      }
      f.swimPhase += dt * 2.2;
      return;
    }

    // Actively seek fallen reef remains OR algae spots on front glass!
    const rem = this._findNearbyRemains(f, 260);
    let algaeTarget = null;
    if (!rem && this.env.algaeSpots.length > 0) {
      let bestD = Infinity;
      for (const s of this.env.algaeSpots) {
        const d = dist(f.x, f.y, s.x, s.y);
        if (d < bestD) { bestD = d; algaeTarget = s; }
      }
    }

    if (rem) {
      f.snailClimbing = false;
      f.state = 'scavenging';
      const dx = rem.x - f.x;
      const dy = rem.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx = (dx / d) * f.species.speed * 1.15;
      f.vy = (dy / d) * f.species.speed * 1.15;
      if (d < f.currentSize + rem.radius + 6 && f.biteTimer <= 0) {
        this._nibbleRemains(f, rem);
      }
    } else if (algaeTarget) {
      f.snailClimbing = true;
      f.state = 'climbing';
      const dx = algaeTarget.x - f.x;
      const dy = algaeTarget.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx = (dx / d) * f.species.speed;
      f.vy = (dy / d) * f.species.speed;
    } else if (f.snailClimbing) {
      f.state = 'climbing';
      if (dist(f.x, f.y, f.targetX, f.targetY) < 26 || f.waypointTimer <= 0) {
        // Occasionally parasnail back to sand if high up!
        if (f.y < this.env.height * 0.48 && Math.random() < 0.35) {
          f.snailParachuting = true;
          return;
        }
        f.targetX = rand(marginX, w - marginX);
        f.targetY = rand(topY + 45, floorY);
        f.waypointTimer = rand(10, 18);
      }
      f.waypointTimer -= dt;
      const dx = f.targetX - f.x;
      const dy = f.targetY - f.y;
      const d = Math.hypot(dx, dy) || 1;
      f.vx = (dx / d) * f.species.speed * 0.85;
      f.vy = (dy / d) * f.species.speed * 0.85;
    } else {
      f.state = 'walking';
      if (Math.abs(f.x - f.targetX) < 24 || f.waypointTimer <= 0) {
        f.targetX = rand(marginX, w - marginX);
        f.waypointTimer = rand(10, 18);
        if (Math.random() < 0.45) f.snailClimbing = true;
      }
      f.waypointTimer -= dt;
      f.vx = Math.sign(f.targetX - f.x) * f.species.speed * 0.8;
      f.vy = (floorY - f.y) * 2.5;
    }

    f.x = clamp(f.x + f.vx * dt, marginX, w - marginX);
    f.y = clamp(f.y + f.vy * dt, topY + 28, floorY + 2);
    if (Math.abs(f.vx) > 2) f.facing = f.vx >= 0 ? 1 : -1;
    f.swimPhase += dt * 2.4;
  }

  _stepHermitCrab(f, dt, w) {
    const floorY = this.env.getFloorY(f.x) - 10;
    const marginX = 56;

    // Duck inside spiral shell when startled or when a shark/ray glides right overhead!
    let bigNearby = false;
    for (const other of this.fishes) {
      if (!other.alive || other.id === f.id) continue;
      if (other.currentSize > 34 && dist(f.x, f.y, other.x, other.y) < 110) {
        bigNearby = true;
        break;
      }
    }

    if (f.startleTimer > 0 || bigNearby) {
      f.state = 'hiding_shell';
      f.vx *= Math.pow(0.1, dt);
      f.vy = (floorY - f.y) * 4;
      f.y = clamp(f.y + f.vy * dt, this.env.waterSurfaceY + 30, floorY + 2);
      return;
    }

    const rem = this._findNearbyRemains(f, 340);
    const food = !rem ? this._findAppetizingFood(f, 200) : null;
    if (rem) {
      f.state = 'scavenging';
      const dx = rem.x - f.x;
      f.vx = lerp(f.vx, Math.sign(dx) * f.species.speed * 1.35, dt * 4);
      if (Math.abs(dx) < f.currentSize + rem.radius + 8 && Math.abs(f.y - rem.y) < 35 && f.biteTimer <= 0) {
        this._nibbleRemains(f, rem);
      }
    } else if (food && food.settled) {
      f.state = 'foraging';
      const dx = food.x - f.x;
      f.vx = lerp(f.vx, Math.sign(dx) * f.species.speed * 1.25, dt * 4);
      if (dist(f.x, f.y, food.x, food.y) < f.currentSize + food.radius + 8) {
        this._consumeFood(f, food);
      }
    } else {
      f.state = 'walking';
      f.waypointTimer -= dt;
      if (Math.abs(f.x - f.targetX) < 28 || f.waypointTimer <= 0) {
        f.targetX = rand(marginX, w - marginX);
        f.waypointTimer = rand(6, 14);
      }
      f.vx = lerp(f.vx, Math.sign(f.targetX - f.x) * f.species.speed, dt * 3);
    }

    f.x = clamp(f.x + f.vx * dt, marginX, w - marginX);
    f.y = clamp(lerp(f.y, floorY, dt * 6), this.env.waterSurfaceY + 30, floorY + 2);
    if (Math.abs(f.vx) > 3) f.facing = f.vx >= 0 ? 1 : -1;
    f.visualFacing = lerp(f.visualFacing ?? f.facing, f.facing, clamp(dt * 8, 0, 1));
    f.walkPhase += dt * Math.abs(f.vx) * 0.35;
    f.swimPhase += dt * 3.5;
  }

  _canEat(predator, prey) {
    if (predator.id === prey.id) return false;
    if (prey.state === 'dying' || prey.state === 'hiding_shell' || prey.state === 'puffed') return false;
    const bs = prey.species.bodyStyle;
    // Symbiotic Cleaner Wrasse & large/armored reef species are NEVER hunted!
    if (
      bs === 'jelly' || bs === 'snail' || bs === 'axolotl' || bs === 'turtle' ||
      bs === 'ray' || bs === 'shark' || bs === 'crab' || bs === 'eel' ||
      bs === 'octopus' || bs === 'puffer' || bs === 'wrasse'
    ) return false;
    // Spotted Eagle Rays, Reef Octopuses & Puffers love hunting live Cherry Shrimp on the sand bed!
    if (predator.species.bodyStyle === 'ray' || predator.species.bodyStyle === 'octopus' || predator.species.bodyStyle === 'puffer') {
      return bs === 'shrimp';
    }
    if (predator.species.predatorTier >= 2.5) {
      return prey.species.predatorTier < 1.2 && prey.currentSize < predator.currentSize * 0.62;
    }
    if (predator.species.predatorTier >= 1.5) {
      return (prey.stage === 'fry' || bs === 'shrimp') && prey.speciesId !== predator.speciesId;
    }
    return false;
  }

  _findNearestPrey(predator) {
    let best = null;
    let bestD = 360;
    for (const other of this.fishes) {
      if (!other.alive || !this._canEat(predator, other)) continue;
      // Prey tucked inside kelp/anemone shelter are much harder for predators to spot!
      const effectiveRange = this._isInShelter(other) ? 95 : bestD;
      const d = dist(predator.x, predator.y, other.x, other.y);
      if (d < effectiveRange && d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  _findMate(fish) {
    let best = null;
    let bestD = 280;
    for (const other of this.fishes) {
      if (
        !other.alive ||
        other.id === fish.id ||
        other.speciesId !== fish.speciesId ||
        other.stage !== 'adult' ||
        other.state !== 'cruising' ||
        other.hunger >= 55 ||
        other.breedCooldown > 0
      ) {
        continue;
      }
      const d = dist(fish.x, fish.y, other.x, other.y);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  _layEggs(parentA, parentB) {
    const sp = parentA.species;
    const count = randInt(sp.clutchSize[0], sp.clutchSize[1]);
    const mx = (parentA.x + parentB.x) * 0.5;
    const my = Math.min(this.env.getFloorY(mx) - 10, (parentA.y + parentB.y) * 0.5 + 12);

    for (let i = 0; i < count; i++) {
      if (this.eggs.length >= 24) break;
      const mutation = rollMutation(parentA, parentB, this.breederBoost);
      this.eggs.push({
        id: nextId('egg'),
        speciesId: sp.id,
        parentIds: [parentA.id, parentB.id],
        parentNames: [parentA.name, parentB.name],
        x: clamp(mx + rand(-18, 18), 28, this.env.width - 28),
        y: clamp(my + rand(-8, 10), this.env.waterSurfaceY + 40, this.env.height - 70),
        radius: 4.5,
        color: mutation === 'golden' ? '#fde047' : mutation === 'luminous' ? '#38bdf8' : sp.palette.fin,
        age: 0,
        hatchTime: rand(16, 22),
        progress: 0,
        wobble: rand(0, TAU),
        hueShift: clamp((parentA.hueShift + parentB.hueShift) * 0.5 + rand(-6, 6), -26, 26),
        sizeGene: clamp((parentA.sizeGene + parentB.sizeGene) * 0.5 + rand(-0.05, 0.05), 0.85, 1.2),
        mutation,
        generation: Math.max(parentA.generation, parentB.generation) + 1,
      });
    }

    parentA.offspringCount += count;
    parentB.offspringCount += count;
    this.addParticleBurst(mx, my, '#fde68a', 8, 'sparkle');
    this.emit('eggs_laid', { parentA, parentB, count });
  }
}
