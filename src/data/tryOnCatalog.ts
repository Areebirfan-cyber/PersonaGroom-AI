import {
  Gender,
  LiveCameraOutfitAnalysis,
  TryOnCatalogOutfit,
  TryOnOverlayTransform,
  TryOnSilhouette,
  WardrobeItem,
} from '../types';
import { FALLBACK_DATABASE } from './fashionKnowledge';

export const TRY_ON_COLOR_SWATCHES: Array<{ name: string; primaryHex: string; secondaryHex: string; trimHex: string }> = [
  { name: 'Royal Emerald', primaryHex: '#1C3F3A', secondaryHex: '#F5F5F0', trimHex: '#D4AF37' },
  { name: 'Crimson Maroon', primaryHex: '#7F1D1D', secondaryHex: '#F8FAFC', trimHex: '#D4AF37' },
  { name: 'Midnight Navy', primaryHex: '#1E3A8A', secondaryHex: '#E2E8F0', trimHex: '#D4AF37' },
  { name: 'Ivory Cream', primaryHex: '#EFECE6', secondaryHex: '#2F3E46', trimHex: '#C59B4F' },
  { name: 'Obsidian Black', primaryHex: '#18181B', secondaryHex: '#E5E7EB', trimHex: '#D4AF37' },
  { name: 'Forest Olive', primaryHex: '#4A5335', secondaryHex: '#D6C7B2', trimHex: '#C2A68C' },
  { name: 'Blush Peach', primaryHex: '#E8A598', secondaryHex: '#FFFBEB', trimHex: '#D4AF37' },
  { name: 'Antique Gold', primaryHex: '#B8860B', secondaryHex: '#FFF8E7', trimHex: '#FEF08A' },
];

export function getDefaultTransformForSilhouette(silhouette: TryOnSilhouette): TryOnOverlayTransform {
  if (silhouette === 'dupatta_shawl') {
    return {
      offsetX: 0.5,
      offsetY: 0.48,
      scale: 0.95,
      widthScale: 1.0,
      heightScale: 1.0,
      rotationDeg: 0,
      opacity: 0.88,
      layerMode: 'top_only',
    };
  }
  return {
    offsetX: 0.5,
    offsetY: 0.55,
    scale: 0.92,
    widthScale: 1.0,
    heightScale: 1.0,
    rotationDeg: 0,
    opacity: 0.92,
    layerMode: 'full',
  };
}

export function inferSilhouetteFromText(text: string, gender: 'men' | 'women' | 'unisex'): TryOnSilhouette {
  const lower = (text || '').toLowerCase();
  if (lower.includes('sherwani')) return 'sherwani';
  if (lower.includes('prince coat') || lower.includes('bandhgala')) return 'prince_coat';
  if (lower.includes('waistcoat') || lower.includes('sadri')) return 'waistcoat_kurta';
  if (lower.includes('lehenga') || lower.includes('lehnga')) return 'lehenga_choli';
  if (lower.includes('sharara') || lower.includes('gharara')) return 'sharara_set';
  if (lower.includes('anarkali') || lower.includes('kalidar') || lower.includes('frock')) return 'anarkali_frock';
  if (lower.includes('saree') || lower.includes('sari')) return 'saree_drape';
  if (lower.includes('dupatta') || lower.includes('shawl')) return 'dupatta_shawl';
  if (lower.includes('kurti') || gender === 'women') return 'kurti_trouser';
  return 'kurta_shalwar';
}

export function buildPersonaCatalogOutfits(): TryOnCatalogOutfit[] {
  const festiveMen = FALLBACK_DATABASE.festive.men;
  const casualMen = FALLBACK_DATABASE.casual.men;
  const budgetMen = FALLBACK_DATABASE.budget.men;
  const weatherMen = FALLBACK_DATABASE.weather.men;
  const bodyMen = FALLBACK_DATABASE.body.men;

  const festiveWomen = FALLBACK_DATABASE.festive.women;
  const casualWomen = FALLBACK_DATABASE.casual.women;
  const colorWomen = FALLBACK_DATABASE.color.women;
  const bodyWomen = FALLBACK_DATABASE.body.women;
  const weatherWomen = FALLBACK_DATABASE.weather.women;

  const festiveUnisex = FALLBACK_DATABASE.festive.unisex;

  return [
    {
      id: 'cat_men_sherwani_emerald',
      title: 'Royal Emerald Sherwani & Ivory Churidar',
      subtitle: 'Barat & Nikkah Heritage Couture',
      category: 'festive',
      gender: 'men',
      silhouette: 'sherwani',
      primaryHex: '#1C3F3A',
      secondaryHex: '#F5F5F0',
      trimHex: '#D4AF37',
      fabric: festiveMen.fabricRecommendation,
      estimatedBudgetPkr: 'PKR 18,000 – 32,000',
      topDesc: 'Structured forest emerald raw-silk sherwani with antique Tilla collar and metallic button placket.',
      bottomDesc: festiveMen.bottom,
      footwearDesc: festiveMen.footwear,
      accessoriesDesc: festiveMen.accessories,
      darziTip: festiveMen.darziTip,
      hasGoldTrim: true,
      source: 'catalog',
    },
    {
      id: 'cat_men_waistcoat_maroon',
      title: 'Maroon Banarsi Waistcoat & Ivory Kurta',
      subtitle: 'Eid, Jummah & Mehndi Classic',
      category: 'festive',
      gender: 'men',
      silhouette: 'waistcoat_kurta',
      primaryHex: '#7F1D1D',
      secondaryHex: '#F8FAFC',
      trimHex: '#D4AF37',
      fabric: festiveMen.fabricRecommendation,
      estimatedBudgetPkr: festiveMen.estimatedBudgetPkr,
      topDesc: festiveMen.top,
      bottomDesc: festiveMen.bottom,
      footwearDesc: festiveMen.footwear,
      accessoriesDesc: festiveMen.accessories,
      darziTip: festiveMen.darziTip,
      hasGoldTrim: true,
      source: 'catalog',
    },
    {
      id: 'cat_men_prince_navy',
      title: 'Midnight Navy Mandarin Prince Coat',
      subtitle: 'Walima & Executive Formal',
      category: 'body',
      gender: 'men',
      silhouette: 'prince_coat',
      primaryHex: '#1E3A8A',
      secondaryHex: '#E2E8F0',
      trimHex: '#D4AF37',
      fabric: bodyMen.fabricRecommendation,
      estimatedBudgetPkr: 'PKR 14,000 – 25,000',
      topDesc: 'Tailored Midnight Navy Mandarin Prince Coat with subtle gold breast pocket trim and horn buttons.',
      bottomDesc: bodyMen.bottom,
      footwearDesc: bodyMen.footwear,
      accessoriesDesc: bodyMen.accessories,
      darziTip: bodyMen.darziTip,
      hasGoldTrim: true,
      source: 'catalog',
    },
    {
      id: 'cat_men_kurta_olive',
      title: 'Olive Cotton Kurta & Sand Chinos',
      subtitle: 'Modern University & Casual Fusion',
      category: 'casual',
      gender: 'men',
      silhouette: 'kurta_shalwar',
      primaryHex: '#4A5335',
      secondaryHex: '#D6C7B2',
      trimHex: '#C2A68C',
      fabric: casualMen.fabricRecommendation,
      estimatedBudgetPkr: casualMen.estimatedBudgetPkr,
      topDesc: casualMen.top,
      bottomDesc: casualMen.bottom,
      footwearDesc: casualMen.footwear,
      accessoriesDesc: casualMen.accessories,
      darziTip: casualMen.darziTip,
      hasGoldTrim: false,
      source: 'catalog',
    },
    {
      id: 'cat_men_kurta_charcoal',
      title: 'Charcoal Wash-and-Wear Kurta Shalwar',
      subtitle: 'Budget-Smart Everyday Crisp',
      category: 'budget',
      gender: 'men',
      silhouette: 'kurta_shalwar',
      primaryHex: '#334155',
      secondaryHex: '#1E293B',
      trimHex: '#CBD5E1',
      fabric: budgetMen.fabricRecommendation,
      estimatedBudgetPkr: 'PKR 4,500 – 7,500',
      topDesc: 'Slate charcoal iron-free wash-and-wear kurta with concealed placket and clean 1-inch collar.',
      bottomDesc: 'Matching slate wash-and-wear straight pajama.',
      footwearDesc: budgetMen.footwear,
      accessoriesDesc: budgetMen.accessories,
      darziTip: budgetMen.darziTip,
      hasGoldTrim: false,
      source: 'catalog',
    },
    {
      id: 'cat_men_kurta_iceblue',
      title: 'Ice-Sky Summer Lawn Kurta & White Latha',
      subtitle: 'Hot Weather & Friday Daytime',
      category: 'weather',
      gender: 'men',
      silhouette: 'kurta_shalwar',
      primaryHex: '#7DD3FC',
      secondaryHex: '#F8FAFC',
      trimHex: '#1E3A8A',
      fabric: weatherMen.fabricRecommendation,
      estimatedBudgetPkr: weatherMen.estimatedBudgetPkr,
      topDesc: weatherMen.top,
      bottomDesc: weatherMen.bottom,
      footwearDesc: weatherMen.footwear,
      accessoriesDesc: weatherMen.accessories,
      darziTip: weatherMen.darziTip,
      hasGoldTrim: false,
      source: 'catalog',
    },
    {
      id: 'cat_women_kalidar_peach',
      title: 'Blush Peach Chikankari Kalidar & Organza',
      subtitle: 'Eid Morning & Nikkah Elegance',
      category: 'festive',
      gender: 'women',
      silhouette: 'anarkali_frock',
      primaryHex: '#E8A598',
      secondaryHex: '#FFFBEB',
      trimHex: '#D4AF37',
      fabric: festiveWomen.fabricRecommendation,
      estimatedBudgetPkr: festiveWomen.estimatedBudgetPkr,
      topDesc: festiveWomen.top,
      bottomDesc: 'Straight raw-silk cigarette trousers with scalloped pearl border.',
      footwearDesc: festiveWomen.footwear,
      accessoriesDesc: festiveWomen.accessories,
      darziTip: festiveWomen.darziTip,
      hasGoldTrim: true,
      source: 'catalog',
    },
    {
      id: 'cat_women_sharara_emerald',
      title: 'Emerald Gota-Patti Festive Sharara Set',
      subtitle: 'Mehndi & Dholki Celebration',
      category: 'festive',
      gender: 'women',
      silhouette: 'sharara_set',
      primaryHex: '#047857',
      secondaryHex: '#065F46',
      trimHex: '#D4AF37',
      fabric: 'Pure Chiffon & Tissue Organza with Gota Work',
      estimatedBudgetPkr: 'PKR 14,000 – 26,000',
      topDesc: 'Peplum mid-length embroidered kurti trimmed with antique gota and tilla motifs.',
      bottomDesc: festiveWomen.bottom,
      footwearDesc: festiveWomen.footwear,
      accessoriesDesc: festiveWomen.accessories,
      darziTip: festiveWomen.darziTip,
      hasGoldTrim: true,
      source: 'catalog',
    },
    {
      id: 'cat_women_lehenga_crimson',
      title: 'Ruby Maroon Bridal Zardozi Lehenga Choli',
      subtitle: 'Barat & Grand Reception Couture',
      category: 'festive',
      gender: 'women',
      silhouette: 'lehenga_choli',
      primaryHex: '#881337',
      secondaryHex: '#7F1D1D',
      trimHex: '#D4AF37',
      fabric: 'Raw Silk & Velvet Zardozi with Net Dupatta',
      estimatedBudgetPkr: 'PKR 24,000 – 48,000',
      topDesc: 'Structured velvet/raw-silk choli with gold zardozi neckline embroidery.',
      bottomDesc: 'Voluminous panelled kalidar lehenga bordered with broad antique gota hem.',
      footwearDesc: festiveWomen.footwear,
      accessoriesDesc: 'Heavy Kundan choker, Jhumkay, Matha Patti & velvet potli.',
      darziTip: 'Keep choli bodice interlined cleanly and double-hemline cancan subtle for graceful movement.',
      hasGoldTrim: true,
      source: 'catalog',
    },
    {
      id: 'cat_women_kurti_saffron',
      title: 'Saffron Everyday Kurti & Cream Culottes',
      subtitle: 'University, Office & Casual Lunch',
      category: 'casual',
      gender: 'women',
      silhouette: 'kurti_trouser',
      primaryHex: '#D97706',
      secondaryHex: '#FFFBEB',
      trimHex: '#C59B4F',
      fabric: casualWomen.fabricRecommendation,
      estimatedBudgetPkr: casualWomen.estimatedBudgetPkr,
      topDesc: casualWomen.top,
      bottomDesc: casualWomen.bottom,
      footwearDesc: casualWomen.footwear,
      accessoriesDesc: casualWomen.accessories,
      darziTip: casualWomen.darziTip,
      hasGoldTrim: false,
      source: 'catalog',
    },
    {
      id: 'cat_women_saree_sapphire',
      title: 'Royal Sapphire Chiffon Saree & Gold Pallu',
      subtitle: 'Walima & Evening Gala Poise',
      category: 'color',
      gender: 'women',
      silhouette: 'saree_drape',
      primaryHex: '#1E3A8A',
      secondaryHex: '#172554',
      trimHex: '#D4AF37',
      fabric: colorWomen.fabricRecommendation,
      estimatedBudgetPkr: colorWomen.estimatedBudgetPkr,
      topDesc: 'Tailored jewel blouse with shimmering sapphire chiffon drape & metallic zari pallu border.',
      bottomDesc: 'Pre-pleated satin-silk underskirt drape for crisp fall.',
      footwearDesc: bodyWomen.footwear,
      accessoriesDesc: colorWomen.accessories,
      darziTip: bodyWomen.darziTip,
      hasGoldTrim: true,
      source: 'catalog',
    },
    {
      id: 'cat_unisex_ivory_kurta',
      title: 'Ivory Heritage Minimalist Linen Kurta',
      subtitle: 'All-Season Clean Luxury Essential',
      category: 'weather',
      gender: 'unisex',
      silhouette: 'kurta_shalwar',
      primaryHex: '#EFECE6',
      secondaryHex: '#2F3E46',
      trimHex: '#C59B4F',
      fabric: festiveUnisex.fabricRecommendation,
      estimatedBudgetPkr: festiveUnisex.estimatedBudgetPkr,
      topDesc: festiveUnisex.top,
      bottomDesc: festiveUnisex.bottom,
      footwearDesc: festiveUnisex.footwear,
      accessoriesDesc: festiveUnisex.accessories,
      darziTip: festiveUnisex.darziTip,
      hasGoldTrim: false,
      source: 'catalog',
    },
    {
      id: 'cat_unisex_royal_shawl',
      title: 'Kashmiri Maroon & Gold Shawl / Dupatta Layer',
      subtitle: 'Drape Over Your Current Outfit',
      category: 'weather',
      gender: 'unisex',
      silhouette: 'dupatta_shawl',
      primaryHex: '#7F1D1D',
      secondaryHex: '#450A0A',
      trimHex: '#D4AF37',
      fabric: weatherWomen.accessories,
      estimatedBudgetPkr: 'PKR 4,500 – 12,000',
      topDesc: 'Translucent hand-bordered festive shawl/dupatta overlay designed to drape across your shoulders.',
      bottomDesc: 'Pairs over your existing trousers or kameez in photo.',
      footwearDesc: 'Classic leather khussa or formal loafers',
      accessoriesDesc: 'Brooch pin & heritage watch',
      darziTip: 'Use golden kiran edging along pallu borders.',
      hasGoldTrim: true,
      source: 'catalog',
    },
  ];
}

export function buildTryOnCatalogWithUserData(
  wardrobeItems: WardrobeItem[] = [],
  aiAlternatives: LiveCameraOutfitAnalysis['alternativeOutfitIdeas'] = [],
  preferredGender: Gender = 'auto'
): TryOnCatalogOutfit[] {
  const base = buildPersonaCatalogOutfits();

  const aiDerived: TryOnCatalogOutfit[] = (aiAlternatives || []).map((alt, idx) => {
    const inferredGender =
      preferredGender === 'women'
        ? 'women'
        : preferredGender === 'men'
        ? 'men'
        : /lehenga|sharara|dupatta|kurti|anarkali|saree|heels|jhumka/i.test(
            `${alt.title} ${alt.top} ${alt.bottom} ${alt.outerwearOrDupatta || ''}`
          )
        ? 'women'
        : 'men';

    return {
      id: `ai_alt_${idx}_${alt.title.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 24)}`,
      title: alt.title,
      subtitle: alt.styleTag || 'Gemini Live Stylist Recommendation',
      category: 'festive',
      gender: inferredGender,
      silhouette: inferSilhouetteFromText(`${alt.title} ${alt.top} ${alt.bottom}`, inferredGender),
      primaryHex: alt.colorHexes?.[0] || '#1C3F3A',
      secondaryHex: alt.colorHexes?.[1] || '#F5F5F0',
      trimHex: alt.colorHexes?.[2] || '#D4AF37',
      fabric: alt.whyItWorks || 'Custom curated seasonal fabric',
      estimatedBudgetPkr: alt.estimatedBudgetPkr || 'PKR 8,000 – 16,000',
      topDesc: alt.top,
      bottomDesc: alt.bottom,
      footwearDesc: alt.footwear,
      accessoriesDesc: [alt.outerwearOrDupatta, alt.accessories].filter(Boolean).join(' · '),
      darziTip: alt.whyItWorks,
      hasGoldTrim: true,
      source: 'ai_alternative',
    };
  });

  const wardrobeDerived: TryOnCatalogOutfit[] = (wardrobeItems || [])
    .filter((w) => w.category === 'top' || w.category === 'outerwear' || w.category === 'dupatta')
    .slice(0, 12)
    .map((w) => {
      const inferredGender =
        preferredGender === 'women' || /kurti|dupatta|lehenga|sharara|anarkali/i.test(w.title)
          ? 'women'
          : preferredGender === 'men'
          ? 'men'
          : 'unisex';
      const sil: TryOnSilhouette =
        w.category === 'dupatta'
          ? 'dupatta_shawl'
          : w.category === 'outerwear'
          ? 'waistcoat_kurta'
          : inferSilhouetteFromText(w.title, inferredGender);
      return {
        id: `wardrobe_${w.id}`,
        title: w.title,
        subtitle: `My Digital Wardrobe · ${w.colorName}`,
        category: 'casual',
        gender: inferredGender,
        silhouette: sil,
        primaryHex: w.colorHex || '#1C3F3A',
        secondaryHex: '#F5F5F0',
        trimHex: '#D4AF37',
        fabric: w.fabric || 'Closet Fabric',
        estimatedBudgetPkr: 'Already Owned (PKR 0)',
        topDesc: `${w.title} in ${w.colorName} (${w.fabric})`,
        bottomDesc: 'Matches your existing trousers/shalwar',
        footwearDesc: 'Pair from your wardrobe',
        accessoriesDesc: w.notes || 'Minimal everyday accents',
        darziTip: w.notes || 'Wardrobe piece ready to layer',
        hasGoldTrim: false,
        source: 'wardrobe',
        wardrobeImageUrl: w.imageDataUrl,
      };
    });

  return [...aiDerived, ...wardrobeDerived, ...base];
}

// Color shade utility for realistic 3D fabric highlights/shadows on HTML5 Canvas
function adjustHexBrightness(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Pure HTML5 Canvas2D layered outfit renderer.
 * Draws tailored Pakistani garment silhouettes centered around the transform origin,
 * leaving a realistic open neckline/head cutout so the user's face & pose stay visible.
 */
export function drawTryOnGarmentOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  outfit: TryOnCatalogOutfit,
  transform: TryOnOverlayTransform,
  options?: {
    showSelectionHandles?: boolean;
    wardrobeImageEl?: HTMLImageElement | null;
    useWardrobeSnapshotOverlay?: boolean;
  }
) {
  const centerX = transform.offsetX * canvasWidth;
  const centerY = transform.offsetY * canvasHeight;
  const baseGarmentWidth = canvasWidth * 0.44 * transform.scale * transform.widthScale;
  const baseGarmentHeight = canvasHeight * 0.56 * transform.scale * transform.heightScale;

  // Garment coordinate space is -200..+200 in X, -240..+280 in Y (total ~400x520)
  const scaleX = baseGarmentWidth / 400;
  const scaleY = baseGarmentHeight / 520;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((transform.rotationDeg * Math.PI) / 180);
  ctx.globalAlpha = Math.min(1, Math.max(0.25, transform.opacity));

  // If user chose their uploaded flat-lay Digital Wardrobe snapshot directly
  if (options?.useWardrobeSnapshotOverlay && options.wardrobeImageEl && options.wardrobeImageEl.complete) {
    const imgW = baseGarmentWidth;
    const imgH = baseGarmentHeight * 0.72;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    // Soft rounded garment frame
    const r = Math.min(24, imgW * 0.08);
    ctx.beginPath();
    ctx.moveTo(-imgW / 2 + r, -imgH / 2);
    ctx.lineTo(imgW / 2 - r, -imgH / 2);
    ctx.quadraticCurveTo(imgW / 2, -imgH / 2, imgW / 2, -imgH / 2 + r);
    ctx.lineTo(imgW / 2, imgH / 2 - r);
    ctx.quadraticCurveTo(imgW / 2, imgH / 2, imgW / 2 - r, imgH / 2);
    ctx.lineTo(-imgW / 2 + r, imgH / 2);
    ctx.quadraticCurveTo(-imgW / 2, imgH / 2, -imgW / 2, imgH / 2 - r);
    ctx.lineTo(-imgW / 2, -imgH / 2 + r);
    ctx.quadraticCurveTo(-imgW / 2, -imgH / 2, -imgW / 2 + r, -imgH / 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(options.wardrobeImageEl, -imgW / 2, -imgH / 2, imgW, imgH);
    ctx.restore();
  } else {
    ctx.save();
    ctx.scale(scaleX, scaleY);

    const primaryLight = adjustHexBrightness(outfit.primaryHex, 24);
    const primaryDark = adjustHexBrightness(outfit.primaryHex, -28);
    const secondaryDark = adjustHexBrightness(outfit.secondaryHex, -20);

    const fabricGrad = ctx.createLinearGradient(-150, -200, 150, 180);
    fabricGrad.addColorStop(0, primaryLight);
    fabricGrad.addColorStop(0.45, outfit.primaryHex);
    fabricGrad.addColorStop(1, primaryDark);

    const bottomGrad = ctx.createLinearGradient(-120, 60, 120, 270);
    bottomGrad.addColorStop(0, outfit.secondaryHex);
    bottomGrad.addColorStop(1, secondaryDark);

    const trimGrad = ctx.createLinearGradient(-140, -180, 140, 220);
    trimGrad.addColorStop(0, adjustHexBrightness(outfit.trimHex, 30));
    trimGrad.addColorStop(0.5, outfit.trimHex);
    trimGrad.addColorStop(1, adjustHexBrightness(outfit.trimHex, -24));

    const drawBottomLayer = transform.layerMode !== 'top_only';
    const goldStroke = outfit.hasGoldTrim ? trimGrad : adjustHexBrightness(outfit.trimHex, -10);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawMandarinCollar = (innerBg = false) => {
      if (innerBg) {
        ctx.fillStyle = outfit.secondaryHex;
        ctx.beginPath();
        ctx.moveTo(-42, -212);
        ctx.quadraticCurveTo(0, -182, 42, -212);
        ctx.lineTo(36, -225);
        ctx.quadraticCurveTo(0, -202, -36, -225);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = fabricGrad;
      ctx.strokeStyle = goldStroke;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-44, -222);
      ctx.quadraticCurveTo(0, -196, 44, -222);
      ctx.lineTo(48, -196);
      ctx.quadraticCurveTo(0, -174, -48, -196);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    const sil = outfit.silhouette;

    // -----------------------------------------
    // A. MENSWEAR / UNISEX SILHOUETTES
    // -----------------------------------------
    if (sil === 'sherwani' || sil === 'prince_coat') {
      const isPrince = sil === 'prince_coat';
      const hemY = isPrince ? 72 : 128;

      if (drawBottomLayer) {
        // Tapered Churidar / Formal Trousers
        ctx.fillStyle = bottomGrad;
        ctx.beginPath();
        ctx.moveTo(-68, 60);
        ctx.lineTo(-74, 260);
        ctx.lineTo(-22, 260);
        ctx.lineTo(-6, 95);
        ctx.lineTo(6, 95);
        ctx.lineTo(22, 260);
        ctx.lineTo(74, 260);
        ctx.lineTo(68, 60);
        ctx.closePath();
        ctx.fill();
      }

      // Sleeves with subtle wrist cuffs
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.42)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = fabricGrad;

      // Left sleeve
      ctx.beginPath();
      ctx.moveTo(-98, -192);
      ctx.lineTo(-162, -45);
      ctx.lineTo(-152, 82);
      ctx.lineTo(-114, 82);
      ctx.lineTo(-92, -35);
      ctx.lineTo(-82, -135);
      ctx.closePath();
      ctx.fill();

      // Right sleeve
      ctx.beginPath();
      ctx.moveTo(98, -192);
      ctx.lineTo(162, -45);
      ctx.lineTo(152, 82);
      ctx.lineTo(114, 82);
      ctx.lineTo(92, -35);
      ctx.lineTo(82, -135);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Cuff trim
      ctx.fillStyle = goldStroke;
      ctx.fillRect(-152, 74, 38, 7);
      ctx.fillRect(114, 74, 38, 7);

      // Structured Torso Coat
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = fabricGrad;
      ctx.beginPath();
      ctx.moveTo(-100, -196);
      ctx.lineTo(-46, -200);
      ctx.quadraticCurveTo(0, -178, 46, -200);
      ctx.lineTo(100, -196);
      ctx.lineTo(110, -40);
      ctx.lineTo(118, hemY);
      ctx.lineTo(-118, hemY);
      ctx.lineTo(-110, -40);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Front center placket + embroidery trim
      ctx.strokeStyle = goldStroke;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -184);
      ctx.lineTo(0, hemY - 2);
      ctx.stroke();

      // Buttons
      const btnCount = isPrince ? 5 : 7;
      for (let i = 0; i < btnCount; i++) {
        ctx.fillStyle = trimGrad;
        ctx.beginPath();
        ctx.arc(0, -155 + i * 33, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Breast welt pocket + silk pocket square
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(36, -118);
      ctx.lineTo(50, -134);
      ctx.lineTo(66, -118);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = goldStroke;
      ctx.fillRect(32, -119, 42, 4.5);

      // Hem border
      ctx.fillStyle = goldStroke;
      ctx.fillRect(-118, hemY - 6, 236, 6);

      drawMandarinCollar(false);
    } else if (sil === 'waistcoat_kurta') {
      // Base white/cream kurta under waistcoat + shalwar
      if (drawBottomLayer) {
        ctx.fillStyle = adjustHexBrightness(outfit.secondaryHex, -12);
        ctx.beginPath();
        ctx.moveTo(-80, 62);
        ctx.quadraticCurveTo(-105, 165, -72, 260);
        ctx.lineTo(-22, 260);
        ctx.lineTo(-6, 95);
        ctx.lineTo(6, 95);
        ctx.lineTo(22, 260);
        ctx.lineTo(72, 260);
        ctx.quadraticCurveTo(105, 165, 80, 62);
        ctx.closePath();
        ctx.fill();
      }

      // Inner Kurta sleeves & skirt hem
      ctx.fillStyle = outfit.secondaryHex;
      // Left sleeve
      ctx.beginPath();
      ctx.moveTo(-98, -192);
      ctx.lineTo(-162, -45);
      ctx.lineTo(-152, 82);
      ctx.lineTo(-114, 82);
      ctx.lineTo(-90, -40);
      ctx.closePath();
      ctx.fill();
      // Right sleeve
      ctx.beginPath();
      ctx.moveTo(98, -192);
      ctx.lineTo(162, -45);
      ctx.lineTo(152, 82);
      ctx.lineTo(114, 82);
      ctx.lineTo(90, -40);
      ctx.closePath();
      ctx.fill();
      // Lower kurta body peeking below waistcoat
      ctx.beginPath();
      ctx.moveTo(-96, 15);
      ctx.lineTo(96, 15);
      ctx.lineTo(106, 118);
      ctx.lineTo(-106, 118);
      ctx.closePath();
      ctx.fill();

      // Textured Waistcoat torso overlay
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = fabricGrad;
      ctx.beginPath();
      ctx.moveTo(-86, -195);
      ctx.lineTo(-42, -198);
      ctx.quadraticCurveTo(0, -172, 42, -198);
      ctx.lineTo(86, -195);
      ctx.quadraticCurveTo(75, -135, 92, -68);
      ctx.lineTo(98, 42);
      ctx.lineTo(0, 50);
      ctx.lineTo(-98, 42);
      ctx.lineTo(-92, -68);
      ctx.quadraticCurveTo(-75, -135, -86, -195);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Brass chain & buttons
      ctx.strokeStyle = trimGrad;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -182);
      ctx.lineTo(0, 48);
      ctx.stroke();

      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = trimGrad;
        ctx.beginPath();
        ctx.arc(0, -148 + i * 38, 4.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Pocket square
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(34, -108);
      ctx.lineTo(48, -124);
      ctx.lineTo(62, -108);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = trimGrad;
      ctx.fillRect(30, -110, 38, 4);

      drawMandarinCollar(true);
    } else if (sil === 'kurta_shalwar') {
      if (drawBottomLayer) {
        ctx.fillStyle = bottomGrad;
        ctx.beginPath();
        ctx.moveTo(-78, 52);
        ctx.quadraticCurveTo(-104, 160, -70, 260);
        ctx.lineTo(-20, 260);
        ctx.lineTo(-5, 90);
        ctx.lineTo(5, 90);
        ctx.lineTo(20, 260);
        ctx.lineTo(70, 260);
        ctx.quadraticCurveTo(104, 160, 78, 52);
        ctx.closePath();
        ctx.fill();
      }

      // Kurta sleeves
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.38)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = fabricGrad;
      ctx.beginPath();
      ctx.moveTo(-98, -192);
      ctx.lineTo(-162, -45);
      ctx.lineTo(-150, 76);
      ctx.lineTo(-114, 76);
      ctx.lineTo(-92, -40);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(98, -192);
      ctx.lineTo(162, -45);
      ctx.lineTo(150, 76);
      ctx.lineTo(114, 76);
      ctx.lineTo(92, -40);
      ctx.closePath();
      ctx.fill();

      // Straight-cut Kurta body
      ctx.beginPath();
      ctx.moveTo(-98, -195);
      ctx.lineTo(-42, -198);
      ctx.quadraticCurveTo(0, -176, 42, -198);
      ctx.lineTo(98, -195);
      ctx.lineTo(106, 112);
      ctx.lineTo(-106, 112);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Kurta Placket
      ctx.fillStyle = primaryDark;
      ctx.strokeStyle = goldStroke;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-10, -184, 20, 128);
      ctx.strokeRect(-10, -184, 20, 128);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = outfit.trimHex;
        ctx.beginPath();
        ctx.arc(0, -162 + i * 28, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      drawMandarinCollar(false);
    } else if (sil === 'dupatta_shawl') {
      // Translucent Shawl / Dupatta drape over shoulders & torso
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = fabricGrad;
      ctx.globalAlpha *= 0.85;
      ctx.beginPath();
      ctx.moveTo(-115, -195);
      ctx.quadraticCurveTo(-20, -155, 110, -182);
      ctx.quadraticCurveTo(135, -35, 92, 130);
      ctx.lineTo(35, 145);
      ctx.quadraticCurveTo(75, -15, -62, -85);
      ctx.quadraticCurveTo(-132, 35, -125, 155);
      ctx.lineTo(-165, 135);
      ctx.quadraticCurveTo(-168, -45, -115, -195);
      ctx.closePath();
      ctx.fill();

      // Zari Kiran gold borders
      ctx.strokeStyle = trimGrad;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.restore();
    } else {
      // -----------------------------------------
      // B. WOMENSWEAR SILHOUETTES
      // (anarkali_frock, kurti_trouser, sharara_set, lehenga_choli, saree_drape)
      // -----------------------------------------
      if (drawBottomLayer) {
        ctx.fillStyle = bottomGrad;
        if (sil === 'lehenga_choli' || sil === 'anarkali_frock') {
          // Voluminous Kalidar Ghera
          ctx.beginPath();
          ctx.moveTo(-64, -18);
          ctx.lineTo(64, -18);
          ctx.lineTo(175, 255);
          ctx.quadraticCurveTo(0, 274, -175, 255);
          ctx.closePath();
          ctx.fill();

          // Kali pleat lines + Gold Gota Border
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1.4;
          [-40, -15, 15, 40].forEach((xTop, idx) => {
            const xBot = [-115, -45, 45, 115][idx];
            ctx.beginPath();
            ctx.moveTo(xTop, -18);
            ctx.lineTo(xBot, 255);
            ctx.stroke();
          });

          ctx.fillStyle = trimGrad;
          ctx.beginPath();
          ctx.moveTo(-170, 232);
          ctx.lineTo(170, 232);
          ctx.lineTo(175, 255);
          ctx.quadraticCurveTo(0, 272, -175, 255);
          ctx.closePath();
          ctx.fill();
        } else if (sil === 'sharara_set') {
          // Two flared sharara legs with gota knee bands
          ctx.beginPath();
          ctx.moveTo(-68, 25);
          ctx.lineTo(-14, 25);
          ctx.lineTo(-10, 255);
          ctx.lineTo(-132, 255);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(14, 25);
          ctx.lineTo(68, 25);
          ctx.lineTo(132, 255);
          ctx.lineTo(10, 255);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = trimGrad;
          ctx.fillRect(-130, 236, 118, 12);
          ctx.fillRect(12, 236, 118, 12);
        } else if (sil === 'saree_drape') {
          // Pre-pleated saree skirt
          ctx.beginPath();
          ctx.moveTo(-68, -28);
          ctx.lineTo(68, -28);
          ctx.lineTo(102, 255);
          ctx.lineTo(-102, 255);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = trimGrad;
          ctx.fillRect(-100, 238, 200, 12);
        } else {
          // Straight cigarette trousers
          ctx.beginPath();
          ctx.moveTo(-66, 55);
          ctx.lineTo(-14, 55);
          ctx.lineTo(-18, 258);
          ctx.lineTo(-68, 258);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(14, 55);
          ctx.lineTo(66, 55);
          ctx.lineTo(68, 258);
          ctx.lineTo(18, 258);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Fitted Sleeves
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.38)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = fabricGrad;
      ctx.beginPath();
      ctx.moveTo(-88, -190);
      ctx.lineTo(-152, -45);
      ctx.lineTo(-142, 68);
      ctx.lineTo(-110, 68);
      ctx.lineTo(-82, -55);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(88, -190);
      ctx.lineTo(152, -45);
      ctx.lineTo(142, 68);
      ctx.lineTo(110, 68);
      ctx.lineTo(82, -55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Bodice / Kurti / Anarkali top
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.44)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = fabricGrad;

      if (sil === 'lehenga_choli') {
        // Fitted Choli bodice
        ctx.beginPath();
        ctx.moveTo(-88, -192);
        ctx.quadraticCurveTo(0, -148, 88, -192);
        ctx.lineTo(68, -32);
        ctx.lineTo(-68, -32);
        ctx.closePath();
        ctx.fill();
      } else if (sil === 'anarkali_frock') {
        // Long fitted upper + flared frock body
        ctx.beginPath();
        ctx.moveTo(-88, -192);
        ctx.quadraticCurveTo(0, -155, 88, -192);
        ctx.lineTo(74, -40);
        ctx.lineTo(152, 170);
        ctx.quadraticCurveTo(0, 192, -152, 170);
        ctx.lineTo(-74, -40);
        ctx.closePath();
        ctx.fill();
      } else {
        // Kameez / Kurti silhouette
        const topHemY = sil === 'saree_drape' ? -45 : 88;
        ctx.beginPath();
        ctx.moveTo(-88, -192);
        ctx.quadraticCurveTo(0, -155, 88, -192);
        ctx.lineTo(92, topHemY);
        ctx.lineTo(-92, topHemY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Embroidered neckline border
      ctx.strokeStyle = goldStroke;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-56, -182);
      ctx.quadraticCurveTo(0, -142, 56, -182);
      ctx.stroke();

      // Sheer Organza Dupatta / Saree Pallu diagonal drape
      ctx.save();
      ctx.globalAlpha *= 0.42;
      ctx.fillStyle = trimGrad;
      ctx.beginPath();
      ctx.moveTo(-98, -194);
      ctx.quadraticCurveTo(-15, -90, 95, 70);
      ctx.lineTo(65, 110);
      ctx.quadraticCurveTo(-45, -45, -118, -172);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = trimGrad;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-98, -194);
      ctx.quadraticCurveTo(-15, -90, 95, 70);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Optional Interactive Canvas Selection Bounding Box (only in Adjust mode)
  if (options?.showSelectionHandles) {
    const boxW = baseGarmentWidth * 0.92;
    const boxH = baseGarmentHeight * 0.95;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = outfit.trimHex || '#d4af37';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.setLineDash([]);

    // 4 crisp corner drag handles
    const corners = [
      [-boxW / 2, -boxH / 2],
      [boxW / 2, -boxH / 2],
      [-boxW / 2, boxH / 2],
      [boxW / 2, boxH / 2],
    ];
    corners.forEach(([cx, cy]) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outfit.trimHex || '#d4af37';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }

  ctx.restore();
}
