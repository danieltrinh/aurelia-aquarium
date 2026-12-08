// Aurelia — Living Aquarium entry point, animation loop, interaction & persistence

import { AquariumEnvironment } from './environment.js';
import { Ecosystem, Fish } from './ecosystem.js';
import { AquariumRenderer } from './renderer.js';
import { AICaretaker } from './caretaker.js';
import { AmbientAudio } from './audio.js';
import { AquariumUI } from './ui.js';
import { MUTATIONS, SPECIES } from './species.js';
import { clamp } from './utils.js';

const STORAGE_KEY = 'aurelia_living_aquarium_v1';

class AureliaApp {
  constructor() {
    this.canvas = document.getElementById('aquarium-canvas');
    this.renderer = new AquariumRenderer(this.canvas);
    this.audio = new AmbientAudio();

    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.resize(w, h);

    this.env = new AquariumEnvironment(w, h);
    this.ecosystem = new Ecosystem(this.env, (type, payload) => this._handleEcosystemEvent(type, payload));
    this.caretaker = new AICaretaker(this.env, this.ecosystem, (kind, entry) => this._handleCaretakerEvent(kind, entry));

    this.pointerTool = 'feed'; // feed | tap | clean | inspect | pan
    this.selectedFood = 'flake'; // flake | kelp | plankton | meat
    this.pointerPos = { x: w * 0.5, y: h * 0.5, inside: false, down: false };
    this.panDrag = { active: false, lastX: 0, lastY: 0 };
    this.dragDecor = null;
    this.selectedFishId = null;
    this.followSelected = false;
    this.simSpeed = 1;
    this.paused = false;
    this.almanac = {}; // { [speciesId]: { mutations: string[], maxGen: number } }

    this.ui = new AquariumUI(this);

    const restored = this._loadState();
    if (!restored || this.ecosystem.fishes.length === 0) {
      this.ecosystem.populateStarterTank();
    }
    for (const f of this.ecosystem.fishes) this.recordAlmanac(f);
    this.audio.setRain(this.env.weatherMode === 'rain');
    this.ui.syncControlsFromState();
    this.ui.update(performance.now());

    this._bindInputs();
    this.lastFrameTime = performance.now();
    this.uiTickTimer = 0;
    this.saveTimer = 0;

    requestAnimationFrame((now) => this._loop(now));
  }

  _bindInputs() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.renderer.resize(w, h);
      this.env.rebuildLayout(w, h);
    });

    // Mouse / Touch interactions on canvas (mapped smoothly through Follow-Cam zoom)
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, this.env);
    };

    window.addEventListener('mousemove', (e) => {
      if (this.panDrag.active) {
        const dx = e.clientX - this.panDrag.lastX;
        const dy = e.clientY - this.panDrag.lastY;
        this.panDrag.lastX = e.clientX;
        this.panDrag.lastY = e.clientY;
        this.followSelected = false;
        this.renderer.exhibitStroll = false;
        this.ui.toggleStroll.checked = false;
        this.renderer.panBy(dx, dy, this.env);
        return;
      }

      const pos = getPos(e);
      if (this.dragDecor) {
        this.env.moveDecor(this.dragDecor, pos.x);
        return;
      }
      this.pointerPos.x = pos.x;
      this.pointerPos.y = pos.y;
      this.pointerPos.inside = true;
      this.pointerPos.wandActive = this.pointerTool === 'wand';
      this.ui.notifyActivity();

      if (this.pointerTool === 'wand' && Math.random() < 0.42) {
        this.ecosystem.addParticleBurst(pos.x, pos.y, '#fef08a', 1, 'sparkle');
      }

      if (this.pointerPos.down && this.pointerTool === 'clean') {
        const cleaned = this.env.cleanArea(pos.x, pos.y, 44, 0.9);
        if (cleaned > 0) {
          this.env.spawnBubble(pos.x, pos.y, 2.2);
          this.ecosystem.addParticleBurst(pos.x, pos.y, '#bae6fd', 1, 'sparkle');
        }
      }
    });

    window.addEventListener('mouseleave', () => {
      this.pointerPos.inside = false;
      this.pointerPos.down = false;
      this.panDrag.active = false;
      this.dragDecor = null;
    });

    // Smooth wheel / trackpad zoom toward cursor!
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.ui.notifyActivity();
        this.followSelected = false;
        this.renderer.exhibitStroll = false;
        this.ui.toggleStroll.checked = false;
        const rect = this.canvas.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.renderer.setZoom(this.renderer.cam.targetZoom * factor, this.env, e.clientX - rect.left, e.clientY - rect.top);
      },
      { passive: false }
    );

    this.canvas.addEventListener('pointerdown', (e) => {
      this.ui.notifyActivity();
      const pos = getPos(e);
      if (this.dragDecor) {
        this.env.moveDecor(this.dragDecor, pos.x);
        return;
      }
      this.pointerPos.x = pos.x;
      this.pointerPos.y = pos.y;
      this.pointerPos.down = true;

      // Right-click on a placed decor prop removes it; otherwise inspects a creature!
      if (e.button === 2) {
        const dec = this.env.getDecorAt(pos.x, pos.y);
        if (dec) {
          this.env.removeDecor(dec.id);
          this.ecosystem.addParticleBurst(dec.x, dec.y - 24, '#bae6fd', 6, 'sparkle');
          this.ui.showToast('Removed placed prop from reef.');
          this.saveState();
          return;
        }
        const hit = this.ecosystem.getFishAt(pos.x, pos.y);
        this.selectFish(hit ? hit.id : null);
        return;
      }

      // Grab & drag any user-placed Decor Studio prop along the sand bed when in Pan/Inspect or Decor drawer open!
      if (this.pointerTool === 'pan' || this.ui.activeDrawer === 'decor') {
        const dec = this.env.getDecorAt(pos.x, pos.y);
        if (dec) {
          this.dragDecor = dec;
          this.canvas.classList.add('cursor-grabbing');
          return;
        }
      }

      // Drag-pan when Pan tool active, middle mouse button, or Shift+drag!
      if (this.pointerTool === 'pan' || e.button === 1 || e.shiftKey) {
        this.panDrag.active = true;
        this.panDrag.lastX = e.clientX;
        this.panDrag.lastY = e.clientY;
        this.canvas.classList.add('cursor-grabbing');
        return;
      }

      if (this.pointerTool === 'inspect') {
        const hit = this.ecosystem.getFishAt(pos.x, pos.y);
        this.selectFish(hit ? hit.id : null);
      } else if (this.pointerTool === 'feed') {
        const count = this.selectedFood === 'plankton' ? 8 : this.selectedFood === 'meat' ? 2 : 3;
        this.ecosystem.dropFood(pos.x, pos.y, this.selectedFood, count, 'user');
        this.audio.playWaterPlop();
      } else if (this.pointerTool === 'tap') {
        this.ecosystem.tapGlass(pos.x, pos.y);
      } else if (this.pointerTool === 'wand') {
        this.ecosystem.addParticleBurst(pos.x, pos.y, '#fef08a', 7, 'sparkle');
        this.audio.playBubble(0.24);
      } else if (this.pointerTool === 'clean') {
        const cleaned = this.env.cleanArea(pos.x, pos.y, 50, 1.2);
        if (cleaned > 0) {
          this.audio.playBubble(0.22);
          this.ecosystem.addParticleBurst(pos.x, pos.y, '#bae6fd', 4, 'sparkle');
        }
      }
    });

    window.addEventListener('pointerup', () => {
      if (this.dragDecor) {
        this.dragDecor = null;
        this.saveState();
      }
      this.pointerPos.down = false;
      this.panDrag.active = false;
      this.canvas.classList.remove('cursor-grabbing');
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'f' || e.key === 'F') {
        this.ui.toggleFullscreen();
      } else if (e.key === 'h' || e.key === 'H') {
        this.ui.toggleForceHideHud();
      } else if (e.key === '+' || e.key === '=') {
        this.zoomStep(1.22);
      } else if (e.key === '-' || e.key === '_') {
        this.zoomStep(0.82);
      } else if (e.key === '0') {
        this.followSelected = false;
        this.renderer.exhibitStroll = false;
        this.ui.toggleStroll.checked = false;
        this.renderer.resetCamera(this.env);
      } else if (e.key === ' ') {
        e.preventDefault();
        this.paused = !this.paused;
        this.ui.showToast(this.paused ? 'Simulation paused' : 'Simulation resumed');
      } else if (e.key === 'Escape') {
        if (this.ui.hudForceHidden) {
          this.ui.toggleForceHideHud();
        }
        this.ui.closeDrawer();
        this.followSelected = false;
        this.selectFish(null);
      }
    });
  }

  zoomStep(mult) {
    this.followSelected = false;
    this.renderer.exhibitStroll = false;
    this.ui.toggleStroll.checked = false;
    this.renderer.setZoom(this.renderer.cam.targetZoom * mult, this.env);
    this.ui.notifyActivity();
  }

  _handleEcosystemEvent(type, payload) {
    if (type === 'eggs_laid') {
      const { parentA, parentB, count } = payload;
      this.audio.playChime();
      this.ui.showToast(`${parentA.name} & ${parentB.name} laid ${count} ${parentA.species.name} egg${count > 1 ? 's' : ''}!`);
      this.ui.showCaption(`${parentA.name} and ${parentB.name} just laid ${count} translucent ${parentA.species.name} eggs near the reef.`);
    } else if (type === 'egg_hatched') {
      const { fish } = payload;
      this.recordAlmanac(fish);
      this.audio.playChime();
      if (fish.mutation !== 'normal') {
        const mutLabel = MUTATIONS[fish.mutation]?.label || fish.mutation;
        this.ui.showToast(`✨ Rare ${mutLabel} ${fish.species.name} "${fish.name}" hatched!`, 'rare');
        this.ui.showCaption(`A rare ${mutLabel} ${fish.species.name} fry has hatched and is beginning to explore.`);
      } else {
        this.ui.showToast(`A baby ${fish.species.name} ("${fish.name}") hatched!`);
      }
    } else if (type === 'predation') {
      const { predator, prey } = payload;
      this.ui.showToast(`${predator.name} (${predator.species.name}) hunted ${prey.name} (${prey.species.name}).`, 'predation');
      this.ui.showCaption(`Nature's food chain in action: ${predator.name} ambushed ${prey.name} among the reef shadows.`);
    } else if (type === 'parent_defend') {
      const { parent, intruder } = payload;
      this.ui.showCaption(`Protective parent ${parent.name} (${parent.species.name}) fiercely chased ${intruder.name} away from its egg clutch.`);
    } else if (type === 'territorial_spar') {
      const { winner, loser } = payload;
      this.ui.showCaption(`Territorial display: ${winner.name} flared its silk fins and chased rival ${loser.name} across the reef.`);
    } else if (type === 'anemone_defend') {
      const { clown, intruder } = payload;
      this.ui.showCaption(`${clown.name} darted out from its sea anemone to shoo away ${intruder.name}.`);
    } else if (type === 'axolotl_gulp') {
      const { fish } = payload;
      this.ui.showCaption(`${fish.name} the Rosy Axolotl rose gracefully to the surface for a gulp of fresh air.`);
    } else if (type === 'seahorse_perch') {
      const { fish } = payload;
      this.ui.showCaption(`${fish.name} the Golden Seahorse curled its tail around a swaying kelp stalk to rest.`);
    } else if (type === 'fish_dying') {
      const { fish, cause } = payload;
      const reason =
        cause === 'overcrowding'
          ? 'from overcrowding competition'
          : cause === 'starvation'
            ? 'from hunger'
            : 'peacefully of old age';
      this.ui.showCaption(`${fish.name} (${fish.species.name}) is passing ${reason} — returning nutrients to the reef.`);
    } else if (type === 'remains_eaten') {
      const { fish, rem } = payload;
      if (rem.bitesLeft === 0) {
        this.ui.showCaption(`Circle of life: ${fish.name} (${fish.species.name}) finished recycling fallen reef nutrients.`);
      }
    } else if (type === 'turtle_graze') {
      const { fish } = payload;
      this.ui.showCaption(`${fish.name} the Green Sea Turtle grazed a fresh bite of swaying kelp.`);
    } else if (type === 'octopus_ink') {
      const { fish } = payload;
      this.ui.showCaption(`${fish.name} the Reef Octopus released a protective sepia ink cloud and jetted to cover!`);
    } else if (type === 'puffer_inflate') {
      const { fish } = payload;
      this.ui.showCaption(`${fish.name} the Porcupine Puffer inflated into a spiky defensive balloon!`);
    } else if (type === 'wrasse_groom') {
      const { wrasse, client } = payload;
      this.ui.showCaption(`Symbiotic cleaning station: ${wrasse.name} the Cleaner Wrasse groomed ${client.name} (${client.species.name})!`);
    } else if (type === 'glass_tap') {
      this.audio.playGlassTap(payload.aggressive);
    }
  }

  _handleCaretakerEvent(kind, entry) {
    if (kind === 'diver') {
      this.ui.showToast(`🤿 ${entry.message}`, 'aura');
      this.ui.showCaption('Public Aquarium Dive Show: A Scuba Diver has entered the reef to hand-feed the fish and polish the glass!');
    } else if (kind === 'clean' || kind === 'balance') {
      this.ui.showToast(`AURA: ${entry.message}`, 'aura');
    }
  }

  spawnSpeciesFromUI(speciesId) {
    const sp = SPECIES[speciesId];
    if (!sp) return;
    const isBaby = this.ui.spawnStage === 'fry';
    const count = sp.spawnCount || 1;
    let rareFound = null;
    // Spawn near the center of the user's current camera view so they see their new fish right away!
    const viewX = this.renderer.cam.x || this.env.width * 0.5;
    for (let i = 0; i < count; i++) {
      const sx = clamp(viewX + (Math.random() - 0.5) * 260, 80, this.env.width - 80);
      const fish = this.ecosystem.spawnFish(speciesId, sx, null, {
        stage: isBaby ? 'fry' : 'adult',
        age: isBaby ? 4 : undefined,
      });
      if (fish) {
        this.recordAlmanac(fish);
        if (fish.mutation !== 'normal') rareFound = fish;
      }
    }
    this.audio.playBubble(0.28);
    if (rareFound) {
      const mutLabel = MUTATIONS[rareFound.mutation]?.label || rareFound.mutation;
      this.ui.showToast(`✨ Introduced a rare ${mutLabel} ${isBaby ? 'baby ' : ''}${sp.name}!`, 'rare');
    } else {
      this.ui.showToast(`Introduced ${count > 1 ? `${count} ${isBaby ? 'baby ' : ''}${sp.name}s` : `a ${isBaby ? 'baby ' : ''}${sp.name}`}.`);
    }
    this.saveState();
  }

  recordAlmanac(fish) {
    if (!fish) return;
    if (!this.almanac[fish.speciesId]) {
      this.almanac[fish.speciesId] = { mutations: [], maxGen: 0 };
    }
    const entry = this.almanac[fish.speciesId];
    if (!entry.mutations.includes(fish.mutation)) {
      entry.mutations.push(fish.mutation);
    }
    if ((fish.generation || 1) > entry.maxGen) {
      entry.maxGen = fish.generation || 1;
    }
  }

  addDecorFromUI(kind) {
    const viewX = this.renderer.cam.x || this.env.width * 0.5;
    // Smart horizontal spacing so placing multiple props spreads them nicely across the visible sand bed
    let placeX = viewX;
    const offsets = [0, -170, 170, -320, 320, -90, 90, -460, 460];
    for (const off of offsets) {
      const candidate = clamp(viewX + off, 110, this.env.width - 110);
      const tooClose = this.env.decorItems.some((d) => Math.abs(d.x - candidate) < 115);
      if (!tooClose) {
        placeX = candidate;
        break;
      }
    }
    const item = this.env.addDecor(kind, placeX);
    this.ecosystem.addParticleBurst(item.x, item.y - 26, '#fde68a', 7, 'sparkle');
    this.audio.playWaterPlop();
    const names = {
      treasure_chest: 'Bubbling Treasure Chest',
      stone_lantern: 'Mossy Stone Lantern',
      shipwreck: 'Sunken Ship Bow',
      crystal_cluster: 'Bioluminescent Crystals',
      anemone: 'Living Sea Anemone',
    };
    this.ui.showToast(`Placed ${names[kind] || kind} on the reef floor!`);
    this.saveState();
  }

  triggerOceanEventFromUI(kind) {
    const chosen = this.env.triggerOceanEvent(kind);
    this.audio.playChime();
    const captions = {
      whale: 'A distant Humpback Whale silhouette is gliding serenely past the deep reef wall...',
      bloom: 'Bioluminescent Plankton Bloom! Electric sapphire sparks sweep across the water.',
      spawning: 'Coral Spawning Night — anemones and sea fans are releasing glowing pearl spores.',
    };
    this.ui.showCaption(captions[chosen] || 'A rare ocean phenomenon is unfolding.');
  }

  trimPlantsFromUI() {
    const trimmed = this.env.trimOvergrownPlants();
    this.audio.playBubble(0.28);
    if (trimmed > 0) {
      this.ui.showToast(`Trimmed ${trimmed} overgrown aquatic plant${trimmed > 1 ? 's' : ''}.`);
    } else {
      this.ui.showToast('Aquatic plants are already neatly sculpted!');
    }
  }

  clearDecorFromUI() {
    this.env.decorItems = [];
    this.ui.showToast('Cleared placed Decor Studio props.');
    this.saveState();
  }

  takePhotoSnapshot() {
    this.audio.playShutter();
    if (this.ui.photoFlash) {
      this.ui.photoFlash.classList.add('flashing');
      requestAnimationFrame(() => {
        setTimeout(() => this.ui.photoFlash.classList.remove('flashing'), 60);
      });
    }
    // Render crisp HUD-free canvas frame and trigger PNG postcard download
    this.renderer.render(
      this.env,
      this.ecosystem,
      this.caretaker,
      null,
      'flake',
      { x: 0, y: 0, inside: false, down: false },
      this.followSelected ? this.getSelectedFish() : null
    );
    try {
      const link = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      link.download = `aurelia-aquarium-${stamp}.png`;
      link.href = this.canvas.toDataURL('image/png');
      link.click();
      this.ui.showToast('📸 Saved high-res aquarium postcard PNG!');
    } catch {
      this.ui.showToast('Snapshot captured!');
    }
  }

  triggerCourtshipForSelected() {
    if (!this.selectedFishId) return;
    const res = this.ecosystem.triggerCourtship(this.selectedFishId);
    if (res.ok) {
      this.audio.playChime();
      this.ui.showToast(`♥ ${res.fish.name} & ${res.mate.name} began a courtship dance!`);
      this.ui.showCaption(`Courtship lure: ${res.fish.name} and ${res.mate.name} (${res.fish.species.name}) are swirling in a romantic dance.`);
    } else {
      this.ui.showToast(res.reason);
    }
  }

  applyExhibitPreset(presetId) {
    this.followSelected = false;
    this.selectFish(null);
    this.env.decorItems = [];
    this.env.algaeLevel = 4;
    this.env.waterClarity = 98;
    this.env.algaeSpots = [];
    const mid = this.env.width * 0.5;

    if (presetId === 'zen') {
      this.env.biomeTheme = 'zen';
      this.env.lightingMode = 'golden';
      this.env.weatherMode = 'sakura';
      this.env.waveMaker = false;
      this.env.addDecor('stone_lantern', mid - 260);
      this.env.addDecor('stone_lantern', mid + 280);
      this.caretaker.personality = 'zen';
    } else if (presetId === 'abyss') {
      this.env.biomeTheme = 'abyss';
      this.env.lightingMode = 'midnight';
      this.env.weatherMode = 'calm';
      this.env.waveMaker = false;
      this.env.addDecor('crystal_cluster', mid - 240);
      this.env.addDecor('crystal_cluster', mid + 220);
      this.env.addDecor('shipwreck', mid + 460);
      this.caretaker.personality = 'breeder';
    } else if (presetId === 'predator') {
      this.env.biomeTheme = 'reef';
      this.env.lightingMode = 'auto';
      this.env.weatherMode = 'calm';
      this.env.waveMaker = true;
      this.env.addDecor('shipwreck', mid - 320);
      this.env.addDecor('treasure_chest', mid + 240);
      this.caretaker.personality = 'naturalist';
    } else {
      this.env.biomeTheme = 'kelp';
      this.env.lightingMode = 'auto';
      this.env.weatherMode = 'calm';
      this.env.waveMaker = false;
      this.env.addDecor('treasure_chest', mid + 180);
      this.env.addDecor('stone_lantern', mid - 310);
      this.caretaker.personality = 'curator';
    }

    this.ecosystem.populatePreset(presetId);
    for (const f of this.ecosystem.fishes) this.recordAlmanac(f);
    this.audio.setRain(this.env.weatherMode === 'rain');
    this.ui.syncControlsFromState();
    this.audio.playChime();
    const titles = {
      monterey: 'Monterey Grand Reef',
      zen: 'Zen Koi & Axolotl Garden',
      abyss: 'Bioluminescent Midnight Abyss',
      predator: 'Predator & Baitball Ocean',
    };
    this.ui.showToast(`Loaded exhibit preset: ${titles[presetId] || presetId}`, 'aura');
    this.saveState();
  }

  exportTankJSON() {
    this.saveState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `aurelia-reef-backup-${stamp}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.ui.showToast('Exported aquarium snapshot JSON!');
    } catch {
      this.ui.showToast('Could not export backup.');
    }
  }

  importTankJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.fishes)) {
          this.ui.showToast('Invalid Aurelia backup file.');
          return;
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        this._loadState();
        this.audio.setRain(this.env.weatherMode === 'rain');
        this.ui.syncControlsFromState();
        this.ui.showToast(`Restored aquarium snapshot (${this.ecosystem.fishes.length} creatures)!`, 'aura');
      } catch {
        this.ui.showToast('Failed to parse backup JSON.');
      }
    };
    reader.readAsText(file);
  }

  rehomeSpeciesFromUI(speciesId) {
    const sp = SPECIES[speciesId];
    if (!sp) return;
    const removed = this.ecosystem.rehomeOneOfSpecies(speciesId, this.selectedFishId);
    if (removed) {
      this.audio.playBubble(0.2);
      this.ui.showToast(`Rehomed ${removed.name} (${sp.name}) to a sister reef.`);
      this.saveState();
    }
  }

  rehomeSelectedFish() {
    if (!this.selectedFishId) return;
    const removed = this.ecosystem.rehomeFishById(this.selectedFishId);
    if (removed) {
      this.followSelected = false;
      this.selectFish(null);
      this.audio.playBubble(0.22);
      this.ui.showToast(`Rehomed ${removed.name} (${removed.species.name}) to a sister reef.`);
      this.saveState();
    }
  }

  balanceTankFromUI() {
    const count = this.ecosystem.balanceOvercrowdedSpecies(this.selectedFishId);
    if (count > 0) {
      this.audio.playChime();
      this.ui.showToast(`Balanced reef — gently rehomed ${count} excess creature${count > 1 ? 's' : ''}.`, 'aura');
      this.caretaker.log(`Manual reef balance: rehomed ${count} overcrowded fish to sister reef.`, 'balance');
      this.saveState();
    } else {
      this.ui.showToast('Your aquarium species are already nicely balanced!');
    }
  }

  selectFish(fishId) {
    this.selectedFishId = fishId;
    if (!fishId) this.followSelected = false;
    if (fishId) this.ui.notifyActivity();
  }

  getSelectedFish() {
    if (!this.selectedFishId) return null;
    const found = this.ecosystem.fishes.find((f) => f.id === this.selectedFishId);
    if (!found) this.selectedFishId = null;
    return found || null;
  }

  saveState() {
    try {
      const data = {
        version: 1,
        lightingMode: this.env.lightingMode,
        biomeTheme: this.env.biomeTheme,
        weatherMode: this.env.weatherMode,
        waveMaker: this.env.waveMaker,
        musicEnabled: this.audio.musicEnabled,
        cycleHour: this.env.cycleHour,
        algaeLevel: this.env.algaeLevel,
        waterClarity: this.env.waterClarity,
        simSpeed: this.simSpeed,
        predationEnabled: this.ecosystem.predationEnabled,
        circleOfLife: this.ecosystem.circleOfLife,
        naturalLifespan: this.ecosystem.naturalLifespan,
        stats: this.ecosystem.stats,
        almanac: this.almanac,
        decorItems: this.env.decorItems.map((d) => ({ kind: d.kind, x: Math.round(d.x), scale: d.scale })),
        showClock: this.ui.showClock,
        toastsEnabled: this.ui.toastsEnabled,
        captionsEnabled: this.ui.captionsEnabled,
        notificationsMuted: this.ui.notificationsMuted,
        showIntentionCues: this.renderer.showIntentionCues,
        selectedFood: this.selectedFood,
        exhibitStroll: this.renderer.exhibitStroll,
        caretaker: {
          enabled: this.caretaker.enabled,
          personality: this.caretaker.personality,
          autoFeed: this.caretaker.autoFeed,
          autoClean: this.caretaker.autoClean,
          autoBalance: this.caretaker.autoBalance,
          predatorCare: this.caretaker.predatorCare,
          actionsTaken: this.caretaker.actionsTaken,
        },
        fishes: this.ecosystem.fishes.map((f) => f.serialize()),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota / privacy mode errors cleanly
    }
  }

  _loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.fishes)) return false;

      this.env.lightingMode = data.lightingMode || 'auto';
      this.env.biomeTheme = data.biomeTheme || 'reef';
      this.env.weatherMode = data.weatherMode || 'calm';
      this.env.waveMaker = Boolean(data.waveMaker);
      if (typeof data.musicEnabled === 'boolean') this.audio.setMusicEnabled(data.musicEnabled);
      if (typeof data.cycleHour === 'number') this.env.cycleHour = data.cycleHour;
      if (typeof data.algaeLevel === 'number') this.env.algaeLevel = clamp(data.algaeLevel, 0, 100);
      if (typeof data.waterClarity === 'number') this.env.waterClarity = clamp(data.waterClarity, 20, 100);
      if (typeof data.simSpeed === 'number') this.simSpeed = data.simSpeed;

      this.ecosystem.predationEnabled = data.predationEnabled ?? true;
      this.ecosystem.circleOfLife = data.circleOfLife ?? true;
      this.ecosystem.naturalLifespan = data.naturalLifespan ?? true;
      if (data.stats) Object.assign(this.ecosystem.stats, data.stats);
      if (data.almanac && typeof data.almanac === 'object') this.almanac = data.almanac;
      if (Array.isArray(data.decorItems)) {
        this.env.decorItems = [];
        for (const item of data.decorItems) {
          if (item && item.kind) this.env.addDecor(item.kind, item.x);
        }
      }

      this.ui.showClock = Boolean(data.showClock);
      this.ui.toastsEnabled = data.toastsEnabled ?? true;
      this.ui.captionsEnabled = data.captionsEnabled ?? true;
      this.ui.notificationsMuted = Boolean(data.notificationsMuted);
      this.renderer.showIntentionCues = data.showIntentionCues ?? true;
      if (data.selectedFood) this.selectedFood = data.selectedFood;
      this.renderer.exhibitStroll = Boolean(data.exhibitStroll);

      if (data.caretaker) {
        this.caretaker.enabled = data.caretaker.enabled ?? true;
        this.caretaker.personality = data.caretaker.personality || 'zen';
        this.caretaker.autoFeed = data.caretaker.autoFeed ?? true;
        this.caretaker.autoClean = data.caretaker.autoClean ?? true;
        this.caretaker.autoBalance = data.caretaker.autoBalance ?? true;
        this.caretaker.predatorCare = data.caretaker.predatorCare ?? true;
        this.caretaker.actionsTaken = data.caretaker.actionsTaken ?? 0;
      }

      this.ecosystem.fishes = [];
      for (const saved of data.fishes) {
        if (!SPECIES[saved.speciesId]) continue;
        const margin = Math.min(110, this.env.width * 0.12);
        const x = clamp(saved.x, margin, Math.max(margin + 20, this.env.width - margin));
        const maxFloorY = this.env.getFloorY(x) - 16;
        const y = clamp(saved.y, this.env.waterSurfaceY + 34, maxFloorY);
        const fish = new Fish(saved.speciesId, x, y, saved);
        this.ecosystem._pickNewWaypoint(fish);
        this.ecosystem.fishes.push(fish);
      }
      return this.ecosystem.fishes.length > 0;
    } catch {
      return false;
    }
  }

  resetTank() {
    localStorage.removeItem(STORAGE_KEY);
    this.ecosystem.fishes = [];
    this.ecosystem.eggs = [];
    this.ecosystem.foods = [];
    this.ecosystem.remains = [];
    this.ecosystem.particles = [];
    this.ecosystem.stats = { births: 0, predations: 0, mealsEaten: 0, rareMutations: 0, recycled: 0 };
    this.env.algaeLevel = 5;
    this.env.waterClarity = 97;
    this.env.algaeSpots = [];
    this.selectedFishId = null;
    this.ecosystem.populateStarterTank();
    this.caretaker.log('Tank reset to a fresh Aurelia starter reef.', 'info');
    this.saveState();
  }

  _loop(now) {
    const rawDt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    if (!this.paused) {
      const dt = rawDt * this.simSpeed;
      const cleanerPower = this.ecosystem.getCleanerPower();
      this.env.update(dt, this.ecosystem.fishes.length, cleanerPower);
      if (this.env.lastTriggeredEvent) {
        const ev = this.env.lastTriggeredEvent;
        this.env.lastTriggeredEvent = null;
        const captions = {
          whale: 'A distant Humpback Whale silhouette is gliding serenely past the deep reef wall...',
          bloom: 'Bioluminescent Plankton Bloom! Electric sapphire sparks sweep across the water.',
          spawning: 'Coral Spawning Night — anemones and sea fans are releasing glowing pearl spores.',
        };
        this.ui.showCaption(captions[ev]);
      }
      this.ecosystem.update(dt, this.pointerPos, this.caretaker.diver);
      this.caretaker.update(dt, this.selectedFishId);

      this.saveTimer += rawDt;
      if (this.saveTimer >= 8) {
        this.saveTimer = 0;
        this.saveState();
      }
    }

    this.renderer.render(
      this.env,
      this.ecosystem,
      this.caretaker,
      this.selectedFishId,
      this.pointerTool,
      this.pointerPos,
      this.followSelected ? this.getSelectedFish() : null
    );

    this.uiTickTimer += rawDt;
    if (this.uiTickTimer >= 0.18) {
      this.uiTickTimer = 0;
      this.ui.update(now);
    }

    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.aurelia = new AureliaApp();
});
