// Layered painterly HTML5 Canvas renderer for Aurelia Living Aquarium

import { drawFish } from './fishRenderer.js';
import { clamp, hsl, TAU } from './utils.js';

export class AquariumRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportW = window.innerWidth;
    this.viewportH = window.innerHeight;
    this.cam = {
      x: 0,
      y: 0,
      zoom: 1,
      targetX: 0,
      targetY: 0,
      targetZoom: 1,
      initialized: false,
    };
    this.exhibitStroll = false;
    this.showIntentionCues = true;
  }

  resize(width, height) {
    this.viewportW = width;
    this.viewportH = height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(width * this.dpr);
    this.canvas.height = Math.floor(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
  }

  getMinZoom(env) {
    return Math.max(this.viewportW / env.width, this.viewportH / env.height);
  }

  setZoom(nextZoom, env, anchorScreenX = null, anchorScreenY = null) {
    const minZ = this.getMinZoom(env);
    const clampedZ = clamp(nextZoom, minZ, 2.35);
    if (anchorScreenX !== null && anchorScreenY !== null) {
      const before = this.screenToWorld(anchorScreenX, anchorScreenY, env);
      this.cam.targetZoom = clampedZ;
      const afterX = before.x - (anchorScreenX - this.viewportW * 0.5) / clampedZ;
      const afterY = before.y - (anchorScreenY - this.viewportH * 0.5) / clampedZ;
      this.cam.targetX = afterX;
      this.cam.targetY = afterY;
    } else {
      this.cam.targetZoom = clampedZ;
    }
    this._clampTarget(env);
  }

  panBy(dxScreen, dyScreen, env) {
    this.cam.targetX -= dxScreen / this.cam.zoom;
    this.cam.targetY -= dyScreen / this.cam.zoom;
    this._clampTarget(env);
  }

  resetCamera(env) {
    this.cam.targetZoom = this.getMinZoom(env);
    this.cam.targetX = env.width * 0.5;
    this.cam.targetY = env.height * 0.5;
    this._clampTarget(env);
  }

  _clampTarget(env) {
    const minZ = this.getMinZoom(env);
    this.cam.targetZoom = clamp(this.cam.targetZoom, minZ, 2.35);
    const halfW = (this.viewportW * 0.5) / this.cam.targetZoom;
    const halfH = (this.viewportH * 0.5) / this.cam.targetZoom;
    this.cam.targetX = clamp(this.cam.targetX, halfW, Math.max(halfW, env.width - halfW));
    this.cam.targetY = clamp(this.cam.targetY, halfH, Math.max(halfH, env.height - halfH));
  }

  screenToWorld(sx, sy, env) {
    return {
      x: (sx - this.viewportW * 0.5) / this.cam.zoom + (this.cam.x || env.width * 0.5),
      y: (sy - this.viewportH * 0.5) / this.cam.zoom + (this.cam.y || env.height * 0.5),
    };
  }

  render(env, ecosystem, caretaker, selectedFishId, pointerTool, pointerPos, followFish = null) {
    const ctx = this.ctx;
    const w = env.width;
    const h = env.height;
    const vw = this.viewportW;
    const vh = this.viewportH;
    const lighting = env.getLighting();
    const t = env.time;

    const minZ = this.getMinZoom(env);
    if (!this.cam.initialized) {
      // Start slightly zoomed in (~1.16x of fit) so the panoramic tank feels grand and navigable immediately!
      this.cam.zoom = Math.min(1.05, Math.max(minZ * 1.15, minZ));
      this.cam.targetZoom = this.cam.zoom;
      this.cam.x = w * 0.5;
      this.cam.y = h * 0.52;
      this.cam.targetX = this.cam.x;
      this.cam.targetY = this.cam.y;
      this.cam.initialized = true;
    }

    if (followFish) {
      this.cam.targetZoom = clamp(Math.max(1.32, minZ * 1.6), minZ, 2.2);
      this.cam.targetX = followFish.x;
      this.cam.targetY = followFish.y;
    } else if (this.exhibitStroll) {
      // Slow serene public-aquarium stroll gliding left <-> right across the panoramic glass
      const strollZ = clamp(Math.max(minZ * 1.25, 0.92), minZ, 1.4);
      this.cam.targetZoom = strollZ;
      const halfW = (vw * 0.5) / strollZ;
      const span = Math.max(0, w * 0.5 - halfW);
      this.cam.targetX = w * 0.5 + Math.sin(t * 0.065) * span * 0.92;
      this.cam.targetY = h * 0.52 + Math.cos(t * 0.09) * 26;
    }

    this._clampTarget(env);
    this.cam.zoom += (this.cam.targetZoom - this.cam.zoom) * 0.1;
    const halfViewW = (vw * 0.5) / this.cam.zoom;
    const halfViewH = (vh * 0.5) / this.cam.zoom;
    const desiredX = clamp(this.cam.targetX, halfViewW, Math.max(halfViewW, w - halfViewW));
    const desiredY = clamp(this.cam.targetY, halfViewH, Math.max(halfViewH, h - halfViewH));
    this.cam.x += (desiredX - this.cam.x) * 0.11;
    this.cam.y += (desiredY - this.cam.y) * 0.11;
    this.cam.x = clamp(this.cam.x, halfViewW, Math.max(halfViewW, w - halfViewW));
    this.cam.y = clamp(this.cam.y, halfViewH, Math.max(halfViewH, h - halfViewH));

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Camera transform into panoramic world space
    ctx.save();
    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-this.cam.x, -this.cam.y);

    // 1. Water & Above-Surface Sky Gradient
    this._drawWaterBackdrop(ctx, w, h, env.waterSurfaceY, lighting);

    // 2. Volumetric Drifting God Rays
    this._drawGodRays(ctx, env, lighting, t);

    // 3. Distant Misty Reef Ridges + Occasional Distant Whale Silhouette
    this._drawBackgroundRidges(ctx, env, lighting);
    this._drawOceanEventBackground(ctx, env, lighting, t);

    // 4. Back-layer Aquatic Flora
    this._drawPlants(ctx, env, 'back', lighting, t);

    // 5. Sunken Driftwood, Sunken Stone Archway, Mossy Rocks, Decor Studio Props, Giant Pearl Clam, & Sea Anemones
    this._drawDriftwood(ctx, env, lighting);
    this._drawStoneArch(ctx, env, lighting);
    this._drawRocks(ctx, env, lighting);
    this._drawDecorItems(ctx, env, lighting, t);
    this._drawClam(ctx, env, lighting);
    this._drawAnemones(ctx, env, lighting, t);
    this._drawWaveMaker(ctx, env, lighting, t);

    // 6. Sculpted Sandy Substrate, Projected Caustics & Pebbles
    this._drawSandFloor(ctx, env, lighting, t);

    // 7. Fish Eggs, Fallen Circle-of-Life Nutrients & Food
    this._drawEggs(ctx, ecosystem.eggs, lighting, t);
    this._drawRemains(ctx, ecosystem.remains, lighting, t);
    this._drawFood(ctx, ecosystem.foods, t);

    // 8. Soft Sand Shadows, Scuba Diver (swims naturally behind foreground flora!) & Fish
    this._drawFishShadows(ctx, env, ecosystem.fishes, lighting);
    if (caretaker && caretaker.diver && caretaker.diver.active) {
      this._drawScubaDiver(ctx, caretaker.diver, lighting, t);
    }
    for (const fish of ecosystem.fishes) {
      drawFish(ctx, fish, lighting, fish.id === selectedFishId);
    }

    // 8b. Tasteful Ambient Emotion / Intention Micro-Cues (only active hunts, clashes & critical hunger — never clutters!)
    if (this.showIntentionCues) {
      this._drawIntentionCues(ctx, ecosystem.fishes, t);
    }

    // 9. Midground Flora (fish weave behind these leaves for rich depth!)
    this._drawPlants(ctx, env, 'mid', lighting, t);

    // 10. Bubbles, Marine Snow Motes, Ocean Event Spores/Bloom & Ecosystem Particles
    this._drawMotes(ctx, env, lighting, t);
    this._drawOceanEventParticles(ctx, env, lighting, t);
    this._drawBubbles(ctx, env);
    this._drawParticles(ctx, ecosystem.particles);

    // 11. Animated Water Surface Meniscus, Ripples & Weather (Rain / Sakura Petals)
    this._drawWaterSurface(ctx, env, lighting, t);
    this._drawWeather(ctx, env, lighting);

    // 12. Dynamic Algae Haze & Glass Algae Spots
    this._drawAlgaeAndClarity(ctx, env);

    // 13. AI Caretaker Visuals (Magnetic Scrubber, Feeder Halo, Rescue Beam)
    if (caretaker) {
      this._drawCaretakerVisuals(ctx, env, caretaker, t);
    }

    // 14. Interactive Cursor Overlays (Clean Sponge OR Glowing Light Wand Toy!)
    if (pointerTool === 'clean' && pointerPos && pointerPos.inside) {
      this._drawSpongeCursor(ctx, pointerPos.x, pointerPos.y, pointerPos.down);
    } else if (pointerTool === 'wand' && pointerPos && pointerPos.inside) {
      this._drawLightWand(ctx, pointerPos.x, pointerPos.y, t);
    }

    // 14b. Whisper-quiet Hover Intention Pill on whichever single creature the cursor hovers over
    if (pointerPos && pointerPos.inside && !pointerPos.down && pointerTool !== 'clean' && pointerTool !== 'wand') {
      const hovered = ecosystem.getFishAt(pointerPos.x, pointerPos.y);
      if (hovered && hovered.id !== selectedFishId) {
        this._drawHoverWhisper(ctx, hovered);
      }
    }

    ctx.restore(); // Exit panoramic world camera transform

    // 15. Subtle Viewport Aquarium Glass Vignette & Rim Specular (always anchored to screen glass!)
    this._drawGlassVignette(ctx, vw, vh, lighting);

    ctx.restore();
  }

  _drawWaterBackdrop(ctx, w, h, surfaceY, lighting) {
    // Subtle dark glass rim above water line
    const skyGrad = ctx.createLinearGradient(0, 0, 0, surfaceY + 8);
    skyGrad.addColorStop(0, '#040b16');
    skyGrad.addColorStop(1, lighting.top);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, surfaceY + 8);

    // Main water body gradient
    const waterGrad = ctx.createLinearGradient(0, surfaceY, 0, h);
    waterGrad.addColorStop(0, lighting.top);
    waterGrad.addColorStop(0.45, lighting.mid);
    waterGrad.addColorStop(1, lighting.deep);
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, surfaceY, w, h - surfaceY);
  }

  _drawGodRays(ctx, env, lighting, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const topY = env.waterSurfaceY;
    const h = env.height;

    for (const ray of env.godRays) {
      const sway = Math.sin(t * ray.speed + ray.phase) * 42;
      const pulse = 0.65 + 0.35 * Math.sin(t * ray.speed * 1.3 + ray.phase * 2);
      const x0 = ray.baseX + sway;
      const wTop = ray.width * 0.68;
      const wBot = ray.width * 1.95;
      const shiftX = Math.tan(ray.angle) * (h - topY);

      const grad = ctx.createLinearGradient(x0, topY, x0 + shiftX * 0.5, h * 0.88);
      grad.addColorStop(0, lighting.rayColor);
      grad.addColorStop(0.65, 'rgba(180, 238, 255, 0.03)');
      grad.addColorStop(1, 'rgba(180, 238, 255, 0)');

      ctx.globalAlpha = ray.strength * pulse * (0.45 + lighting.causticAlpha * 1.8);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x0 - wTop * 0.5, topY);
      ctx.lineTo(x0 + wTop * 0.5, topY);
      ctx.lineTo(x0 + shiftX + wBot * 0.5, h);
      ctx.lineTo(x0 + shiftX - wBot * 0.5, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawBackgroundRidges(ctx, env, lighting) {
    ctx.save();
    for (const ridge of env.bgRidges) {
      ctx.fillStyle = lighting.deep;
      ctx.globalAlpha = ridge.colorAlpha;
      ctx.beginPath();
      ctx.moveTo(0, env.height);
      const pts = ridge.points;
      ctx.lineTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const mx = (prev.x + curr.x) * 0.5;
        const my = (prev.y + curr.y) * 0.5;
        ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.lineTo(env.width, env.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawOceanEventBackground(ctx, env, lighting, t) {
    const ev = env.oceanEvent;
    if (!ev || ev.type !== 'whale') return;

    // Majestic distant humpback whale silhouette gliding softly in the misty deep background
    ctx.save();
    ctx.translate(ev.x, ev.y);
    ctx.scale(ev.dir * ev.scale, ev.scale);
    const flukeBeat = Math.sin(t * 1.45) * 20;
    ctx.globalAlpha = 0.2 + lighting.biolum * 0.08;
    ctx.fillStyle = lighting.biolum > 0.4 ? '#38bdf8' : '#061c32';

    ctx.beginPath();
    // Broad humpback head & gentle curved back
    ctx.moveTo(155, -2);
    ctx.bezierCurveTo(132, -44, 42, -56, -42, -32);
    ctx.bezierCurveTo(-115, -14, -158, -4 + flukeBeat * 0.5, -198, flukeBeat);
    // Broad sweeping whale tail fluke
    ctx.lineTo(-235, -36 + flukeBeat);
    ctx.quadraticCurveTo(-215, flukeBeat, -238, 34 + flukeBeat);
    ctx.lineTo(-194, 8 + flukeBeat * 0.6);
    // Tapered belly & throat pleats
    ctx.bezierCurveTo(-125, 22, -35, 44, 58, 42);
    ctx.bezierCurveTo(118, 40, 152, 22, 155, -2);
    ctx.closePath();
    ctx.fill();

    // Long iconic humpback pectoral flipper sweeping gracefully downward
    ctx.beginPath();
    ctx.moveTo(42, 26);
    ctx.bezierCurveTo(18, 72, -32, 92, -62, 82);
    ctx.quadraticCurveTo(-24, 54, 4, 24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawOceanEventParticles(ctx, env, lighting, t) {
    if (!env.eventParticles || env.eventParticles.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const ep of env.eventParticles) {
      const tw = 0.55 + 0.45 * Math.sin(t * 3.2 + ep.phase);
      const fade = clamp(ep.life / 3.5, 0, 1);
      const r = ep.r * (ep.kind === 'bloom' ? 1.6 : 1.3);
      const g = ctx.createRadialGradient(ep.x, ep.y, 0.5, ep.x, ep.y, r * 3.2);
      g.addColorStop(0, hsl(ep.hue, 95, 78, 0.85 * tw * fade));
      g.addColorStop(1, hsl(ep.hue, 95, 60, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, r * 3.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawDriftwood(ctx, env, lighting) {
    const dw = env.driftwood;
    if (!dw) return;
    ctx.save();
    ctx.translate(dw.x, dw.y);
    ctx.scale(dw.scale, dw.scale);

    const darkShift = lighting.ambientDarkness * 22;
    const woodGrad = ctx.createLinearGradient(-130, -140, 140, 20);
    woodGrad.addColorStop(0, hsl(26, 36, 26 - darkShift * 0.45));
    woodGrad.addColorStop(0.5, hsl(24, 34, 19 - darkShift * 0.35));
    woodGrad.addColorStop(1, hsl(22, 30, 13 - darkShift * 0.25));

    // Main gnarled arching branch
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.moveTo(-125, 22);
    ctx.bezierCurveTo(-110, -45, -45, -125, 38, -142);
    ctx.bezierCurveTo(75, -150, 108, -124, 145, -96);
    ctx.bezierCurveTo(106, -104, 72, -118, 35, -106);
    ctx.bezierCurveTo(-12, -92, -32, -30, 88, 18);
    ctx.lineTo(42, 24);
    ctx.bezierCurveTo(-30, -12, -62, -40, -76, 24);
    ctx.closePath();
    ctx.fill();

    // Secondary twig spur
    ctx.beginPath();
    ctx.moveTo(-48, -76);
    ctx.quadraticCurveTo(-88, -120, -112, -134);
    ctx.quadraticCurveTo(-76, -110, -34, -64);
    ctx.closePath();
    ctx.fill();

    // Subtle moss accents on upper bark
    ctx.fillStyle = hsl(136, 44, 28 - darkShift * 0.35, 0.72);
    ctx.beginPath();
    ctx.ellipse(-10, -112, 34, 8, -0.34, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(54, -126, 24, 6, 0.22, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  _drawStoneArch(ctx, env, lighting) {
    const ar = env.stoneArch;
    if (!ar) return;
    ctx.save();
    ctx.translate(ar.x, ar.y);
    ctx.scale(ar.scale, ar.scale);

    const dark = lighting.ambientDarkness * 18;
    const g = ctx.createLinearGradient(-120, -180, 120, 20);
    g.addColorStop(0, hsl(204, 18, 30 - dark * 0.6));
    g.addColorStop(0.55, hsl(208, 22, 20 - dark * 0.5));
    g.addColorStop(1, hsl(212, 26, 12 - dark * 0.3));

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-125, 24);
    ctx.bezierCurveTo(-118, -95, -62, -168, 8, -162);
    ctx.bezierCurveTo(74, -156, 118, -92, 128, 24);
    ctx.lineTo(74, 24);
    ctx.bezierCurveTo(68, -62, 42, -108, 4, -110);
    ctx.bezierCurveTo(-36, -112, -62, -62, -72, 24);
    ctx.closePath();
    ctx.fill();

    // Soft moss crown & sunlit rim highlight on arch top
    ctx.fillStyle = hsl(146, 42, 27 - dark * 0.4, 0.72);
    ctx.beginPath();
    ctx.ellipse(2, -156, 46, 10, 0.05, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = `rgba(186, 240, 255, ${(0.16 * (1 - lighting.ambientDarkness * 0.6)).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-64, -138);
    ctx.quadraticCurveTo(6, -172, 72, -132);
    ctx.stroke();

    ctx.restore();
  }

  _drawScubaDiver(ctx, diver, lighting, t) {
    ctx.save();
    ctx.translate(diver.x, diver.y);
    const facingLeft = diver.facing < 0;
    ctx.scale(facingLeft ? -1 : 1, 1);
    const tilt = clamp(diver.tilt || 0, -0.45, 0.45);
    ctx.rotate(facingLeft ? -tilt : tilt);

    const kick = Math.sin(t * 4.2) * 0.28;
    const waveArm = diver.phase === 'waving' ? Math.sin(t * 7.5) * 0.55 : Math.sin(t * 2.2) * 0.14;

    // Gentle volumetric underwater dive flashlight cone (brighter in twilight/night!)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const beamLen = 220;
    const beamGrad = ctx.createLinearGradient(56, 4, 56 + beamLen, 36);
    beamGrad.addColorStop(0, `rgba(224, 248, 255, ${(0.22 + lighting.biolum * 0.26).toFixed(2)})`);
    beamGrad.addColorStop(1, 'rgba(186, 240, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(52, 4);
    ctx.lineTo(52 + beamLen, -34);
    ctx.lineTo(52 + beamLen, 66);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Kicking legs & bright yellow scuba flippers
    const drawLeg = (offsetY, ang, shade) => {
      ctx.save();
      ctx.translate(-34, offsetY);
      ctx.rotate(ang);
      ctx.strokeStyle = shade;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-34, 4);
      ctx.stroke();
      // Yellow flipper blade
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-32, 4);
      ctx.lineTo(-64, -5);
      ctx.lineTo(-66, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawLeg(6, -kick, '#0f293e');
    drawLeg(-3, kick, '#163d5c');

    // Silver-cyan oxygen scuba tank strapped to back
    ctx.save();
    ctx.translate(-6, -18);
    ctx.rotate(-0.08);
    const tankGrad = ctx.createLinearGradient(0, -10, 0, 10);
    tankGrad.addColorStop(0, '#e2e8f0');
    tankGrad.addColorStop(0.5, '#94a3b8');
    tankGrad.addColorStop(1, '#475569');
    ctx.fillStyle = tankGrad;
    ctx.beginPath();
    ctx.roundRect(-24, -8, 44, 15, 7);
    ctx.fill();
    // Tank collar band
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-6, -8, 6, 15);
    ctx.restore();

    // Sleek wetsuit torso
    const suitGrad = ctx.createLinearGradient(-34, -14, 34, 18);
    suitGrad.addColorStop(0, '#0f2a42');
    suitGrad.addColorStop(0.5, '#164e63');
    suitGrad.addColorStop(1, '#0c2338');
    ctx.fillStyle = suitGrad;
    ctx.beginPath();
    ctx.ellipse(-2, 1, 36, 14, -0.05, 0, TAU);
    ctx.fill();

    // Cyan wetsuit shoulder stripe
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -7);
    ctx.quadraticCurveTo(6, -9, 24, -3);
    ctx.stroke();

    // Hooded head + translucent aqua dive mask + regulator
    ctx.fillStyle = '#0f293e';
    ctx.beginPath();
    ctx.arc(38, -5, 13.5, 0, TAU);
    ctx.fill();

    // Skin face visible behind glass mask
    ctx.fillStyle = '#f5cfa8';
    ctx.beginPath();
    ctx.arc(43, -4, 9.5, -1.1, 1.1);
    ctx.fill();

    // Glossy glass diving mask
    ctx.fillStyle = 'rgba(186, 244, 255, 0.72)';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(41, -11, 11, 8, 3);
    ctx.fill();
    ctx.stroke();

    // Regulator mouthpiece
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(49, 2, 3.6, 0, TAU);
    ctx.fill();

    // Expressive front arm (waving / wiping with sponge / hand-feeding!)
    ctx.save();
    ctx.translate(18, 4);
    ctx.rotate(diver.phase === 'waving' ? -0.95 + waveArm : 0.25 + waveArm);
    ctx.strokeStyle = '#164e63';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(28, 8);
    ctx.stroke();

    // Hand or yellow cleaning sponge!
    if (diver.phase === 'cleaning') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(24, 1, 14, 12, 4);
      ctx.fill();
    } else {
      ctx.fillStyle = '#f5cfa8';
      ctx.beginPath();
      ctx.arc(31, 9, 4.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  _drawRocks(ctx, env, lighting) {
    const dark = lighting.ambientDarkness * 18;
    for (const r of env.rocks) {
      ctx.save();
      ctx.translate(r.x, r.y);
      const grad = ctx.createLinearGradient(0, -r.h, 0, r.h * 0.3);
      grad.addColorStop(0, hsl(r.hue, 18, 34 - dark));
      grad.addColorStop(0.6, hsl(r.hue + 6, 22, 21 - dark * 0.6));
      grad.addColorStop(1, hsl(r.hue + 10, 26, 12 - dark * 0.4));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-r.w * 0.56, r.h * 0.22);
      ctx.bezierCurveTo(-r.w * 0.58, -r.h * 0.65, -r.w * 0.16, -r.h * 1.05, r.w * 0.12, -r.h * 0.92);
      ctx.bezierCurveTo(r.w * 0.44, -r.h * 0.78, r.w * 0.6, -r.h * 0.25, r.w * 0.56, r.h * 0.24);
      ctx.closePath();
      ctx.fill();

      // Top rim highlight from caustics
      ctx.strokeStyle = `rgba(180, 235, 255, ${(0.18 * (1 - lighting.ambientDarkness * 0.6)).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r.w * 0.36, -r.h * 0.58);
      ctx.quadraticCurveTo(0, -r.h * 0.96, r.w * 0.32, -r.h * 0.68);
      ctx.stroke();

      // Velvety moss cap
      if (r.moss) {
        ctx.fillStyle = hsl(142, 42, 27 - dark * 0.5, 0.72);
        ctx.beginPath();
        ctx.ellipse(-r.w * 0.04, -r.h * 0.76, r.w * 0.34, r.h * 0.16, -0.08, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawDecorItems(ctx, env, lighting, t) {
    if (!env.decorItems || env.decorItems.length === 0) return;
    const dark = lighting.ambientDarkness * 16;

    for (const d of env.decorItems) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(d.scale || 1, d.scale || 1);

      if (d.kind === 'treasure_chest') {
        const open = Math.max(0, Math.sin(d.phase)) * 0.65;

        // Golden treasure shimmer rising when lid opens!
        if (open > 0.1) {
          const g = ctx.createRadialGradient(0, -32, 4, 0, -40, 56);
          g.addColorStop(0, `rgba(253, 224, 71, ${(open * 0.62).toFixed(2)})`);
          g.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, -36, 56, 0, TAU);
          ctx.fill();
        }

        // Chest base wood & brass straps
        ctx.fillStyle = hsl(25, 48, 25 - dark * 0.4);
        ctx.beginPath();
        ctx.roundRect(-36, -34, 72, 36, 5);
        ctx.fill();

        // Sparkling gold coins tucked inside
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.ellipse(0, -32, 26, 7, 0, 0, TAU);
        ctx.fill();

        // Brass bands & keyhole
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-26, -34, 6, 36);
        ctx.fillRect(20, -34, 6, 36);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.roundRect(-6, -24, 12, 12, 3);
        ctx.fill();

        // Hinged domed wooden lid
        ctx.save();
        ctx.translate(-36, -34);
        ctx.rotate(-open * 0.85);
        ctx.fillStyle = hsl(24, 52, 30 - dark * 0.4);
        ctx.beginPath();
        ctx.roundRect(0, -16, 72, 16, [12, 12, 2, 2]);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        ctx.fillRect(10, -16, 6, 16);
        ctx.fillRect(56, -16, 6, 16);
        ctx.restore();
      } else if (d.kind === 'stone_lantern') {
        // Zen Japanese Toro Mossy Stone Lantern with warm glowing core at dusk/night!
        const stone = hsl(205, 14, 34 - dark * 0.6);
        const stoneDark = hsl(208, 18, 22 - dark * 0.5);

        // Warm amber glow
        const glowAmt = 0.25 + lighting.biolum * 0.72 + Math.sin(t * 2.4 + d.phase) * 0.08;
        const g = ctx.createRadialGradient(0, -64, 4, 0, -64, 68);
        g.addColorStop(0, `rgba(253, 186, 116, ${(glowAmt * 0.75).toFixed(2)})`);
        g.addColorStop(0.5, `rgba(251, 146, 60, ${(glowAmt * 0.26).toFixed(2)})`);
        g.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -64, 68, 0, TAU);
        ctx.fill();

        // Pedestal & column
        ctx.fillStyle = stoneDark;
        ctx.beginPath();
        ctx.roundRect(-24, -12, 48, 14, 4);
        ctx.fill();
        ctx.fillStyle = stone;
        ctx.fillRect(-10, -52, 20, 42);

        // Firebox chamber
        ctx.fillStyle = stoneDark;
        ctx.fillRect(-18, -76, 36, 24);
        ctx.fillStyle = `rgba(254, 215, 170, ${clamp(glowAmt, 0.35, 1).toFixed(2)})`;
        ctx.beginPath();
        ctx.roundRect(-9, -71, 18, 14, 3);
        ctx.fill();

        // Curved pagoda roof + lotus finial + moss accent
        ctx.fillStyle = stone;
        ctx.beginPath();
        ctx.moveTo(-34, -74);
        ctx.quadraticCurveTo(0, -104, 34, -74);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -94, 6, 0, TAU);
        ctx.fill();

        ctx.fillStyle = hsl(142, 44, 29 - dark * 0.4, 0.78);
        ctx.beginPath();
        ctx.ellipse(-10, -83, 14, 4, -0.35, 0, TAU);
        ctx.fill();
      } else if (d.kind === 'shipwreck') {
        // Dramatic weathered wooden sunken ship bow jutting from the sand!
        ctx.save();
        ctx.rotate(-0.18);
        const hullGrad = ctx.createLinearGradient(-70, -90, 70, 10);
        hullGrad.addColorStop(0, hsl(24, 32, 28 - dark * 0.4));
        hullGrad.addColorStop(1, hsl(22, 28, 14 - dark * 0.3));
        ctx.fillStyle = hullGrad;
        ctx.beginPath();
        ctx.moveTo(-78, 14);
        ctx.lineTo(-68, -56);
        ctx.quadraticCurveTo(8, -72, 74, -84);
        ctx.quadraticCurveTo(56, -24, 42, 16);
        ctx.closePath();
        ctx.fill();

        // Plank lines & portholes
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.lineWidth = 1.6;
        for (const y of [-42, -26, -10]) {
          ctx.beginPath();
          ctx.moveTo(-70, y);
          ctx.quadraticCurveTo(0, y - 10, 58, y - 18);
          ctx.stroke();
        }
        ctx.fillStyle = '#091624';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 2.2;
        for (const px of [-32, 4]) {
          ctx.beginPath();
          ctx.arc(px, -32, 8.5, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }

        // Broken mast & bowsprit
        ctx.strokeStyle = hsl(24, 28, 22 - dark * 0.4);
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(46, -74);
        ctx.lineTo(106, -108);
        ctx.moveTo(-26, -54);
        ctx.lineTo(-22, -118);
        ctx.stroke();
        ctx.restore();
      } else if (d.kind === 'crystal_cluster') {
        // Translucent Bioluminescent Quartz Crystal Spires!
        const pulse = 0.55 + Math.sin(t * 2.1 + d.phase) * 0.18 + lighting.biolum * 0.45;
        const glow = ctx.createRadialGradient(0, -40, 6, 0, -40, 84);
        glow.addColorStop(0, `rgba(56, 189, 248, ${(pulse * 0.55).toFixed(2)})`);
        glow.addColorStop(0.55, `rgba(167, 139, 250, ${(pulse * 0.28).toFixed(2)})`);
        glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -40, 84, 0, TAU);
        ctx.fill();
        ctx.restore();

        const spires = [
          { x: -18, h: 52, w: 12, ang: -0.28, hue: 266 },
          { x: 0, h: 78, w: 15, ang: 0.04, hue: 194 },
          { x: 18, h: 60, w: 13, ang: 0.26, hue: 215 },
          { x: -6, h: 42, w: 10, ang: -0.1, hue: 180 },
        ];
        for (const sp of spires) {
          ctx.save();
          ctx.translate(sp.x, 4);
          ctx.rotate(sp.ang);
          const cg = ctx.createLinearGradient(0, -sp.h, 0, 0);
          cg.addColorStop(0, hsl(sp.hue, 95, 82, 0.88));
          cg.addColorStop(0.55, hsl(sp.hue, 84, 58, 0.78));
          cg.addColorStop(1, hsl(sp.hue + 14, 70, 32, 0.85));
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.moveTo(0, -sp.h);
          ctx.lineTo(sp.w * 0.65, -sp.h * 0.75);
          ctx.lineTo(sp.w * 0.55, 0);
          ctx.lineTo(-sp.w * 0.55, 0);
          ctx.lineTo(-sp.w * 0.65, -sp.h * 0.75);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }

  _drawWaveMaker(ctx, env, lighting, t) {
    if (!env.waveMaker) return;
    // Sleek compact wave-maker jet mounted on upper-left glass wall
    const jy = env.waterSurfaceY + 110;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 36, 56, 0.82)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(4, jy - 16, 30, 32, [4, 12, 12, 4]);
    ctx.fill();
    ctx.stroke();

    // Glowing aqua flow indicator ring
    const pulse = 0.6 + Math.sin(t * 6) * 0.35;
    ctx.fillStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(19, jy, 5, 0, TAU);
    ctx.fill();

    // Shimmering translucent current streamlines flowing across the tank
    ctx.lineCap = 'round';
    for (const s of env.currentStreaks) {
      const grad = ctx.createLinearGradient(s.x - s.len, s.y, s.x, s.y);
      grad.addColorStop(0, 'rgba(186, 244, 255, 0)');
      grad.addColorStop(0.5, `rgba(186, 244, 255, ${s.alpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(186, 244, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x - s.len, s.y);
      ctx.quadraticCurveTo(s.x - s.len * 0.5, s.y + Math.sin(t * 2 + s.y * 0.03) * 6, s.x, s.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawClam(ctx, env, lighting) {
    const c = env.clam;
    if (!c) return;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.scale, c.scale);

    const openAngle = -0.18 - c.openAmount * 0.52;
    const dark = lighting.ambientDarkness * 16;

    // Glowing luminous pearl tucked inside!
    const pearlGlow = ctx.createRadialGradient(0, -12, 2, 0, -12, 22 + lighting.biolum * 18);
    pearlGlow.addColorStop(0, `rgba(255, 248, 235, ${(0.55 + lighting.biolum * 0.35).toFixed(2)})`);
    pearlGlow.addColorStop(0.5, `rgba(165, 243, 252, ${(0.22 + lighting.biolum * 0.28).toFixed(2)})`);
    pearlGlow.addColorStop(1, 'rgba(165, 243, 252, 0)');
    ctx.fillStyle = pearlGlow;
    ctx.beginPath();
    ctx.arc(0, -12, 24 + lighting.biolum * 18, 0, TAU);
    ctx.fill();

    // Inner pink mantle
    ctx.fillStyle = hsl(330, 48, 42 - dark * 0.4);
    ctx.beginPath();
    ctx.ellipse(0, -6, 26, 9, 0, 0, TAU);
    ctx.fill();

    // The Pearl
    const pg = ctx.createRadialGradient(-3, -15, 1, 0, -12, 8.5);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.6, '#fde2f3');
    pg.addColorStop(1, '#c4b5fd');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, -12, 7.5, 0, TAU);
    ctx.fill();

    // Lower shell
    ctx.fillStyle = hsl(280, 22, 34 - dark * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, -2, 32, 11, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();

    // Upper hinged shell
    ctx.save();
    ctx.translate(-26, -4);
    ctx.rotate(openAngle);
    const sg = ctx.createLinearGradient(0, -22, 54, 4);
    sg.addColorStop(0, hsl(272, 28, 48 - dark * 0.6));
    sg.addColorStop(1, hsl(255, 26, 30 - dark * 0.5));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(27, -4, 30, 13, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    // Shell ridges
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.lineTo(12 + i * 9, -15 + Math.abs(i - 3) * 1.6);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  _drawAnemones(ctx, env, lighting, t) {
    for (const an of env.anemones) {
      ctx.save();
      ctx.translate(an.x, an.y);

      // Soft nocturnal bioluminescent glow
      if (lighting.biolum > 0.2) {
        const g = ctx.createRadialGradient(0, -24, 6, 0, -24, 72);
        g.addColorStop(0, an.baseColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = lighting.biolum * 0.38;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -24, 72, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // Tentacles
      for (const tent of an.tentacles) {
        const sway = Math.sin(t * 1.9 + tent.phase) * 0.26;
        const ang = tent.angle + sway;
        const cx = Math.cos(ang - sway * 0.5) * tent.length * 0.55;
        const cy = Math.sin(ang - sway * 0.5) * tent.length * 0.55;
        const tx = Math.cos(ang) * tent.length;
        const ty = Math.sin(ang) * tent.length;

        ctx.strokeStyle = an.baseColor;
        ctx.lineWidth = tent.width;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(cx, cy, tx, ty);
        ctx.stroke();

        // Glowing rounded bulb tip
        ctx.fillStyle = an.tipColor;
        ctx.globalAlpha = 0.85 + lighting.biolum * 0.15;
        ctx.beginPath();
        ctx.arc(tx, ty, tent.width * 0.55, 0, TAU);
        ctx.fill();
      }

      // Base foot
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = an.baseColor;
      ctx.beginPath();
      ctx.ellipse(0, 4, 24, 11, 0, 0, TAU);
      ctx.fill();

      ctx.restore();
    }
  }

  _drawPlants(ctx, env, layer, lighting, t) {
    const dark = lighting.ambientDarkness * 16;
    for (const p of env.plants) {
      if (p.layer !== layer) continue;
      const swayBase = Math.sin(t * p.swaySpeed + p.phase) * 0.22 + p.bend;

      ctx.save();
      ctx.translate(p.x, p.y);

      if (p.type === 'kelp') {
        const segs = p.segments;
        const stepH = p.height / segs;
        let cx = 0;
        let cy = 0;
        const pts = [{ x: 0, y: 0 }];
        for (let i = 1; i <= segs; i++) {
          const frac = i / segs;
          const localSway = Math.sin(t * p.swaySpeed * 1.15 + p.phase - frac * 2.2) * (14 * frac) + swayBase * (42 * frac * frac);
          cx = localSway;
          cy = -stepH * i;
          pts.push({ x: cx, y: cy });
        }

        const grad = ctx.createLinearGradient(0, 0, 0, -p.height);
        grad.addColorStop(0, hsl(p.hue, 44, 18 - dark * 0.4));
        grad.addColorStop(0.6, hsl(p.hue + 6, 52, 31 - dark * 0.6));
        grad.addColorStop(1, hsl(p.hue + 14, 62, 46 - dark * 0.7));

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-p.width * 0.45, 0);
        for (let i = 1; i < pts.length; i++) {
          const w = p.width * 0.5 * (1 - (i / pts.length) * 0.72);
          ctx.lineTo(pts[i].x - w, pts[i].y);
        }
        const tip = pts[pts.length - 1];
        ctx.lineTo(tip.x, tip.y - 4);
        for (let i = pts.length - 1; i >= 1; i--) {
          const w = p.width * 0.5 * (1 - (i / pts.length) * 0.72);
          ctx.lineTo(pts[i].x + w, pts[i].y);
        }
        ctx.lineTo(p.width * 0.45, 0);
        ctx.closePath();
        ctx.fill();

        // Center vein highlight
        ctx.strokeStyle = hsl(p.hue + 16, 65, 58 - dark * 0.7, 0.28);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      } else if (p.type === 'sword') {
        const tipX = swayBase * 45;
        const tipY = -p.height;
        const grad = ctx.createLinearGradient(0, 0, tipX, tipY);
        grad.addColorStop(0, hsl(p.hue, 48, 19 - dark * 0.4));
        grad.addColorStop(0.55, hsl(p.hue + 8, 56, 33 - dark * 0.6));
        grad.addColorStop(1, hsl(p.hue + 15, 62, 46 - dark * 0.7));
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-p.width * 0.9, -p.height * 0.35, tipX - p.width * 0.65, -p.height * 0.75, tipX, tipY);
        ctx.bezierCurveTo(tipX + p.width * 0.65, -p.height * 0.75, p.width * 0.9, -p.height * 0.35, 0, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = hsl(p.hue + 18, 65, 56 - dark * 0.6, 0.32);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(tipX * 0.35, -p.height * 0.5, tipX, tipY);
        ctx.stroke();
      } else if (p.type === 'cabomba') {
        const segs = 8;
        const tipX = swayBase * 52;
        ctx.strokeStyle = hsl(p.hue, 48, 28 - dark * 0.5);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let i = 1; i <= segs; i++) {
          const f = i / segs;
          const x = tipX * f * f + Math.sin(t * p.swaySpeed + p.phase - f * 2) * 8 * f;
          const y = -p.height * f;
          ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Feathery whorled leaf fronds
        for (let i = 2; i <= segs; i++) {
          const f = i / segs;
          const x = tipX * f * f + Math.sin(t * p.swaySpeed + p.phase - f * 2) * 8 * f;
          const y = -p.height * f;
          const frondW = p.width * (1.15 - f * 0.45);
          ctx.fillStyle = hsl(p.hue + f * 12, 56, 36 + f * 12 - dark * 0.6, 0.78);
          ctx.beginPath();
          ctx.ellipse(x - frondW * 0.48, y, frondW * 0.55, 3.6, -0.22, 0, TAU);
          ctx.ellipse(x + frondW * 0.48, y, frondW * 0.55, 3.6, 0.22, 0, TAU);
          ctx.fill();
        }
      } else if (p.type === 'seafan') {
        // Branching coral sea fan that softly glows at night
        const drawBranch = (x, y, len, ang, depth) => {
          if (depth <= 0 || len < 10) return;
          const nx = x + Math.cos(ang) * len;
          const ny = y + Math.sin(ang) * len;
          ctx.strokeStyle = hsl(p.hue, 65, 44 + (4 - depth) * 7 - dark * 0.3, 0.82);
          ctx.lineWidth = Math.max(1.2, depth * 1.45);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          if (depth === 1 && lighting.biolum > 0.25) {
            ctx.fillStyle = hsl(p.hue + 25, 95, 76, lighting.biolum * 0.8);
            ctx.beginPath();
            ctx.arc(nx, ny, 2.3, 0, TAU);
            ctx.fill();
          }

          const spread = 0.42;
          drawBranch(nx, ny, len * 0.72, ang - spread + swayBase * 0.08, depth - 1);
          drawBranch(nx, ny, len * 0.72, ang + spread + swayBase * 0.08, depth - 1);
        };
        drawBranch(0, 0, p.height * 0.34, -Math.PI / 2 + swayBase * 0.14, 4);
      }

      ctx.restore();
    }
  }

  _drawSandFloor(ctx, env, lighting, t) {
    const w = env.width;
    const h = env.height;
    const steps = 40;

    // Sand terrain fill (top sunlit sand crest shading down into deep cutaway substrate behind dock)
    const sandTop = h - Math.max(195, h * 0.22);
    const sandGrad = ctx.createLinearGradient(0, sandTop, 0, h);
    sandGrad.addColorStop(0, lighting.sandLight);
    sandGrad.addColorStop(0.38, lighting.sandTint);
    sandGrad.addColorStop(0.78, '#0c1928');
    sandGrad.addColorStop(1, '#040b14');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      ctx.lineTo(x, env.getFloorY(x));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = sandGrad;
    ctx.fill();

    // Clip to sand for projected undulating caustic light ribbons
    ctx.clip();
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = lighting.surfaceGlow;
    ctx.globalAlpha = lighting.causticAlpha * 0.85;
    ctx.lineWidth = 2.4;
    for (let row = 0; row < 3; row++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 22) {
        const baseY = env.getFloorY(x) + 12 + row * 19;
        const wave = Math.sin(x * 0.025 + t * 1.45 + row * 1.7) * 5.5 + Math.cos(x * 0.041 - t * 1.1) * 3.5;
        if (x === 0) ctx.moveTo(x, baseY + wave);
        else ctx.lineTo(x, baseY + wave);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Smooth pebbles embedded in sand
    const dark = lighting.ambientDarkness * 20;
    for (const pb of env.pebbles) {
      ctx.save();
      ctx.translate(pb.x, pb.y);
      ctx.rotate(pb.rot);
      ctx.fillStyle = pb.warm
        ? hsl(36, 22, 42 + pb.shade * 0.4 - dark * 0.6)
        : hsl(204, 16, 36 + pb.shade * 0.4 - dark * 0.6);
      ctx.beginPath();
      ctx.ellipse(0, 0, pb.rx, pb.ry, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Soft bright top ridge along sand contour
    ctx.save();
    ctx.strokeStyle = `rgba(255, 245, 225, ${(0.18 * (1 - lighting.ambientDarkness * 0.6)).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * w;
      const y = env.getFloorY(x);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawFishShadows(ctx, env, fishes, lighting) {
    ctx.save();
    for (const f of fishes) {
      const floorY = env.getFloorY(f.x);
      const altitude = floorY - f.y;
      if (altitude < 180 && altitude > -12) {
        const proximity = clamp(1 - altitude / 180, 0, 1);
        ctx.fillStyle = `rgba(3, 12, 24, ${(proximity * 0.28 * (1 - lighting.ambientDarkness * 0.5)).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(f.x + altitude * 0.14, floorY + 6, f.currentSize * (0.75 + proximity * 0.35), f.currentSize * 0.22, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawEggs(ctx, eggs, lighting, t) {
    for (const e of eggs) {
      const pulse = 1 + Math.sin(t * 4.5 + e.wobble) * 0.08;
      ctx.save();
      ctx.translate(e.x, e.y);

      // Soft luminous pearl membrane
      const grad = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, e.radius * 1.8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, e.color);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.78 + lighting.biolum * 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.6 * pulse, 0, TAU);
      ctx.fill();

      // Tiny inner embryo dot as hatching nears
      if (e.progress > 0.45) {
        ctx.fillStyle = '#0f172a';
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(e.radius * 0.25, -e.radius * 0.1, e.radius * 0.28, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawRemains(ctx, remains, lighting, t) {
    if (!remains || remains.length === 0) return;
    for (const r of remains) {
      const frac = clamp(r.bitesLeft / Math.max(1, r.maxBites), 0.25, 1);
      const rad = r.radius * (0.45 + frac * 0.55);
      ctx.save();
      ctx.translate(r.x, r.y);

      // Soft bioluminescent nutrient shimmer signaling food to scavengers
      const aura = ctx.createRadialGradient(0, 0, rad * 0.15, 0, 0, rad * 2.1);
      aura.addColorStop(0, `rgba(253, 230, 138, ${(0.22 + lighting.biolum * 0.2).toFixed(2)})`);
      aura.addColorStop(1, 'rgba(253, 230, 138, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 2.1, 0, TAU);
      ctx.fill();

      // Delicate organic fallen fish morsel resting softly on the sand
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = r.bellyColor || '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(0, 0, rad * 1.15, rad * 0.55, Math.sin(t + r.phase) * 0.06, 0, TAU);
      ctx.fill();

      // Soft pearlescent dorsal tint & tiny nibbled morsels around it
      ctx.fillStyle = r.color || '#94a3b8';
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(-rad * 0.15, rad * 0.12, rad * 0.78, rad * 0.26, 0, 0, TAU);
      ctx.fill();

      // Floating tiny nutrient spores rising gently
      ctx.fillStyle = '#fde68a';
      ctx.globalAlpha = 0.55;
      for (let k = 0; k < 2; k++) {
        const lift = ((t * 12 + r.phase * 5 + k * 9) % 18);
        ctx.beginPath();
        ctx.arc(Math.sin(t * 2 + k + r.phase) * rad * 0.5, -lift, 1.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawFood(ctx, foods, t) {
    for (const f of foods) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot + Math.sin(t * 3 + f.phase) * 0.35);

      if (f.kind === 'flake') {
        // Colorful drifting tropical flakes
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, f.radius * 1.4, f.radius * 0.72, 0, 0, TAU);
        ctx.fill();
      } else if (f.kind === 'kelp') {
        // Lush leafy green seaweed ribbon / algae wafer
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.ellipse(0, 0, f.radius * 1.35, f.radius * 0.82, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#86efac';
        ctx.beginPath();
        ctx.ellipse(-f.radius * 0.25, -f.radius * 0.18, f.radius * 0.55, f.radius * 0.26, -0.2, 0, TAU);
        ctx.fill();
      } else if (f.kind === 'plankton') {
        // Shimmering live brine shrimp plankton mote
        ctx.fillStyle = 'rgba(253, 186, 116, 0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 0, f.radius * 1.35, f.radius * 0.7, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(f.radius * 0.4, 0, f.radius * 0.35, 0, TAU);
        ctx.fill();
      } else {
        // Fresh raw squid / fish fillet chunk for Reef Sharks, Lionfish, Eagle Rays & Axolotls
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.roundRect(-f.radius * 1.1, -f.radius * 0.72, f.radius * 2.2, f.radius * 1.44, f.radius * 0.6);
        ctx.fill();
        ctx.fillStyle = '#fff1f2';
        ctx.beginPath();
        ctx.ellipse(-f.radius * 0.2, -f.radius * 0.18, f.radius * 0.68, f.radius * 0.32, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawMotes(ctx, env, lighting, t) {
    ctx.save();
    for (const m of env.motes) {
      const twinkle = 0.45 + 0.55 * Math.sin(t * 1.8 + m.phase);
      if (m.glow && lighting.biolum > 0.2) {
        ctx.fillStyle = hsl(m.hue, 92, 74, twinkle * (0.28 + lighting.biolum * 0.65));
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * (1.1 + lighting.biolum * 0.7), 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(215, 245, 255, ${(twinkle * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawBubbles(ctx, env) {
    ctx.save();
    for (const b of env.bubbles) {
      ctx.strokeStyle = `rgba(215, 248, 255, ${b.alpha.toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.fillStyle = `rgba(185, 240, 255, ${(b.alpha * 0.22).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Tiny specular crescent
      ctx.fillStyle = `rgba(255, 255, 255, ${(b.alpha * 0.9).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.34, b.y - b.r * 0.34, Math.max(0.7, b.r * 0.26), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawParticles(ctx, particles) {
    ctx.save();
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.translate(p.x, p.y);

      if (p.kind === 'heart') {
        const s = p.size;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.5, -s * 1.1, 0, -s * 0.45);
        ctx.bezierCurveTo(s * 0.5, -s * 1.1, s, -s * 0.4, 0, s * 0.35);
        ctx.fill();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TAU);
        ctx.stroke();
      } else if (p.kind === 'sparkle') {
        ctx.fillStyle = p.color;
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(0, 0, s, 0);
        ctx.quadraticCurveTo(0, 0, 0, s);
        ctx.quadraticCurveTo(0, 0, -s, 0);
        ctx.quadraticCurveTo(0, 0, 0, -s);
        ctx.fill();
      } else if (p.kind === 'ink') {
        const g = ctx.createRadialGradient(0, 0, p.size * 0.1, 0, 0, p.size);
        g.addColorStop(0, 'rgba(18, 16, 36, 0.72)');
        g.addColorStop(0.65, 'rgba(30, 27, 52, 0.36)');
        g.addColorStop(1, 'rgba(18, 16, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawWaterSurface(ctx, env, lighting, t) {
    const w = env.width;
    const sy = env.waterSurfaceY;

    ctx.save();
    // Translucent wavy meniscus band
    ctx.beginPath();
    ctx.moveTo(0, sy);
    for (let x = 0; x <= w; x += 24) {
      const wave = Math.sin(x * 0.014 + t * 1.7) * 3.2 + Math.cos(x * 0.029 - t * 1.2) * 1.8;
      ctx.lineTo(x, sy + wave);
    }
    ctx.lineTo(w, sy + 14);
    ctx.lineTo(0, sy + 14);
    ctx.closePath();

    const menGrad = ctx.createLinearGradient(0, sy - 4, 0, sy + 14);
    menGrad.addColorStop(0, lighting.surfaceGlow);
    menGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = menGrad;
    ctx.fill();

    // Crisp gleaming water-line ribbon
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = lighting.surfaceGlow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 18) {
      const wave = Math.sin(x * 0.014 + t * 1.7) * 3.2 + Math.cos(x * 0.029 - t * 1.2) * 1.8;
      if (x === 0) ctx.moveTo(x, sy + wave);
      else ctx.lineTo(x, sy + wave);
    }
    ctx.stroke();

    // Expanding surface ripples
    for (const r of env.ripples) {
      ctx.strokeStyle = lighting.surfaceGlow;
      ctx.globalAlpha = r.alpha;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(r.x, sy + 2, r.radius, r.radius * 0.14, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawWeather(ctx, env, lighting) {
    if (env.raindrops.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(205, 240, 255, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      for (const d of env.raindrops) {
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - 1.8, d.y + d.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (env.petals.length > 0) {
      ctx.save();
      for (const p of env.petals) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = clamp(p.life / 4, 0, 0.88);
        ctx.fillStyle = lighting.biolum > 0.5 ? '#fbcfe8' : '#fda4af';
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 0.6);
        ctx.bezierCurveTo(p.size * 0.85, -p.size * 0.7, p.size * 0.9, p.size * 0.65, 0, p.size * 0.55);
        ctx.bezierCurveTo(-p.size * 0.9, p.size * 0.65, -p.size * 0.85, -p.size * 0.7, 0, -p.size * 0.6);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  _drawAlgaeAndClarity(ctx, env) {
    // Subtle murky green-amber veil if water clarity dips
    const haze = clamp((100 - env.waterClarity) / 100, 0, 0.75);
    if (haze > 0.04) {
      ctx.save();
      ctx.fillStyle = `rgba(48, 92, 54, ${(haze * 0.28).toFixed(3)})`;
      ctx.fillRect(0, env.waterSurfaceY, env.width, env.height - env.waterSurfaceY);
      ctx.restore();
    }

    // Organic mossy algae patches growing on front glass edges
    if (env.algaeSpots.length > 0) {
      ctx.save();
      for (const s of env.algaeSpots) {
        const g = ctx.createRadialGradient(s.x, s.y, s.radius * 0.1, s.x, s.y, s.radius);
        g.addColorStop(0, hsl(s.hue, 45, 32, s.opacity));
        g.addColorStop(0.65, hsl(s.hue - 6, 42, 26, s.opacity * 0.55));
        g.addColorStop(1, hsl(s.hue, 40, 20, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, TAU);
        ctx.fill();

        for (const l of s.lobes) {
          const lx = s.x + Math.cos(l.ang) * s.radius * l.dist;
          const ly = s.y + Math.sin(l.ang) * s.radius * l.dist;
          ctx.beginPath();
          ctx.arc(lx, ly, s.radius * l.r * 0.55, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  _drawCaretakerVisuals(ctx, env, caretaker, t) {
    // 1. Magnetic Glass Sweeper Drone when actively cleaning
    if (caretaker.cleaner.active) {
      const cl = caretaker.cleaner;
      ctx.save();
      ctx.translate(cl.x, cl.y);

      // Luminous cleaning halo
      const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 56);
      halo.addColorStop(0, 'rgba(125, 249, 255, 0.34)');
      halo.addColorStop(1, 'rgba(125, 249, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, TAU);
      ctx.fill();

      // Sleek frosted magnetic glass scrubber pad
      ctx.fillStyle = 'rgba(224, 247, 255, 0.85)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -14, 48, 28, 12);
      ctx.fill();
      ctx.stroke();

      // Inner cyan LED pulse bar
      const pulse = 0.65 + Math.sin(t * 8) * 0.35;
      ctx.fillStyle = `rgba(14, 165, 233, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(-12, -3.5, 24, 7, 3.5);
      ctx.fill();

      ctx.restore();
    }

    // 2. Surface Auto-Feeder Shimmer Halo
    if (caretaker.feederEffect && caretaker.feederEffect.timer > 0) {
      const fe = caretaker.feederEffect;
      const a = clamp(fe.timer / fe.duration, 0, 1);
      ctx.save();
      const grad = ctx.createRadialGradient(fe.x, env.waterSurfaceY, 4, fe.x, env.waterSurfaceY + 18, 68);
      grad.addColorStop(0, `rgba(253, 224, 71, ${(a * 0.55).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fe.x, env.waterSurfaceY + 10, 68, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // 3. Rescue / Restock Gentle Light Beam
    if (caretaker.rescueBeam && caretaker.rescueBeam.timer > 0) {
      const rb = caretaker.rescueBeam;
      const a = clamp(rb.timer / rb.duration, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const grad = ctx.createLinearGradient(rb.x, env.waterSurfaceY, rb.x, rb.y + 40);
      grad.addColorStop(0, `rgba(125, 249, 255, ${(a * 0.45).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(125, 249, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rb.x - 16, env.waterSurfaceY);
      ctx.lineTo(rb.x + 16, env.waterSurfaceY);
      ctx.lineTo(rb.x + 42, rb.y + 40);
      ctx.lineTo(rb.x - 42, rb.y + 40);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawIntentionCues(ctx, fishes, t) {
    const fishMap = new Map(fishes.map((f) => [f.id, f]));
    for (const f of fishes) {
      const cue = f.getEmotionCue ? f.getEmotionCue() : null;
      if (!cue) continue;

      const bob = Math.sin(t * 5.2 + f.patternSeed) * 2.5;
      const cx = f.x;
      const cy = f.y - f.currentSize * 0.95 - 10 + bob;

      ctx.save();
      if (cue.kind === 'hunt') {
        // Subtle dotted target lock line ONLY during active lunge
        if (f.state === 'hunting' && f.preyId) {
          const prey = fishMap.get(f.preyId);
          if (prey && prey.alive) {
            ctx.strokeStyle = 'rgba(251, 113, 133, 0.28)';
            ctx.lineWidth = 1.25;
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.moveTo(f.x, f.y);
            ctx.lineTo(prey.x, prey.y);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        // Sleek crimson hunter '!' micro-badge
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.arc(cx, cy, 8.5, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#fda4af';
        ctx.fillRect(cx - 1.1, cy - 4.4, 2.2, 5.2);
        ctx.beginPath();
        ctx.arc(cx, cy + 3.2, 1.25, 0, TAU);
        ctx.fill();
      } else if (cue.kind === 'clash') {
        // Crisp amber territorial spark bolt above sparring Betta or egg-guarding parent
        ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.82)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(cx + 1, cy - 4.8);
        ctx.lineTo(cx - 3.2, cy + 0.5);
        ctx.lineTo(cx + 0.2, cy + 0.5);
        ctx.lineTo(cx - 1, cy + 4.8);
        ctx.lineTo(cx + 3.2, cy - 0.5);
        ctx.lineTo(cx - 0.2, cy - 0.5);
        ctx.closePath();
        ctx.fill();
      } else if (cue.kind === 'hungry') {
        // Whisper-soft translucent hungry pulse dot (never loud or noisy)
        const pulse = 0.45 + Math.sin(t * 3.2 + f.patternSeed) * 0.28;
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#fdba74';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, 4.6, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawHoverWhisper(ctx, fish) {
    const label = `${fish.name} · ${fish.getStateLabel()}`;
    ctx.save();
    ctx.font = '500 11.5px -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = ctx.measureText(label).width;
    const padX = 10;
    const dotSpace = 12;
    const boxW = textW + padX * 2 + dotSpace;
    const boxH = 23;
    const x = fish.x - boxW * 0.5;
    const y = fish.y - fish.currentSize * 1.15 - boxH - 8;

    ctx.fillStyle = 'rgba(6, 20, 36, 0.78)';
    ctx.strokeStyle = 'rgba(165, 232, 255, 0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 999);
    ctx.fill();
    ctx.stroke();

    // Satiation status dot (green = content, amber = hungry, coral = starving/hunting)
    const dotColor =
      fish.state === 'hunting' || fish.state === 'stalking'
        ? '#fb7185'
        : fish.hunger > 70
          ? '#fb923c'
          : '#34d399';
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(x + padX + 3, y + boxH * 0.5, 3.2, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#ecfeff';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + padX + dotSpace, y + boxH * 0.5 + 0.5);
    ctx.restore();
  }

  _drawLightWand(ctx, x, y, t) {
    const pulse = 1 + Math.sin(t * 7.5) * 0.14;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'screen';

    // Luminous aqua-gold underwater glow aura
    const outer = ctx.createRadialGradient(0, 0, 2, 0, 0, 48 * pulse);
    outer.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    outer.addColorStop(0.35, 'rgba(56, 189, 248, 0.5)');
    outer.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(0, 0, 48 * pulse, 0, TAU);
    ctx.fill();

    // Rotating delicate energy ring
    ctx.strokeStyle = 'rgba(224, 247, 255, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 14 * pulse, t * 2, t * 2 + Math.PI * 1.35);
    ctx.stroke();

    // Bright pearl core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  _drawSpongeCursor(ctx, x, y, down) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = down ? 'rgba(125, 249, 255, 0.38)' : 'rgba(224, 247, 255, 0.22)';
    ctx.strokeStyle = 'rgba(186, 244, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, down ? 34 : 26, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawGlassVignette(ctx, w, h, lighting) {
    ctx.save();
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.56);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, `rgba(2, 10, 22, ${(0.34 + lighting.ambientDarkness * 0.16).toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Delicate diagonal glass reflection sheen on far top-left
    const sheen = ctx.createLinearGradient(0, 0, w * 0.35, h * 0.35);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.32, 0);
    ctx.lineTo(0, h * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
