import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  Camera,
  Upload,
  Shirt,
  Sparkles,
  RotateCcw,
  BookmarkCheck,
  Bookmark,
  Download,
  SlidersHorizontal,
  Columns2,
  SplitSquareHorizontal,
  Move,
  Palette,
  Trash2,
  Scissors,
  Box,
  Search,
  Layers,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  Gender,
  Language,
  LiveCameraOutfitAnalysis,
  SavedLook,
  SavedTryOnLook,
  StylingAdvice,
  TryOnCatalogOutfit,
  TryOnOverlayTransform,
  WardrobeItem,
} from '../types';
import {
  TRY_ON_COLOR_SWATCHES,
  buildTryOnCatalogWithUserData,
  drawTryOnGarmentOnCanvas,
  getDefaultTransformForSilhouette,
} from '../data/tryOnCatalog';
import { compressDataUrlForFirestore, processImageFiles } from '../lib/imageUpload';
import { triggerHaptic } from '../lib/haptics';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  gender: Gender;
  initialPhotoDataUrl?: string | null;
  initialOutfitId?: string | null;
  wardrobeItems: WardrobeItem[];
  liveAiAlternatives?: LiveCameraOutfitAnalysis['alternativeOutfitIdeas'];
  savedTryOnLooks: SavedTryOnLook[];
  onSaveTryOnLook: (look: SavedTryOnLook, alsoSaveToLookbook?: SavedLook) => Promise<void> | void;
  onDeleteTryOnLook: (id: string) => Promise<void> | void;
  onOpenCameraForPhoto: () => void;
  onOpenDarziFromOutfit: (advice: StylingAdvice, title: string, outfitGender: 'men' | 'women' | 'unisex') => void;
  onOpen3dFromOutfit: (colorHex: string, title: string, outfitGender: 'men' | 'women' | 'unisex', garmentHint: string, fabricHint: string) => void;
}

type ViewMode = 'editor' | 'split_compare' | 'side_by_side';
type CatalogFilter = 'all' | 'men' | 'women' | 'festive' | 'casual' | 'wardrobe';
type RightTab = 'catalog' | 'saved';

export const VirtualTryOnModal: React.FC<Props> = ({
  isOpen,
  onClose,
  language,
  gender,
  initialPhotoDataUrl,
  initialOutfitId,
  wardrobeItems,
  liveAiAlternatives = [],
  savedTryOnLooks,
  onSaveTryOnLook,
  onDeleteTryOnLook,
  onOpenCameraForPhoto,
  onOpenDarziFromOutfit,
  onOpen3dFromOutfit,
}) => {
  const catalogOutfits = useMemo(
    () => buildTryOnCatalogWithUserData(wardrobeItems, liveAiAlternatives, gender),
    [wardrobeItems, liveAiAlternatives, gender]
  );

  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(initialPhotoDataUrl || null);
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>(
    initialOutfitId || catalogOutfits[0]?.id || 'cat_men_sherwani_emerald'
  );
  const [colorOverrides, setColorOverrides] = useState<{
    primaryHex?: string;
    secondaryHex?: string;
    trimHex?: string;
  }>({});
  const [transform, setTransform] = useState<TryOnOverlayTransform>(() =>
    getDefaultTransformForSilhouette(catalogOutfits[0]?.silhouette || 'sherwani')
  );
  const [useWardrobeSnapshotOverlay, setUseWardrobeSnapshotOverlay] = useState<boolean>(false);
  const [showHandles, setShowHandles] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [splitPercent, setSplitPercent] = useState<number>(52);
  const [compareLookA, setCompareLookA] = useState<{
    title: string;
    dataUrl: string;
  } | null>(null);

  const [rightTab, setRightTab] = useState<RightTab>('catalog');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>(
    gender === 'women' ? 'women' : gender === 'men' ? 'men' : 'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessBadge, setSaveSuccessBadge] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Canvas & image element refs
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const wardrobeImgRef = useRef<HTMLImageElement | null>(null);
  const [photoLoadedTick, setPhotoLoadedTick] = useState<number>(0);
  const [wardrobeLoadedTick, setWardrobeLoadedTick] = useState<number>(0);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Pointer drag state on Canvas
  const dragStateRef = useRef<{
    active: boolean;
    mode: 'move' | 'split';
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  }>({
    active: false,
    mode: 'move',
    startX: 0,
    startY: 0,
    origOffsetX: 0.5,
    origOffsetY: 0.55,
  });

  // Sync props & active gender filter when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setRightTab('catalog');
    if (initialPhotoDataUrl) {
      setPhotoDataUrl(initialPhotoDataUrl);
    }
    if (initialOutfitId) {
      const found = catalogOutfits.find((o) => o.id === initialOutfitId);
      if (found) {
        setSelectedOutfitId(found.id);
        setColorOverrides({});
        setTransform(getDefaultTransformForSilhouette(found.silhouette));
        setCatalogFilter('all');
        return;
      }
    }
    setCatalogFilter(gender === 'women' ? 'women' : gender === 'men' ? 'men' : 'all');
  }, [isOpen, initialPhotoDataUrl, initialOutfitId, catalogOutfits, gender]);

  const activeBaseOutfit = useMemo(
    () => catalogOutfits.find((o) => o.id === selectedOutfitId) || catalogOutfits[0],
    [catalogOutfits, selectedOutfitId]
  );

  const activeOutfit: TryOnCatalogOutfit = useMemo(
    () => ({
      ...activeBaseOutfit,
      primaryHex: colorOverrides.primaryHex || activeBaseOutfit.primaryHex,
      secondaryHex: colorOverrides.secondaryHex || activeBaseOutfit.secondaryHex,
      trimHex: colorOverrides.trimHex || activeBaseOutfit.trimHex,
    }),
    [activeBaseOutfit, colorOverrides]
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogOutfits.filter((item) => {
      if (catalogFilter === 'men' && item.gender !== 'men' && item.gender !== 'unisex') return false;
      if (catalogFilter === 'women' && item.gender !== 'women' && item.gender !== 'unisex') return false;
      if (catalogFilter === 'festive' && item.category !== 'festive' && item.source !== 'ai_alternative') return false;
      if (catalogFilter === 'casual' && item.category !== 'casual' && item.category !== 'budget' && item.category !== 'weather') return false;
      if (catalogFilter === 'wardrobe' && item.source !== 'wardrobe') return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.fabric.toLowerCase().includes(q)
      );
    });
  }, [catalogOutfits, catalogFilter, searchQuery]);

  // Load user photo into Image object whenever photoDataUrl changes
  useEffect(() => {
    if (!photoDataUrl) {
      photoImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      photoImgRef.current = img;
      setPhotoLoadedTick((v) => v + 1);
    };
    img.src = photoDataUrl;
  }, [photoDataUrl]);

  // Load wardrobe snapshot image if outfit is from wardrobe
  useEffect(() => {
    if (!activeOutfit.wardrobeImageUrl) {
      wardrobeImgRef.current = null;
      setUseWardrobeSnapshotOverlay(false);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      wardrobeImgRef.current = img;
      setWardrobeLoadedTick((v) => v + 1);
    };
    img.src = activeOutfit.wardrobeImageUrl;
  }, [activeOutfit.wardrobeImageUrl]);

  const computeCanvasDimensions = useCallback((img: HTMLImageElement | null) => {
    const maxW = 720;
    const maxH = 960;
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return { w: 600, h: 800 };
    }
    const ratio = img.naturalWidth / img.naturalHeight;
    let w = maxW;
    let h = Math.round(w / ratio);
    if (h > maxH) {
      h = maxH;
      w = Math.round(h * ratio);
    }
    return { w: Math.max(360, w), h: Math.max(480, h) };
  }, []);

  // Render composite frame onto a given HTML5 Canvas
  const renderCompositeToCanvas = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      renderOpts: { withHandles: boolean; splitFraction?: number | null }
    ) => {
      if (!canvas) return;
      const img = photoImgRef.current;
      const { w, h } = computeCanvasDimensions(img);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, w, h);

      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, 0, 0, w, h);
      } else {
        // Subtle neutral backdrop if no photo yet
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, '#18181b');
        bgGrad.addColorStop(1, '#09090b');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);
      }

      if (renderOpts.splitFraction !== null && renderOpts.splitFraction !== undefined) {
        const splitX = Math.round(w * renderOpts.splitFraction);
        // Clip right side for "After" overlay
        ctx.save();
        ctx.beginPath();
        ctx.rect(splitX, 0, w - splitX, h);
        ctx.clip();
        drawTryOnGarmentOnCanvas(ctx, w, h, activeOutfit, transform, {
          showSelectionHandles: false,
          wardrobeImageEl: wardrobeImgRef.current,
          useWardrobeSnapshotOverlay,
        });
        ctx.restore();

        // Draw crisp split divider line & before/after labels
        ctx.save();
        ctx.strokeStyle = '#DFC07A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, h);
        ctx.stroke();

        ctx.fillStyle = '#DFC07A';
        ctx.beginPath();
        ctx.arc(splitX, h / 2, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090A0D';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Arrows inside split handle
        ctx.strokeStyle = '#090A0D';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(splitX - 6, h / 2);
        ctx.lineTo(splitX - 2, h / 2 - 4);
        ctx.moveTo(splitX - 6, h / 2);
        ctx.lineTo(splitX - 2, h / 2 + 4);
        ctx.moveTo(splitX + 6, h / 2);
        ctx.lineTo(splitX + 2, h / 2 - 4);
        ctx.moveTo(splitX + 6, h / 2);
        ctx.lineTo(splitX + 2, h / 2 + 4);
        ctx.stroke();

        // Before / After corner badges rendered neatly on Canvas
        ctx.font = '600 13px sans-serif';
        ctx.fillStyle = 'rgba(9,10,13,0.82)';
        ctx.fillRect(14, 14, 72, 26);
        ctx.fillRect(w - 86, 14, 72, 26);
        ctx.fillStyle = '#A8A39B';
        ctx.fillText('BEFORE', 24, 32);
        ctx.fillStyle = '#FAF6F0';
        ctx.fillText('AFTER', w - 72, 32);
        ctx.restore();
      } else {
        drawTryOnGarmentOnCanvas(ctx, w, h, activeOutfit, transform, {
          showSelectionHandles: renderOpts.withHandles,
          wardrobeImageEl: wardrobeImgRef.current,
          useWardrobeSnapshotOverlay,
        });
      }
    },
    [activeOutfit, computeCanvasDimensions, transform, useWardrobeSnapshotOverlay]
  );

  // Re-draw Canvases when state changes
  useEffect(() => {
    if (!isOpen || !photoDataUrl) return;
    if (viewMode === 'editor') {
      renderCompositeToCanvas(mainCanvasRef.current, { withHandles: showHandles });
    } else if (viewMode === 'split_compare') {
      renderCompositeToCanvas(mainCanvasRef.current, {
        withHandles: false,
        splitFraction: splitPercent / 100,
      });
    } else if (viewMode === 'side_by_side') {
      renderCompositeToCanvas(afterPreviewCanvasRef.current, { withHandles: false });
    }
  }, [
    isOpen,
    photoDataUrl,
    photoLoadedTick,
    wardrobeLoadedTick,
    viewMode,
    showHandles,
    splitPercent,
    renderCompositeToCanvas,
  ]);

  if (!isOpen) return null;

  const isUrdu = language === 'ur';

  const handleSelectOutfit = (outfit: TryOnCatalogOutfit) => {
    setSelectedOutfitId(outfit.id);
    setColorOverrides({});
    setSaveSuccessBadge(false);
    setTransform((prev) => ({
      ...getDefaultTransformForSilhouette(outfit.silhouette),
      // Keep user's already-fitted offset/scale if they were wearing another outfit on the same photo!
      offsetX: prev.offsetX,
      offsetY: prev.offsetY,
      scale: prev.scale,
      widthScale: prev.widthScale,
      heightScale: prev.heightScale,
      rotationDeg: prev.rotationDeg,
    }));
    triggerHaptic('light');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!photoDataUrl) return;
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width;

    if (viewMode === 'split_compare') {
      dragStateRef.current = {
        active: true,
        mode: 'split',
        startX: e.clientX,
        startY: e.clientY,
        origOffsetX: transform.offsetX,
        origOffsetY: transform.offsetY,
      };
      setSplitPercent(Math.min(95, Math.max(5, Math.round(normX * 100))));
      return;
    }

    dragStateRef.current = {
      active: true,
      mode: 'move',
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: transform.offsetX,
      origOffsetY: transform.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (dragStateRef.current.mode === 'split') {
      const normX = (e.clientX - rect.left) / rect.width;
      setSplitPercent(Math.min(95, Math.max(5, Math.round(normX * 100))));
      return;
    }

    const dx = (e.clientX - dragStateRef.current.startX) / rect.width;
    const dy = (e.clientY - dragStateRef.current.startY) / rect.height;

    setTransform((prev) => ({
      ...prev,
      offsetX: Math.min(0.92, Math.max(0.08, dragStateRef.current.origOffsetX + dx)),
      offsetY: Math.min(0.92, Math.max(0.12, dragStateRef.current.origOffsetY + dy)),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    try {
      mainCanvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const generateCleanCompositeDataUrl = (): string | null => {
    if (!photoDataUrl) return null;
    const offscreen = document.createElement('canvas');
    renderCompositeToCanvas(offscreen, { withHandles: false, splitFraction: null });
    return offscreen.toDataURL('image/jpeg', 0.9);
  };

  const handleDownloadComposite = () => {
    const cleanUrl = generateCleanCompositeDataUrl();
    if (!cleanUrl) return;
    const link = document.createElement('a');
    link.href = cleanUrl;
    link.download = `personagroom-tryon-${activeOutfit.silhouette}-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerHaptic('light');
  };

  const handlePinForComparison = () => {
    const cleanUrl = generateCleanCompositeDataUrl();
    if (!cleanUrl) return;
    setCompareLookA({ title: activeOutfit.title, dataUrl: cleanUrl });
    setViewMode('side_by_side');
    setStatusNotice(`Pinned "${activeOutfit.title}" — pick another outfit to compare side by side`);
    setTimeout(() => setStatusNotice(null), 4000);
    triggerHaptic('light');
  };

  const handleSaveLookClick = async () => {
    if (!photoDataUrl || isSaving) return;
    setIsSaving(true);
    try {
      const cleanUrl = generateCleanCompositeDataUrl();
      if (!cleanUrl) throw new Error('Unable to export canvas snapshot');
      const compressedThumb = await compressDataUrlForFirestore(cleanUrl);
      if (!compressedThumb || compressedThumb.length < 20) {
        throw new Error('Could not compress snapshot within 350KB Firestore storage limit.');
      }
      const lookId = `tryon_${Date.now()}`;

      const tryOnRecord: SavedTryOnLook = {
        id: lookId,
        title: activeOutfit.title,
        catalogOutfitId: activeOutfit.id,
        silhouette: activeOutfit.silhouette,
        gender: activeOutfit.gender,
        primaryHex: activeOutfit.primaryHex,
        secondaryHex: activeOutfit.secondaryHex,
        trimHex: activeOutfit.trimHex,
        fabric: activeOutfit.fabric,
        estimatedBudgetPkr: activeOutfit.estimatedBudgetPkr,
        transform,
        afterThumbnailDataUrl: compressedThumb,
        createdAt: new Date().toISOString(),
      };

      const lookbookEntry: SavedLook = {
        id: `look_${lookId}`,
        title: `${activeOutfit.title} (Try-On)`,
        gender: activeOutfit.gender,
        ageGroup: 'auto',
        savedAt: new Date().toISOString(),
        advice: {
          responseType: 'outfit_recommendation',
          intro: `Virtual Try-On Look: ${activeOutfit.title}`,
          top: activeOutfit.topDesc,
          bottom: activeOutfit.bottomDesc,
          footwear: activeOutfit.footwearDesc,
          accessories: activeOutfit.accessoriesDesc,
          color: activeOutfit.subtitle,
          colorHexes: [activeOutfit.primaryHex, activeOutfit.secondaryHex, activeOutfit.trimHex],
          fabricRecommendation: activeOutfit.fabric,
          darziTip: activeOutfit.darziTip,
          estimatedBudgetPkr: activeOutfit.estimatedBudgetPkr,
          category: activeOutfit.category,
          customAiImageUrl: compressedThumb,
        },
      };

      await onSaveTryOnLook(tryOnRecord, lookbookEntry);
      setSaveSuccessBadge(true);
      setStatusNotice('Saved to Virtual Try-On Gallery & Lookbook');
      setTimeout(() => setStatusNotice(null), 3500);
      triggerHaptic('outfitReady');
    } catch (err: any) {
      triggerHaptic('error');
      setStatusNotice(err?.message || 'Could not save look');
      setTimeout(() => setStatusNotice(null), 3500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadSavedTryOn = (saved: SavedTryOnLook) => {
    const match = catalogOutfits.find((o) => o.id === saved.catalogOutfitId);
    if (match) {
      setSelectedOutfitId(match.id);
    }
    setColorOverrides({
      primaryHex: saved.primaryHex,
      secondaryHex: saved.secondaryHex,
      trimHex: saved.trimHex,
    });
    setTransform(saved.transform);
    setViewMode('editor');
    setSaveSuccessBadge(false);
    if (!photoDataUrl) {
      setStatusNotice(`Loaded "${saved.title}" preset — capture or upload a photo to wear it.`);
      setTimeout(() => setStatusNotice(null), 4000);
    }
    triggerHaptic('light');
  };

  const handleUploadUserPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const { attachments, errors } = await processImageFiles(files, 0, true);
    e.target.value = '';
    if (attachments.length > 0) {
      setPhotoDataUrl(attachments[0].dataUrl);
      setCompareLookA(null);
      setSaveSuccessBadge(false);
      triggerHaptic('imageReady');
    } else if (errors.length > 0) {
      setStatusNotice(errors[0]);
      setTimeout(() => setStatusNotice(null), 3500);
    }
  };

  const buildActiveAdvice = (): StylingAdvice => ({
    responseType: 'outfit_recommendation',
    intro: activeOutfit.subtitle,
    top: activeOutfit.topDesc,
    bottom: activeOutfit.bottomDesc,
    footwear: activeOutfit.footwearDesc,
    accessories: activeOutfit.accessoriesDesc,
    colorHexes: [activeOutfit.primaryHex, activeOutfit.secondaryHex, activeOutfit.trimHex],
    fabricRecommendation: activeOutfit.fabric,
    darziTip: activeOutfit.darziTip,
    estimatedBudgetPkr: activeOutfit.estimatedBudgetPkr,
    category: activeOutfit.category,
    specificTopic: activeOutfit.title,
  });

  return (
    <div className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div
        className={`liquid-glass-card atelier-modal-enter relative flex h-[95dvh] w-full max-w-6xl flex-col overflow-hidden rounded-[26px] border border-border text-foreground shadow-2xl ${
          isUrdu ? 'font-urdu text-right' : ''
        }`}
        dir={isUrdu ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="atelier-modal-header flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-primary/35 bg-primary/15 text-primary">
              <Shirt size={19} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight truncate">
                  Virtual Outfit Try-On Studio
                </h2>
                <span className="hidden sm:inline-block text-sm font-medium text-muted-foreground">
                  · HTML5 Canvas Layering · Free Tier
                </span>
              </div>
              <p className="text-sm text-muted-foreground truncate">
                Drag directly on your photo to position, resize, recolor &amp; compare Pakistani outfits Before &amp; After
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={handleUploadUserPhoto}
            />
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCameraForPhoto();
              }}
              className="liquid-glass-pill inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
            >
              <Camera size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">Live Camera</span>
            </button>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="liquid-glass-pill inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
            >
              <Upload size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">Upload Photo</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-secondary/75 text-muted-foreground hover:text-foreground transition cursor-pointer"
              aria-label="Close Virtual Try-On"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Notice Toast inside Modal */}
        {statusNotice && (
          <div className="border-b border-primary/25 bg-primary/12 px-4 py-2 text-sm font-semibold text-primary text-center shrink-0">
            {statusNotice}
          </div>
        )}

        {/* Main 2-Column Workspace */}
        <div className="flex-1 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT COLUMN: Interactive HTML5 Canvas + View Mode Bar + Fine Controls */}
          <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-border/60 bg-background/15 p-3 sm:p-4 gap-3 lg:overflow-y-auto">
            {/* View Switcher & Quick Canvas Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="liquid-glass-subcard inline-flex items-center gap-1 rounded-xl border border-border/80 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('editor')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                    viewMode === 'editor'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Move size={13} />
                  <span>Adjust</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('split_compare')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                    viewMode === 'split_compare'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <SplitSquareHorizontal size={13} />
                  <span>Before / After Slider</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('side_by_side')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                    viewMode === 'side_by_side'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Columns2 size={13} />
                  <span>Side by Side</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {viewMode === 'editor' && (
                  <button
                    type="button"
                    onClick={() => setShowHandles((v) => !v)}
                    className={`liquid-glass-pill inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm font-semibold cursor-pointer ${
                      showHandles
                        ? 'border-primary/45 bg-primary/15 text-primary'
                        : 'border-border text-muted-foreground'
                    }`}
                    title="Show or hide adjustment bounding box"
                  >
                    {showHandles ? <Eye size={12} /> : <EyeOff size={12} />}
                    <span>Guides</span>
                  </button>
                )}

                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={handlePinForComparison}
                    className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
                    title="Pin this outfit to compare combinations side by side"
                  >
                    <Layers size={12} className="text-primary" />
                    <span>{compareLookA ? 'Update Look A' : 'Compare Combinations'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Primary Viewport: No Photo Yet vs Interactive Canvas vs Side-by-Side */}
            {!photoDataUrl ? (
              <div className="liquid-glass-subcard flex flex-1 min-h-[340px] flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-border/80 p-6 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/35 bg-primary/12 text-primary">
                  <Camera size={24} strokeWidth={1.75} />
                </span>
                <div className="space-y-1.5 max-w-sm">
                  <h3 className="text-sm font-bold text-foreground">Add Your Photo to Start Trying On</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Capture a full or half-body portrait using Live Camera Stylist or upload an existing photo from your device.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCameraForPhoto();
                    }}
                    className="atelier-cta-sheen inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-brand px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-92 transition cursor-pointer"
                  >
                    <Camera size={14} />
                    <span>Open Live Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="liquid-glass-pill inline-flex min-h-[42px] items-center gap-2 rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground hover:border-primary/50 cursor-pointer"
                  >
                    <Upload size={14} />
                    <span>Upload Outfit Photo</span>
                  </button>
                </div>
              </div>
            ) : viewMode === 'side_by_side' ? (
              <div className="grid grid-cols-2 gap-2 sm:gap-3 items-stretch">
                {/* Left Tile: Before Original OR Pinned Look A */}
                <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-2 sm:p-2.5 flex flex-col gap-1.5 sm:gap-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-sm sm:text-sm font-bold uppercase tracking-wider text-muted-foreground truncate">
                      {compareLookA ? `Look A · ${compareLookA.title}` : 'Before · Original'}
                    </span>
                    {compareLookA && (
                      <button
                        type="button"
                        onClick={() => setCompareLookA(null)}
                        className="text-sm font-semibold text-primary hover:underline shrink-0 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="relative flex-1 overflow-hidden rounded-xl border border-border/60 bg-black/50 flex items-center justify-center min-h-[190px] sm:min-h-[260px] max-h-[340px] sm:max-h-[430px]">
                    <img
                      src={compareLookA ? compareLookA.dataUrl : photoDataUrl}
                      alt={compareLookA ? compareLookA.title : 'Original photo before try-on'}
                      className="max-h-full w-full object-contain"
                    />
                  </div>
                </div>

                {/* Right Tile: Current Active Try-On Look */}
                <div className="liquid-glass-subcard rounded-2xl border border-primary/35 p-2 sm:p-2.5 flex flex-col gap-1.5 sm:gap-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-sm sm:text-sm font-bold uppercase tracking-wider text-primary truncate">
                      {compareLookA ? `Look B · ${activeOutfit.title}` : `After · ${activeOutfit.title}`}
                    </span>
                  </div>
                  <div className="relative flex-1 overflow-hidden rounded-xl border border-border/60 bg-black/50 flex items-center justify-center min-h-[190px] sm:min-h-[260px] max-h-[340px] sm:max-h-[430px]">
                    <canvas
                      ref={afterPreviewCanvasRef}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative mx-auto flex w-full max-w-[440px] flex-col items-center gap-2">
                <div className="relative flex w-full items-center justify-center overflow-hidden rounded-3xl border border-border bg-black/80 shadow-inner">
                  <canvas
                    ref={mainCanvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    className={`max-h-[44dvh] sm:max-h-[46vh] w-auto max-w-full touch-none select-none ${
                      viewMode === 'split_compare' ? 'cursor-ew-resize' : 'cursor-grab active:cursor-grabbing'
                    }`}
                  />
                </div>

                {viewMode === 'split_compare' ? (
                  <div className="flex w-full items-center gap-3 px-1">
                    <span className="text-sm font-bold uppercase tracking-wider text-muted-foreground shrink-0">
                      Before
                    </span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={splitPercent}
                      onChange={(e) => setSplitPercent(Number(e.target.value))}
                      className="h-1.5 flex-1 accent-[var(--primary)] cursor-pointer"
                      aria-label="Before and After split position"
                    />
                    <span className="text-sm font-bold uppercase tracking-wider text-primary shrink-0">
                      After ({splitPercent}%)
                    </span>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground text-center">
                    Drag directly over your photo to align the garment neckline with your shoulders.
                  </p>
                )}
              </div>
            )}

            {/* Interactive Size / Position / Rotation / Color Adjustment Console */}
            <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal size={14} className="text-primary" />
                  <span className="text-sm font-bold uppercase tracking-wider text-foreground">
                    Fit, Resize &amp; Layer Controls
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Layer Mode Toggle: Full Outfit vs Top/Jacket Only */}
                  <div className="liquid-glass-subcard inline-flex rounded-full border border-border/80 p-0.5 text-sm">
                    <button
                      type="button"
                      onClick={() => setTransform((p) => ({ ...p, layerMode: 'full' }))}
                      className={`rounded-full px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                        transform.layerMode === 'full'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Full Outfit
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransform((p) => ({ ...p, layerMode: 'top_only' }))}
                      className={`rounded-full px-2.5 py-0.5 font-semibold transition cursor-pointer ${
                        transform.layerMode === 'top_only'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Top / Coat Only
                    </button>
                  </div>

                  {activeOutfit.wardrobeImageUrl && (
                    <button
                      type="button"
                      onClick={() => setUseWardrobeSnapshotOverlay((v) => !v)}
                      className={`rounded-full border px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                        useWardrobeSnapshotOverlay
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {useWardrobeSnapshotOverlay ? 'Using Photo Cutout' : 'Use Closet Photo'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setTransform(getDefaultTransformForSilhouette(activeOutfit.silhouette))}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/75 px-2.5 py-1 text-sm font-semibold text-foreground hover:border-primary/45 cursor-pointer"
                  >
                    <RotateCcw size={11} />
                    <span>Center</span>
                  </button>
                </div>
              </div>

              {/* Precision Sliders Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <label className="space-y-1 block">
                  <div className="flex justify-between font-medium text-muted-foreground">
                    <span>Size</span>
                    <span className="tabular-nums text-foreground">{Math.round(transform.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={1.85}
                    step={0.02}
                    value={transform.scale}
                    onChange={(e) => setTransform((p) => ({ ...p, scale: Number(e.target.value) }))}
                    className="w-full accent-[var(--primary)] cursor-pointer"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex justify-between font-medium text-muted-foreground">
                    <span>Width</span>
                    <span className="tabular-nums text-foreground">{Math.round(transform.widthScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.45}
                    step={0.02}
                    value={transform.widthScale}
                    onChange={(e) => setTransform((p) => ({ ...p, widthScale: Number(e.target.value) }))}
                    className="w-full accent-[var(--primary)] cursor-pointer"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex justify-between font-medium text-muted-foreground">
                    <span>Tilt</span>
                    <span className="tabular-nums text-foreground">{transform.rotationDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={20}
                    step={1}
                    value={transform.rotationDeg}
                    onChange={(e) => setTransform((p) => ({ ...p, rotationDeg: Number(e.target.value) }))}
                    className="w-full accent-[var(--primary)] cursor-pointer"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex justify-between font-medium text-muted-foreground">
                    <span>Blend</span>
                    <span className="tabular-nums text-foreground">{Math.round(transform.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={1.0}
                    step={0.02}
                    value={transform.opacity}
                    onChange={(e) => setTransform((p) => ({ ...p, opacity: Number(e.target.value) }))}
                    className="w-full accent-[var(--primary)] cursor-pointer"
                  />
                </label>
              </div>

              {/* Color Swatches Customizer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                  <Palette size={13} className="text-primary" />
                  <span>Try Color Palette:</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {TRY_ON_COLOR_SWATCHES.map((swatch) => {
                    const isSelected = activeOutfit.primaryHex.toLowerCase() === swatch.primaryHex.toLowerCase();
                    return (
                      <button
                        key={swatch.name}
                        type="button"
                        onClick={() => {
                          setColorOverrides({
                            primaryHex: swatch.primaryHex,
                            secondaryHex: swatch.secondaryHex,
                            trimHex: swatch.trimHex,
                          });
                          setSaveSuccessBadge(false);
                          triggerHaptic('light');
                        }}
                        title={swatch.name}
                        className={`h-6 w-6 rounded-full border-2 transition cursor-pointer ${
                          isSelected ? 'border-primary scale-110 shadow-sm' : 'border-border/70 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.primaryHex }}
                        aria-label={`Select color ${swatch.name}`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Persona Clothing Catalog + Saved Looks Gallery */}
          <div className="lg:col-span-5 flex flex-col bg-secondary/20 backdrop-blur-md p-3 sm:p-4 gap-3 lg:overflow-hidden">
            {/* Top Tabs: Catalog vs Saved Looks */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="liquid-glass-subcard inline-flex rounded-xl border border-border/80 p-1">
                <button
                  type="button"
                  onClick={() => setRightTab('catalog')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
                    rightTab === 'catalog'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Sparkles size={13} />
                  <span>Outfit Catalog ({catalogOutfits.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('saved')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
                    rightTab === 'saved'
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Bookmark size={13} />
                  <span>Saved Looks ({savedTryOnLooks.length})</span>
                </button>
              </div>
            </div>

            {rightTab === 'catalog' ? (
              <>
                {/* Search + Filter Chips */}
                <div className="space-y-2 shrink-0">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search Sherwani, Kurta, Sharara, Velvet..."
                      className="w-full rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'men', label: 'Menswear' },
                      { id: 'women', label: 'Womenswear' },
                      { id: 'festive', label: 'Festive & Bridal' },
                      { id: 'casual', label: 'Casual & Daily' },
                      { id: 'wardrobe', label: 'My Closet' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCatalogFilter(f.id as CatalogFilter)}
                        className={`shrink-0 rounded-full border px-3 py-1 text-sm font-semibold transition cursor-pointer ${
                          catalogFilter === f.id
                            ? 'border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : 'liquid-glass-pill border-border/80 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scrollable Catalog List */}
                <div className="flex-1 min-h-[260px] max-h-[400px] lg:min-h-0 lg:max-h-none overflow-y-auto space-y-2 pr-1">
                  {filteredCatalog.length === 0 ? (
                    <div className="py-12 text-center text-sm text-muted-foreground">
                      No matching outfits in this filter. Switch to All or add snapshots in Digital Wardrobe.
                    </div>
                  ) : (
                    filteredCatalog.map((item) => {
                      const isSelected = item.id === activeBaseOutfit.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectOutfit(item)}
                          className={`w-full rounded-2xl border p-3 text-left transition cursor-pointer flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'border-primary bg-primary/12 shadow-sm'
                              : 'liquid-glass-subcard border-border/80 hover:border-primary/45'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold uppercase tracking-wider text-primary">
                                {item.source === 'ai_alternative'
                                  ? 'AI Suggested'
                                  : item.source === 'wardrobe'
                                  ? 'Your Closet'
                                  : item.gender}
                              </span>
                              <span className="text-sm text-muted-foreground">·</span>
                              <span className="text-sm font-medium text-foreground tabular-nums">{item.estimatedBudgetPkr}</span>
                            </div>
                            <p className="text-sm sm:text-sm font-bold text-foreground leading-snug">{item.title}</p>
                            <p className="text-sm text-muted-foreground line-clamp-1">{item.subtitle}</p>
                            <p className="text-sm text-muted-foreground/90 line-clamp-1">{item.fabric}</p>
                          </div>

                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <div className="flex items-center gap-1">
                              <span
                                className="h-4 w-4 rounded-full border border-border/75"
                                style={{ backgroundColor: item.primaryHex }}
                                title="Main shade"
                              />
                              <span
                                className="h-4 w-4 rounded-full border border-border/75"
                                style={{ backgroundColor: item.secondaryHex }}
                                title="Secondary shade"
                              />
                              <span
                                className="h-4 w-4 rounded-full border border-border/75"
                                style={{ backgroundColor: item.trimHex }}
                                title="Accent trim"
                              />
                            </div>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 text-sm font-bold text-primary">
                                <Check size={11} /> Active
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              /* Saved Try-On Looks Gallery */
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                {savedTryOnLooks.length === 0 ? (
                  <div className="py-12 text-center space-y-2 text-muted-foreground">
                    <Bookmark className="mx-auto h-9 w-9 opacity-40" />
                    <p className="text-sm max-w-xs mx-auto leading-relaxed">
                      No saved Virtual Try-On looks yet. Position an outfit on your photo and tap Save Look below.
                    </p>
                  </div>
                ) : (
                  savedTryOnLooks.map((saved) => (
                    <div
                      key={saved.id}
                      className="liquid-glass-subcard rounded-2xl border border-border/80 p-3 flex items-center gap-3"
                    >
                      <img
                        src={saved.afterThumbnailDataUrl}
                        alt={saved.title}
                        className="h-16 w-14 rounded-xl object-cover border border-border shrink-0 bg-black/40"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm sm:text-sm font-bold text-foreground truncate">{saved.title}</p>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-border/75"
                            style={{ backgroundColor: saved.primaryHex }}
                          />
                          <span className="capitalize">{saved.gender}</span>
                          <span>·</span>
                          <span>{new Date(saved.createdAt).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handleLoadSavedTryOn(saved)}
                            className="rounded-full border border-primary/40 bg-primary/12 px-2.5 py-0.5 text-sm font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                          >
                            Apply to Photo
                          </button>
                          <a
                            href={saved.afterThumbnailDataUrl}
                            download={`saved-tryon-${saved.id}.jpg`}
                            className="rounded-full border border-border bg-secondary/75 px-2.5 py-0.5 text-sm font-semibold text-foreground hover:border-primary/45"
                          >
                            Download
                          </a>
                          <button
                            type="button"
                            onClick={() => onDeleteTryOnLook(saved.id)}
                            className="ml-auto rounded-lg p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                            aria-label="Delete saved look"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Selected Outfit Details & Quick Studio Actions */}
            <div className="liquid-glass-subcard rounded-2xl border border-border/80 p-3 space-y-2 shrink-0 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-foreground truncate">{activeOutfit.title}</p>
                  <p className="text-sm text-muted-foreground truncate">{activeOutfit.accessoriesDesc}</p>
                </div>
                <span className="text-sm font-semibold text-foreground tabular-nums shrink-0">
                  {activeOutfit.estimatedBudgetPkr}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDarziFromOutfit(buildActiveAdvice(), activeOutfit.title, activeOutfit.gender);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/80 px-3 py-1 text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
                >
                  <Scissors size={12} className="text-primary" />
                  <span>Darzi Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpen3dFromOutfit(
                      activeOutfit.primaryHex,
                      activeOutfit.title,
                      activeOutfit.gender,
                      `${activeOutfit.topDesc} ${activeOutfit.bottomDesc}`,
                      activeOutfit.fabric
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/12 px-3 py-1 text-sm font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                >
                  <Box size={12} />
                  <span>3D Look View</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Primary Action Bar */}
        <div className="atelier-modal-footer flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 shrink-0">
          <p className="text-sm text-muted-foreground">
            100% client-side HTML5 Canvas preview · No paid APIs or subscriptions required
          </p>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleDownloadComposite}
              disabled={!photoDataUrl}
              className="liquid-glass-pill inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:border-primary/50 disabled:opacity-45 cursor-pointer"
            >
              <Download size={14} strokeWidth={1.75} />
              <span>Download Composite</span>
            </button>

            <button
              type="button"
              onClick={handleSaveLookClick}
              disabled={!photoDataUrl || isSaving}
              className="atelier-cta-sheen inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-brand px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-92 disabled:opacity-45 cursor-pointer"
            >
              {saveSuccessBadge ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
              <span>{isSaving ? 'Saving...' : saveSuccessBadge ? 'Look Saved' : 'Save Preferred Look'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
