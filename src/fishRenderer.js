// Painterly procedural 2D renderer for all 12 aquatic species:
// articulated fin rays, subtle gill breathing, iridescent scale shimmer,
// genetic markings, rare mutations, bioluminescent glow, and mini portrait renderer.

import { MUTATIONS, SPECIES } from './species.js';
import { clamp, hsl, shiftHexHue, TAU } from './utils.js';

function resolveFishColors(fish) {
  const sp = fish.species;
  const mut = MUTATIONS[fish.mutation] || MUTATIONS.normal;
  const hs = fish.hueShift || 0;

  if (mut.id === 'golden') {
    return {
      primary: hsl(44 + hs * 0.3, 92, 62),
      secondary: hsl(34 + hs * 0.3, 95, 50),
      belly: hsl(50, 95, 84),
      fin: hsl(46, 95, 72, 0.74),
      accent: hsl(28, 85, 38),
      glow: hsl(46, 100, 68, 0.45),
      rubyEye: false,
    };
  }
  if (mut.id === 'albino') {
    return {
      primary: hsl(350 + hs * 0.2, 22, 92),
      secondary: hsl(345, 58, 80),
      belly: hsl(0, 0, 98),
      fin: hsl(345, 55, 88, 0.72),
      accent: hsl(350, 75, 58),
      glow: hsl(340, 80, 90, 0.35),
      rubyEye: true,
    };
  }
  const sat = mut.satShift;
  const light = mut.lightShift;
  return {
    primary: shiftHexHue(sp.palette.primary, hs, sat, light),
    secondary: shiftHexHue(sp.palette.secondary, hs * 0.7, sat, light),
    belly: shiftHexHue(sp.palette.belly, hs * 0.4, sat * 0.5, light),
    fin: shiftHexHue(sp.palette.fin, hs * 0.8, sat, light, 0.75),
    accent: shiftHexHue(sp.palette.accent, hs * 0.5, sat * 0.5, light * 0.5),
    glow: shiftHexHue(sp.palette.accent, hs, 30, 18, 0.55),
    rubyEye: false,
  };
}

export function drawFish(ctx, fish, lighting, isSelected = false) {
  const sp = fish.species;
  const size = fish.currentSize;
  const colors = resolveFishColors(fish);
  const mut = MUTATIONS[fish.mutation] || MUTATIONS.normal;
  const glowPower = clamp(
    sp.bioluminescent * lighting.biolum + mut.glowBoost * (0.35 + lighting.biolum * 0.8),
    0,
    1.35
  );

  ctx.save();
  ctx.translate(fish.x, fish.y);

  // Subtle selection focus ring when inspected or followed
  if (isSelected) {
    const pulse = 1 + Math.sin(fish.swimPhase * 0.6) * 0.07;
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 244, 255, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, size * 1.48 * pulse, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // Bioluminescent aura at dusk/midnight or on rare glowing variants
  if (glowPower > 0.14) {
    const auraR = size * (1.85 + glowPower * 1.15);
    const gr = ctx.createRadialGradient(0, 0, size * 0.14, 0, 0, auraR);
    gr.addColorStop(0, colors.glow);
    gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = clamp(glowPower * 0.65, 0, 0.85);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Upright / specialized body orientations
  if (sp.bodyStyle === 'jelly') {
    drawMoonJelly(ctx, fish, size, colors, lighting, glowPower);
    ctx.restore();
    return;
  }

  if (sp.bodyStyle === 'seahorse') {
    drawSeahorse(ctx, fish, size, colors, lighting);
    ctx.restore();
    return;
  }

  if (sp.bodyStyle === 'snail') {
    drawMysterySnail(ctx, fish, size, colors, lighting);
    ctx.restore();
    return;
  }

  // Standard fish orientation with silky 3D-like banking turn (or gentle belly-up roll when passing)
  const vf = fish.visualFacing ?? fish.facing;
  const facingLeft = vf < 0;
  const bankScale = (facingLeft ? -1 : 1) * Math.max(0.28, Math.abs(vf));
  const pitch = clamp(fish.pitchAngle, -0.55, 0.55);
  ctx.scale(bankScale, 1);
  if (fish.state === 'dying') {
    ctx.rotate(fish.rollAngle || 0);
    ctx.globalAlpha = clamp(0.32 + (fish.dyingTimer / 4.6) * 0.68, 0.28, 0.96);
  } else {
    ctx.rotate(facingLeft ? -pitch : pitch);
  }

  const isFry = fish.stage === 'fry';
  // Visible maturation (0 = newborn baby fry -> 1 = full adult plumage & stripes!)
  const maturity = clamp((fish.age ?? 120) / 92, 0, 1);
  if (isFry) ctx.globalAlpha = 0.78 + maturity * 0.22;

  const tailWag = Math.sin(fish.swimPhase) * (0.22 + clamp(fish.speedRatio * 0.16, 0, 0.25));
  const bodyFlex = Math.sin(fish.swimPhase - 0.7) * 0.08 * clamp(fish.speedRatio, 0.2, 1.1);
  const finFlutter = Math.sin(fish.swimPhase * 1.35 + 1.1);
  const breath = Math.sin(fish.swimPhase * 0.45) * 0.5 + 0.5;

  switch (sp.bodyStyle) {
    case 'tetra':
      drawNeonTetra(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, lighting, isFry, maturity);
      break;
    case 'koi':
      drawVeilKoi(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, breath, isFry, maturity);
      break;
    case 'betta':
      drawCrownBetta(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, breath, isFry, maturity);
      break;
    case 'clown':
      drawClownfish(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, breath, isFry, maturity);
      break;
    case 'angel':
      drawAngelfish(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, breath, isFry, maturity);
      break;
    case 'cory':
      drawCoryCatfish(ctx, fish, size, colors, tailWag, finFlutter, isFry);
      break;
    case 'lionfish':
      drawLionfish(ctx, fish, size, colors, tailWag, finFlutter, breath, isFry);
      break;
    case 'axolotl':
      drawAxolotl(ctx, fish, size, colors, tailWag, finFlutter, isFry);
      break;
    case 'shrimp':
      drawCherryShrimp(ctx, fish, size, colors, tailWag, finFlutter);
      break;
    case 'turtle':
      drawSeaTurtle(ctx, fish, size, colors, finFlutter, isFry);
      break;
    case 'ray':
      drawEagleRay(ctx, fish, size, colors, finFlutter, isFry);
      break;
    case 'shark':
      drawReefShark(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, isFry);
      break;
    case 'crab':
      drawHermitCrab(ctx, fish, size, colors, finFlutter);
      break;
    case 'eel':
      drawMorayEel(ctx, fish, size, colors, breath, isFry);
      break;
    case 'octopus':
      drawReefOctopus(ctx, fish, size, colors, lighting);
      break;
    case 'mandarin':
      drawMandarinDragonet(ctx, fish, size, colors, tailWag, finFlutter, lighting, isFry);
      break;
    case 'puffer':
      drawPufferfish(ctx, fish, size, colors, tailWag, finFlutter, isFry);
      break;
    case 'tang':
      drawBlueTang(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, breath, isFry);
      break;
    case 'wrasse':
      drawCleanerWrasse(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, lighting, isFry);
      break;
    default:
      drawNeonTetra(ctx, fish, size, colors, tailWag, bodyFlex, finFlutter, lighting, isFry);
  }

  // Subtle sunlit caustic rim sheen on back of swimming fish
  if (sp.bodyStyle !== 'shrimp' && sp.bodyStyle !== 'axolotl' && sp.bodyStyle !== 'crab' && sp.bodyStyle !== 'turtle' && sp.bodyStyle !== 'octopus' && sp.bodyStyle !== 'eel') {
    ctx.save();
    ctx.globalAlpha = 0.22 * (1 - lighting.ambientDarkness * 0.65);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(size * 0.12, -size * 0.23, size * 0.42, size * 0.09, -0.1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Subtle mouth open puff when biting food or gulping surface air
  if (fish.biteTimer > 0 && sp.bodyStyle !== 'shrimp') {
    ctx.fillStyle = 'rgba(224, 247, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(size * 0.96, size * 0.06, size * 0.09 * clamp(fish.biteTimer * 3, 0, 1), 0, TAU);
    ctx.fill();
  }

  // Elder subtle golden aura
  if (fish.stage === 'elder') {
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 1.06, size * 0.55, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// Crisp miniature species portrait renderer for the Species Drawer
export function renderSpeciesPortrait(canvas, speciesId) {
  const sp = SPECIES[speciesId];
  if (!sp) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = 68;
  const h = 42;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const mockFish = {
    species: sp,
    speciesId: sp.id,
    x: w * 0.52,
    y: sp.bodyStyle === 'jelly' ? h * 0.44 : sp.bodyStyle === 'seahorse' ? h * 0.5 : h * 0.54,
    vx: 25,
    vy: 0,
    facing: 1,
    visualFacing: 1,
    pitchAngle: 0,
    mutation: 'normal',
    hueShift: 0,
    patternSeed: 2.3,
    currentSize: clamp(sp.baseSize * 0.56, 11, 17),
    swimPhase: 1.2,
    speedRatio: 0.45,
    stage: 'adult',
    state: 'cruising',
    flareAmount: 0.2,
    biteTimer: 0,
    gillFlick: 0.2,
    walkPhase: 0.6,
    hitchedPlant: null,
  };
  const mockLighting = { biolum: 0.25, ambientDarkness: 0.05 };
  drawFish(ctx, mockFish, mockLighting, false);
  ctx.restore();
}

function drawEye(ctx, x, y, r, rubyEye = false, isFry = false, ringColor = '#e2e8f0') {
  const er = isFry ? r * 1.42 : r;
  // Metallic iris ring
  ctx.fillStyle = rubyEye ? '#fecdd3' : ringColor;
  ctx.beginPath();
  ctx.arc(x, y, er, 0, TAU);
  ctx.fill();
  // Deep pupil
  ctx.fillStyle = rubyEye ? '#be123c' : '#091122';
  ctx.beginPath();
  ctx.arc(x + er * 0.12, y, er * 0.62, 0, TAU);
  ctx.fill();
  // Glossy curved catchlight
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + er * 0.28, y - er * 0.26, er * 0.28, 0, TAU);
  ctx.fill();
  ctx.globalAlpha *= 0.65;
  ctx.beginPath();
  ctx.arc(x - er * 0.22, y + er * 0.24, er * 0.12, 0, TAU);
  ctx.fill();
}

function drawGillArc(ctx, x, y, r, breath, color = 'rgba(15, 23, 42, 0.24)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, r * 0.13);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x - breath * r * 0.14, y, r, -0.75, 0.85);
  ctx.stroke();
  ctx.restore();
}

function drawScaleSheen(ctx, s, rows = 2, cols = 4, alpha = 0.14) {
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = Math.max(0.75, s * 0.03);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = s * (0.28 - c * 0.22) + (r % 2) * s * 0.1;
      const sy = s * (-0.12 + r * 0.2);
      ctx.beginPath();
      ctx.arc(sx, sy, s * 0.09, -0.85, 0.85);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 1. NEON TETRA
function drawNeonTetra(ctx, fish, s, c, wag, flex, flutter, lighting, isFry, maturity = 1) {
  const tw = wag * s * 0.72;
  const bf = flex * s;

  // Translucent forked tail with delicate rays
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(-s * 0.68, bf);
  ctx.quadraticCurveTo(-s * 1.1, -s * 0.48 + tw, -s * 1.38, -s * 0.44 + tw);
  ctx.lineTo(-s * 1.04, tw * 0.55 + bf * 0.5);
  ctx.lineTo(-s * 1.38, s * 0.44 + tw);
  ctx.quadraticCurveTo(-s * 1.1, s * 0.48 + tw, -s * 0.68, bf);
  ctx.closePath();
  ctx.fill();

  // Dorsal & anal fins
  ctx.beginPath();
  ctx.moveTo(-s * 0.04, -s * 0.32);
  ctx.quadraticCurveTo(-s * 0.28, -s * 0.76, -s * 0.44, -s * 0.26);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-s * 0.16, s * 0.26);
  ctx.quadraticCurveTo(-s * 0.42, s * 0.62, -s * 0.62, s * 0.18);
  ctx.closePath();
  ctx.fill();

  // Sleek shimmering torpedo body
  const bodyGrad = ctx.createLinearGradient(-s * 0.8, -s * 0.4, s * 0.7, s * 0.4);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.55, c.belly);
  bodyGrad.addColorStop(1, c.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.94, 0);
  ctx.bezierCurveTo(s * 0.56, -s * 0.44, -s * 0.35, -s * 0.4 + bf, -s * 0.8, bf);
  ctx.bezierCurveTo(-s * 0.35, s * 0.4 + bf, s * 0.56, s * 0.42, s * 0.94, 0);
  ctx.closePath();
  ctx.fill();

  // Vivid crimson lower-rear flare
  const redGrad = ctx.createLinearGradient(s * 0.05, 0, -s * 0.78, s * 0.2);
  redGrad.addColorStop(0, 'rgba(255, 51, 92, 0)');
  redGrad.addColorStop(0.35, c.secondary);
  redGrad.addColorStop(1, c.secondary);
  ctx.fillStyle = redGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.08, s * 0.04);
  ctx.quadraticCurveTo(-s * 0.36, s * 0.39 + bf, -s * 0.78, s * 0.02 + bf);
  ctx.lineTo(-s * 0.55, -s * 0.03 + bf);
  ctx.closePath();
  ctx.fill();

  // Electric neon cyan dorsal ribbon
  ctx.save();
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = Math.max(2.1, s * 0.18);
  ctx.lineCap = 'round';
  if (lighting.biolum > 0.22) {
    ctx.shadowColor = c.accent;
    ctx.shadowBlur = 11 * lighting.biolum;
  }
  ctx.beginPath();
  ctx.moveTo(s * 0.64, -s * 0.06);
  ctx.quadraticCurveTo(s * 0.05, -s * 0.15 + bf * 0.5, -s * 0.58, -s * 0.04 + bf);
  ctx.stroke();
  ctx.restore();

  // Translucent pectoral fin
  ctx.fillStyle = 'rgba(205, 247, 255, 0.46)';
  ctx.beginPath();
  ctx.ellipse(s * 0.24, s * 0.15, s * 0.22, s * 0.08, 0.5 + flutter * 0.26, 0, TAU);
  ctx.fill();

  drawEye(ctx, s * 0.57, -s * 0.06, s * 0.145, c.rubyEye, isFry, '#bae6fd');
}

// 2. VEIL KOI
function drawVeilKoi(ctx, fish, s, c, wag, flex, flutter, breath, isFry, maturity = 1) {
  const tw1 = wag * s * 0.85;
  const tw2 = Math.sin(fish.swimPhase - 0.9) * s * 0.48;
  const bf = flex * s;
  const veilGrow = 0.52 + maturity * 0.48; // Babies start with short dainty fins and grow long silk veils!

  // Flowing gossamer dual-veil tail
  const tailGrad = ctx.createLinearGradient(-s * 0.7, 0, -s * (1.2 + 0.82 * veilGrow), tw2);
  tailGrad.addColorStop(0, c.primary);
  tailGrad.addColorStop(0.55, c.fin);
  tailGrad.addColorStop(1, 'rgba(255, 240, 225, 0.12)');
  ctx.fillStyle = tailGrad;

  // Upper lobe
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, -s * 0.04 + bf);
  ctx.bezierCurveTo(-s * (0.96 + 0.24 * veilGrow), -s * 0.82 * veilGrow + tw1 * 0.6, -s * (1.2 + 0.52 * veilGrow), -s * 0.8 * veilGrow + tw2, -s * (1.2 + 0.8 * veilGrow), -s * 0.28 * veilGrow + tw2);
  ctx.quadraticCurveTo(-s * (1.05 + 0.3 * veilGrow), tw1 * 0.35, -s * 0.72, s * 0.04 + bf);
  ctx.closePath();
  ctx.fill();

  // Lower lobe
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, s * 0.04 + bf);
  ctx.bezierCurveTo(-s * (0.96 + 0.24 * veilGrow), s * 0.82 * veilGrow + tw1 * 0.6, -s * (1.2 + 0.52 * veilGrow), s * 0.82 * veilGrow + tw2, -s * (1.2 + 0.8 * veilGrow), s * 0.32 * veilGrow + tw2);
  ctx.quadraticCurveTo(-s * (1.05 + 0.3 * veilGrow), tw1 * 0.35, -s * 0.72, -s * 0.04 + bf);
  ctx.closePath();
  ctx.fill();

  // Fine veil fin rays
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 0.75;
  for (const off of [-0.45, -0.22, 0.22, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.74, bf);
    ctx.quadraticCurveTo(-s * 1.3, off * s + tw1 * 0.45, -s * 1.84, off * s * 0.9 + tw2);
    ctx.stroke();
  }
  ctx.restore();

  // Dorsal sail fin
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(s * 0.26, -s * 0.42);
  ctx.bezierCurveTo(s * 0.02, -s * 0.98, -s * 0.56, -s * 0.94 + tw1 * 0.25, -s * 0.7, -s * 0.32 + bf);
  ctx.closePath();
  ctx.fill();

  // Ventral fin
  ctx.beginPath();
  ctx.moveTo(-s * 0.08, s * 0.42);
  ctx.quadraticCurveTo(-s * 0.4, s * 0.86, -s * 0.6, s * 0.28 + bf);
  ctx.closePath();
  ctx.fill();

  // Sculpted Koi body clipped for calico patterns & delicate scales
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.98, 0.04 * s);
  ctx.bezierCurveTo(s * 0.68, -s * 0.56, -s * 0.25, -s * 0.55 + bf, -s * 0.82, bf);
  ctx.bezierCurveTo(-s * 0.25, s * 0.56 + bf, s * 0.68, s * 0.56, s * 0.98, 0.04 * s);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.55, 0, s * 0.55);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.7, c.belly);
  bodyGrad.addColorStop(1, c.fin);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  const seed = fish.patternSeed || 1.7;
  ctx.fillStyle = c.secondary;
  ctx.beginPath();
  ctx.ellipse(s * (0.38 + Math.sin(seed) * 0.14), -s * 0.18, s * 0.36, s * 0.27, 0.25, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(s * (-0.24 + Math.cos(seed * 1.9) * 0.14), -s * 0.12, s * 0.35, s * 0.28, -0.2, 0, TAU);
  ctx.fill();

  if ((seed * 10) % 10 > 3.5 && fish.mutation === 'normal') {
    ctx.fillStyle = c.accent;
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.ellipse(s * (-0.02 + Math.sin(seed * 3) * 0.18), -s * 0.22, s * 0.14, s * 0.11, 0.4, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-s * 0.48, s * 0.05, s * 0.11, s * 0.09, -0.3, 0, TAU);
    ctx.fill();
  }
  drawScaleSheen(ctx, s, 2, 4, 0.17);
  ctx.restore();

  drawGillArc(ctx, s * 0.42, s * 0.02, s * 0.22, breath, 'rgba(180, 120, 80, 0.28)');

  // Flowing pectoral wing fin
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.ellipse(s * 0.24, s * 0.24, s * 0.36, s * 0.15, 0.46 + flutter * 0.24, 0, TAU);
  ctx.fill();

  // Twin graceful Koi whiskers
  ctx.strokeStyle = c.secondary;
  ctx.lineWidth = Math.max(1.1, s * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.9, s * 0.14);
  ctx.quadraticCurveTo(s * 1.0, s * 0.28, s * 0.86, s * 0.36);
  ctx.stroke();

  drawEye(ctx, s * 0.63, -s * 0.08, s * 0.115, c.rubyEye, isFry, '#fef3c7');
}

// 3. CROWN / HALFMOON BETTA
function drawCrownBetta(ctx, fish, s, c, wag, flex, flutter, breath, isFry, maturity = 1) {
  const veilScale = 0.45 + maturity * 0.55; // Baby bettas visibly sprout their royal halfmoon silk veils!
  const flare = (fish.flareAmount ? 1 + fish.flareAmount * 0.34 : 1) * veilScale;
  const tw = wag * s * 0.82;
  const lag = Math.sin(fish.swimPhase - 0.95) * s * 0.44;
  const bf = flex * s;

  // Grand Halfmoon silk caudal veil
  const tailGrad = ctx.createRadialGradient(-s * 0.65, bf, s * 0.1, -s * 1.15, tw * 0.4, s * 1.3 * flare);
  tailGrad.addColorStop(0, c.primary);
  tailGrad.addColorStop(0.55, c.secondary);
  tailGrad.addColorStop(1, 'rgba(236, 72, 153, 0.2)');
  ctx.fillStyle = tailGrad;

  ctx.beginPath();
  ctx.moveTo(-s * 0.58, bf);
  ctx.bezierCurveTo(-s * 0.96, -s * 1.08 * flare + tw * 0.4, -s * 1.68, -s * 0.98 * flare + lag, -s * 1.88, tw * 0.5 + lag * 0.5);
  ctx.bezierCurveTo(-s * 1.68, s * 0.98 * flare + lag, -s * 0.96, s * 1.08 * flare + tw * 0.4, -s * 0.58, bf);
  ctx.closePath();
  ctx.fill();

  // Flowing dorsal veil
  const finGrad = ctx.createLinearGradient(0, -s * 0.2, -s * 0.95, -s * 1.18 * flare);
  finGrad.addColorStop(0, c.primary);
  finGrad.addColorStop(0.6, c.fin);
  finGrad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.24, -s * 0.26);
  ctx.bezierCurveTo(-s * 0.1, -s * 1.2 * flare, -s * 0.88, -s * 1.14 * flare + tw * 0.3, -s * 0.82, -s * 0.2 + bf);
  ctx.closePath();
  ctx.fill();

  // Flowing anal curtain
  ctx.beginPath();
  ctx.moveTo(s * 0.22, s * 0.26);
  ctx.bezierCurveTo(0, s * 1.18 * flare, -s * 0.9, s * 1.1 * flare + tw * 0.3, -s * 0.78, s * 0.15 + bf);
  ctx.closePath();
  ctx.fill();

  // Silk lace fin rays
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 0.85;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.62, bf);
    ctx.quadraticCurveTo(-s * 1.18, i * s * 0.19 + tw * 0.32, -s * 1.7, i * s * 0.25 * flare + lag * 0.6);
    ctx.stroke();
  }
  ctx.restore();

  // Iridescent slender Betta body
  ctx.save();
  const bodyGrad = ctx.createLinearGradient(-s * 0.7, -s * 0.3, s * 0.85, s * 0.3);
  bodyGrad.addColorStop(0, c.belly);
  bodyGrad.addColorStop(0.55, c.primary);
  bodyGrad.addColorStop(1, c.accent);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.92, -s * 0.04);
  ctx.bezierCurveTo(s * 0.56, -s * 0.37, -s * 0.25, -s * 0.34 + bf, -s * 0.74, bf);
  ctx.bezierCurveTo(-s * 0.25, s * 0.36 + bf, s * 0.56, s * 0.34, s * 0.92, -s * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.clip();
  drawScaleSheen(ctx, s, 2, 4, 0.2);
  ctx.restore();

  // Territorial flaring gill beard when displaying!
  if (fish.flareAmount > 0.1) {
    ctx.fillStyle = c.secondary;
    ctx.globalAlpha = fish.flareAmount * 0.8;
    ctx.beginPath();
    ctx.ellipse(s * 0.44, s * 0.16, s * 0.16, s * 0.2 * fish.flareAmount, 0.3, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawGillArc(ctx, s * 0.4, 0, s * 0.18, breath, 'rgba(186, 230, 253, 0.32)');

  // Shimmering pectoral fan
  ctx.fillStyle = 'rgba(186, 230, 253, 0.54)';
  ctx.beginPath();
  ctx.ellipse(s * 0.28, s * 0.16, s * 0.28, s * 0.12, 0.6 + flutter * 0.32, 0, TAU);
  ctx.fill();

  drawEye(ctx, s * 0.59, -s * 0.06, s * 0.12, c.rubyEye, isFry, '#7dd3fc');
}

// 4. REEF CLOWNFISH
function drawClownfish(ctx, fish, s, c, wag, flex, flutter, breath, isFry, maturity = 1) {
  const tw = wag * s * 0.68;
  const bf = flex * s;

  ctx.fillStyle = c.fin;
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = Math.max(1.2, s * 0.065);
  ctx.beginPath();
  ctx.moveTo(-s * 0.66, bf);
  ctx.quadraticCurveTo(-s * 1.25, -s * 0.58 + tw, -s * 1.28, tw * 0.7);
  ctx.quadraticCurveTo(-s * 1.25, s * 0.58 + tw, -s * 0.66, bf);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Double rounded dorsal fins
  ctx.beginPath();
  ctx.moveTo(s * 0.25, -s * 0.38);
  ctx.quadraticCurveTo(-s * 0.02, -s * 0.84, -s * 0.24, -s * 0.38);
  ctx.quadraticCurveTo(-s * 0.46, -s * 0.74, -s * 0.62, -s * 0.22 + bf);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ventral fin
  ctx.beginPath();
  ctx.moveTo(-s * 0.14, s * 0.38);
  ctx.quadraticCurveTo(-s * 0.42, s * 0.74, -s * 0.6, s * 0.22 + bf);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Plump tangerine body with 3 crisp saddle bands
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.92, 0);
  ctx.bezierCurveTo(s * 0.66, -s * 0.55, -s * 0.25, -s * 0.52 + bf, -s * 0.76, bf);
  ctx.bezierCurveTo(-s * 0.25, s * 0.52 + bf, s * 0.66, s * 0.55, s * 0.92, 0);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.5);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(1, c.belly);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  const drawBand = (cx, bw, curve) => {
    ctx.fillStyle = c.secondary;
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = Math.max(1.3, s * 0.068);
    ctx.beginPath();
    ctx.moveTo(cx - bw * 0.5, -s * 0.65);
    ctx.quadraticCurveTo(cx + curve, 0, cx - bw * 0.5, s * 0.65);
    ctx.lineTo(cx + bw * 0.5, s * 0.65);
    ctx.quadraticCurveTo(cx + bw + curve, 0, cx + bw * 0.5, -s * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  drawBand(s * 0.36, s * 0.18, -s * 0.08);
  if (maturity > 0.25) drawBand(-s * 0.08, s * 0.22 * clamp((maturity - 0.15) / 0.6, 0.3, 1), s * 0.14);
  if (maturity > 0.55) drawBand(-s * 0.56, s * 0.13, -s * 0.04);
  ctx.restore();

  drawGillArc(ctx, s * 0.44, 0, s * 0.18, breath, 'rgba(24, 24, 27, 0.24)');

  ctx.fillStyle = c.fin;
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = Math.max(1, s * 0.055);
  ctx.beginPath();
  ctx.ellipse(s * 0.16, s * 0.22, s * 0.27, s * 0.14, 0.4 + flutter * 0.34, 0, TAU);
  ctx.fill();
  ctx.stroke();

  drawEye(ctx, s * 0.63, -s * 0.08, s * 0.13, c.rubyEye, isFry, '#fed7aa');
}

// 5. EMPEROR ANGELFISH
function drawAngelfish(ctx, fish, s, c, wag, flex, flutter, breath, isFry, maturity = 1) {
  const tw = wag * s * 0.66;
  const bf = flex * s;
  const sailH = 0.55 + maturity * 0.45;

  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(-s * 0.55, bf);
  ctx.quadraticCurveTo(-s * 0.96, -s * 0.48 + tw, -s * 1.36, -s * 0.46 + tw);
  ctx.quadraticCurveTo(-s * 0.92, tw * 0.4, -s * 1.36, s * 0.46 + tw);
  ctx.quadraticCurveTo(-s * 0.96, s * 0.48 + tw, -s * 0.55, bf);
  ctx.closePath();
  ctx.fill();

  // Tall sculpted dorsal & anal filaments
  const sailGrad = ctx.createLinearGradient(0, -s * 0.4, -s * 0.6, -s * 1.55);
  sailGrad.addColorStop(0, c.primary);
  sailGrad.addColorStop(0.65, c.fin);
  sailGrad.addColorStop(1, c.secondary);
  ctx.fillStyle = sailGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.32, -s * 0.42);
  ctx.bezierCurveTo(-s * 0.05, -s * 1.55 * sailH, -s * 0.72, -s * 1.58 * sailH + tw * 0.4, -s * 1.18 * sailH, -s * 1.35 * sailH + tw * 0.5);
  ctx.quadraticCurveTo(-s * 0.56, -s * 0.95 * sailH, -s * 0.52, -s * 0.3);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(s * 0.25, s * 0.44);
  ctx.bezierCurveTo(-s * 0.08, s * 1.52 * sailH, -s * 0.72, s * 1.54 * sailH + tw * 0.4, -s * 1.15 * sailH, s * 1.32 * sailH + tw * 0.5);
  ctx.quadraticCurveTo(-s * 0.54, s * 0.92 * sailH, -s * 0.52, s * 0.3);
  ctx.closePath();
  ctx.fill();

  // Diamond regal body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.86, 0);
  ctx.bezierCurveTo(s * 0.52, -s * 0.74, -s * 0.25, -s * 0.76, -s * 0.64, bf);
  ctx.bezierCurveTo(-s * 0.25, s * 0.76, s * 0.52, s * 0.74, s * 0.86, 0);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(-s * 0.5, -s * 0.7, s * 0.6, s * 0.7);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.55, c.belly);
  bodyGrad.addColorStop(1, c.primary);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = c.secondary;
  ctx.globalAlpha = 0.88;
  for (const sx of [s * 0.34, 0, -s * 0.32]) {
    ctx.beginPath();
    ctx.rect(sx - s * 0.06, -s * 0.85, s * 0.12, s * 1.7);
    ctx.fill();
  }
  ctx.fillStyle = c.accent;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.rect(s * 0.46, -s * 0.85, s * 0.1, s * 1.7);
  ctx.fill();
  drawScaleSheen(ctx, s, 3, 3, 0.16);
  ctx.restore();

  drawGillArc(ctx, s * 0.38, s * 0.04, s * 0.22, breath, 'rgba(30, 27, 75, 0.28)');

  // Pelvic streamers
  ctx.strokeStyle = c.secondary;
  ctx.lineWidth = Math.max(1.2, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(s * 0.32, s * 0.45);
  ctx.quadraticCurveTo(s * 0.05, s * 0.96, -s * 0.34, s * 1.18 + tw * 0.3);
  ctx.stroke();

  ctx.fillStyle = 'rgba(219, 234, 254, 0.48)';
  ctx.beginPath();
  ctx.ellipse(s * 0.16, s * 0.14, s * 0.25, s * 0.1, 0.35 + flutter * 0.26, 0, TAU);
  ctx.fill();

  drawEye(ctx, s * 0.52, -s * 0.1, s * 0.125, c.rubyEye, isFry, '#fde047');
}

// 6. PEARL CORYDORAS CATFISH
function drawCoryCatfish(ctx, fish, s, c, wag, flutter, isFry) {
  const tw = wag * s * 0.65;

  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(-s * 0.7, 0);
  ctx.lineTo(-s * 1.26, -s * 0.45 + tw);
  ctx.lineTo(-s * 0.98, tw * 0.5);
  ctx.lineTo(-s * 1.26, s * 0.39 + tw);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(s * 0.18, -s * 0.4);
  ctx.quadraticCurveTo(-s * 0.08, -s * 0.94, -s * 0.32, -s * 0.34);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.94, s * 0.26);
  ctx.bezierCurveTo(s * 0.85, -s * 0.5, -s * 0.15, -s * 0.52, -s * 0.8, 0.02 * s);
  ctx.quadraticCurveTo(-s * 0.3, s * 0.34, s * 0.94, s * 0.26);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.45, 0, s * 0.35);
  bodyGrad.addColorStop(0, c.secondary);
  bodyGrad.addColorStop(0.5, c.primary);
  bodyGrad.addColorStop(1, c.belly);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = c.accent;
  ctx.globalAlpha = 0.68;
  for (let i = 0; i < 10; i++) {
    const px = -s * 0.52 + (i % 5) * s * 0.26;
    const py = -s * 0.22 + Math.floor(i / 5) * s * 0.22;
    ctx.beginPath();
    ctx.arc(px, py, s * 0.06, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Expressive bottom-sifting sensory barbels
  ctx.strokeStyle = c.fin;
  ctx.lineWidth = Math.max(1.2, s * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.88, s * 0.22);
  ctx.quadraticCurveTo(s * 1.14, s * 0.35, s * 1.04, s * 0.48 + flutter * s * 0.06);
  ctx.moveTo(s * 0.82, s * 0.26);
  ctx.quadraticCurveTo(s * 0.98, s * 0.44, s * 0.86, s * 0.52);
  ctx.stroke();

  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.ellipse(s * 0.24, s * 0.26, s * 0.29, s * 0.11, 0.25 + flutter * 0.22, 0, TAU);
  ctx.fill();

  drawEye(ctx, s * 0.57, -s * 0.06, s * 0.135, c.rubyEye, isFry, '#fde68a');
}

// 7. CRIMSON LIONFISH
function drawLionfish(ctx, fish, s, c, wag, flutter, breath, isFry) {
  const tw = wag * s * 0.6;
  const hunting = fish.state === 'stalking' || fish.state === 'hunting';
  const fanSpread = hunting ? 1.22 : 1.0;

  ctx.fillStyle = 'rgba(255, 235, 235, 0.44)';
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, 0);
  ctx.quadraticCurveTo(-s * 1.34, -s * 0.48 + tw, -s * 1.4, tw * 0.6);
  ctx.quadraticCurveTo(-s * 1.34, s * 0.48 + tw, -s * 0.72, 0);
  ctx.closePath();
  ctx.fill();

  // Radiating venomous feathery dorsal spines
  const spineCount = 10;
  for (let i = 0; i < spineCount; i++) {
    const frac = i / (spineCount - 1);
    const bx = s * (0.44 - frac * 0.98);
    const by = -s * 0.28;
    const angle = -Math.PI * 0.43 - frac * 0.74;
    const len = s * (0.98 + Math.sin(frac * Math.PI) * 0.44) * fanSpread;
    const tx = bx + Math.cos(angle) * len + tw * 0.22;
    const ty = by + Math.sin(angle) * len;

    ctx.strokeStyle = i % 2 === 0 ? c.primary : c.secondary;
    ctx.lineWidth = Math.max(2, s * 0.082);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + tx) * 0.5 - s * 0.08, (by + ty) * 0.5, tx, ty);
    ctx.stroke();

    ctx.strokeStyle = c.secondary;
    ctx.lineWidth = Math.max(1, s * 0.028);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }

  // Lower anal fan spines
  for (let i = 0; i < 5; i++) {
    const frac = i / 4;
    const bx = s * (-0.05 - frac * 0.55);
    const by = s * 0.24;
    const angle = Math.PI * 0.56 + frac * 0.52;
    const len = s * (0.65 + (1 - frac) * 0.22);
    ctx.strokeStyle = i % 2 === 0 ? c.fin : c.secondary;
    ctx.lineWidth = Math.max(1.8, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle) * len + tw * 0.2, by + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Muscular striped predator body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.96, s * 0.06);
  ctx.bezierCurveTo(s * 0.65, -s * 0.46, -s * 0.28, -s * 0.4, -s * 0.82, 0);
  ctx.bezierCurveTo(-s * 0.28, s * 0.42, s * 0.6, s * 0.45, s * 0.96, s * 0.06);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.42, 0, s * 0.42);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.55, c.fin);
  bodyGrad.addColorStop(1, c.belly);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = c.secondary;
  ctx.globalAlpha = 0.86;
  for (let x = s * 0.64; x >= -s * 0.68; x -= s * 0.23) {
    ctx.beginPath();
    ctx.rect(x, -s * 0.5, s * 0.085, s * 1.0);
    ctx.fill();
  }
  ctx.restore();

  drawGillArc(ctx, s * 0.4, s * 0.04, s * 0.2, breath, 'rgba(69, 10, 10, 0.35)');

  // Sweeping pectoral feather plumes
  ctx.save();
  ctx.translate(s * 0.22, s * 0.14);
  ctx.rotate(flutter * 0.16);
  for (let i = 0; i < 6; i++) {
    const ang = 0.55 + i * 0.26;
    const len = s * (0.94 - Math.abs(i - 2.5) * 0.08) * fanSpread;
    ctx.strokeStyle = i % 2 === 0 ? c.primary : c.secondary;
    ctx.lineWidth = Math.max(2, s * 0.088);
    ctx.globalAlpha = 0.76;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(ang - 0.15) * len * 0.55, Math.sin(ang - 0.15) * len * 0.55, Math.cos(ang) * len, Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();

  // Supraorbital horn crest
  ctx.strokeStyle = c.primary;
  ctx.lineWidth = Math.max(1.5, s * 0.055);
  ctx.beginPath();
  ctx.moveTo(s * 0.6, -s * 0.22);
  ctx.quadraticCurveTo(s * 0.72, -s * 0.56, s * 0.54, -s * 0.64);
  ctx.stroke();

  drawEye(ctx, s * 0.6, -s * 0.08, s * 0.13, hunting || c.rubyEye, isFry, '#fecaca');
}

// 8. MOONLIGHT JELLYFISH
function drawMoonJelly(ctx, fish, s, c, lighting, glowPower) {
  const pulse = Math.sin(fish.swimPhase * 0.7);
  const bellW = s * (0.98 + pulse * 0.13);
  const bellH = s * (0.64 - pulse * 0.09);
  const tilt = clamp(fish.vx * 0.012, -0.35, 0.35);

  ctx.rotate(tilt);

  const tentacleCount = 7;
  for (let i = 0; i < tentacleCount; i++) {
    const frac = i / (tentacleCount - 1) - 0.5;
    const startX = frac * bellW * 1.45;
    const len = s * (1.58 + (1 - Math.abs(frac)) * 0.95);
    const isRibbon = i >= 2 && i <= 4;

    ctx.strokeStyle = isRibbon ? c.fin : c.accent;
    ctx.globalAlpha = isRibbon ? 0.52 + glowPower * 0.22 : 0.36 + glowPower * 0.24;
    ctx.lineWidth = isRibbon ? Math.max(2, s * 0.12) : Math.max(1, s * 0.045);
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(startX, bellH * 0.2);
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      const sway = Math.sin(fish.swimPhase * 0.75 - t * 3.4 + i * 0.9) * s * 0.24 * t - fish.vx * 0.18 * t;
      ctx.lineTo(startX + sway, bellH * 0.2 + len * t);
    }
    ctx.stroke();
  }

  const bellGrad = ctx.createRadialGradient(0, -bellH * 0.25, s * 0.08, 0, 0, bellW * 1.15);
  bellGrad.addColorStop(0, c.belly);
  bellGrad.addColorStop(0.55, c.primary);
  bellGrad.addColorStop(1, 'rgba(56, 189, 248, 0.18)');

  ctx.globalAlpha = 0.78 + glowPower * 0.14;
  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.moveTo(-bellW, bellH * 0.25);
  ctx.bezierCurveTo(-bellW * 1.04, -bellH * 1.05, bellW * 1.04, -bellH * 1.05, bellW, bellH * 0.25);
  ctx.quadraticCurveTo(0, bellH * 0.45, -bellW, bellH * 0.25);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.58 + glowPower * 0.34;
  ctx.beginPath();
  ctx.moveTo(-bellW * 0.96, bellH * 0.23);
  ctx.quadraticCurveTo(0, bellH * 0.42, bellW * 0.96, bellH * 0.23);
  ctx.stroke();

  ctx.fillStyle = c.belly;
  ctx.globalAlpha = 0.48 + glowPower * 0.35;
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * TAU + 0.4;
    ctx.beginPath();
    ctx.ellipse(Math.cos(ang) * s * 0.2, -bellH * 0.22 + Math.sin(ang) * s * 0.1, s * 0.14, s * 0.08, ang, 0, TAU);
    ctx.fill();
  }
}

// 9. ROSY AXOLOTL (Walking Amphibian with Feathery Flicking Gills!)
function drawAxolotl(ctx, fish, s, c, wag, flutter, isFry) {
  const tw = wag * s * 0.65;
  const walk = Math.sin(fish.walkPhase || fish.swimPhase * 0.8);
  const gillFlick = (fish.gillFlick || 0) * 0.38;
  const isSwimming = fish.state === 'surfacing' || Math.abs(fish.vy) > 16;

  // Long translucent undulating salamander tail fin
  const tailGrad = ctx.createLinearGradient(-s * 0.2, 0, -s * 1.65, tw);
  tailGrad.addColorStop(0, c.primary);
  tailGrad.addColorStop(0.5, c.fin);
  tailGrad.addColorStop(1, 'rgba(253, 164, 175, 0.25)');
  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, -s * 0.24);
  ctx.bezierCurveTo(-s * 0.65, -s * 0.44 + tw * 0.4, -s * 1.25, -s * 0.38 + tw, -s * 1.68, tw);
  ctx.bezierCurveTo(-s * 1.25, s * 0.34 + tw, -s * 0.65, s * 0.32 + tw * 0.4, -s * 0.1, s * 0.22);
  ctx.closePath();
  ctx.fill();

  // Tiny stubby alternating walking legs (tuck gracefully back while swimming!)
  ctx.strokeStyle = c.primary;
  ctx.lineWidth = Math.max(2.4, s * 0.13);
  ctx.lineCap = 'round';
  const frontLegAng = isSwimming ? 2.4 : 1.25 + walk * 0.42;
  const backLegAng = isSwimming ? 2.6 : 1.75 - walk * 0.42;

  ctx.beginPath();
  ctx.moveTo(s * 0.32, s * 0.18);
  ctx.lineTo(s * 0.32 + Math.cos(frontLegAng) * s * 0.34, s * 0.18 + Math.sin(frontLegAng) * s * 0.34);
  ctx.moveTo(-s * 0.22, s * 0.16);
  ctx.lineTo(-s * 0.22 + Math.cos(backLegAng) * s * 0.32, s * 0.16 + Math.sin(backLegAng) * s * 0.32);
  ctx.stroke();

  // Plump rosy amphibian body & rounded smiling head
  const bodyGrad = ctx.createLinearGradient(0, -s * 0.35, 0, s * 0.35);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.65, c.belly);
  bodyGrad.addColorStop(1, c.fin);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.96, s * 0.04);
  ctx.bezierCurveTo(s * 0.95, -s * 0.34, s * 0.35, -s * 0.32, -s * 0.3, -s * 0.22);
  ctx.quadraticCurveTo(-s * 0.95, -s * 0.1 + tw * 0.4, -s * 1.48, tw * 0.85);
  ctx.quadraticCurveTo(-s * 0.85, s * 0.22 + tw * 0.4, -s * 0.28, s * 0.25);
  ctx.bezierCurveTo(s * 0.35, s * 0.32, s * 0.94, s * 0.34, s * 0.96, s * 0.04);
  ctx.closePath();
  ctx.fill();

  // Iconic 3 feathery crimson-rose external gill stalks (with live gill flick!)
  const gillAngles = [-2.25, -1.78, -1.32];
  for (let i = 0; i < 3; i++) {
    const baseAng = gillAngles[i] - gillFlick + flutter * 0.06;
    const gx = s * 0.46;
    const gy = -s * 0.06 + i * s * 0.07;
    const len = s * (0.44 + (i === 1 ? 0.08 : 0));
    const tx = gx + Math.cos(baseAng) * len;
    const ty = gy + Math.sin(baseAng) * len;

    ctx.strokeStyle = c.secondary;
    ctx.lineWidth = Math.max(2.2, s * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo((gx + tx) * 0.5, (gy + ty) * 0.5 - s * 0.06, tx, ty);
    ctx.stroke();

    // Soft feathery gill fringe dots
    ctx.fillStyle = c.accent;
    for (let k = 1; k <= 3; k++) {
      const f = k / 3.2;
      ctx.beginPath();
      ctx.arc(gx + (tx - gx) * f, gy + (ty - gy) * f, s * 0.065, 0, TAU);
      ctx.fill();
    }
  }

  // Adorable gentle Axolotl smile
  ctx.strokeStyle = 'rgba(159, 18, 57, 0.42)';
  ctx.lineWidth = Math.max(1, s * 0.042);
  ctx.beginPath();
  ctx.arc(s * 0.84, s * 0.06, s * 0.14, 0.25, 1.35);
  ctx.stroke();

  drawEye(ctx, s * 0.72, -s * 0.06, s * 0.095, c.rubyEye, isFry, '#fff1f2');
}

// 10. GOLDEN SEAHORSE (Upright swimmer & kelp percher!)
function drawSeahorse(ctx, fish, s, c, lighting) {
  const vf = fish.visualFacing ?? fish.facing;
  const facingLeft = vf < 0;
  const bankScale = (facingLeft ? -1 : 1) * Math.max(0.32, Math.abs(vf));
  const lean = clamp(fish.vx * 0.005, -0.22, 0.22);
  const hitched = Boolean(fish.hitchedPlant);

  ctx.scale(bankScale, 1);
  ctx.rotate(facingLeft ? -lean : lean);

  // Rapidly fluttering tiny translucent dorsal fin (real seahorses beat ~35x/sec!)
  const flutter = Math.sin(fish.swimPhase * 3.6) * s * 0.12;
  ctx.fillStyle = 'rgba(254, 243, 199, 0.65)';
  ctx.beginPath();
  ctx.moveTo(-s * 0.22, -s * 0.04);
  ctx.quadraticCurveTo(-s * 0.62, -s * 0.22 + flutter, -s * 0.56, s * 0.26 + flutter * 0.5);
  ctx.quadraticCurveTo(-s * 0.32, s * 0.2, -s * 0.22, -s * 0.04);
  ctx.closePath();
  ctx.fill();

  // Sculpted S-curve Seahorse body + curled prehensile tail
  const bodyGrad = ctx.createLinearGradient(-s * 0.4, -s * 0.9, s * 0.5, s * 1.0);
  bodyGrad.addColorStop(0, c.secondary);
  bodyGrad.addColorStop(0.5, c.primary);
  bodyGrad.addColorStop(1, c.accent);
  ctx.fillStyle = bodyGrad;

  ctx.beginPath();
  // Coronet crown & forehead
  ctx.moveTo(s * 0.04, -s * 0.94);
  ctx.lineTo(s * 0.22, -s * 0.72);
  // Tubular snout
  ctx.lineTo(s * 0.68, -s * 0.56);
  ctx.lineTo(s * 0.66, -s * 0.42);
  ctx.lineTo(s * 0.22, -s * 0.44);
  // Proud rounded seahorse belly
  ctx.bezierCurveTo(s * 0.44, -s * 0.12, s * 0.36, s * 0.36, s * 0.04, s * 0.58);
  // Tapering prehensile curled tail
  ctx.bezierCurveTo(-s * 0.2, s * 0.78, -s * 0.12, s * 1.15, s * 0.18, s * 1.08);
  ctx.bezierCurveTo(s * 0.34, s * 1.02, s * 0.32, s * 0.82, s * 0.14, s * 0.84);
  ctx.bezierCurveTo(s * 0.04, s * 0.86, s * 0.02, s * 0.95, s * 0.12, s * 0.96);
  // Back spine
  ctx.bezierCurveTo(-s * 0.32, s * 1.08, -s * 0.42, s * 0.55, -s * 0.24, s * 0.24);
  ctx.bezierCurveTo(-s * 0.34, -s * 0.12, -s * 0.26, -s * 0.58, -s * 0.12, -s * 0.84);
  ctx.closePath();
  ctx.fill();

  // Subtle horizontal bony ring ridges across trunk
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.36)';
  ctx.lineWidth = Math.max(1, s * 0.045);
  for (let y = -s * 0.22; y <= s * 0.42; y += s * 0.16) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, y);
    ctx.quadraticCurveTo(s * 0.04, y + s * 0.04, s * 0.24, y - s * 0.02);
    ctx.stroke();
  }

  // Soft shimmer when hitched peacefully on kelp
  if (hitched && lighting.biolum > 0.2) {
    ctx.fillStyle = c.secondary;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.85, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawEye(ctx, s * 0.15, -s * 0.62, s * 0.11, c.rubyEye, false, '#fef08a');
}

// 11. CHERRY SHRIMP (Translucent Ruby Micro-Grazer)
function drawCherryShrimp(ctx, fish, s, c, wag, flutter) {
  const tw = wag * s * 0.45;

  // Long delicate sweeping antennae
  ctx.strokeStyle = 'rgba(254, 202, 202, 0.72)';
  ctx.lineWidth = Math.max(0.8, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(s * 0.84, -s * 0.06);
  ctx.bezierCurveTo(s * 1.4, -s * 0.55, s * 1.9, -s * 0.3 + flutter * s * 0.2, s * 2.15, -s * 0.65);
  ctx.moveTo(s * 0.84, s * 0.02);
  ctx.bezierCurveTo(s * 1.35, s * 0.12, s * 1.75, s * 0.35, s * 2.0, s * 0.25);
  ctx.stroke();

  // Tiny fluttering swimmeret legs underneath
  ctx.strokeStyle = c.fin;
  ctx.lineWidth = Math.max(0.9, s * 0.07);
  for (let i = 0; i < 4; i++) {
    const lx = s * (0.45 - i * 0.28);
    const kick = Math.sin(fish.swimPhase * 2.2 + i * 1.2) * s * 0.12;
    ctx.beginPath();
    ctx.moveTo(lx, s * 0.16);
    ctx.lineTo(lx - s * 0.08 + kick, s * 0.52);
    ctx.stroke();
  }

  // Fan tail
  ctx.fillStyle = c.primary;
  ctx.beginPath();
  ctx.moveTo(-s * 0.78, s * 0.1);
  ctx.lineTo(-s * 1.25, -s * 0.16 + tw);
  ctx.lineTo(-s * 1.22, s * 0.3 + tw);
  ctx.closePath();
  ctx.fill();

  // Translucent arched ruby carapace
  const grad = ctx.createLinearGradient(-s * 0.8, -s * 0.35, s * 0.8, s * 0.3);
  grad.addColorStop(0, c.accent);
  grad.addColorStop(0.55, c.primary);
  grad.addColorStop(1, c.secondary);
  ctx.fillStyle = grad;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(s * 0.94, s * 0.05);
  ctx.bezierCurveTo(s * 0.62, -s * 0.42, -s * 0.25, -s * 0.44, -s * 0.85, s * 0.08);
  ctx.quadraticCurveTo(-s * 0.2, s * 0.24, s * 0.94, s * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Glossy dorsal racing stripe
  ctx.strokeStyle = 'rgba(255, 228, 230, 0.45)';
  ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(s * 0.58, -s * 0.18);
  ctx.quadraticCurveTo(-s * 0.05, -s * 0.3, -s * 0.62, -s * 0.04);
  ctx.stroke();

  // Glossy black shrimp eye on tiny stalk
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(s * 0.78, -s * 0.08, s * 0.11, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(s * 0.81, -s * 0.11, s * 0.04, 0, TAU);
  ctx.fill();
}

// 12. GOLDEN MYSTERY GLASS SNAIL
function drawMysterySnail(ctx, fish, s, c) {
  const facingLeft = fish.facing < 0;
  ctx.scale(facingLeft ? -1 : 1, 1);
  const wave = Math.sin(fish.swimPhase * 1.4);

  // Soft creamy gliding foot
  ctx.fillStyle = c.belly;
  ctx.beginPath();
  ctx.ellipse(s * 0.1, s * 0.36, s * 0.96, s * 0.24, 0, 0, TAU);
  ctx.fill();

  // Expressive waving feeler tentacles
  ctx.strokeStyle = c.belly;
  ctx.lineWidth = Math.max(1.2, s * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.84, s * 0.24);
  ctx.quadraticCurveTo(s * 1.18, s * 0.04 + wave * s * 0.12, s * 1.38, -s * 0.16 + wave * s * 0.14);
  ctx.moveTo(s * 0.88, s * 0.3);
  ctx.quadraticCurveTo(s * 1.2, s * 0.32 - wave * s * 0.08, s * 1.34, s * 0.16);
  ctx.stroke();

  // Tiny black eye dot at tentacle base
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(s * 0.92, s * 0.18, s * 0.065, 0, TAU);
  ctx.fill();

  // Rich spiral amber-gold shell
  const shellGrad = ctx.createRadialGradient(-s * 0.18, -s * 0.25, s * 0.1, -s * 0.08, -s * 0.05, s * 0.78);
  shellGrad.addColorStop(0, c.secondary);
  shellGrad.addColorStop(0.55, c.primary);
  shellGrad.addColorStop(1, c.accent);
  ctx.fillStyle = shellGrad;
  ctx.beginPath();
  ctx.arc(-s * 0.12, -s * 0.06, s * 0.68, 0, TAU);
  ctx.fill();

  // Delicate spiral whorl line inside shell
  ctx.strokeStyle = 'rgba(113, 63, 18, 0.45)';
  ctx.lineWidth = Math.max(1.2, s * 0.075);
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 3.6; a += 0.22) {
    const r = a * s * 0.046;
    const px = -s * 0.18 + Math.cos(a) * r;
    const py = -s * 0.06 + Math.sin(a) * r;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Shell gloss highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.3, -s * 0.32, s * 0.2, s * 0.1, -0.5, 0, TAU);
  ctx.fill();
}

// 13. GREEN SEA TURTLE (Sweeping Underwater Flyer)
function drawSeaTurtle(ctx, fish, s, c, flutter, isFry) {
  const stroke = Math.sin(fish.swimPhase * 0.65);

  // Far-side front flipper (behind body for 3D depth)
  ctx.save();
  ctx.translate(s * 0.22, s * 0.08);
  ctx.rotate(0.45 - stroke * 0.55);
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(s * 0.18, s * 0.42, -s * 0.14, s * 0.72, -s * 0.34, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.18, s * 0.22, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Rear steering flipper
  ctx.save();
  ctx.translate(-s * 0.64, s * 0.12);
  ctx.rotate(0.2 + stroke * 0.18);
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.ellipse(-s * 0.16, s * 0.08, s * 0.24, s * 0.09, -0.35, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Gentle neck & sculpted turtle head
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(s * 0.52, -s * 0.06);
  ctx.bezierCurveTo(s * 0.84, -s * 0.22, s * 1.12, -s * 0.12, s * 1.1, s * 0.08);
  ctx.bezierCurveTo(s * 1.05, s * 0.22, s * 0.74, s * 0.2, s * 0.5, s * 0.14);
  ctx.closePath();
  ctx.fill();

  // Subtle head scales
  ctx.fillStyle = c.secondary;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(s * 0.78, -s * 0.04, s * 0.06, 0, TAU);
  ctx.arc(s * 0.92, s * 0.06, s * 0.05, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Warm ivory plastron belly rim
  ctx.fillStyle = c.belly;
  ctx.beginPath();
  ctx.ellipse(-s * 0.05, s * 0.16, s * 0.68, s * 0.18, 0.04, 0, TAU);
  ctx.fill();

  // Sculpted domed olive-emerald carapace with mosaic scute highlights
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-s * 0.74, s * 0.08);
  ctx.bezierCurveTo(-s * 0.66, -s * 0.52, s * 0.36, -s * 0.54, s * 0.68, 0.02 * s);
  ctx.quadraticCurveTo(0, s * 0.24, -s * 0.74, s * 0.08);
  ctx.closePath();

  const shellGrad = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.2);
  shellGrad.addColorStop(0, c.secondary);
  shellGrad.addColorStop(0.45, c.primary);
  shellGrad.addColorStop(1, c.accent);
  ctx.fillStyle = shellGrad;
  ctx.fill();
  ctx.clip();

  // Painterly mosaic scute plates
  ctx.strokeStyle = 'rgba(233, 216, 166, 0.38)';
  ctx.lineWidth = Math.max(1.2, s * 0.032);
  for (const sx of [-s * 0.38, -s * 0.04, s * 0.28]) {
    ctx.beginPath();
    ctx.ellipse(sx, -s * 0.18, s * 0.18, s * 0.14, 0.1, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();

  // Near-side sweeping front paddle flipper (articulated flight stroke!)
  ctx.save();
  ctx.translate(s * 0.26, s * 0.12);
  ctx.rotate(-0.2 + stroke * 0.68);
  const flipGrad = ctx.createLinearGradient(0, 0, -s * 0.2, s * 0.75);
  flipGrad.addColorStop(0, c.fin);
  flipGrad.addColorStop(1, c.accent);
  ctx.fillStyle = flipGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.08, -s * 0.04);
  ctx.bezierCurveTo(s * 0.26, s * 0.36, -s * 0.08, s * 0.84, -s * 0.34, s * 0.66);
  ctx.bezierCurveTo(-s * 0.22, s * 0.34, -s * 0.12, s * 0.12, -s * 0.06, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawEye(ctx, s * 0.92, -s * 0.04, s * 0.082, c.rubyEye, isFry, '#d8f3dc');
}

// 14. SPOTTED EAGLE RAY (Sinuous Underwater Glider)
function drawEagleRay(ctx, fish, s, c, flutter, isFry) {
  const flap = Math.sin(fish.swimPhase * 0.72);
  const flapLag = Math.sin(fish.swimPhase * 0.72 - 0.8);

  // Long graceful whip tail trailing far behind
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = Math.max(1.4, s * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.6, 0);
  ctx.bezierCurveTo(-s * 1.15, flap * s * 0.14, -s * 1.65, flapLag * s * 0.22, -s * 2.15, flap * s * 0.12);
  ctx.stroke();

  // Far-side undulating pectoral wing (rises above back on upstroke)
  const backWingTipY = -s * 0.62 - flap * s * 0.44;
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(s * 0.45, -s * 0.06);
  ctx.bezierCurveTo(s * 0.12, backWingTipY * 0.65, -s * 0.25, backWingTipY, -s * 0.56, backWingTipY * 0.55 + flapLag * s * 0.14);
  ctx.quadraticCurveTo(-s * 0.35, -s * 0.04, -s * 0.62, 0);
  ctx.closePath();
  ctx.fill();

  // Gleaming white underside belly
  ctx.fillStyle = c.belly;
  ctx.beginPath();
  ctx.moveTo(s * 0.94, s * 0.05);
  ctx.quadraticCurveTo(s * 0.15, s * 0.34, -s * 0.64, s * 0.04);
  ctx.quadraticCurveTo(s * 0.15, s * 0.02, s * 0.94, s * 0.05);
  ctx.closePath();
  ctx.fill();

  // Sculpted indigo eagle-ray dorsal back & duck-bill rostrum snout
  ctx.save();
  const frontWingTipY = s * 0.36 + flap * s * 0.52;
  ctx.beginPath();
  ctx.moveTo(s * 0.98, 0.02 * s);
  ctx.bezierCurveTo(s * 0.72, -s * 0.22, s * 0.36, -s * 0.28, -s * 0.64, 0);
  ctx.bezierCurveTo(-s * 0.32, frontWingTipY * 0.6, -s * 0.18, frontWingTipY, s * 0.04, frontWingTipY * 0.92 + flapLag * s * 0.12);
  ctx.bezierCurveTo(s * 0.4, frontWingTipY * 0.42, s * 0.7, s * 0.12, s * 0.98, 0.02 * s);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.28, 0, s * 0.75);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.65, c.fin);
  bodyGrad.addColorStop(1, c.accent);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  // Iconic crisp spotted white ocelli pattern across eagle ray back & wing
  ctx.fillStyle = c.secondary;
  ctx.globalAlpha = 0.78;
  const spots = [
    [0.24, -0.06], [0.02, -0.04], [-0.22, -0.02], [-0.42, 0.02],
    [0.14, 0.14], [-0.08, 0.18], [-0.26, 0.16], [0.02, 0.36], [-0.14, 0.34],
  ];
  for (const [sx, sy] of spots) {
    ctx.beginPath();
    ctx.ellipse(s * sx, s * sy + flap * s * 0.18 * Math.max(0, sy), s * 0.055, s * 0.036, 0.15, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  drawEye(ctx, s * 0.6, -s * 0.08, s * 0.075, c.rubyEye, isFry, '#bae6fd');
}

// 15. BLACKTIP REEF SHARK (Sleek Open-Water Apex Cruiser)
function drawReefShark(ctx, fish, s, c, wag, flex, flutter, isFry) {
  const tw = wag * s * 0.72;
  const bf = flex * s;

  // Crescent heterocercal shark caudal fin (tall upper lobe + crisp black tip!)
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(-s * 0.85, bf);
  ctx.quadraticCurveTo(-s * 1.18, -s * 0.42 + tw * 0.7, -s * 1.56, -s * 0.66 + tw);
  ctx.quadraticCurveTo(-s * 1.28, -s * 0.16 + tw * 0.6, -s * 1.12, bf + tw * 0.45);
  ctx.quadraticCurveTo(-s * 1.24, s * 0.24 + tw * 0.65, -s * 1.38, s * 0.4 + tw * 0.85);
  ctx.quadraticCurveTo(-s * 1.06, s * 0.22 + tw * 0.4, -s * 0.85, bf);
  ctx.closePath();
  ctx.fill();

  // Iconic tall curved dorsal fin with bold black ink tip!
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.24, -s * 0.28);
  ctx.bezierCurveTo(s * 0.08, -s * 0.78, -s * 0.18, -s * 0.86, -s * 0.26, -s * 0.82);
  ctx.quadraticCurveTo(-s * 0.16, -s * 0.52, -s * 0.26, -s * 0.26);
  ctx.closePath();
  ctx.fillStyle = c.primary;
  ctx.fill();
  ctx.clip();
  // Blacktip mark
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.arc(-s * 0.16, -s * 0.78, s * 0.22, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Small rear second dorsal & pelvic fins
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, -s * 0.18 + bf * 0.5);
  ctx.lineTo(-s * 0.64, -s * 0.34 + bf * 0.6);
  ctx.lineTo(-s * 0.68, -s * 0.13 + bf * 0.7);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-s * 0.16, s * 0.22);
  ctx.lineTo(-s * 0.38, s * 0.4);
  ctx.lineTo(-s * 0.42, s * 0.18);
  ctx.closePath();
  ctx.fill();

  // Streamlined hydrodynamic torpedo shark body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 1.06, s * 0.02);
  ctx.bezierCurveTo(s * 0.74, -s * 0.34, -s * 0.18, -s * 0.36 + bf * 0.5, -s * 0.92, bf);
  ctx.bezierCurveTo(-s * 0.18, s * 0.3 + bf * 0.5, s * 0.68, s * 0.32, s * 1.06, s * 0.02);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.34, 0, s * 0.3);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.56, c.secondary);
  bodyGrad.addColorStop(0.64, c.belly);
  bodyGrad.addColorStop(1, c.belly);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.restore();

  // 5 crisp shark gill slits
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)';
  ctx.lineWidth = Math.max(1, s * 0.026);
  for (let g = 0; g < 5; g++) {
    const gx = s * (0.48 - g * 0.055);
    ctx.beginPath();
    ctx.moveTo(gx, -s * 0.05);
    ctx.lineTo(gx - s * 0.015, s * 0.1);
    ctx.stroke();
  }

  // Swept black-tipped pectoral wing fin
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.32, s * 0.14);
  ctx.bezierCurveTo(s * 0.12, s * 0.48, -s * 0.22, s * 0.64 + flutter * s * 0.06, -s * 0.32, s * 0.58 + flutter * s * 0.06);
  ctx.quadraticCurveTo(-s * 0.04, s * 0.32, s * 0.02, s * 0.18);
  ctx.closePath();
  ctx.fillStyle = c.fin;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.arc(-s * 0.26, s * 0.56, s * 0.18, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Subtle shark mouth curve
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.lineWidth = Math.max(1, s * 0.028);
  ctx.beginPath();
  ctx.moveTo(s * 0.88, s * 0.12);
  ctx.quadraticCurveTo(s * 0.72, s * 0.16, s * 0.64, s * 0.14);
  ctx.stroke();

  drawEye(ctx, s * 0.72, -s * 0.05, s * 0.068, c.rubyEye, isFry, '#e2e8f0');
}

// 16. REEF HERMIT CRAB (Sand Scavenger that ducks into its spiral shell!)
function drawHermitCrab(ctx, fish, s, c, flutter) {
  const hidden = fish.state === 'hiding_shell';
  const scuttle = Math.sin(fish.walkPhase || fish.swimPhase * 1.4);

  if (!hidden) {
    // 4 jointed coral-red walking legs scuttling on the sand
    ctx.strokeStyle = c.primary;
    ctx.lineWidth = Math.max(1.8, s * 0.11);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = s * (0.28 + i * 0.14);
      const lift = Math.sin((fish.walkPhase || fish.swimPhase) + i * 1.9) * s * 0.14;
      ctx.beginPath();
      ctx.moveTo(bx, s * 0.12);
      ctx.lineTo(bx + s * 0.22, s * 0.24 - lift * 0.4);
      ctx.lineTo(bx + s * 0.12 + scuttle * s * 0.08, s * 0.58 - Math.max(0, lift));
      ctx.stroke();
    }

    // Protective front coral claw / pincer
    ctx.fillStyle = c.belly;
    ctx.beginPath();
    ctx.ellipse(s * 0.76, s * 0.28, s * 0.26, s * 0.16, 0.25, 0, TAU);
    ctx.fill();

    // Stalked expressive crab eyes peeking out
    ctx.strokeStyle = c.fin;
    ctx.lineWidth = Math.max(1.2, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(s * 0.52, s * 0.05);
    ctx.lineTo(s * 0.66, -s * 0.18 + flutter * s * 0.04);
    ctx.moveTo(s * 0.6, s * 0.08);
    ctx.lineTo(s * 0.78, -s * 0.12 - flutter * s * 0.04);
    ctx.stroke();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(s * 0.66, -s * 0.19, s * 0.075, 0, TAU);
    ctx.arc(s * 0.78, -s * 0.13, s * 0.075, 0, TAU);
    ctx.fill();
  } else {
    // Tucked safely inside shell with coral claw blocking doorway!
    ctx.fillStyle = c.primary;
    ctx.beginPath();
    ctx.arc(s * 0.42, s * 0.24, s * 0.2, 0, TAU);
    ctx.fill();
  }

  // Speckled spiral borrowed sea shell carried on back
  const shellGrad = ctx.createRadialGradient(-s * 0.18, -s * 0.18, s * 0.08, -s * 0.08, 0, s * 0.85);
  shellGrad.addColorStop(0, '#f5efe6');
  shellGrad.addColorStop(0.55, c.secondary);
  shellGrad.addColorStop(1, c.accent);
  ctx.fillStyle = shellGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.54, s * 0.28);
  ctx.bezierCurveTo(s * 0.56, -s * 0.36, -s * 0.18, -s * 0.56, -s * 0.84, -s * 0.22);
  ctx.bezierCurveTo(-s * 0.62, s * 0.24, s * 0.04, s * 0.44, s * 0.54, s * 0.28);
  ctx.closePath();
  ctx.fill();

  // Shell spiral ridge lines
  ctx.strokeStyle = 'rgba(124, 45, 18, 0.36)';
  ctx.lineWidth = Math.max(1.2, s * 0.065);
  ctx.beginPath();
  ctx.moveTo(s * 0.16, -s * 0.32);
  ctx.quadraticCurveTo(s * 0.22, 0.05, s * 0.08, s * 0.32);
  ctx.moveTo(-s * 0.2, -s * 0.36);
  ctx.quadraticCurveTo(-s * 0.14, 0, -s * 0.26, s * 0.22);
  ctx.moveTo(-s * 0.52, -s * 0.3);
  ctx.quadraticCurveTo(-s * 0.46, -s * 0.08, -s * 0.54, s * 0.08);
  ctx.stroke();
}

// 17. GREEN MORAY EEL (Articulated Sinusoidal Emerald Ribbon + Breathing Jaw)
function drawMorayEel(ctx, fish, s, c, breath, isFry) {
  const segs = 10;
  const segLen = s * 0.28;
  const pts = [{ x: s * 0.65, y: 0 }];
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const wave = Math.sin(fish.swimPhase * 0.85 - i * 0.72) * s * (0.12 + t * 0.24);
    pts.push({ x: s * 0.65 - i * segLen, y: wave });
  }

  // Translucent emerald dorsal fin ribbon running along full spine
  ctx.save();
  ctx.strokeStyle = c.secondary;
  ctx.globalAlpha = 0.62;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, s * 0.24);
  ctx.beginPath();
  ctx.moveTo(pts[0].x - s * 0.14, pts[0].y - s * 0.14);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y - s * 0.16 * (1 - i / (segs + 2)));
  }
  ctx.stroke();
  ctx.restore();

  // Articulated tapering serpentine body
  for (let i = segs; i >= 1; i--) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const frac = i / segs;
    const width = Math.max(2.6, s * 0.36 * (1 - frac * 0.78));
    ctx.strokeStyle = i % 2 === 0 ? c.primary : c.fin;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }

  // Subtle lime belly highlight
  ctx.strokeStyle = c.belly;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = Math.max(1.8, s * 0.1);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + s * 0.08);
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.lineTo(pts[i].x, pts[i].y + s * 0.08 * (1 - i / segs));
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Sculpted Moray head with authentic rhythmic breathing jaw!
  const jawOpen = 0.08 + breath * 0.24 + (fish.biteTimer > 0 ? 0.22 : 0);
  // Upper snout
  ctx.fillStyle = c.primary;
  ctx.beginPath();
  ctx.moveTo(s * 0.52, -s * 0.18);
  ctx.quadraticCurveTo(s * 0.92, -s * 0.22, s * 1.12, -s * 0.04);
  ctx.lineTo(s * 0.68, s * 0.03);
  ctx.closePath();
  ctx.fill();

  // Lower hinged jaw
  ctx.save();
  ctx.translate(s * 0.64, s * 0.04);
  ctx.rotate(jawOpen);
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s * 0.44, -s * 0.02);
  ctx.quadraticCurveTo(s * 0.36, s * 0.14, -s * 0.04, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Tiny sharp pearlescent teeth hint when mouth breathes open
  if (jawOpen > 0.2) {
    ctx.fillStyle = 'rgba(255, 255, 240, 0.72)';
    ctx.beginPath();
    ctx.arc(s * 0.92, s * 0.01, s * 0.028, 0, TAU);
    ctx.arc(s * 0.82, s * 0.02, s * 0.025, 0, TAU);
    ctx.fill();
  }

  drawEye(ctx, s * 0.82, -s * 0.09, s * 0.075, c.rubyEye, isFry, '#fde047');
}

// 18. REEF OCTOPUS (Active Chromatophore Camouflage + 6 Flowing Tentacles)
function drawReefOctopus(ctx, fish, s, c, lighting) {
  const camo = clamp(fish.camoAmount || 0, 0, 1);
  const pulse = Math.sin(fish.swimPhase * 0.85);
  const bodyColor = camo > 0.45 ? hsl(204, 18, 32) : c.primary;
  const spotColor = camo > 0.45 ? hsl(148, 24, 42) : c.secondary;

  ctx.save();
  // Slightly translucent stealth blend when camouflaged against reef rocks
  ctx.globalAlpha = 1 - camo * 0.24;

  // 6 flowing curled tentacles lined with pale suckers
  for (let i = 0; i < 6; i++) {
    const frac = i / 5 - 0.5;
    const startX = -s * 0.18;
    const startY = frac * s * 0.48;
    const len = s * (1.28 + (1 - Math.abs(frac)) * 0.42);
    const wave1 = Math.sin(fish.swimPhase * 0.9 - i * 0.8) * s * 0.26;
    const wave2 = Math.cos(fish.swimPhase * 0.75 - i * 1.1) * s * 0.32;
    const endX = startX - len;
    const endY = startY + frac * s * 0.65 + wave2;

    ctx.strokeStyle = i % 2 === 0 ? bodyColor : spotColor;
    ctx.lineWidth = Math.max(2.6, s * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.bezierCurveTo(startX - len * 0.35, startY + wave1, startX - len * 0.72, endY - wave1 * 0.6, endX, endY);
    ctx.stroke();

    // Pale ventral suckers along each arm
    ctx.fillStyle = c.belly;
    ctx.globalAlpha = 0.55 * (1 - camo * 0.35);
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      const sx = startX - len * f;
      const sy = startY + (endY - startY) * f + wave1 * 0.35 + s * 0.07;
      ctx.beginPath();
      ctx.arc(sx, sy, s * 0.042, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1 - camo * 0.24;
  }

  // Bulbous breathing octopus mantle (tilts smoothly behind eyes)
  const mantleGrad = ctx.createRadialGradient(s * 0.15, -s * 0.22, s * 0.08, s * 0.08, -s * 0.05, s * 0.85);
  mantleGrad.addColorStop(0, spotColor);
  mantleGrad.addColorStop(0.55, bodyColor);
  mantleGrad.addColorStop(1, c.accent);
  ctx.fillStyle = mantleGrad;
  ctx.beginPath();
  ctx.ellipse(s * 0.24, -s * 0.16, s * (0.64 + pulse * 0.06), s * (0.44 - pulse * 0.04), -0.35, 0, TAU);
  ctx.fill();

  // Chromatophore iridescent shimmer rings when active!
  if (camo < 0.4) {
    ctx.strokeStyle = lighting.biolum > 0.3 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(254, 215, 170, 0.36)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(s * 0.32, -s * 0.22, s * 0.16, 0, TAU);
    ctx.arc(s * 0.08, -s * 0.08, s * 0.11, 0, TAU);
    ctx.stroke();
  }

  // Expressive octopus head brow & iconic horizontal-slit pupil eye!
  const ex = s * 0.28;
  const ey = s * 0.1;
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(ex, ey, s * 0.145, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.roundRect(ex - s * 0.08, ey - s * 0.032, s * 0.16, s * 0.064, 3);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ex + s * 0.04, ey - s * 0.05, s * 0.035, 0, TAU);
  ctx.fill();

  ctx.restore();
}

// 19. MANDARIN DRAGONET (Psychedelic Neon-Blue & Tangerine Hovering Jewel)
function drawMandarinDragonet(ctx, fish, s, c, wag, flutter, lighting, isFry) {
  const tw = wag * s * 0.62;

  // Fan-shaped cobalt-and-tangerine caudal tail
  const tailGrad = ctx.createLinearGradient(-s * 0.6, 0, -s * 1.35, tw);
  tailGrad.addColorStop(0, c.primary);
  tailGrad.addColorStop(0.5, c.fin);
  tailGrad.addColorStop(1, c.secondary);
  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.62, 0);
  ctx.quadraticCurveTo(-s * 1.15, -s * 0.54 + tw, -s * 1.32, tw * 0.6);
  ctx.quadraticCurveTo(-s * 1.15, s * 0.54 + tw, -s * 0.62, 0);
  ctx.closePath();
  ctx.fill();

  // Tall dramatic spiked Mandarin dorsal crest fin!
  ctx.fillStyle = c.primary;
  ctx.strokeStyle = c.secondary;
  ctx.lineWidth = Math.max(1.2, s * 0.065);
  ctx.beginPath();
  ctx.moveTo(s * 0.26, -s * 0.3);
  ctx.quadraticCurveTo(s * 0.08, -s * 1.02, -s * 0.14, -s * 0.42);
  ctx.quadraticCurveTo(-s * 0.36, -s * 0.82, -s * 0.64, -s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tapered bottom-hugging psychedelic body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.94, s * 0.08);
  ctx.bezierCurveTo(s * 0.62, -s * 0.44, -s * 0.22, -s * 0.42, -s * 0.74, 0);
  ctx.bezierCurveTo(-s * 0.22, s * 0.42, s * 0.62, s * 0.42, s * 0.94, s * 0.08);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(-s * 0.7, -s * 0.4, s * 0.8, s * 0.4);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.55, c.belly);
  bodyGrad.addColorStop(1, c.primary);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  // Iconic electric neon-cyan & obsidian labyrinth swirl bands!
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = Math.max(2.6, s * 0.18);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.45, -s * 0.35);
  ctx.bezierCurveTo(s * 0.25, s * 0.18, -s * 0.05, -s * 0.28, -s * 0.38, s * 0.22);
  ctx.stroke();

  ctx.strokeStyle = c.secondary;
  ctx.lineWidth = Math.max(1.8, s * 0.11);
  if (lighting.biolum > 0.2) {
    ctx.shadowColor = c.secondary;
    ctx.shadowBlur = 8 * lighting.biolum;
  }
  ctx.beginPath();
  ctx.moveTo(s * 0.45, -s * 0.35);
  ctx.bezierCurveTo(s * 0.25, s * 0.18, -s * 0.05, -s * 0.28, -s * 0.38, s * 0.22);
  ctx.moveTo(s * 0.12, s * 0.34);
  ctx.quadraticCurveTo(-s * 0.12, s * 0.05, -s * 0.56, -s * 0.18);
  ctx.stroke();
  ctx.restore();

  // Rapidly fluttering iridescent blue fan pectoral fin (hovering hummingbird-like!)
  ctx.fillStyle = 'rgba(56, 189, 248, 0.58)';
  ctx.beginPath();
  ctx.ellipse(s * 0.22, s * 0.22, s * 0.3, s * 0.16, 0.38 + flutter * 0.42, 0, TAU);
  ctx.fill();

  drawEye(ctx, s * 0.62, -s * 0.07, s * 0.14, c.rubyEye, isFry, '#f97316');
}

// 20. PORCUPINE PUFFERFISH (Inflates into a spiky balloon when startled!)
function drawPufferfish(ctx, fish, s, c, wag, flutter, isFry) {
  const puff = clamp(fish.puffAmount || 0, 0, 1);
  const rx = s * (0.86 + puff * 0.42);
  const ry = s * (0.58 + puff * 0.56);
  const tw = wag * s * 0.5;

  // Small fluttering caudal tail (tucked tightly when puffed)
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.85, 0);
  ctx.quadraticCurveTo(-rx * 1.28, -s * 0.34 + tw, -rx * 1.32, tw * 0.6);
  ctx.quadraticCurveTo(-rx * 1.28, s * 0.34 + tw, -rx * 0.85, 0);
  ctx.closePath();
  ctx.fill();

  // Radiating sharp porcupine spines (erect dramatically as puff -> 1!)
  const spineLen = s * (0.1 + puff * 0.34);
  const spineCount = 16;
  ctx.strokeStyle = c.belly;
  ctx.lineWidth = Math.max(1.4, s * 0.065);
  ctx.lineCap = 'round';
  for (let i = 0; i < spineCount; i++) {
    const ang = (i / spineCount) * TAU;
    const bx = Math.cos(ang) * rx * 0.92;
    const by = Math.sin(ang) * ry * 0.92;
    const tx = Math.cos(ang) * (rx * 0.96 + spineLen);
    const ty = Math.sin(ang) * (ry * 0.96 + spineLen);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }

  // Round speckled puffer body & creamy inflated belly
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  const bodyGrad = ctx.createLinearGradient(0, -ry, 0, ry);
  bodyGrad.addColorStop(0, c.secondary);
  bodyGrad.addColorStop(0.48, c.primary);
  bodyGrad.addColorStop(0.65, c.belly);
  bodyGrad.addColorStop(1, c.belly);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  // Characteristic dorsal saddle blotches & freckles
  ctx.fillStyle = c.accent;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.ellipse(-s * 0.16, -ry * 0.65, rx * 0.38, ry * 0.28, 0.1, 0, TAU);
  ctx.ellipse(s * 0.36, -ry * 0.56, rx * 0.24, ry * 0.22, -0.15, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const sx = (-0.52 + (i % 5) * 0.26) * rx;
    const sy = (-0.36 + Math.floor(i / 5) * 0.34) * ry;
    ctx.beginPath();
    ctx.arc(sx, sy, s * 0.055, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Rapidly fluttering helicopter pectoral side fin
  ctx.fillStyle = 'rgba(254, 243, 199, 0.62)';
  ctx.beginPath();
  ctx.ellipse(rx * 0.15, ry * 0.15, s * 0.25, s * 0.14, 0.3 + flutter * 0.48, 0, TAU);
  ctx.fill();

  // Cute smiling puffer beak mouth
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = Math.max(1.2, s * 0.05);
  ctx.beginPath();
  ctx.arc(rx * 0.84, ry * 0.12, s * 0.12, 0.3, 1.5);
  ctx.stroke();

  // Giant expressive glossy puffer eye!
  drawEye(ctx, rx * 0.52, -ry * 0.2, s * 0.18, c.rubyEye, isFry, '#fef08a');
}

// 21. BLUE REGAL TANG (Cobalt Surgeonfish with Black Palette & Electric Yellow Tail)
function drawBlueTang(ctx, fish, s, c, wag, flex, flutter, breath, isFry) {
  const tw = wag * s * 0.68;
  const bf = flex * s;

  // Iconic bright yellow wedge caudal tail with crisp black margins!
  ctx.fillStyle = c.secondary;
  ctx.beginPath();
  ctx.moveTo(-s * 0.64, bf);
  ctx.lineTo(-s * 1.28, -s * 0.46 + tw);
  ctx.quadraticCurveTo(-s * 1.18, tw * 0.5, -s * 1.28, s * 0.46 + tw);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = c.accent;
  ctx.lineWidth = Math.max(1.8, s * 0.075);
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, -s * 0.14 + bf);
  ctx.lineTo(-s * 1.26, -s * 0.45 + tw);
  ctx.moveTo(-s * 0.72, s * 0.14 + bf);
  ctx.lineTo(-s * 1.26, s * 0.45 + tw);
  ctx.stroke();

  // Sleek cobalt dorsal & anal fins
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(s * 0.38, -s * 0.4);
  ctx.quadraticCurveTo(-s * 0.2, -s * 0.78, -s * 0.64, -s * 0.24 + bf);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(s * 0.22, s * 0.4);
  ctx.quadraticCurveTo(-s * 0.26, s * 0.74, -s * 0.64, s * 0.22 + bf);
  ctx.closePath();
  ctx.fill();

  // Sculpted royal-blue oval surgeonfish body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.94, 0.03 * s);
  ctx.bezierCurveTo(s * 0.66, -s * 0.56, -s * 0.26, -s * 0.55 + bf, -s * 0.76, bf);
  ctx.bezierCurveTo(-s * 0.26, s * 0.55 + bf, s * 0.66, s * 0.54, s * 0.94, 0.03 * s);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, -s * 0.52, 0, s * 0.52);
  bodyGrad.addColorStop(0, c.primary);
  bodyGrad.addColorStop(0.65, c.belly);
  bodyGrad.addColorStop(1, c.primary);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  // Signature jet-black painter's-palette swoop mark!
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.moveTo(s * 0.56, -s * 0.12);
  ctx.bezierCurveTo(s * 0.22, -s * 0.52, -s * 0.38, -s * 0.48, -s * 0.78, -s * 0.08);
  ctx.lineTo(-s * 0.78, s * 0.12);
  ctx.bezierCurveTo(-s * 0.42, s * 0.24, -s * 0.02, -s * 0.04, s * 0.16, s * 0.12);
  ctx.bezierCurveTo(s * 0.34, s * 0.26, s * 0.58, s * 0.04, s * 0.56, -s * 0.12);
  ctx.closePath();
  ctx.fill();

  // Cobalt oval cutout inside palette
  ctx.fillStyle = c.belly;
  ctx.beginPath();
  ctx.ellipse(-s * 0.04, -s * 0.12, s * 0.24, s * 0.14, -0.1, 0, TAU);
  ctx.fill();
  drawScaleSheen(ctx, s, 2, 4, 0.14);
  ctx.restore();

  drawGillArc(ctx, s * 0.44, 0.02 * s, s * 0.19, breath, 'rgba(9, 9, 11, 0.3)');

  // Bright yellow-tipped pectoral fin
  const pecGrad = ctx.createLinearGradient(s * 0.1, s * 0.14, s * 0.36, s * 0.32);
  pecGrad.addColorStop(0, c.fin);
  pecGrad.addColorStop(1, c.secondary);
  ctx.fillStyle = pecGrad;
  ctx.beginPath();
  ctx.ellipse(s * 0.22, s * 0.22, s * 0.27, s * 0.12, 0.45 + flutter * 0.28, 0, TAU);
  ctx.fill();

  drawEye(ctx, s * 0.62, -s * 0.08, s * 0.125, c.rubyEye, isFry, '#fde047');
}

// 22. BLUESTREAK CLEANER WRASSE (Symbiotic Reef Doctor)
function drawCleanerWrasse(ctx, fish, s, c, wag, flex, flutter, lighting, isFry) {
  const tw = wag * s * 0.65;
  const bf = flex * s;

  // Squared glowing electric-blue tail fin
  ctx.fillStyle = c.primary;
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, bf);
  ctx.lineTo(-s * 1.24, -s * 0.36 + tw);
  ctx.quadraticCurveTo(-s * 1.18, tw * 0.6, -s * 1.24, s * 0.36 + tw);
  ctx.closePath();
  ctx.fill();

  // Sleek continuous dorsal & anal fins
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(s * 0.24, -s * 0.25);
  ctx.quadraticCurveTo(-s * 0.26, -s * 0.56, -s * 0.7, -s * 0.18 + bf);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(s * 0.04, s * 0.24);
  ctx.quadraticCurveTo(-s * 0.36, s * 0.5, -s * 0.7, s * 0.16 + bf);
  ctx.closePath();
  ctx.fill();

  // Slender hydrodynamic wrasse body (silver-gold nose fading to electric cobalt tail)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(s * 0.96, 0);
  ctx.bezierCurveTo(s * 0.58, -s * 0.34, -s * 0.32, -s * 0.32 + bf, -s * 0.8, bf);
  ctx.bezierCurveTo(-s * 0.32, s * 0.32 + bf, s * 0.58, s * 0.34, s * 0.96, 0);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(s * 0.85, 0, -s * 0.8, 0);
  bodyGrad.addColorStop(0, c.secondary);
  bodyGrad.addColorStop(0.45, c.belly);
  bodyGrad.addColorStop(1, c.primary);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.clip();

  // Iconic bold jet-black widening lateral cleaning-station stripe!
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.moveTo(s * 0.96, -s * 0.03);
  ctx.lineTo(-s * 0.84, -s * 0.18 + bf);
  ctx.lineTo(-s * 0.84, s * 0.16 + bf);
  ctx.lineTo(s * 0.96, s * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Subtle glowing blue highlight on dorsal ridge at night
  if (lighting.biolum > 0.25) {
    ctx.strokeStyle = c.fin;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s * 0.4, -s * 0.2);
    ctx.lineTo(-s * 0.65, -s * 0.18 + bf);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(186, 230, 253, 0.5)';
  ctx.beginPath();
  ctx.ellipse(s * 0.22, s * 0.16, s * 0.22, s * 0.08, 0.4 + flutter * 0.28, 0, TAU);
  ctx.fill();

  drawEye(ctx, s * 0.62, -s * 0.05, s * 0.12, c.rubyEye, isFry, '#38bdf8');
}
