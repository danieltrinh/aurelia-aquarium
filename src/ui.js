// Frosted-glass HUD controller, drawers, fish inspector, toasts & screensaver auto-hide

import { MUTATIONS, SPECIES_LIST } from './species.js';
import { renderSpeciesPortrait } from './fishRenderer.js';
import { clamp, formatTimeClock } from './utils.js';

export class AquariumUI {
  constructor(app) {
    this.app = app;
    this.activeDrawer = null;
    this.hudForceHidden = false;
    this.lastActivity = performance.now();
    this.autoHideDelayMs = 5200;
    this.toastsEnabled = true;
    this.captionsEnabled = true;
    this.notificationsMuted = false;
    this.showClock = false;
    this.spawnStage = 'adult'; // 'adult' | 'fry'
    this.captionTimer = null;

    this._cacheElements();
    this._buildSpeciesGrid();
    this._bindEvents();
  }

  _cacheElements() {
    this.hudLayer = document.getElementById('hud-layer');
    this.clockEl = document.getElementById('screensaver-clock');
    this.clockTimeEl = document.getElementById('clock-time');
    this.clockSubEl = document.getElementById('clock-subtitle');
    this.toastContainer = document.getElementById('toast-container');
    this.docCaptionEl = document.getElementById('doc-caption');

    this.statFish = document.getElementById('stat-fish');
    this.statEggs = document.getElementById('stat-eggs');
    this.statClarity = document.getElementById('stat-clarity');
    this.statLighting = document.getElementById('stat-lighting');

    this.auraPill = document.getElementById('caretaker-status-pill');
    this.auraDot = document.getElementById('aura-dot');
    this.auraStatusText = document.getElementById('aura-status-text');

    this.drawerPanel = document.getElementById('drawer-panel');
    this.drawerTitle = document.getElementById('drawer-title');
    this.drawerSections = {
      species: document.getElementById('drawer-species'),
      decor: document.getElementById('drawer-decor'),
      caretaker: document.getElementById('drawer-caretaker'),
      settings: document.getElementById('drawer-settings'),
    };
    this.speciesGrid = document.getElementById('species-grid');
    this.almanacView = document.getElementById('almanac-view');
    this.almanacGrid = document.getElementById('almanac-grid');
    this.almanacProgressText = document.getElementById('almanac-progress-text');
    this.almanacBarFill = document.getElementById('almanac-bar-fill');
    this.spawnControlsBar = document.getElementById('spawn-controls-bar');
    this.speciesSubtab = 'spawn';
    this.popGraphCanvas = document.getElementById('population-graph');
    this.photoFlash = document.getElementById('photo-flash');

    // Inspector
    this.inspectorEl = document.getElementById('fish-inspector');
    this.inspectName = document.getElementById('inspect-name');
    this.inspectSpecies = document.getElementById('inspect-species');
    this.inspectMutation = document.getElementById('inspect-mutation');
    this.inspectStage = document.getElementById('inspect-stage');
    this.inspectGen = document.getElementById('inspect-gen');
    this.inspectState = document.getElementById('inspect-state');
    this.inspectOffspring = document.getElementById('inspect-offspring');
    this.inspectLineage = document.getElementById('inspect-lineage');
    this.inspectHungerBar = document.getElementById('inspect-hunger-bar');
    this.inspectMoodBar = document.getElementById('inspect-mood-bar');
    this.inspectDesc = document.getElementById('inspect-desc');
    this.plaqueRegion = document.getElementById('plaque-region');
    this.plaqueSize = document.getElementById('plaque-size');
    this.plaqueFact = document.getElementById('plaque-fact');
    this.btnFollowFish = document.getElementById('btn-follow-fish');
    this.btnCourtshipLure = document.getElementById('btn-courtship-lure');
    this.btnRehomeFish = document.getElementById('btn-rehome-fish');
    this.inputImportTank = document.getElementById('input-import-tank');
    this.btnBalanceSpecies = document.getElementById('btn-balance-species');

    // Caretaker controls
    this.auraThought = document.getElementById('aura-thought');
    this.auraLogList = document.getElementById('aura-log-list');
    this.toggleAuraMaster = document.getElementById('toggle-aura-master');
    this.toggleAuraFeed = document.getElementById('toggle-aura-feed');
    this.toggleAuraClean = document.getElementById('toggle-aura-clean');
    this.toggleAuraPredator = document.getElementById('toggle-aura-predator');
    this.toggleAuraBalance = document.getElementById('toggle-aura-balance');

    // Settings & Decor
    this.togglePredation = document.getElementById('toggle-predation');
    this.toggleCircle = document.getElementById('toggle-circle');
    this.toggleLifespan = document.getElementById('toggle-lifespan');
    this.toggleStroll = document.getElementById('toggle-stroll');
    this.toggleCues = document.getElementById('toggle-cues');
    this.toggleCaptions = document.getElementById('toggle-captions');
    this.foodSelectorBar = document.getElementById('food-selector-bar');
    this.toggleClock = document.getElementById('toggle-clock');
    this.toggleMusic = document.getElementById('toggle-music');
    this.toggleToasts = document.getElementById('toggle-toasts');
    this.toggleWaveMaker = document.getElementById('toggle-wavemaker');
    this.btnZoomIn = document.getElementById('btn-zoom-in');
    this.btnZoomOut = document.getElementById('btn-zoom-out');
    this.btnZoomReset = document.getElementById('btn-zoom-reset');
    this.btnPhoto = document.getElementById('btn-photo');
    this.summaryDiversity = document.getElementById('summary-diversity');
    this.summaryBirths = document.getElementById('summary-births');
    this.summaryHunts = document.getElementById('summary-hunts');
    this.summaryRecycled = document.getElementById('summary-recycled');

    // Buttons
    this.btnMuteNotifs = document.getElementById('btn-mute-notifs');
    this.iconNotifOn = document.getElementById('icon-notif-on');
    this.iconNotifOff = document.getElementById('icon-notif-off');
    this.btnAudio = document.getElementById('btn-audio');
    this.iconAudioOff = document.getElementById('icon-audio-off');
    this.iconAudioOn = document.getElementById('icon-audio-on');
    this.btnScreensaver = document.getElementById('btn-screensaver');
    this.btnRestoreHud = document.getElementById('btn-restore-hud');
    this.btnFullscreen = document.getElementById('btn-fullscreen');
    this.restoreHideTimeout = null;
  }

  _buildSpeciesGrid() {
    this.speciesGrid.innerHTML = '';
    this.speciesCountEls = {};

    for (const sp of SPECIES_LIST) {
      const card = document.createElement('div');
      card.className = 'species-card';
      card.dataset.speciesId = sp.id;
      const tempClass =
        sp.temperament === 'Predator'
          ? 'tag-predator'
          : sp.temperament === 'Cleaner'
            ? 'tag-cleaner'
            : '';

      card.innerHTML = `
        <div class="species-card-top">
          <canvas class="species-portrait" aria-hidden="true"></canvas>
          <div class="species-stepper">
            <button type="button" class="step-mini-btn remove-btn" title="Rehome 1 ${sp.name}">−</button>
            <span class="species-count" data-count-for="${sp.id}">0</span>
            <button type="button" class="step-mini-btn add-btn" title="Add ${sp.name}">+</button>
          </div>
        </div>
        <div class="species-name">${sp.name}</div>
        <div class="species-tags">
          <span class="species-tag">${sp.habitat || 'Reef'}</span>
          <span class="species-tag ${tempClass}">${sp.temperament || sp.role}</span>
        </div>
        <div class="species-desc">${sp.description}</div>
      `;
      const portraitCanvas = card.querySelector('.species-portrait');
      renderSpeciesPortrait(portraitCanvas, sp.id);

      card.querySelector('.remove-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.rehomeSpeciesFromUI(sp.id);
      });
      card.querySelector('.add-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.spawnSpeciesFromUI(sp.id);
      });
      card.addEventListener('click', () => {
        this.app.spawnSpeciesFromUI(sp.id);
      });
      this.speciesGrid.appendChild(card);
      this.speciesCountEls[sp.id] = card.querySelector('.species-count');
    }
  }

  _bindEvents() {
    // Tool buttons
    document.querySelectorAll('.tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setTool(btn.dataset.tool);
      });
    });

    // Food selector chips
    document.querySelectorAll('.food-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.setSelectedFood(chip.dataset.food);
      });
    });

    // Drawer toggles
    document.querySelectorAll('.drawer-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.toggleDrawer(btn.dataset.drawer);
      });
    });

    this.auraPill.addEventListener('click', () => this.toggleDrawer('caretaker'));
    document.getElementById('close-drawer').addEventListener('click', () => this.closeDrawer());
    document.getElementById('close-inspector').addEventListener('click', () => {
      this.app.followSelected = false;
      this.app.selectFish(null);
    });

    this.btnFollowFish.addEventListener('click', () => {
      this.app.followSelected = !this.app.followSelected;
      this.notifyActivity();
    });

    this.btnCourtshipLure.addEventListener('click', () => {
      this.app.triggerCourtshipForSelected();
    });

    this.btnRehomeFish.addEventListener('click', () => {
      this.app.rehomeSelectedFish();
    });

    // Curated Exhibit Presets
    document.querySelectorAll('#preset-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.app.applyExhibitPreset(btn.dataset.preset);
        this.closeDrawer();
      });
    });

    // Tank JSON Export / Import
    document.getElementById('btn-export-tank').addEventListener('click', () => {
      this.app.exportTankJSON();
    });
    document.getElementById('btn-import-tank').addEventListener('click', () => {
      this.inputImportTank.click();
    });
    this.inputImportTank.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.app.importTankJSON(file);
      e.target.value = '';
    });

    this.btnBalanceSpecies.addEventListener('click', () => {
      this.app.balanceTankFromUI();
    });

    // Inline fish rename
    this.inspectName.addEventListener('input', () => {
      const fish = this.app.getSelectedFish();
      if (fish) {
        fish.name = this.inspectName.value.trim() || fish.species.name;
      }
    });

    // Caretaker buttons & toggles
    document.getElementById('btn-aura-diver').addEventListener('click', () => {
      this.app.caretaker.dispatchDiver(true);
      this.app.audio.playWaterPlop();
      this.closeDrawer();
    });
    document.getElementById('btn-aura-feed').addEventListener('click', () => {
      this.app.caretaker.dispatchFeeding(true);
      this.app.audio.playWaterPlop();
    });
    document.getElementById('btn-aura-clean').addEventListener('click', () => {
      this.app.caretaker.dispatchCleaner(true);
      this.app.audio.playBubble(0.3);
    });
    document.getElementById('btn-aura-oxygen').addEventListener('click', () => {
      this.app.env.triggerOxygenSurge();
      this.app.caretaker.log('Manual oxygen boost — releasing shimmering micro-bubble stream.', 'oxygen');
      this.app.audio.playBubble(0.35);
    });

    this.toggleAuraMaster.addEventListener('change', (e) => {
      this.app.caretaker.enabled = e.target.checked;
      this.app.saveState();
    });
    this.toggleAuraFeed.addEventListener('change', (e) => {
      this.app.caretaker.autoFeed = e.target.checked;
      this.app.saveState();
    });
    this.toggleAuraClean.addEventListener('change', (e) => {
      this.app.caretaker.autoClean = e.target.checked;
      this.app.saveState();
    });
    this.toggleAuraPredator.addEventListener('change', (e) => {
      this.app.caretaker.predatorCare = e.target.checked;
      this.app.saveState();
    });
    this.toggleAuraBalance.addEventListener('change', (e) => {
      this.app.caretaker.autoBalance = e.target.checked;
      this.app.saveState();
    });

    // AURA Caretaker Personalities
    document.querySelectorAll('#personality-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setCaretakerPersonality(btn.dataset.personality);
      });
    });

    // Lighting presets
    document.querySelectorAll('#lighting-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setLightingPreset(btn.dataset.light);
      });
    });

    // Surface weather presets
    document.querySelectorAll('#weather-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setWeatherPreset(btn.dataset.weather);
      });
    });

    // Rare Ocean Event preview buttons
    document.querySelectorAll('#event-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.app.triggerOceanEventFromUI(btn.dataset.event);
        this.closeDrawer();
      });
    });

    // Sim speed presets
    document.querySelectorAll('#speed-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setSimSpeed(parseFloat(btn.dataset.speed));
      });
    });

    // Species vs Collector's Almanac sub-tabs
    document.querySelectorAll('#species-subtabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.speciesSubtab = btn.dataset.subtab;
        document.querySelectorAll('#species-subtabs .seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.subtab === this.speciesSubtab);
        });
        const isAlmanac = this.speciesSubtab === 'almanac';
        this.speciesGrid.classList.toggle('hidden', isAlmanac);
        this.spawnControlsBar.classList.toggle('hidden', isAlmanac);
        this.almanacView.classList.toggle('hidden', !isAlmanac);
        if (isAlmanac) this._renderAlmanac();
      });
    });

    // Aquascape Biome theme buttons
    document.querySelectorAll('#biome-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setBiomeTheme(btn.dataset.biome);
      });
    });

    // Decor Studio buttons & Wave Maker
    document.querySelectorAll('.decor-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.app.addDecorFromUI(card.dataset.decor);
      });
    });
    document.getElementById('btn-trim-plants').addEventListener('click', () => {
      this.app.trimPlantsFromUI();
    });
    document.getElementById('btn-clear-decor').addEventListener('click', () => {
      this.app.clearDecorFromUI();
    });
    this.toggleWaveMaker.addEventListener('change', (e) => {
      this.app.env.waveMaker = e.target.checked;
      this.app.saveState();
    });

    // Ambient Water-Harp Music toggle
    this.toggleMusic.addEventListener('change', (e) => {
      this.app.audio.setMusicEnabled(e.target.checked);
      this.app.saveState();
    });

    // 1-Click Photo Mode Snapshot
    this.btnPhoto.addEventListener('click', () => {
      this.app.takePhotoSnapshot();
    });

    // Spawn stage toggle (Adult vs Baby Fry)
    document.querySelectorAll('#spawn-stage-buttons .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.spawnStage = btn.dataset.stage;
        document.querySelectorAll('#spawn-stage-buttons .seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.stage === this.spawnStage);
        });
      });
    });

    // Zoom dock buttons
    this.btnZoomIn.addEventListener('click', () => {
      this.app.zoomStep(1.22);
    });
    this.btnZoomOut.addEventListener('click', () => {
      this.app.zoomStep(0.82);
    });
    this.btnZoomReset.addEventListener('click', () => {
      this.app.followSelected = false;
      this.app.renderer.exhibitStroll = false;
      this.toggleStroll.checked = false;
      this.app.renderer.resetCamera(this.app.env);
      this.notifyActivity();
    });

    // Ecosystem settings
    this.togglePredation.addEventListener('change', (e) => {
      this.app.ecosystem.predationEnabled = e.target.checked;
      this.app.saveState();
    });
    this.toggleCircle.addEventListener('change', (e) => {
      this.app.ecosystem.circleOfLife = e.target.checked;
      this.app.saveState();
    });
    this.toggleLifespan.addEventListener('change', (e) => {
      this.app.ecosystem.naturalLifespan = e.target.checked;
      this.app.saveState();
    });
    this.toggleStroll.addEventListener('change', (e) => {
      this.app.renderer.exhibitStroll = e.target.checked;
      if (e.target.checked) this.app.followSelected = false;
      this.app.saveState();
    });
    this.toggleCues.addEventListener('change', (e) => {
      this.app.renderer.showIntentionCues = e.target.checked;
      this.app.saveState();
    });
    this.toggleCaptions.addEventListener('change', (e) => {
      this.captionsEnabled = e.target.checked;
      if (!this.captionsEnabled) this.docCaptionEl.classList.add('hidden');
      this.app.saveState();
    });
    this.toggleClock.addEventListener('change', (e) => {
      this.showClock = e.target.checked;
      this.clockEl.classList.toggle('hidden', !this.showClock);
      this.app.saveState();
    });
    this.toggleToasts.addEventListener('change', (e) => {
      this.toastsEnabled = e.target.checked;
      this.app.saveState();
    });

    document.getElementById('btn-reset-tank').addEventListener('click', () => {
      if (confirm('Reset Aurelia Aquarium to a fresh starter reef?')) {
        this.app.resetTank();
      }
    });

    // Utility dock buttons
    this.btnMuteNotifs.addEventListener('click', () => {
      this.setNotificationsMuted(!this.notificationsMuted);
      this.app.saveState();
      this.notifyActivity();
    });

    this.btnAudio.addEventListener('click', () => {
      const on = this.app.audio.toggle();
      this.iconAudioOn.classList.toggle('hidden', !on);
      this.iconAudioOff.classList.toggle('hidden', on);
      this.btnAudio.classList.toggle('active', on);
      this.notifyActivity();
    });

    this.btnScreensaver.addEventListener('click', () => {
      this.toggleForceHideHud();
    });

    this.btnRestoreHud.addEventListener('click', () => {
      if (this.hudForceHidden) this.toggleForceHideHud();
    });

    this.btnFullscreen.addEventListener('click', () => {
      this.toggleFullscreen();
    });
  }

  syncControlsFromState() {
    const c = this.app.caretaker;
    this.toggleAuraMaster.checked = c.enabled;
    this.toggleAuraFeed.checked = c.autoFeed;
    this.toggleAuraClean.checked = c.autoClean;
    this.toggleAuraPredator.checked = c.predatorCare;
    this.toggleAuraBalance.checked = c.autoBalance;

    this.togglePredation.checked = this.app.ecosystem.predationEnabled;
    this.toggleCircle.checked = this.app.ecosystem.circleOfLife;
    this.toggleLifespan.checked = this.app.ecosystem.naturalLifespan;
    this.toggleStroll.checked = this.app.renderer.exhibitStroll;
    this.toggleCues.checked = this.app.renderer.showIntentionCues;
    this.toggleCaptions.checked = this.captionsEnabled;
    this.setSelectedFood(this.app.selectedFood, true);
    this.toggleClock.checked = this.showClock;
    this.clockEl.classList.toggle('hidden', !this.showClock);
    this.toggleMusic.checked = this.app.audio.musicEnabled;
    this.toggleWaveMaker.checked = this.app.env.waveMaker;
    this.toggleToasts.checked = this.toastsEnabled;
    this.setNotificationsMuted(this.notificationsMuted, true);

    document.querySelectorAll('#lighting-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.light === this.app.env.lightingMode);
    });
    document.querySelectorAll('#biome-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.biome === this.app.env.biomeTheme);
    });
    document.querySelectorAll('#weather-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === this.app.env.weatherMode);
    });
    document.querySelectorAll('#personality-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.personality === this.app.caretaker.personality);
    });
    document.querySelectorAll('#speed-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', parseFloat(b.dataset.speed) === this.app.simSpeed);
    });
  }

  setCaretakerPersonality(mode) {
    this.app.caretaker.personality = mode;
    document.querySelectorAll('#personality-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.personality === mode);
    });
    const labels = {
      curator: 'Reef Curator — maximizing 12-species biodiversity, restoring missing breeds & trimming excess.',
      zen: 'Zen Guardian — keeping water spotless & predators calm.',
      naturalist: 'Wild Naturalist — hands-off Circle of Life letting natural hunts & die-offs self-regulate.',
      breeder: 'Master Breeder — nourishing pairs to cultivate rare Golden & Bioluminescent lines.',
    };
    this.app.caretaker.log(`Switched mode to ${labels[mode] || mode}`, 'info');
    this.app.saveState();
  }

  setBiomeTheme(theme) {
    this.app.env.biomeTheme = theme || 'reef';
    document.querySelectorAll('#biome-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.biome === this.app.env.biomeTheme);
    });
    this.app.saveState();
  }

  setWeatherPreset(mode) {
    this.app.env.weatherMode = mode;
    this.app.audio.setRain(mode === 'rain');
    document.querySelectorAll('#weather-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === mode);
    });
    this.app.saveState();
  }

  setSelectedFood(foodKind, silent = false) {
    this.app.selectedFood = foodKind || 'flake';
    document.querySelectorAll('.food-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.food === this.app.selectedFood);
    });
    if (!silent) {
      this.setTool('feed');
      this.app.saveState();
    }
  }

  setTool(tool) {
    this.app.pointerTool = tool;
    document.querySelectorAll('.tool-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    if (this.foodSelectorBar) {
      this.foodSelectorBar.classList.toggle('hidden', tool !== 'feed');
    }
    const canvas = this.app.canvas;
    canvas.classList.remove('cursor-pointer', 'cursor-none', 'cursor-grab', 'cursor-grabbing', 'cursor-default');
    if (tool === 'clean' || tool === 'wand') canvas.classList.add('cursor-none');
    else if (tool === 'inspect') canvas.classList.add('cursor-pointer');
    else if (tool === 'pan') canvas.classList.add('cursor-grab');
    this.notifyActivity();
  }

  setLightingPreset(mode) {
    this.app.env.lightingMode = mode;
    document.querySelectorAll('#lighting-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.light === mode);
    });
    this.app.saveState();
  }

  setSimSpeed(speed) {
    this.app.simSpeed = speed;
    document.querySelectorAll('#speed-buttons .seg-btn').forEach((b) => {
      b.classList.toggle('active', parseFloat(b.dataset.speed) === speed);
    });
    this.app.saveState();
  }

  toggleDrawer(name) {
    if (this.activeDrawer === name) {
      this.closeDrawer();
      return;
    }
    this.activeDrawer = name;
    this.hudForceHidden = false;
    this.drawerPanel.classList.remove('hidden');
    document.body.classList.add('drawer-open');

    const titles = {
      species: 'Aquarium Species & Almanac',
      decor: 'Decor Studio & Aquascape',
      caretaker: 'AI Caretaker (AURA)',
      settings: 'Tank & Atmosphere',
    };
    this.drawerTitle.textContent = titles[name] || 'Controls';

    for (const [key, el] of Object.entries(this.drawerSections)) {
      el.classList.toggle('hidden', key !== name);
    }
    document.querySelectorAll('.drawer-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.drawer === name);
    });
    if (name === 'species' && this.speciesSubtab === 'almanac') {
      this._renderAlmanac();
    }
    if (name === 'settings') {
      this._renderPopulationGraph();
    }
    this.notifyActivity();
  }

  closeDrawer() {
    this.activeDrawer = null;
    this.drawerPanel.classList.add('hidden');
    document.body.classList.remove('drawer-open');
    document.querySelectorAll('.drawer-btn').forEach((b) => b.classList.remove('active'));
  }

  _renderAlmanac() {
    const dex = this.app.almanac || {};
    const mutOrder = ['normal', 'golden', 'albino', 'luminous', 'giant'];
    let totalUnlocked = 0;
    const totalPossible = SPECIES_LIST.length * mutOrder.length;

    this.almanacGrid.innerHTML = '';
    for (const sp of SPECIES_LIST) {
      const entry = dex[sp.id] || { mutations: [], maxGen: 0 };
      const unlockedSet = new Set(entry.mutations || []);
      totalUnlocked += unlockedSet.size;

      const card = document.createElement('div');
      card.className = 'almanac-card';
      const dotsHtml = mutOrder
        .map((mid) => {
          const m = MUTATIONS[mid];
          const has = unlockedSet.has(mid);
          return `<span class="mut-dot ${has ? 'unlocked' : ''}" style="background:${m.badgeColor};color:${m.badgeColor}" title="${m.label}${has ? ' (Discovered)' : ' (Undiscovered)'}"></span>`;
        })
        .join('');

      card.innerHTML = `
        <div class="almanac-card-top">
          <canvas class="species-portrait" aria-hidden="true"></canvas>
          <span class="almanac-gen">${entry.maxGen > 0 ? `Max Gen ${entry.maxGen}` : 'Unseen'}</span>
        </div>
        <div class="species-name">${sp.name}</div>
        <div class="almanac-dots">${dotsHtml}</div>
      `;
      renderSpeciesPortrait(card.querySelector('.species-portrait'), sp.id);
      this.almanacGrid.appendChild(card);
    }

    const pct = Math.round((totalUnlocked / Math.max(1, totalPossible)) * 100);
    this.almanacProgressText.textContent = `${totalUnlocked} / ${totalPossible} Variants Discovered (${pct}%)`;
    this.almanacBarFill.style.width = `${pct}%`;
  }

  _renderPopulationGraph() {
    const canvas = this.popGraphCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const hist = this.app.ecosystem.popHistory;
    if (!hist || hist.length < 2) {
      ctx.fillStyle = 'rgba(207, 242, 254, 0.45)';
      ctx.font = '12px -apple-system, sans-serif';
      ctx.fillText('Collecting live Circle-of-Life population data...', 14, h * 0.54);
      return;
    }

    // Subtle horizontal grid lines
    ctx.strokeStyle = 'rgba(186, 244, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const series = [
      { key: 'schoolers', color: '#38bdf8' },
      { key: 'centerpieces', color: '#f472b6' },
      { key: 'cleaners', color: '#34d399' },
      { key: 'predators', color: '#fb7185' },
      { key: 'megafauna', color: '#c084fc' },
    ];

    let maxVal = 8;
    for (const pt of hist) {
      for (const s of series) maxVal = Math.max(maxVal, pt[s.key] || 0);
    }

    for (const s of series) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      hist.forEach((pt, idx) => {
        const x = (idx / Math.max(1, hist.length - 1)) * (w - 8) + 4;
        const y = h - 8 - ((pt[s.key] || 0) / maxVal) * (h - 16);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }

  toggleForceHideHud() {
    this.hudForceHidden = !this.hudForceHidden;
    if (this.hudForceHidden) {
      this.closeDrawer();
      this.hudLayer.classList.add('hud-hidden');
      document.body.classList.add('hud-is-hidden');
      this.btnRestoreHud.classList.remove('hidden');
      this._flashRestorePill();
    } else {
      this.btnRestoreHud.classList.add('hidden');
      this.btnRestoreHud.classList.remove('visible');
      this.notifyActivity();
    }
  }

  _flashRestorePill() {
    this.btnRestoreHud.classList.add('visible');
    clearTimeout(this.restoreHideTimeout);
    this.restoreHideTimeout = setTimeout(() => {
      this.btnRestoreHud.classList.remove('visible');
    }, 2800);
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  notifyActivity() {
    this.lastActivity = performance.now();
    if (this.hudForceHidden) {
      this._flashRestorePill();
      return;
    }
    this.hudLayer.classList.remove('hud-hidden');
    document.body.classList.remove('hud-is-hidden');
  }

  setNotificationsMuted(muted, silent = false) {
    this.notificationsMuted = Boolean(muted);
    this.btnMuteNotifs.classList.toggle('active', !this.notificationsMuted);
    this.iconNotifOn.classList.toggle('hidden', this.notificationsMuted);
    this.iconNotifOff.classList.toggle('hidden', !this.notificationsMuted);
    this.btnMuteNotifs.title = this.notificationsMuted
      ? 'Notifications muted — click to unmute'
      : 'Mute notifications & captions';
    if (this.notificationsMuted) {
      this.toastContainer.innerHTML = '';
      this.docCaptionEl.classList.add('hidden');
    } else if (!silent) {
      this.showToast('Notifications unmuted');
    }
  }

  showToast(text, variant = 'default') {
    if (this.notificationsMuted || !this.toastsEnabled) return;
    const el = document.createElement('div');
    el.className = `toast ${variant !== 'default' ? `toast-${variant}` : ''}`;
    el.textContent = text;
    this.toastContainer.appendChild(el);

    while (this.toastContainer.children.length > 2) {
      this.toastContainer.firstChild.remove();
    }

    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 420);
    }, 4000);
  }

  showCaption(text) {
    if (this.notificationsMuted || !this.captionsEnabled || !text || this.activeDrawer || this.app.selectedFishId) return;
    this.docCaptionEl.textContent = text;
    this.docCaptionEl.classList.remove('hidden', 'fade-out');
    clearTimeout(this.captionTimer);
    this.captionTimer = setTimeout(() => {
      this.docCaptionEl.classList.add('fade-out');
      setTimeout(() => {
        if (this.docCaptionEl.classList.contains('fade-out')) {
          this.docCaptionEl.classList.add('hidden');
        }
      }, 650);
    }, 5200);
  }

  update(nowMs) {
    const env = this.app.env;
    const eco = this.app.ecosystem;
    const aura = this.app.caretaker;

    // Auto-hide HUD after inactivity if no drawer/inspector is open
    const shouldStayVisible = Boolean(this.activeDrawer || this.app.selectedFishId);
    if (!this.hudForceHidden && !shouldStayVisible && nowMs - this.lastActivity > this.autoHideDelayMs) {
      this.hudLayer.classList.add('hud-hidden');
      document.body.classList.add('hud-is-hidden');
    }

    // Update top bar stats
    this.statFish.textContent = eco.fishes.length;
    this.statEggs.textContent = eco.eggs.length;
    this.statClarity.textContent = `${Math.round(env.waterClarity)}%`;
    const todLabel = env.getTimeOfDayLabel();
    this.statLighting.textContent = todLabel;

    // Update Screensaver Clock
    if (this.showClock) {
      this.clockTimeEl.textContent = formatTimeClock(new Date());
      this.clockSubEl.textContent = `Aurelia Reef · ${todLabel}`;
    }

    // Update AURA Pill
    this.auraStatusText.textContent = aura.status;
    this.auraDot.classList.toggle('active', aura.enabled);
    this.auraDot.classList.toggle('working', aura.enabled && (aura.cleaner.active || aura.status !== 'Observing'));

    // Update open drawer details
    if (this.activeDrawer === 'species') {
      const counts = {};
      for (const f of eco.fishes) counts[f.speciesId] = (counts[f.speciesId] || 0) + 1;
      for (const sp of SPECIES_LIST) {
        if (this.speciesCountEls[sp.id]) {
          this.speciesCountEls[sp.id].textContent = counts[sp.id] || 0;
        }
      }
    } else if (this.activeDrawer === 'caretaker') {
      this.auraThought.textContent = aura.currentThought;
      this.auraLogList.innerHTML = aura.logs
        .slice(0, 12)
        .map((entry) => `<li><span class="aura-log-time">${entry.time}</span><span>${entry.message}</span></li>`)
        .join('');
    } else if (this.activeDrawer === 'settings') {
      const uniqueBreeds = new Set(eco.fishes.filter((f) => f.alive).map((f) => f.speciesId)).size;
      this.summaryDiversity.textContent = `${uniqueBreeds}/${SPECIES_LIST.length}`;
      this.summaryBirths.textContent = eco.stats.births;
      this.summaryHunts.textContent = eco.stats.predations;
      this.summaryRecycled.textContent = eco.stats.recycled || 0;
      this._renderPopulationGraph();
    }

    // Update Zoom readout pill
    if (this.btnZoomReset) {
      const minZ = this.app.renderer.getMinZoom(env);
      const pct = Math.round((this.app.renderer.cam.zoom / minZ) * 100);
      this.btnZoomReset.textContent = `${pct}%`;
    }

    // Update Fish Inspector Card & Public Aquarium Exhibit Plaque
    const selected = this.app.getSelectedFish();
    if (selected) {
      this.inspectorEl.classList.remove('hidden');
      if (document.activeElement !== this.inspectName) {
        this.inspectName.value = selected.name;
      }
      this.inspectSpecies.textContent = `${selected.species.name} · ${selected.species.scientific}`;
      const mut = MUTATIONS[selected.mutation] || MUTATIONS.normal;
      this.inspectMutation.textContent = mut.label;
      this.inspectMutation.style.color = mut.badgeColor;

      this.inspectStage.textContent = selected.stage.charAt(0).toUpperCase() + selected.stage.slice(1);
      this.inspectGen.textContent = `Gen ${selected.generation}`;
      this.inspectState.textContent = selected.getStateLabel();
      this.inspectOffspring.textContent = selected.offspringCount;
      this.inspectLineage.textContent =
        selected.parentNames && selected.parentNames.length === 2
          ? `Offspring of ${selected.parentNames[0]} & ${selected.parentNames[1]}`
          : 'Reef Founder · Wild Lineage';

      const satiationPct = clamp(100 - selected.hunger, 4, 100);
      this.inspectHungerBar.style.width = `${satiationPct}%`;
      this.inspectMoodBar.style.width = `${clamp(selected.mood, 4, 100)}%`;
      this.inspectDesc.textContent = selected.species.description;

      const ex = selected.species.exhibit;
      if (ex) {
        this.plaqueRegion.textContent = ex.region;
        this.plaqueSize.textContent = ex.realSize;
        this.plaqueFact.textContent = ex.funFact;
      }

      this.btnFollowFish.classList.toggle('following', this.app.followSelected);
      this.btnFollowFish.textContent = this.app.followSelected ? 'Following ✓' : 'Follow';
    } else {
      this.inspectorEl.classList.add('hidden');
    }
  }
}
