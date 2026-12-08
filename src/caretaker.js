// AURA — Autonomous AI Aquarium Caretaker
// Monitors hunger, predator satiation, algae/clarity, oxygen, and species balance,
// deploying visible feeding ripples, a magnetic glass scrubber, and rescue beams.

import { SPECIES, SPECIES_LIST } from './species.js';
import { clamp, dist, formatTimeClock, pick, rand } from './utils.js';

export class AICaretaker {
  constructor(env, ecosystem, onAction = null) {
    this.env = env;
    this.ecosystem = ecosystem;
    this.onAction = onAction || (() => {});

    // User-toggleable autonomous capabilities & personality
    this.enabled = true;
    this.personality = 'zen'; // 'zen' | 'naturalist' | 'breeder'
    this.autoFeed = true;
    this.autoClean = true;
    this.autoBalance = true;
    this.predatorCare = true;

    // Timers & cooldowns
    this.thinkTimer = 1.5;
    this.feedCooldown = 6;
    this.cleanCooldown = 10;
    this.balanceCooldown = 14;

    // Status & activity journal
    this.status = 'Observing';
    this.currentThought = 'Watching over Aurelia Reef — all vitals serene.';
    this.logs = [];
    this.actionsTaken = 0;

    // Visual autonomous tools rendered directly in the tank
    this.cleaner = {
      active: false,
      x: 40,
      y: 90,
      targetX: 40,
      targetY: 90,
      speed: 225,
      sweepsRemaining: 0,
    };
    this.feederEffect = null; // { x, timer, duration }
    this.rescueBeam = null; // { x, y, timer, duration }
    this.diverCooldown = 14; // Diver visits promptly and frequently like a real public aquarium!
    this.diver = {
      active: false,
      x: 400,
      y: 20,
      targetX: 600,
      targetY: 320,
      facing: 1,
      tilt: 0,
      phase: 'entering', // entering | feeding | cleaning | waving | exiting
      phaseTimer: 0,
      bubbleTimer: 0,
      feedDropsLeft: 0,
      cleanPassesLeft: 0,
    };

    this.log('AURA Caretaker online. Monitoring water clarity, nutrition, and reef harmony.');
  }

  dispatchDiver(manual = false) {
    if (this.diver.active) return;
    const w = this.env.width;
    const startX = rand(w * 0.25, w * 0.75);
    this.diver.active = true;
    this.diver.x = startX;
    this.diver.y = this.env.waterSurfaceY - 22;
    this.diver.targetX = w * 0.5 + rand(-240, 240);
    this.diver.targetY = this.env.height * 0.44;
    this.diver.facing = this.diver.targetX >= startX ? 1 : -1;
    this.diver.phase = 'entering';
    this.diver.phaseTimer = 4.0;
    this.diver.feedDropsLeft = 3;
    this.diver.cleanPassesLeft = Math.max(2, Math.min(5, this.env.algaeSpots.length));
    this.env.addRipple(startX, 1.25);
    this.status = 'Scuba Diver Visit';
    this.actionsTaken++;
    this.log(
      manual
        ? 'Scuba Diver entering the exhibit for hand-feeding & glass care!'
        : 'Scheduled Public Aquarium Dive Show — Scuba Diver entering the reef!',
      'diver'
    );
  }

  log(message, kind = 'info') {
    const entry = {
      time: formatTimeClock(new Date()),
      message,
      kind,
    };
    this.logs.unshift(entry);
    if (this.logs.length > 24) this.logs.pop();
    this.currentThought = message;
    this.onAction(kind, entry);
  }

  dispatchCleaner(manual = false) {
    if (this.cleaner.active) return;
    this.cleaner.active = true;
    this.cleaner.x = 32;
    this.cleaner.y = this.env.waterSurfaceY + 46;
    this.cleaner.sweepsRemaining = Math.max(4, this.env.algaeSpots.length + 2);
    this._pickNextCleanTarget();
    this.status = 'Cleaning Glass';
    this.actionsTaken++;
    this.log(
      manual
        ? 'Manual sweep requested — launching magnetic algae scrubber.'
        : `Algae reached ${Math.round(this.env.algaeLevel)}% — dispatching magnetic scrubber.`,
      'clean'
    );
  }

  dispatchFeeding(manual = false) {
    // Realistic public aquarium care: send the Scuba Diver in to hand-feed species-appropriate diets!
    if (!this.diver.active) {
      this.dispatchDiver(manual);
      return;
    }
    const w = this.env.width;
    const dropX = rand(w * 0.22, w * 0.78);
    this._dropDietBalancedMeal(dropX, this.env.waterSurfaceY + 8);
    this.feederEffect = { x: dropX, timer: 2.2, duration: 2.2 };
    this.feedCooldown = 14;
    this.status = 'Feeding Fish';
    this.actionsTaken++;
    this.log('Sprinkling species-tailored flakes, kelp greens, plankton & squid.', 'feed');
  }

  _dropDietBalancedMeal(x, y) {
    const fishes = this.ecosystem.fishes.filter((f) => f.alive && f.state !== 'dying');
    const needFlake = fishes.some((f) => f.species.foodPreference.includes('flake') && f.hunger > 22);
    const needKelp = fishes.some((f) => f.species.foodPreference.includes('kelp') && f.hunger > 22);
    const needPlankton = fishes.some((f) => (f.species.foodPreference.includes('plankton') || f.stage === 'fry') && f.hunger > 20);
    const needMeat = fishes.some((f) => f.species.foodPreference.includes('meat') && f.hunger > 25);

    if (needFlake) this.ecosystem.dropFood(x, y, 'flake', 5, 'caretaker');
    if (needKelp) this.ecosystem.dropFood(x + rand(-24, 24), y, 'kelp', 3, 'caretaker');
    if (needPlankton) this.ecosystem.dropFood(x + rand(-20, 20), y + 10, 'plankton', 7, 'caretaker');
    if (needMeat) this.ecosystem.dropFood(x + rand(-22, 22), y, 'meat', 3, 'caretaker');
    if (!needFlake && !needKelp && !needPlankton && !needMeat) {
      this.ecosystem.dropFood(x, y, 'flake', 4, 'caretaker');
      this.ecosystem.dropFood(x, y, 'kelp', 2, 'caretaker');
    }
  }

  _pickNextCleanTarget() {
    if (this.env.algaeSpots.length > 0) {
      // Pick closest algae spot for natural sweeping motion
      let nearest = this.env.algaeSpots[0];
      let bestD = Infinity;
      for (const s of this.env.algaeSpots) {
        const d = dist(this.cleaner.x, this.cleaner.y, s.x, s.y);
        if (d < bestD) {
          bestD = d;
          nearest = s;
        }
      }
      this.cleaner.targetX = nearest.x;
      this.cleaner.targetY = nearest.y;
    } else {
      // Final polish pass across glass
      this.cleaner.targetX = rand(70, this.env.width - 70);
      this.cleaner.targetY = rand(this.env.waterSurfaceY + 60, this.env.height - 95);
    }
  }

  update(dt, selectedFishId = null) {
    // Update visual effects regardless of enabled flag so active animations finish cleanly
    if (this.feederEffect) {
      this.feederEffect.timer -= dt;
      if (this.feederEffect.timer <= 0) this.feederEffect = null;
    }
    if (this.rescueBeam) {
      this.rescueBeam.timer -= dt;
      if (this.rescueBeam.timer <= 0) this.rescueBeam = null;
    }

    // Step visiting Scuba Diver Caretaker
    if (this.diver.active) {
      this._stepDiver(dt);
    }

    // Step active magnetic glass sweeper
    if (this.cleaner.active) {
      const cl = this.cleaner;
      const dx = cl.targetX - cl.x;
      const dy = cl.targetY - cl.y;
      const d = Math.hypot(dx, dy);

      if (d > 8) {
        cl.x += (dx / d) * cl.speed * dt;
        cl.y += (dy / d) * cl.speed * dt;
      }

      // Actively scrub nearby algae & trail micro-bubbles
      const cleaned = this.env.cleanArea(cl.x, cl.y, 76, dt * 8.5);
      this.env.algaeLevel = clamp(this.env.algaeLevel - dt * 2.4, 0, 100);
      this.env.waterClarity = clamp(this.env.waterClarity + dt * 3.8, 25, 100);

      if (Math.random() < dt * 11) {
        this.env.spawnBubble(cl.x + rand(-16, 16), cl.y + rand(-8, 8), rand(1.4, 3.2));
      }
      if (cleaned > 0 && Math.random() < dt * 6) {
        this.ecosystem.addParticleBurst(cl.x, cl.y, '#7dd3fc', 2, 'sparkle');
      }

      if (d <= 14) {
        cl.sweepsRemaining--;
        if (this.env.algaeSpots.length === 0 && this.env.algaeLevel <= 5) {
          cl.active = false;
          this.cleanCooldown = 18;
          this.status = 'Observing';
          this.log('Glass spotless & water clarity restored to 99%.', 'clean_done');
        } else if (cl.sweepsRemaining <= 0 && this.env.algaeLevel < 12) {
          cl.active = false;
          this.cleanCooldown = 16;
          this.status = 'Observing';
          this.log('Cleaning cycle complete — reef sparkling.', 'clean_done');
        } else {
          this._pickNextCleanTarget();
        }
      }
    }

    if (!this.enabled) {
      this.status = 'Standby (Manual)';
      this.ecosystem.breederBoost = false;
      return;
    }

    this.ecosystem.breederBoost = this.personality === 'breeder';

    this.feedCooldown = Math.max(0, this.feedCooldown - dt);
    this.cleanCooldown = Math.max(0, this.cleanCooldown - dt);
    this.balanceCooldown = Math.max(0, this.balanceCooldown - dt);
    this.diverCooldown = Math.max(0, this.diverCooldown - dt);
    this.thinkTimer -= dt;

    if (this.thinkTimer > 0) return;
    this.thinkTimer = 1.4;

    const predThreshold = this.personality === 'naturalist' ? 76 : this.personality === 'breeder' ? 44 : 48;
    const feedThreshold = this.personality === 'naturalist' ? 54 : this.personality === 'breeder' ? 30 : 38;
    const cleanThreshold = this.personality === 'naturalist' ? 30 : 18;

    // 1. Primary Realistic Caretaker: Scuba Diver dives in frequently to hand-feed exact diets & wipe glass!
    if ((this.autoFeed || this.autoClean) && !this.diver.active && this.diverCooldown <= 0) {
      const avgHunger = this.ecosystem.getAverageHunger();
      const hungryPred = this.predatorCare && this.ecosystem.fishes.some((f) => f.species.diet === 'predator' && f.hunger > predThreshold);
      const veryHungryCount = this.ecosystem.fishes.filter((f) => f.species.diet !== 'filter' && f.hunger > feedThreshold + 10).length;
      const needsFeed = this.autoFeed && (avgHunger > feedThreshold || hungryPred || veryHungryCount >= 3);
      const needsClean = this.autoClean && (this.env.algaeLevel >= cleanThreshold || this.env.algaeSpots.length >= 6);

      if (needsFeed || needsClean) {
        this.dispatchDiver(false);
        this.diverCooldown = this.personality === 'naturalist' ? 75 : 42;
        return;
      }
    }

    // 2. Backup Predator Satiation (only if diver is resting on cooldown and predator gets very hungry)
    if (this.autoFeed && this.predatorCare && !this.diver.active && this.feedCooldown <= 0 && this.ecosystem.foods.length < 3) {
      const hungryPred = this.ecosystem.fishes.find((f) => f.species.diet === 'predator' && f.hunger > predThreshold + 14);
      if (hungryPred) {
        this.ecosystem.dropFood(hungryPred.x, this.env.waterSurfaceY + 8, 'meat', 2, 'caretaker');
        this.feederEffect = { x: hungryPred.x, timer: 2.0, duration: 2.0 };
        this.feedCooldown = 18;
        this.status = 'Feeding Predator';
        this.actionsTaken++;
        this.log(`Dropped fresh squid chunks for hungry ${hungryPred.name} (${hungryPred.species.name}).`, 'feed');
        return;
      }
    }

    // 3. Oxygen Boost if dissolved oxygen dips
    if (this.autoClean && !this.cleaner.active && !this.diver.active && this.cleanCooldown <= 0) {
      if (this.env.oxygenLevel < 80) {
        this.env.triggerOxygenSurge();
        this.cleanCooldown = 16;
        this.status = 'Oxygenating';
        this.actionsTaken++;
        this.log('Dissolved oxygen dipped — boosting aerator micro-bubble stream.', 'oxygen');
        return;
      }
    }

    // 4. Ecosystem Population & Biodiversity Balancing across all 12 breeds!
    if (this.autoBalance && this.balanceCooldown <= 0) {
      const fishes = this.ecosystem.fishes.filter((f) => f.alive && f.state !== 'dying');
      const counts = {};
      for (const sp of SPECIES_LIST) counts[sp.id] = 0;
      for (const f of fishes) counts[f.speciesId] = (counts[f.speciesId] || 0) + 1;

      const isCurator = this.personality === 'curator';
      const isNaturalist = this.personality === 'naturalist';

      // 4a. In Wild Naturalist mode, let natural Circle of Life handle overcrowding instead of manually rehoming!
      if (!isNaturalist) {
        let crowdedSpecies = null;
        let worstExcess = 0;
        for (const sp of SPECIES_LIST) {
          const cap = (sp.maxNatural || 6) + (isCurator ? 0 : 2);
          const excess = (counts[sp.id] || 0) - cap;
          if (excess > worstExcess) {
            worstExcess = excess;
            crowdedSpecies = sp.id;
          }
        }
        if (crowdedSpecies) {
          const removed = this.ecosystem.rehomeOneOfSpecies(crowdedSpecies, selectedFishId);
          if (removed) {
            this.balanceCooldown = isCurator ? 5 : 8;
            this.status = 'Balancing Diversity';
            this.actionsTaken++;
            this.log(
              `${SPECIES[crowdedSpecies].name} crowded (${counts[crowdedSpecies]}) — rehomed ${removed.name} to keep reef diverse.`,
              'balance'
            );
            return;
          }
        }
      }

      // 4b. Reef Curator (and general anti-extinction protection): reintroduce missing species for rich 12-breed diversity!
      const missingSpecies = SPECIES_LIST.filter((sp) => (counts[sp.id] || 0) === 0);
      if (missingSpecies.length > 0 && fishes.length < this.ecosystem.maxFish - 2) {
        // Reef Curator actively restores ANY missing breed; other modes rescue core schoolers/cleaners first
        const targetSp = isCurator
          ? pick(missingSpecies)
          : missingSpecies.find((s) => s.id === 'neon_tetra' || s.id === 'cory_catfish' || s.id === 'cherry_shrimp') ||
            (fishes.length < 14 ? pick(missingSpecies) : null);

        if (targetSp) {
          const rx = rand(this.env.width * 0.22, this.env.width * 0.78);
          const ry = this.env.waterSurfaceY + 100;
          const addCount = targetSp.id === 'neon_tetra' || targetSp.id === 'cherry_shrimp' ? 2 : 1;
          for (let k = 0; k < addCount; k++) {
            this.ecosystem.spawnFish(targetSp.id, rx + (k - 0.5) * 18, ry, { stage: 'juvenile', age: 45 });
          }
          this.rescueBeam = { x: rx, y: ry + 24, timer: 2.6, duration: 2.6 };
          this.balanceCooldown = isCurator ? 14 : 26;
          this.status = 'Curating Diversity';
          this.actionsTaken++;
          this.log(
            `Biodiversity rescue: introduced ${addCount} juvenile ${targetSp.name}${addCount > 1 ? 's' : ''} (${SPECIES_LIST.length - missingSpecies.length + 1}/${SPECIES_LIST.length} breeds).`,
            'balance'
          );
          return;
        }
      }

      // Ensure Neon Tetra school stays lively
      if ((counts.neon_tetra || 0) > 0 && (counts.neon_tetra || 0) < 3 && fishes.length < this.ecosystem.maxFish - 2) {
        const rx = rand(this.env.width * 0.25, this.env.width * 0.75);
        const ry = this.env.waterSurfaceY + 95;
        this.ecosystem.spawnFish('neon_tetra', rx - 14, ry, { stage: 'juvenile', age: 45 });
        this.ecosystem.spawnFish('neon_tetra', rx + 14, ry + 10, { stage: 'juvenile', age: 45 });
        this.rescueBeam = { x: rx, y: ry + 20, timer: 2.6, duration: 2.6 };
        this.balanceCooldown = 28;
        this.status = 'Restocking School';
        this.actionsTaken++;
        this.log('Neon Tetra school grew small — gently introducing 2 juvenile Tetras.', 'balance');
        return;
      }
    }

    if (!this.cleaner.active && !this.diver.active) {
      this.status = 'Observing';
    }
  }

  _stepDiver(dt) {
    const dv = this.diver;
    const w = this.env.width;
    const h = this.env.height;
    const spd = dv.phase === 'waving' ? 28 : 118;

    // Rhythmic rising scuba regulator bubbles!
    dv.bubbleTimer -= dt;
    if (dv.bubbleTimer <= 0) {
      dv.bubbleTimer = rand(0.28, 0.55);
      const bx = dv.x + dv.facing * 46;
      const by = dv.y - 4;
      this.env.spawnBubble(bx, by, rand(2.2, 4.8));
      if (Math.random() < 0.7) this.env.spawnBubble(bx + rand(-5, 5), by - 4, rand(1.4, 3.0));
    }

    const dx = dv.targetX - dv.x;
    const dy = dv.targetY - dv.y;
    const d = Math.hypot(dx, dy);

    if (d > 10) {
      dv.x += (dx / d) * Math.min(d, spd * dt);
      dv.y += (dy / d) * Math.min(d, spd * dt);
      if (Math.abs(dx) > 12) dv.facing = dx >= 0 ? 1 : -1;
      dv.tilt = clamp(dy / Math.max(80, Math.abs(dx)) * 0.35, -0.35, 0.35);
    } else {
      dv.tilt *= Math.pow(0.2, dt);
    }

    dv.phaseTimer -= dt;

    if (dv.phase === 'entering') {
      if (d < 36 || dv.phaseTimer <= 0) {
        dv.phase = 'feeding';
        dv.phaseTimer = 6.5;
        dv.targetX = w * 0.5 + rand(-180, 180);
        dv.targetY = h * 0.42;
      }
    } else if (dv.phase === 'feeding') {
      // Hand-feed species-appropriate foods (squid for predators, kelp for turtle/cleaners, plankton for seahorse/fry, flakes for community!)
      if (dv.feedDropsLeft > 0 && dv.phaseTimer < dv.feedDropsLeft * 2.1) {
        dv.feedDropsLeft--;
        const handX = dv.x + dv.facing * 48;
        const handY = dv.y + 10;
        this._dropDietBalancedMeal(handX, handY);
        this.ecosystem.addParticleBurst(handX, handY, '#fde68a', 5, 'sparkle');
        // Glide to another spot in the panoramic reef for the next hand-feeding pass!
        const hungryTarget = this.ecosystem.fishes.find((f) => f.alive && f.hunger > 45 && f.species.diet !== 'filter');
        if (hungryTarget) {
          dv.targetX = clamp(hungryTarget.x + rand(-70, 70), 140, w - 140);
          dv.targetY = clamp(hungryTarget.y - 24, this.env.waterSurfaceY + 80, h - 220);
        } else {
          dv.targetX = clamp(w * 0.5 + rand(-340, 340), 160, w - 160);
          dv.targetY = rand(h * 0.32, h * 0.54);
        }
      }
      if (dv.phaseTimer <= 0) {
        dv.phase = 'cleaning';
        dv.phaseTimer = 7.5;
        this._pickDiverCleanTarget();
      }
    } else if (dv.phase === 'cleaning') {
      // Hand-wipe glass algae with yellow scuba sponge!
      const handX = dv.x + dv.facing * 44;
      const handY = dv.y + 10;
      const cleaned = this.env.cleanArea(handX, handY, 85, dt * 8);
      this.env.algaeLevel = clamp(this.env.algaeLevel - dt * 2.5, 0, 100);
      this.env.waterClarity = clamp(this.env.waterClarity + dt * 4.2, 25, 100);
      if (cleaned > 0 && Math.random() < dt * 6) {
        this.ecosystem.addParticleBurst(handX, handY, '#bae6fd', 2, 'sparkle');
      }
      if (d < 28) {
        dv.cleanPassesLeft--;
        if (dv.cleanPassesLeft > 0 && this.env.algaeSpots.length > 0) {
          this._pickDiverCleanTarget();
        } else {
          dv.phase = 'waving';
          dv.phaseTimer = 4.2;
          dv.targetX = w * 0.5;
          dv.targetY = h * 0.44;
        }
      } else if (dv.phaseTimer <= 0) {
        dv.phase = 'waving';
        dv.phaseTimer = 4.0;
        dv.targetX = w * 0.5;
        dv.targetY = h * 0.44;
      }
    } else if (dv.phase === 'waving') {
      // Friendly wave to aquarium visitors before ascending!
      if (dv.phaseTimer <= 0) {
        dv.phase = 'exiting';
        dv.targetX = dv.x + dv.facing * 120;
        dv.targetY = this.env.waterSurfaceY - 45;
      }
    } else if (dv.phase === 'exiting') {
      if (dv.y <= this.env.waterSurfaceY - 24) {
        dv.active = false;
        this.env.addRipple(dv.x, 1.0);
        this.diverCooldown = this.personality === 'naturalist' ? 75 : 42;
        this.status = 'Observing';
        this.log('Scuba Diver finished hand-feeding & glass care — reef sparkling!', 'clean_done');
      }
    }
  }

  _pickDiverCleanTarget() {
    if (this.env.algaeSpots.length > 0) {
      const s = this.env.algaeSpots[0];
      this.diver.targetX = clamp(s.x - this.diver.facing * 35, 120, this.env.width - 120);
      this.diver.targetY = clamp(s.y, this.env.waterSurfaceY + 80, this.env.height - 150);
    } else {
      this.diver.targetX = rand(this.env.width * 0.25, this.env.width * 0.75);
      this.diver.targetY = rand(this.env.height * 0.28, this.env.height * 0.62);
    }
  }
}
