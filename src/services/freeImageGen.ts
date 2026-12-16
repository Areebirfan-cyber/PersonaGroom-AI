import { Gender, StylePreference, StylingAdvice } from '../types';

export interface FreeImageGenOptions {
  gender?: Gender;
  stylePreference?: StylePreference;
  advice?: Partial<StylingAdvice>;
}

export interface FreeImageGenResult {
  imageUrl: string;
  caption: string;
}

const MIN_VALID_IMAGE_BYTES = 45 * 1024; // 45 KB minimum to block rate-limit placeholder banners

interface ParsedGarmentSpec {
  garmentType:
    | 'sherwani'
    | 'prince_coat'
    | 'waistcoat'
    | 'lehenga'
    | 'sharara'
    | 'anarkali'
    | 'saree'
    | 'kurti'
    | 'kurta';
  primaryColor: string;
  primaryDark: string;
  primaryLight: string;
  secondaryColor: string;
  accentGold: string;
  isVelvet: boolean;
  hasEmbroidery: boolean;
  hasGoldCollar: boolean;
  isPlainWhiteBottom: boolean;
  isBanCollar: boolean;
  isWomen: boolean;
}

function parseGarmentSpec(rawPrompt: string, options: FreeImageGenOptions = {}): ParsedGarmentSpec {
  const { gender = 'men', advice } = options;
  const text = `${rawPrompt || ''} ${advice?.top || ''} ${advice?.bottom || ''} ${advice?.fabricRecommendation || ''} ${advice?.color || ''}`.toLowerCase();

  let garmentType: ParsedGarmentSpec['garmentType'] = 'kurta';
  if (/\bsherwani\b/i.test(text)) garmentType = 'sherwani';
  else if (/\b(prince\s*coat|bandhgala|achkan)\b/i.test(text)) garmentType = 'prince_coat';
  else if (/\bwaistcoat\b/i.test(text)) garmentType = 'waistcoat';
  else if (/\b(lehenga|lehnga)\b/i.test(text)) garmentType = 'lehenga';
  else if (/\b(sharara|gharara)\b/i.test(text)) garmentType = 'sharara';
  else if (/\b(anarkali|kalidar|frock|maxi)\b/i.test(text)) garmentType = 'anarkali';
  else if (/\b(saree|sari)\b/i.test(text)) garmentType = 'saree';
  else if (/\b(kurti|kameez)\b/i.test(text) && (gender === 'women' || /\b(women|bridal|dupatta|ladies)\b/i.test(text))) {
    garmentType = 'kurti';
  }

  const isWomen =
    gender === 'women' ||
    garmentType === 'lehenga' ||
    garmentType === 'sharara' ||
    garmentType === 'anarkali' ||
    garmentType === 'saree' ||
    garmentType === 'kurti' ||
    /\b(women|bridal|dulhan|ladies|dupatta|lehenga|sharara|anarkali)\b/i.test(text);

  // Palette lookup
  let primaryColor = '#F4EFE6';
  let primaryDark = '#DDD3C2';
  let primaryLight = '#FFFDF9';
  let secondaryColor = '#F8FAFC';

  if (/\b(dark\s*green|bottle\s*green|emerald|forest\s*green)\b/i.test(text)) {
    primaryColor = '#0F4C3A';
    primaryDark = '#082E22';
    primaryLight = '#1A6B52';
    secondaryColor = '#0D4031';
  } else if (/\b(olive|mehndi|mehendi|sage)\b/i.test(text)) {
    primaryColor = '#4D6B45';
    primaryDark = '#33482E';
    primaryLight = '#688B5E';
    secondaryColor = '#F5F2EA';
  } else if (/\b(dark\s*grey|charcoal|slate|graphite|grey|gray)\b/i.test(text)) {
    primaryColor = '#333942';
    primaryDark = '#1E2329';
    primaryLight = '#4B5360';
    secondaryColor = '#F8FAFC';
  } else if (/\b(navy|midnight\s*blue|royal\s*blue)\b/i.test(text)) {
    primaryColor = '#172A4D';
    primaryDark = '#0D1930';
    primaryLight = '#274273';
    secondaryColor = '#F8FAFC';
  } else if (/\b(maroon|burgundy|ruby|wine|crimson|deep\s*red|red)\b/i.test(text)) {
    primaryColor = '#6E1423';
    primaryDark = '#470B15';
    primaryLight = '#942134';
    secondaryColor = '#62111E';
  } else if (/\b(black|jet\s*black|siah|kala)\b/i.test(text)) {
    primaryColor = '#1E2024';
    primaryDark = '#0F1013';
    primaryLight = '#34383F';
    secondaryColor = '#1C1E22';
  } else if (/\b(pink|blush|rose|peach|coral)\b/i.test(text)) {
    primaryColor = '#E7A9B4';
    primaryDark = '#C97E8B';
    primaryLight = '#F6CBD3';
    secondaryColor = '#F2CAD2';
  } else if (/\b(beige|khaki|fawn|sand|biscuit|camel)\b/i.test(text)) {
    primaryColor = '#D6C4A8';
    primaryDark = '#B8A282';
    primaryLight = '#E9DCC6';
    secondaryColor = '#F8F5EF';
  } else if (/\b(mustard|gold|amber|yellow)\b/i.test(text)) {
    primaryColor = '#C9982E';
    primaryDark = '#99701A';
    primaryLight = '#E3B955';
    secondaryColor = '#FBF7EE';
  } else if (/\b(purple|plum|lilac|violet)\b/i.test(text)) {
    primaryColor = '#4D234A';
    primaryDark = '#30142E';
    primaryLight = '#6E366A';
    secondaryColor = '#441F41';
  } else if (/\b(off-?white|ivory|cream|white|safed|boski)\b/i.test(text)) {
    primaryColor = '#F5EFE4';
    primaryDark = '#DED4C3';
    primaryLight = '#FFFFFF';
    secondaryColor = '#F9F6F0';
  } else if (advice?.colorHexes?.[0] && /^#[0-9a-f]{6}$/i.test(advice.colorHexes[0])) {
    primaryColor = advice.colorHexes[0];
    primaryDark = primaryColor;
    primaryLight = primaryColor;
  }

  const isVelvet = /\b(velvet|makhmal)\b/i.test(text);
  const hasEmbroidery =
    /\b(embroid|zardozi|tilla|dabka|gota|chikankari|bridal|wedding|sherwani|lehenga|sharara|work|gold\s*collar|kora)\b/i.test(
      text
    ) && !/\bplain\b/i.test(garmentType === 'prince_coat' ? '' : '');
  const hasGoldCollar = /\b(gold|zardozi|tilla|light\s*gold|sherwani)\b/i.test(text);
  const isPlainWhiteBottom = /\b(white\s*(kurta|shalwar|trouser|pajama)|plain\s*white|ivory|off-white)\b/i.test(text);
  const isBanCollar = !/\b(open|v-neck|round\s*neck|boat\s*neck|shirt\s*collar)\b/i.test(text);

  return {
    garmentType,
    primaryColor,
    primaryDark,
    primaryLight,
    secondaryColor,
    accentGold: /\bsilver\b/i.test(text) ? '#CBD5E1' : '#D4AF37',
    isVelvet,
    hasEmbroidery,
    hasGoldCollar,
    isPlainWhiteBottom,
    isBanCollar,
    isWomen,
  };
}

function drawGoldFiligreeLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  dotSpacing = 12,
  dotRadius = 2.2
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.floor(dist / dotSpacing));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    ctx.beginPath();
    ctx.arc(px, py, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloralMotif(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  goldColor: string
) {
  ctx.save();
  ctx.strokeStyle = goldColor;
  ctx.fillStyle = goldColor;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI * 2 * i) / 6;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.cos(angle) * (radius * 0.55),
      cy + Math.sin(angle) * (radius * 0.55),
      radius * 0.38,
      radius * 0.18,
      angle,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px * 0.1 + cx * 0.9, py * 0.1 + cy * 0.9, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * High-resolution (800x1000) transparent-background HTML5 Canvas studio garment renderer.
 * Draws crisp, realistic tailored Pakistani attire (zero people, zero opaque box background)
 * so the Instant Browser Try-On Studio ALWAYS has a wearable garment PNG within <1s.
 */
export function renderStudioGarmentIllustration(
  prompt: string,
  options: FreeImageGenOptions = {}
): string {
  const spec = parseGarmentSpec(prompt, options);
  const W = 800;
  const H = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Explicitly clear canvas so background stays 100% transparent PNG
  ctx.clearRect(0, 0, W, H);

  const cx = W / 2;

  const makeFabricGrad = (x0: number, y0: number, x1: number, y1: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    if (spec.isVelvet) {
      g.addColorStop(0, spec.primaryLight);
      g.addColorStop(0.38, spec.primaryColor);
      g.addColorStop(0.72, spec.primaryDark);
      g.addColorStop(1, spec.primaryColor);
    } else {
      g.addColorStop(0, spec.primaryLight);
      g.addColorStop(0.5, spec.primaryColor);
      g.addColorStop(1, spec.primaryDark);
    }
    return g;
  };

  if (spec.garmentType === 'lehenga' || spec.garmentType === 'sharara' || spec.garmentType === 'anarkali') {
    // --- WOMEN FESTIVE / BRIDAL GARMENT (Choli/Kurti + Flared Lehenga Skirt + Dupatta) ---
    const isAnarkali = spec.garmentType === 'anarkali';

    // 1. Flared Skirt / Lehenga Base
    const skirtTopY = isAnarkali ? 280 : 415;
    const skirtBottomY = 925;
    const skirtTopHalf = isAnarkali ? 90 : 106;
    const skirtBotHalf = 295;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - skirtTopHalf, skirtTopY);
    ctx.quadraticCurveTo(cx - 210, 680, cx - skirtBotHalf, skirtBottomY);
    ctx.quadraticCurveTo(cx, skirtBottomY + 26, cx + skirtBotHalf, skirtBottomY);
    ctx.quadraticCurveTo(cx + 210, 680, cx + skirtTopHalf, skirtTopY);
    ctx.closePath();
    ctx.fillStyle = makeFabricGrad(cx - skirtBotHalf, skirtTopY, cx + skirtBotHalf, skirtBottomY);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = spec.primaryDark;
    ctx.stroke();

    // Vertical kalis (panel seams & subtle shadow pleats)
    ctx.clip();
    const numPanels = 9;
    for (let i = 1; i < numPanels; i++) {
      const ratio = i / numPanels - 0.5;
      const topX = cx + ratio * skirtTopHalf * 2;
      const botX = cx + ratio * skirtBotHalf * 2;
      ctx.beginPath();
      ctx.moveTo(topX, skirtTopY);
      ctx.lineTo(botX, skirtBottomY + 25);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (spec.hasEmbroidery) {
        drawFloralMotif(ctx, (topX + botX) * 0.52, 735, 16, spec.accentGold);
      }
    }

    // Rich embroidered hem border on Lehenga / Sharara
    if (spec.hasEmbroidery) {
      const borderGrad = ctx.createLinearGradient(cx, 835, cx, 930);
      borderGrad.addColorStop(0, 'rgba(212,175,55,0.22)');
      borderGrad.addColorStop(0.5, 'rgba(212,175,55,0.58)');
      borderGrad.addColorStop(1, 'rgba(212,175,55,0.28)');
      ctx.fillStyle = borderGrad;
      ctx.fillRect(cx - skirtBotHalf - 10, 845, skirtBotHalf * 2 + 20, 95);

      for (let x = cx - 250; x <= cx + 250; x += 48) {
        drawFloralMotif(ctx, x, 888, 17, spec.accentGold);
      }
      drawGoldFiligreeLine(ctx, cx - 290, 846, cx + 290, 846, spec.accentGold, 14, 2.5);
      drawGoldFiligreeLine(ctx, cx - 295, 922, cx + 295, 922, spec.accentGold, 14, 2.5);
    }
    ctx.restore();

    // 2. Fitted Choli / Kurti Bodice & Sleeves
    ctx.save();
    ctx.beginPath();
    // Left shoulder -> sleeve -> side -> waist -> right waist -> right sleeve -> right shoulder -> neckline
    ctx.moveTo(cx - 88, 118);
    ctx.lineTo(cx - 210, 175);
    ctx.lineTo(cx - 236, 372);
    ctx.lineTo(cx - 178, 384);
    ctx.lineTo(cx - 125, 250);
    ctx.lineTo(cx - 106, isAnarkali ? 345 : 395);
    ctx.quadraticCurveTo(cx, isAnarkali ? 360 : 410, cx + 106, isAnarkali ? 345 : 395);
    ctx.lineTo(cx + 125, 250);
    ctx.lineTo(cx + 178, 384);
    ctx.lineTo(cx + 236, 372);
    ctx.lineTo(cx + 210, 175);
    ctx.lineTo(cx + 88, 118);
    ctx.quadraticCurveTo(cx, 178, cx - 88, 118);
    ctx.closePath();
    ctx.fillStyle = makeFabricGrad(cx - 180, 118, cx + 180, 410);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = spec.primaryDark;
    ctx.stroke();

    // Neckline embroidery + sleeve cuffs + central motifs
    if (spec.hasEmbroidery) {
      ctx.beginPath();
      ctx.moveTo(cx - 72, 126);
      ctx.quadraticCurveTo(cx, 198, cx + 72, 126);
      ctx.strokeStyle = spec.accentGold;
      ctx.lineWidth = 10;
      ctx.stroke();

      drawGoldFiligreeLine(ctx, cx - 232, 360, cx - 180, 372, spec.accentGold, 10, 2);
      drawGoldFiligreeLine(ctx, cx + 180, 372, cx + 232, 360, spec.accentGold, 10, 2);
      drawFloralMotif(ctx, cx, 238, 22, spec.accentGold);
      drawFloralMotif(ctx, cx - 54, 290, 13, spec.accentGold);
      drawFloralMotif(ctx, cx + 54, 290, 13, spec.accentGold);
      drawGoldFiligreeLine(ctx, cx - 104, isAnarkali ? 345 : 395, cx + 104, isAnarkali ? 345 : 395, spec.accentGold, 12, 2.2);
    }
    ctx.restore();

    // 3. Sheer Embroidered Bridal Dupatta Drape across shoulder
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 102, 118);
    ctx.bezierCurveTo(cx - 40, 210, cx + 70, 285, cx + 215, 485);
    ctx.lineTo(cx + 165, 520);
    ctx.bezierCurveTo(cx + 35, 325, cx - 75, 250, cx - 140, 145);
    ctx.closePath();
    ctx.fillStyle = spec.isVelvet ? 'rgba(212, 175, 55, 0.24)' : 'rgba(212, 175, 55, 0.28)';
    ctx.fill();
    ctx.strokeStyle = spec.accentGold;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  } else {
    // --- MENSWEAR / UNISEX TAILORED GARMENTS (Sherwani, Prince Coat, Waistcoat, Kurta Shalwar) ---
    const isSherwani = spec.garmentType === 'sherwani';
    const isPrinceCoat = spec.garmentType === 'prince_coat';
    const isWaistcoat = spec.garmentType === 'waistcoat';

    // 1. Trousers / Shalwar (Bottom Layer)
    const bottomColor = spec.isPlainWhiteBottom || isPrinceCoat || isSherwani ? '#F8F7F3' : spec.secondaryColor;
    const bottomDark = spec.isPlainWhiteBottom || isPrinceCoat || isSherwani ? '#D8D4CA' : '#94A3B8';

    ctx.save();
    const legGrad = ctx.createLinearGradient(cx - 100, 480, cx + 100, 920);
    legGrad.addColorStop(0, bottomColor);
    legGrad.addColorStop(1, bottomDark);

    ctx.beginPath();
    ctx.moveTo(cx - 95, 490);
    ctx.lineTo(cx - 110, 915);
    ctx.lineTo(cx - 32, 915);
    ctx.lineTo(cx - 10, 615);
    ctx.lineTo(cx + 10, 615);
    ctx.lineTo(cx + 32, 915);
    ctx.lineTo(cx + 110, 915);
    ctx.lineTo(cx + 95, 490);
    ctx.closePath();
    ctx.fillStyle = legGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#94A3B8';
    ctx.stroke();

    // Subtle center trouser crease
    ctx.beginPath();
    ctx.moveTo(cx - 65, 540);
    ctx.lineTo(cx - 72, 908);
    ctx.moveTo(cx + 65, 540);
    ctx.lineTo(cx + 72, 908);
    ctx.strokeStyle = 'rgba(100,116,139,0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 2. Inner White Kurta (when Prince Coat or Waistcoat is worn over white kurta)
    if (isPrinceCoat || isWaistcoat) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 102, 128);
      ctx.lineTo(cx - 235, 192);
      ctx.lineTo(cx - 255, 495);
      ctx.lineTo(cx - 196, 505);
      ctx.lineTo(cx - 135, 285);
      ctx.lineTo(cx - 122, 695);
      ctx.lineTo(cx + 122, 695);
      ctx.lineTo(cx + 135, 285);
      ctx.lineTo(cx + 196, 505);
      ctx.lineTo(cx + 255, 495);
      ctx.lineTo(cx + 235, 192);
      ctx.lineTo(cx + 102, 128);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#CBD5E1';
      ctx.stroke();
      ctx.restore();
    }

    // 3. Main Top Garment (Sherwani / Prince Coat / Kurta / Waistcoat)
    const hemY = isSherwani ? 760 : isPrinceCoat ? 585 : isWaistcoat ? 495 : 685;
    const hemHalf = isSherwani ? 148 : isPrinceCoat ? 128 : isWaistcoat ? 114 : 124;

    ctx.save();
    ctx.beginPath();
    if (isWaistcoat) {
      ctx.moveTo(cx - 94, 126);
      ctx.lineTo(cx - 118, 175);
      ctx.quadraticCurveTo(cx - 92, 260, cx - 104, 330);
      ctx.lineTo(cx - hemHalf, hemY);
      ctx.lineTo(cx + hemHalf, hemY);
      ctx.lineTo(cx + 104, 330);
      ctx.quadraticCurveTo(cx + 92, 260, cx + 118, 175);
      ctx.lineTo(cx + 94, 126);
      ctx.quadraticCurveTo(cx, 164, cx - 94, 126);
    } else {
      ctx.moveTo(cx - 104, 124);
      ctx.lineTo(cx - 238, 190);
      ctx.lineTo(cx - 258, 492);
      ctx.lineTo(cx - 196, 504);
      ctx.lineTo(cx - 134, 280);
      ctx.lineTo(cx - 116, 420);
      ctx.lineTo(cx - hemHalf, hemY);
      ctx.quadraticCurveTo(cx, hemY + 14, cx + hemHalf, hemY);
      ctx.lineTo(cx + 116, 420);
      ctx.lineTo(cx + 134, 280);
      ctx.lineTo(cx + 196, 504);
      ctx.lineTo(cx + 258, 492);
      ctx.lineTo(cx + 238, 190);
      ctx.lineTo(cx + 104, 124);
      ctx.quadraticCurveTo(cx, 152, cx - 104, 124);
    }
    ctx.closePath();
    ctx.fillStyle = makeFabricGrad(cx - 220, 120, cx + 220, hemY);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = spec.primaryDark;
    ctx.stroke();

    // Subtle fabric drape/seam lines
    ctx.beginPath();
    ctx.moveTo(cx - 64, 220);
    ctx.lineTo(cx - 78, hemY - 25);
    ctx.moveTo(cx + 64, 220);
    ctx.lineTo(cx + 78, hemY - 25);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // 4. Stand-up Ban Collar (Mandarin Collar) + Gold Collar Design when applicable
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 58, 92);
    ctx.quadraticCurveTo(cx, 118, cx + 58, 92);
    ctx.lineTo(cx + 50, 134);
    ctx.quadraticCurveTo(cx, 158, cx - 50, 134);
    ctx.closePath();
    ctx.fillStyle = spec.hasGoldCollar ? '#F3E5AB' : spec.primaryDark;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = spec.hasGoldCollar ? spec.accentGold : spec.primaryColor;
    ctx.stroke();

    if (spec.hasGoldCollar || (isSherwani && spec.hasEmbroidery)) {
      drawGoldFiligreeLine(ctx, cx - 52, 112, cx + 52, 112, spec.accentGold, 9, 2);
      drawGoldFiligreeLine(ctx, cx - 48, 130, cx + 48, 130, spec.accentGold, 9, 1.8);
    }
    ctx.restore();

    // 5. Center Placket + Metallic Buttons + Pocket Square (for Prince Coat / Sherwani)
    ctx.save();
    const placketBottom = isSherwani ? 560 : isPrinceCoat ? 500 : 375;
    ctx.fillStyle = isPrinceCoat ? spec.primaryDark : spec.hasGoldCollar ? 'rgba(212,175,55,0.22)' : spec.primaryDark;
    ctx.fillRect(cx - 11, 144, 22, placketBottom - 144);
    if (spec.hasGoldCollar || spec.hasEmbroidery) {
      drawGoldFiligreeLine(ctx, cx - 11, 146, cx - 11, placketBottom, spec.accentGold, 16, 1.6);
      drawGoldFiligreeLine(ctx, cx + 11, 146, cx + 11, placketBottom, spec.accentGold, 16, 1.6);
    }

    const buttonCount = isSherwani ? 7 : isPrinceCoat ? 6 : 4;
    for (let i = 0; i < buttonCount; i++) {
      const by = 178 + i * 52;
      ctx.beginPath();
      ctx.arc(cx, by, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = isPrinceCoat && !spec.hasGoldCollar ? '#94A3B8' : spec.accentGold;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    }

    // Chest Welt Pocket & Pocket Square on Sherwani / Prince Coat / Waistcoat
    if (isSherwani || isPrinceCoat || isWaistcoat) {
      ctx.beginPath();
      ctx.moveTo(cx + 38, 232);
      ctx.lineTo(cx + 88, 226);
      ctx.lineTo(cx + 90, 236);
      ctx.lineTo(cx + 40, 242);
      ctx.closePath();
      ctx.fillStyle = spec.primaryDark;
      ctx.fill();

      // Neat pocket square tip
      ctx.beginPath();
      ctx.moveTo(cx + 46, 230);
      ctx.lineTo(cx + 62, 206);
      ctx.lineTo(cx + 80, 226);
      ctx.closePath();
      ctx.fillStyle = isPrinceCoat ? '#FFFFFF' : spec.accentGold;
      ctx.fill();
    }

    // Cuff embroidery on Sherwani sleeves
    if (isSherwani && spec.hasEmbroidery) {
      drawGoldFiligreeLine(ctx, cx - 255, 480, cx - 196, 492, spec.accentGold, 10, 2);
      drawGoldFiligreeLine(ctx, cx + 196, 492, cx + 255, 480, spec.accentGold, 10, 2);
    }
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}

function buildEnhancedFashionPrompt(
  rawPrompt: string,
  options: FreeImageGenOptions = {}
): string {
  const { gender = 'men', stylePreference = 'traditional', advice } = options;
  const cleanUser = (rawPrompt || advice?.top || 'Pakistani traditional outfit')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);

  const audience =
    gender === 'women'
      ? 'Pakistani womenswear garment'
      : gender === 'men'
      ? 'Pakistani menswear garment'
      : 'South Asian garment';

  const extras = [advice?.top, advice?.bottom, advice?.fabricRecommendation]
    .filter(Boolean)
    .join(', ')
    .slice(0, 140);

  return [
    cleanUser,
    extras,
    audience,
    `${stylePreference} style`,
    'isolated studio clothing photograph, clean plain background, crisp fabric texture, high-resolution, no text, no watermark',
  ]
    .filter(Boolean)
    .join(', ');
}

function isYellowWarningPixel(r: number, g: number, b: number): boolean {
  return r > 230 && g > 185 && b < 125;
}

/**
 * Draws an Image onto an offscreen canvas (`crossOrigin="anonymous"`) and rejects
 * any image whose top corners match rate-limit placeholder banners.
 */
function inspectImageOnCanvas(img: HTMLImageElement): { valid: boolean; dataUrl?: string } {
  if (img.naturalWidth < 64 || img.naturalHeight < 64) {
    return { valid: false };
  }

  const maxDim = 1024;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { valid: true };
  }

  ctx.drawImage(img, 0, 0, w, h);

  const sampleCoords: Array<[number, number]> = [
    [Math.min(4, w - 1), Math.min(4, h - 1)],
    [Math.max(0, w - 5), Math.min(4, h - 1)],
    [Math.min(18, w - 1), Math.min(10, h - 1)],
    [Math.max(0, w - 19), Math.min(10, h - 1)],
    [Math.floor(w / 2), Math.min(6, h - 1)],
  ];

  let yellowHits = 0;
  let topLeftYellow = false;
  let topRightYellow = false;

  sampleCoords.forEach(([sx, sy], idx) => {
    const pixel = ctx.getImageData(sx, sy, 1, 1).data;
    const matched = isYellowWarningPixel(pixel[0], pixel[1], pixel[2]);
    if (matched) {
      yellowHits++;
      if (idx === 0) topLeftYellow = true;
      if (idx === 1) topRightYellow = true;
    }
  });

  if ((topLeftYellow && topRightYellow) || yellowHits >= 3) {
    return { valid: false };
  }

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return { valid: true, dataUrl: jpegDataUrl };
}

function loadImageElement(src: string, timeoutMs = 10000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      img.src = '';
      reject(new Error('Image load timed out'));
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error('Image failed to decode'));
    };

    img.src = src;
  });
}

async function validateImageBlob(blob: Blob): Promise<string> {
  if (!blob || !blob.type.startsWith('image/')) {
    throw new Error('Invalid image MIME type');
  }
  if (blob.size < MIN_VALID_IMAGE_BYTES) {
    throw new Error('Image payload below 45 KB threshold');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl, 10000);
    const inspected = inspectImageOnCanvas(img);
    if (!inspected.valid || !inspected.dataUrl) {
      throw new Error('Rejected placeholder warning image');
    }
    return inspected.dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function validateReturnedImageUrl(imageUrl: string, timeoutMs = 10000): Promise<string> {
  const img = await loadImageElement(imageUrl, timeoutMs);
  const inspected = inspectImageOnCanvas(img);
  if (!inspected.valid) {
    throw new Error('Rejected placeholder warning image');
  }
  if (imageUrl.startsWith('data:') && imageUrl.length > 680_000 && inspected.dataUrl) {
    return inspected.dataUrl;
  }
  return inspected.dataUrl || imageUrl;
}

async function callServerImageEndpoint(payload: Record<string, any>, timeoutMs = 12000): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch('/api/agent/free-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data?.imageUrl) {
      return await validateReturnedImageUrl(String(data.imageUrl), 10000);
    }
    throw new Error('Image endpoint unavailable');
  } finally {
    window.clearTimeout(timer);
  }
}

async function tryClientOptionalEnvKeys(enhancedPrompt: string): Promise<string | null> {
  const env = (import.meta as any)?.env || {};
  const hfToken = typeof env.VITE_HF_TOKEN === 'string' ? env.VITE_HF_TOKEN.trim() : '';

  if (hfToken) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14000);
    try {
      const resp = await fetch(
        'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': 'application/json',
            Accept: 'image/png',
          },
          body: JSON.stringify({
            inputs: enhancedPrompt.slice(0, 450),
          }),
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const blob = await resp.blob();
        return await validateImageBlob(blob);
      }
    } catch {
      // Silent advance
    } finally {
      window.clearTimeout(timer);
    }
  }

  const cfAccountId = typeof env.VITE_CF_ACCOUNT_ID === 'string' ? env.VITE_CF_ACCOUNT_ID.trim() : '';
  const cfToken = typeof env.VITE_CF_API_TOKEN === 'string' ? env.VITE_CF_API_TOKEN.trim() : '';

  if (cfAccountId && cfToken) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14000);
    try {
      const resp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccountId)}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            prompt: enhancedPrompt.slice(0, 450),
            steps: 4,
          }),
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json')) {
          const data = await resp.json().catch(() => null);
          const b64Img = data?.result?.image;
          if (typeof b64Img === 'string' && b64Img.length > 100) {
            const dataUrl = b64Img.startsWith('data:') ? b64Img : `data:image/png;base64,${b64Img}`;
            return await validateReturnedImageUrl(dataUrl, 10000);
          }
        } else if (contentType.startsWith('image/')) {
          const blob = await resp.blob();
          return await validateImageBlob(blob);
        }
      }
    } catch {
      // Silent advance
    } finally {
      window.clearTimeout(timer);
    }
  }

  return null;
}

export type OutfitImageSourceLayer =
  | 'gemini'
  | 'openverse'
  | 'svg_fallback';

export interface OutfitImageCandidate {
  url: string;
  sourceLayer: OutfitImageSourceLayer;
}

export interface OutfitVisualSpec {
  garment?: string;
  title?: string;
  fabric?: string;
  colorName?: string;
  primaryColorHex?: string;
  secondaryColorHex?: string;
  gender?: 'men' | 'women' | 'unisex' | string;
  searchQuery?: string;
  seedKey?: string;
}

export interface OutfitVisualResult {
  imageUrl: string;
  candidates: OutfitImageCandidate[];
  fallbackSvgUrl: string;
  marketDesignsUrl: string;
  sourceLayer: OutfitImageSourceLayer;
  primaryHex: string;
  secondaryHex: string;
  fabricLabel: string;
}

function normalizeSixHex(hex?: string, defaultHex = '#0F4C3A'): string {
  const clean = String(hex || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    const [, r, g, b] = clean.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return defaultHex;
}

export function buildRealMarketDesignsUrl(spec: OutfitVisualSpec): string {
  const q =
    spec.searchQuery ||
    [spec.colorName, spec.fabric, spec.garment || spec.title, 'pakistani fashion design']
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q || 'Pakistani couture outfit design')}`;
}

export function buildFaceFreeStudioPrompt(spec: OutfitVisualSpec): string {
  const cleanText = (v?: string) =>
    String(v || '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/[^\w\s,\-/&]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const color = cleanText(spec.colorName).slice(0, 45);
  const fabric = cleanText(spec.fabric).slice(0, 45);
  const garment = cleanText(spec.garment || spec.title || 'couture kurta outfit').slice(0, 90);
  const combined = [color, fabric, garment].filter(Boolean).join(' ');
  return `Flat-lay clothing and matching footwear outfit photograph of Pakistani ${combined}, neatly folded garments paired with matching shoes side-by-side on a clean plain studio surface, crisp studio lighting, strictly clothing and shoes only, zero human face, no head, no model`;
}

export function buildGarmentSvgDataUri(spec: OutfitVisualSpec): string {
  const primary = normalizeSixHex(spec.primaryColorHex, '#0F4C3A');
  const secondary = normalizeSixHex(spec.secondaryColorHex, '#F4EFE6');
  const textLower = `${spec.garment || ''} ${spec.title || ''} ${spec.gender || ''}`.toLowerCase();
  const isWomen =
    spec.gender === 'women' ||
    /\b(women|bridal|lehenga|lehnga|sharara|gharara|anarkali|frock|kurti|saree|sari|dupatta)\b/i.test(
      textLower
    );
  const safeTitle = (spec.title || spec.garment || 'Pakistani Couture Outfit')
    .replace(/[<>&"]/g, '')
    .slice(0, 44);
  const safeFabric = (spec.fabric || 'Breathable Cotton / Silk Blend')
    .replace(/[<>&"]/g, '')
    .slice(0, 34);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 640" width="512" height="640">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <linearGradient id="garment" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="#090D16" stop-opacity="0.72"/>
    </linearGradient>
  </defs>
  <rect width="512" height="640" fill="url(#bg)"/>
  <circle cx="256" cy="240" r="175" fill="${primary}" fill-opacity="0.14"/>
  <rect x="28" y="24" width="456" height="58" rx="14" fill="#0B1220" fill-opacity="0.78" stroke="${secondary}" stroke-opacity="0.35"/>
  <text x="46" y="47" font-family="sans-serif" font-size="11" font-weight="700" fill="${secondary}" letter-spacing="1.4">STUDIO GARMENT CONCEPT</text>
  <text x="46" y="69" font-family="sans-serif" font-size="15" font-weight="700" fill="#F8FAFC">${safeTitle}</text>

  <g transform="translate(256, 305)">
    ${
      isWomen
        ? `<path d="M-54,-145 L-110,-112 L-92,-48 L-48,-82 L-62,65 L-145,205 L145,205 L62,65 L48,-82 L92,-48 L110,-112 L54,-145 Q0,-115 -54,-145 Z" fill="url(#garment)" stroke="${secondary}" stroke-width="2.5"/>
           <path d="M-135,182 L135,182 L142,202 L-142,202 Z" fill="${secondary}" fill-opacity="0.78"/>
           <path d="M-90,-115 Q0,-50 115,45 L95,70 Q-20,-20 -106,-92 Z" fill="${secondary}" fill-opacity="0.32" stroke="${secondary}" stroke-width="1.5"/>`
        : `<path d="M-52,68 L-65,205 L-20,205 L-6,105 L6,105 L20,205 L65,205 L52,68 Z" fill="${secondary}" stroke="#94A3B8" stroke-width="1.5"/>
           <path d="M-62,-145 L-118,-112 L-98,-44 L-52,-82 L-62,102 L62,102 L52,-82 L98,-44 L118,-112 L62,-145 Q0,-124 -62,-145 Z" fill="url(#garment)" stroke="${secondary}" stroke-width="2.5"/>
           <rect x="-6" y="-132" width="12" height="145" rx="4" fill="${secondary}" fill-opacity="0.88"/>`
    }
  </g>

  <rect x="28" y="544" width="456" height="72" rx="14" fill="#0B1220" fill-opacity="0.9" stroke="#334155"/>
  <circle cx="62" cy="580" r="14" fill="${primary}" stroke="#FFFFFF" stroke-width="2"/>
  <circle cx="96" cy="580" r="14" fill="${secondary}" stroke="#FFFFFF" stroke-width="2"/>
  <text x="126" y="575" font-family="sans-serif" font-size="11" font-weight="700" fill="${secondary}">FABRIC SWATCH</text>
  <text x="126" y="596" font-family="sans-serif" font-size="14" font-weight="600" fill="#F8FAFC">${safeFabric}</text>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function verifyImageLoadsWithinTimeout(src: string, timeoutMs = 6500): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      img.onload = null;
      img.onerror = null;
      img.src = '';
      resolve(false);
    }, timeoutMs);

    img.onload = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(img.naturalWidth >= 80 && img.naturalHeight >= 80);
    };

    img.onerror = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(false);
    };

    img.src = src;
  });
}

const GEMINI_SESSION_CACHE_PREFIX = 'pg_gemini_outfit_v2:';
let geminiQueueTail: Promise<void> = Promise.resolve();
let lastGeminiDispatchMs = 0;

function enqueueStaggeredGeminiTask<T>(task: () => Promise<T>, staggerMs = 300): Promise<T> {
  const run = geminiQueueTail.then(async () => {
    const elapsed = Date.now() - lastGeminiDispatchMs;
    const waitMs = Math.max(0, staggerMs - elapsed);
    if (waitMs > 0) {
      await new Promise((r) => window.setTimeout(r, waitMs));
    }
    lastGeminiDispatchMs = Date.now();
    return task();
  });
  geminiQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function buildGeminiSessionKey(spec: OutfitVisualSpec): string {
  const raw = `${spec.garment || ''}|${spec.title || ''}|${spec.fabric || ''}|${spec.colorName || ''}|${spec.primaryColorHex || ''}`;
  return `${GEMINI_SESSION_CACHE_PREFIX}${raw.toLowerCase().trim().slice(0, 140)}`;
}

function readGeminiSessionCache(key: string): string | null {
  try {
    const val = window.sessionStorage.getItem(key);
    if (val && (/^data:image\//i.test(val) || /^https?:\/\//i.test(val))) {
      return val;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function writeGeminiSessionCache(key: string, imageUrl: string): void {
  try {
    window.sessionStorage.setItem(key, imageUrl);
  } catch {
    // Ignore storage quota errors
  }
}

async function tryGeminiOutfitImageEndpoint(
  spec: OutfitVisualSpec,
  timeoutMs = 10000,
  bypassCache = false
): Promise<string | null> {
  const sessionKey = buildGeminiSessionKey(spec);
  if (!bypassCache) {
    const cached = readGeminiSessionCache(sessionKey);
    if (cached) return cached;
  }

  return enqueueStaggeredGeminiTask(async () => {
    if (!bypassCache) {
      const cachedWhileWaiting = readGeminiSessionCache(sessionKey);
      if (cachedWhileWaiting) return cachedWhileWaiting;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch('/api/agent/generate-outfit-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tier: 'gemini',
          prompt: buildFaceFreeStudioPrompt(spec),
          colorName: spec.colorName || '',
          fabric: spec.fabric || '',
          garment: spec.garment || spec.title || '',
          title: spec.title || '',
          gender: spec.gender || 'men',
        }),
        signal: controller.signal,
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.imageUrl && typeof data.imageUrl === 'string') {
        writeGeminiSessionCache(sessionKey, data.imageUrl);
        return data.imageUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }, 300);
}

async function fetchOpenverseOutfitPhotos(garment: string): Promise<string[]> {
  const cleanGarment = (garment || 'Pakistani kurta')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'Pakistani kurta';

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
      `${cleanGarment} outfit`
    )}&category=photograph&page_size=1`;
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return [];
    const data: any = await resp.json().catch(() => null);
    const results = Array.isArray(data?.results) ? data.results : [];
    const urls: string[] = [];
    for (const r of results) {
      const candidate = String(r?.url || r?.thumbnail || '').trim();
      if (candidate && /^https?:\/\//i.test(candidate)) {
        urls.push(candidate);
      }
    }
    return urls.slice(0, 1);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Clean 3-Tier Outfit Image Generation Failover (used by "AI Concept" modal & card action):
 * 1. Image API 1: Gemini Native Image Generation (gemini-2.5-flash-image, staggered 300ms, sessionStorage cached, face-free flat-lay)
 * 2. Image API 2: Openverse Free Photograph Search API
 * 3. Tier 3: Clean Hex-Color Vector Garment Illustration (SVG fallback)
 */
export async function generateImageWithFailover(
  prompt: string,
  options: FreeImageGenOptions = {}
): Promise<FreeImageGenResult> {
  const enhancedPrompt = buildEnhancedFashionPrompt(prompt, options);
  const spec: OutfitVisualSpec = {
    title: options.advice?.specificTopic || options.advice?.top || prompt,
    garment: options.advice?.top || prompt,
    fabric: options.advice?.fabricRecommendation,
    colorName: options.advice?.color,
    primaryColorHex: options.advice?.colorHexes?.[0],
    secondaryColorHex: options.advice?.colorHexes?.[1],
    gender: options.gender || 'men',
  };

  // Image API 1: Gemini Native Image Generation (gemini-2.5-flash-image, 300ms staggered, sessionStorage cached)
  const geminiUrl = await tryGeminiOutfitImageEndpoint(spec, 11000, false);
  if (geminiUrl) {
    return { imageUrl: geminiUrl, caption: 'Studio Outfit Preview (Gemini)' };
  }

  // Optional Free Keys
  const clientEnvImg = await tryClientOptionalEnvKeys(enhancedPrompt);
  if (clientEnvImg) {
    return { imageUrl: clientEnvImg, caption: 'Studio Outfit Preview' };
  }

  try {
    const serverOptionalUrl = await callServerImageEndpoint(
      {
        tier: 'optional_keys',
        prompt: enhancedPrompt,
        advice: options.advice,
        gender: options.gender || 'men',
        stylePreference: options.stylePreference || 'traditional',
      },
      8000
    );
    return { imageUrl: serverOptionalUrl, caption: 'Studio Outfit Preview' };
  } catch {
    // Silent advance to Openverse -> Local Hex SVG
  }

  // Image API 2: Openverse Photograph Search
  const openverseUrls = await fetchOpenverseOutfitPhotos(spec.garment || spec.title || 'kurta');
  for (const ovUrl of openverseUrls) {
    if (await verifyImageLoadsWithinTimeout(ovUrl, 5000)) {
      return { imageUrl: ovUrl, caption: 'Studio Reference Concept (Openverse)' };
    }
  }

  // Tier 3: Clean Hex-Color SVG Garment Card
  const fallbackSvg = buildGarmentSvgDataUri(spec);
  return {
    imageUrl: fallbackSvg,
    caption: 'Studio Garment Concept',
  };
}

/**
 * Priority 1 Gemini Free-Tier Image Editing for "Edit Existing Outfit Image".
 */
export async function editImageWithFailover(
  baseImage: string,
  editInstruction: string,
  options: FreeImageGenOptions = {}
): Promise<FreeImageGenResult> {
  try {
    const editedUrl = await callServerImageEndpoint(
      {
        tier: 'gemini',
        baseImage,
        editInstruction: editInstruction.trim(),
        prompt: editInstruction.trim(),
        gender: options.gender || 'men',
        stylePreference: options.stylePreference || 'traditional',
      },
      15000
    );
    return { imageUrl: editedUrl, caption: 'Edited Studio Look' };
  } catch {
    const fallbackSvg = buildGarmentSvgDataUri({
      title: editInstruction,
      garment: editInstruction,
      gender: options.gender || 'men',
      primaryColorHex: options.advice?.colorHexes?.[0],
      secondaryColorHex: options.advice?.colorHexes?.[1],
    });
    return {
      imageUrl: fallbackSvg,
      caption: 'Studio Garment Concept',
    };
  }
}

const outfitVisualCache = new Map<string, OutfitVisualResult>();

/**
 * Clean 3-Tier Automatic Outfit Image Waterfall:
 * - Image API 1: Gemini Native Image Generation (gemini-2.5-flash-image, staggered 300ms, cached in sessionStorage, face-free clothing flat-lay)
 * - Image API 2: Openverse Photograph Search API (?q=<garment> clothing&category=photograph&page_size=1)
 * - Tier 3: Guaranteed Hex-Color Vector Outfit Illustration (SVG fallback onError)
 */
export async function generateOrFetchOutfitImage(
  spec: OutfitVisualSpec,
  options: { preferredTierIndex?: number; refreshNonce?: number; bypassCache?: boolean } = {}
): Promise<OutfitVisualResult> {
  const { preferredTierIndex = 0, refreshNonce = 0, bypassCache = false } = options;
  const primaryHex = normalizeSixHex(spec.primaryColorHex, '#0F4C3A');
  const secondaryHex = normalizeSixHex(spec.secondaryColorHex, '#F4EFE6');
  const fabricLabel = (spec.fabric || 'Cotton / Silk Blend').trim();
  const marketDesignsUrl = buildRealMarketDesignsUrl(spec);
  const fallbackSvgUrl = buildGarmentSvgDataUri({
    ...spec,
    primaryColorHex: primaryHex,
    secondaryColorHex: secondaryHex,
    fabric: fabricLabel,
  });

  const cacheKey = JSON.stringify([spec.garment, spec.title, primaryHex, secondaryHex, fabricLabel]);
  if (!bypassCache && refreshNonce === 0 && preferredTierIndex === 0) {
    const cached = outfitVisualCache.get(cacheKey);
    if (cached) return cached;
  }

  const garmentQuery = spec.garment || spec.title || 'Pakistani kurta';
  const svgCandidate: OutfitImageCandidate = { url: fallbackSvgUrl, sourceLayer: 'svg_fallback' };

  const geminiPromise =
    preferredTierIndex === 0
      ? tryGeminiOutfitImageEndpoint(spec, 10000, bypassCache)
      : Promise.resolve<string | null>(null);
  const openversePromise = fetchOpenverseOutfitPhotos(garmentQuery);

  const [geminiRes, openverseRes] = await Promise.allSettled([
    geminiPromise,
    openversePromise,
  ]);

  const geminiUrl = geminiRes.status === 'fulfilled' ? geminiRes.value : null;
  const openverseUrls = openverseRes.status === 'fulfilled' ? openverseRes.value : [];

  const allCandidates: OutfitImageCandidate[] = [];
  if (geminiUrl) {
    allCandidates.push({ url: geminiUrl, sourceLayer: 'gemini' });
  }
  for (const ov of openverseUrls) {
    allCandidates.push({ url: ov, sourceLayer: 'openverse' });
  }
  allCandidates.push(svgCandidate);

  let orderedCandidates = allCandidates;
  if (refreshNonce > 0 && allCandidates.length > 2) {
    const nonSvg = allCandidates.slice(0, -1);
    const shift = refreshNonce % nonSvg.length;
    orderedCandidates = [...nonSvg.slice(shift), ...nonSvg.slice(0, shift), svgCandidate];
  }

  const result: OutfitVisualResult = {
    imageUrl: orderedCandidates[0].url,
    candidates: orderedCandidates,
    fallbackSvgUrl,
    marketDesignsUrl,
    sourceLayer: orderedCandidates[0].sourceLayer,
    primaryHex,
    secondaryHex,
    fabricLabel,
  };

  if (refreshNonce === 0 && preferredTierIndex === 0) {
    outfitVisualCache.set(cacheKey, result);
  }
  return result;
}

export async function fetchOutfitVisual(spec: OutfitVisualSpec): Promise<OutfitVisualResult> {
  return generateOrFetchOutfitImage(spec);
}


