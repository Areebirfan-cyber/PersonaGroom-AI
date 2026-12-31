import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  WardrobeItem,
  WardrobeCategory,
  Gender,
  Language,
  Season,
} from '../types';
import { compressWardrobeSnapshot } from '../lib/imageUpload';
import { StudioIcon, StudioIconKey } from './StudioIcon';
import {
  X,
  Plus,
  Camera,
  Upload,
  Sparkles,
  Trash2,
  Pencil,
  Search,
  Check,
  RefreshCw,
  Shirt,
  ArrowLeft,
  Wand2,
  SwitchCamera,
} from 'lucide-react';

interface DigitalWardrobeModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: WardrobeItem[];
  onSaveItem: (item: WardrobeItem) => Promise<void> | void;
  onDeleteItem: (itemId: string) => Promise<void> | void;
  onStyleItem: (item: WardrobeItem) => void;
  onTryOn3D?: (item: WardrobeItem) => void;
  onStyleFromWardrobe: () => void;
  onInspectPhoto?: (src: string, caption: string) => void;
  language: Language;
  gender: Gender;
  activeUserId?: string | null;
}

const WARDROBE_CATEGORIES: Array<{
  id: WardrobeCategory | 'all';
  label: string;
  iconKey: StudioIconKey;
}> = [
  { id: 'all', label: 'All Pieces', iconKey: 'sparkles' },
  { id: 'top', label: 'Kurtas & Tops', iconKey: 'shirt' },
  { id: 'bottom', label: 'Shalwar & Trousers', iconKey: 'ruler' },
  { id: 'outerwear', label: 'Waistcoats & Coats', iconKey: 'shield' },
  { id: 'footwear', label: 'Footwear', iconKey: 'footprints' },
  { id: 'dupatta', label: 'Dupattas & Shawls', iconKey: 'wind' },
  { id: 'accessory', label: 'Accessories & Watches', iconKey: 'watch' },
];

const SEASON_OPTIONS: Array<{ id: Season; label: string; iconKey: StudioIconKey }> = [
  { id: 'summer', label: 'Summer', iconKey: 'sun' },
  { id: 'winter', label: 'Winter', iconKey: 'snowflake' },
  { id: 'monsoon', label: 'Monsoon', iconKey: 'cloud_rain' },
  { id: 'festive', label: 'Festive', iconKey: 'sparkles' },
];

const PRESET_OCCASIONS = ['Jummah', 'Eid', 'Nikkah', 'Barat', 'Walima', 'Office', 'Uni', 'Casual'];

const COLOR_HEX_PRESETS = [
  '#F3EAD8', // Ivory
  '#0F766E', // Emerald
  '#1E3A8A', // Navy
  '#334155', // Charcoal
  '#18181B', // Jet Black
  '#7F1D1D', // Maroon
  '#C2A88B', // Sand Beige
  '#D4AF37', // Gold
  '#8B5E3C', // Chestnut Leather
  '#BE123C', // Crimson Rose
];

export const DigitalWardrobeModal: React.FC<DigitalWardrobeModalProps> = ({
  isOpen,
  onClose,
  items,
  onSaveItem,
  onDeleteItem,
  onStyleItem,
  onTryOn3D,
  onStyleFromWardrobe,
  onInspectPhoto,
  language,
  gender,
  activeUserId,
}) => {
  const [viewMode, setViewMode] = useState<'gallery' | 'form'>('gallery');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<WardrobeCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Form State
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WardrobeCategory>('top');
  const [colorName, setColorName] = useState('Ivory Cream');
  const [colorHex, setColorHex] = useState('#F3EAD8');
  const [fabric, setFabric] = useState('Cotton / Wash & Wear');
  const [seasons, setSeasons] = useState<Season[]>(['summer', 'festive']);
  const [occasions, setOccasions] = useState<string[]>(['Casual', 'Eid']);
  const [customOccasionInput, setCustomOccasionInput] = useState('');
  const [notes, setNotes] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [analyzeStatusNote, setAnalyzeStatusNote] = useState<string | null>(null);

  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      setCameraError(null);
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, stopCameraStream]);

  useEffect(() => {
    if (isCameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [isCameraOpen]);

  const startCameraStream = useCallback(
    async (facing: 'environment' | 'user' = 'environment') => {
      setCameraError(null);
      setFormError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access blocked or not found. Allow camera permission in browser or use Choose Photo.');
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        streamRef.current = null;
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
          audio: false,
        });
      } catch (err: any) {
        const errName = String(err?.name || '');
        if (errName === 'OverconstrainedError' || errName === 'NotFoundError') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } catch {
            setCameraError('Camera access blocked or not found. Allow camera permission in browser or use Choose Photo.');
            return;
          }
        } else {
          setCameraError('Camera access blocked or not found. Allow camera permission in browser or use Choose Photo.');
          return;
        }
      }

      streamRef.current = stream;
      setCameraFacingMode(facing);
      setIsCameraOpen(true);

      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        setHasMultipleCameras(videoInputs.length > 1);
      } catch {
        setHasMultipleCameras(false);
      }
    },
    []
  );

  const handleFlipCamera = () => {
    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
    startCameraStream(nextFacing);
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCategoryFilter !== 'all' && item.category !== activeCategoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.colorName.toLowerCase().includes(q) ||
        item.fabric.toLowerCase().includes(q) ||
        (item.notes || '').toLowerCase().includes(q) ||
        item.occasions.some((o) => o.toLowerCase().includes(q))
      );
    });
  }, [items, activeCategoryFilter, searchQuery]);

  if (!isOpen) return null;

  const isUrdu = language === 'ur';

  const labels = {
    title:
      language === 'ur'
        ? 'ڈیجیٹل الماری (Digital Wardrobe)'
        : language === 'hi'
        ? 'डिजिटल वॉर्डरोब (मेरी अलमारी)'
        : language === 'roman'
        ? 'Digital Wardrobe (Meri Almari)'
        : 'Digital Wardrobe Studio',
    subtitle:
      language === 'ur'
        ? 'اپنے کپڑوں کی تصاویر محفوظ کریں تاکہ AI آپ کے اپنے کپڑوں سے نئے اسٹائل بنائے'
        : language === 'hi'
        ? 'अपने कपड़ों की फ़ोटो सेव करें ताकि AI आपके मौजूदा कपड़ों से आउटफिट सुझाए'
        : language === 'roman'
        ? 'Apne asal kapron ki snapshots save karein — AI unhi ko mila kar naye outfits style karega'
        : 'Snap & store clothes you already own so your stylist builds looks straight from your closet',
    addSnapshot:
      language === 'ur'
        ? 'نیا کپڑا شامل کریں'
        : language === 'hi'
        ? 'नया कपड़ा जोड़ें'
        : language === 'roman'
        ? 'Add Clothing Snapshot'
        : 'Add Clothing Snapshot',
    styleClosetBtn:
      language === 'ur'
        ? 'میری الماری سے مکمل لباس بنائیں'
        : language === 'hi'
        ? 'मेरी अलमारी से आउटफिट बनाएं'
        : language === 'roman'
        ? 'Style From My Closet'
        : 'Style From My Closet',
  };

  const resetForm = () => {
    setEditingItemId(null);
    setImageDataUrl('');
    setTitle('');
    setCategory('top');
    setColorName('Emerald Green');
    setColorHex('#0F766E');
    setFabric('Wash & Wear');
    setSeasons(['summer', 'festive']);
    setOccasions(['Eid', 'Casual']);
    setCustomOccasionInput('');
    setNotes('');
    setFormError(null);
    setAnalyzeStatusNote(null);
  };

  const openAddForm = () => {
    resetForm();
    setViewMode('form');
  };

  const openEditForm = (item: WardrobeItem) => {
    setEditingItemId(item.id);
    setImageDataUrl(item.imageDataUrl);
    setTitle(item.title);
    setCategory(item.category);
    setColorName(item.colorName);
    setColorHex(/^#[0-9A-Fa-f]{6}$/.test(item.colorHex) ? item.colorHex.toUpperCase() : '#334155');
    setFabric(item.fabric);
    setSeasons(item.seasons || []);
    setOccasions(item.occasions || []);
    setNotes(item.notes || '');
    setFormError(null);
    setAnalyzeStatusNote(null);
    setViewMode('form');
  };

  const handleSnapshotFile = async (file: File) => {
    setFormError(null);
    setAnalyzeStatusNote(null);
    const { dataUrl, error } = await compressWardrobeSnapshot(file);
    if (error || !dataUrl) {
      setFormError(error || 'Could not load image snapshot.');
      return;
    }

    setImageDataUrl(dataUrl);
    setViewMode('form');
    setIsAnalyzing(true);
    try {
      const resp = await fetch('/api/wardrobe/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          gender,
          language,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.title) setTitle(String(data.title).slice(0, 120));
        if (data.category) setCategory(data.category as WardrobeCategory);
        if (data.colorName) setColorName(String(data.colorName).slice(0, 60));
        if (data.colorHex && /^#[0-9A-Fa-f]{6}$/.test(data.colorHex)) {
          setColorHex(String(data.colorHex).toUpperCase());
        }
        if (data.fabric) setFabric(String(data.fabric).slice(0, 80));
        if (Array.isArray(data.seasons) && data.seasons.length > 0) {
          setSeasons(data.seasons.slice(0, 4));
        }
        if (Array.isArray(data.occasions) && data.occasions.length > 0) {
          setOccasions(data.occasions.slice(0, 8));
        }
        if (data.notes) setNotes(String(data.notes).slice(0, 400));
        setAnalyzeStatusNote(
          data.fallback
            ? 'Smart defaults applied — refine tags below before saving.'
            : 'AI Vision auto-tagged your garment! Review or tweak any detail.'
        );
      }
    } catch {
      setAnalyzeStatusNote('Photo ready! Fill in garment details below to save.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCaptureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1024;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Save UN-mirrored frame regardless of front/rear camera preview CSS
    ctx.drawImage(video, 0, 0, width, height);
    stopCameraStream();
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const file = new File([blob], `wardrobe-snap-${Date.now()}.jpg`, { type: 'image/jpeg' });
        await handleSnapshotFile(file);
      },
      'image/jpeg',
      0.85
    );
  };

  const toggleSeason = (s: Season) => {
    setSeasons((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : prev.length < 4 ? [...prev, s] : prev
    );
  };

  const toggleOccasion = (occ: string) => {
    setOccasions((prev) =>
      prev.includes(occ)
        ? prev.filter((x) => x !== occ)
        : prev.length < 8
        ? [...prev, occ]
        : prev
    );
  };

  const handleAddCustomOccasion = () => {
    const val = customOccasionInput.trim().slice(0, 32);
    if (!val) return;
    if (!occasions.includes(val) && occasions.length < 8) {
      setOccasions((prev) => [...prev, val]);
    }
    setCustomOccasionInput('');
  };

  const handleSubmitGarment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!imageDataUrl) {
      setFormError('Please upload or capture a garment photo first.');
      return;
    }
    if (!title.trim()) {
      setFormError('Please enter a short item title (e.g. Ivory Boski Kurta).');
      return;
    }
    const validHex = /^#[0-9A-Fa-f]{6}$/.test(colorHex.trim()) ? colorHex.trim().toUpperCase() : '#334155';
    const existingItem = editingItemId ? items.find((i) => i.id === editingItemId) : undefined;
    const nowIso = new Date().toISOString();

    const itemPayload: WardrobeItem = {
      id: existingItem?.id || `ward_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: activeUserId || existingItem?.userId,
      title: title.trim().slice(0, 120),
      category,
      colorName: (colorName.trim() || 'Classic Tone').slice(0, 60),
      colorHex: validHex,
      fabric: (fabric.trim() || 'Cotton Blend').slice(0, 80),
      seasons: seasons.slice(0, 4),
      occasions: occasions.slice(0, 8),
      notes: notes.trim().slice(0, 400),
      imageDataUrl: imageDataUrl.slice(0, 350000),
      createdAt: existingItem?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    setIsSaving(true);
    try {
      await onSaveItem(itemPayload);
      resetForm();
      setViewMode('gallery');
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save wardrobe item.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="atelier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCameraStream();
          onClose();
        }
      }}
    >
      <div
        className={`liquid-glass-card atelier-modal-enter relative flex max-h-[92vh] w-full max-w-4xl flex-col rounded-[26px] border border-border text-foreground shadow-2xl overflow-hidden ${
          isUrdu ? 'font-urdu text-right' : ''
        }`}
        dir={isUrdu ? 'rtl' : 'ltr'}
      >
        {/* Hidden File Input (Choose Photo untouched) */}
        <input
          ref={fileUploadRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await handleSnapshotFile(f);
            e.target.value = '';
          }}
        />

        {/* Header */}
        <div className="atelier-modal-header flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3 min-w-0">
            {viewMode === 'form' ? (
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  resetForm();
                  setViewMode('gallery');
                }}
                className="liquid-glass-pill rounded-xl border border-border p-2 text-foreground hover:border-primary/50 transition cursor-pointer"
                aria-label="Back to Wardrobe"
              >
                <ArrowLeft size={16} />
              </button>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
                <Shirt size={20} />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight truncate">
                  {viewMode === 'form'
                    ? editingItemId
                      ? 'Edit Wardrobe Piece'
                      : 'Add Clothing Snapshot'
                    : labels.title}
                </h2>
                <span className="rounded-full border border-primary/30 bg-primary/12 px-2 py-0.5 text-sm font-bold text-primary tabular-nums shrink-0">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <p className="text-sm text-muted-foreground truncate">{labels.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {viewMode === 'gallery' && items.length > 0 && (
              <button
                type="button"
                onClick={onStyleFromWardrobe}
                className="atelier-cta-sheen inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-92 transition cursor-pointer"
              >
                <Sparkles size={13} />
                <span>{labels.styleClosetBtn}</span>
              </button>
            )}

            {viewMode === 'gallery' && (
              <button
                type="button"
                onClick={openAddForm}
                className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/12 px-3.5 py-2 text-sm font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
              >
                <Plus size={14} />
                <span className="hidden sm:inline">{labels.addSnapshot}</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                onClose();
              }}
              className="rounded-xl p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition cursor-pointer"
              aria-label="Close Digital Wardrobe"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        {viewMode === 'gallery' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Search + Category Filter Bar */}
            {items.length > 0 && (
              <div className="space-y-3">
                <div className="relative">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by title, color, fabric, or occasion (e.g. ivory, boski, Eid)..."
                    className="w-full rounded-2xl border border-border/80 bg-secondary/45 backdrop-blur-md py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60 transition"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {WARDROBE_CATEGORIES.map((cat) => {
                    const count =
                      cat.id === 'all' ? items.length : items.filter((i) => i.category === cat.id).length;
                    const active = activeCategoryFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveCategoryFilter(cat.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition cursor-pointer ${
                          active
                            ? 'border-primary bg-gradient-brand text-primary-foreground shadow-sm'
                            : 'liquid-glass-pill border-border/80 text-foreground hover:border-primary/40'
                        }`}
                      >
                        <StudioIcon name={cat.iconKey} size={13} />
                        <span>{cat.label}</span>
                        <span className={`tabular-nums opacity-75 ${active ? '' : 'text-muted-foreground'}`}>
                          ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Empty Closet State */}
            {items.length === 0 ? (
              <div className="liquid-glass-subcard rounded-3xl border border-dashed border-border p-8 sm:p-12 text-center space-y-4">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/15 border border-primary/25 text-primary">
                  <Shirt size={30} />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h3 className="font-display text-sm font-bold text-foreground">
                    Your Digital Wardrobe is Ready
                  </h3>
                  <p className="text-sm sm:text-sm text-muted-foreground leading-relaxed">
                    Upload photos of kurtas, waistcoats, trousers, dupattas, or Peshawari chappals you already own. Vision AI tags them automatically, and PersonaGroom styles complete outfits using your real closet.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => fileUploadRef.current?.click()}
                    className="atelier-cta-sheen inline-flex items-center gap-2 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-92 transition cursor-pointer"
                  >
                    <Upload size={14} />
                    <span>Upload Garment Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openAddForm();
                      startCameraStream('environment');
                    }}
                    className="liquid-glass-pill inline-flex items-center gap-2 rounded-full border border-border/80 px-5 py-2.5 text-sm font-semibold text-foreground hover:border-primary/50 transition cursor-pointer"
                  >
                    <Camera size={14} className="text-primary" />
                    <span>Take Snapshot</span>
                  </button>
                </div>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No wardrobe pieces match your current filter. Try clearing the search box.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredItems.map((item) => {
                  const catInfo = WARDROBE_CATEGORIES.find((c) => c.id === item.category);
                  return (
                    <div
                      key={item.id}
                      className="liquid-glass-subcard group flex flex-col justify-between overflow-hidden rounded-2xl border border-border transition hover:border-primary/50"
                    >
                      <div>
                        {/* Snapshot Preview */}
                        <div
                          onClick={() =>
                            onInspectPhoto && item.imageDataUrl
                              ? onInspectPhoto(item.imageDataUrl, `${item.title} (${item.colorName})`)
                              : undefined
                          }
                          className={`relative h-44 w-full overflow-hidden bg-secondary/40 ${
                            onInspectPhoto && item.imageDataUrl ? 'cursor-pointer' : ''
                          }`}
                        >
                          {item.imageDataUrl ? (
                            <img
                              src={item.imageDataUrl}
                              alt={item.title}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div
                              className="h-full w-full flex flex-col items-center justify-center gap-2 p-4"
                              style={{
                                background: `linear-gradient(135deg, ${item.colorHex}26, ${item.colorHex}55)`,
                              }}
                            >
                              <span
                                className="h-12 w-12 rounded-2xl border border-border/75 flex items-center justify-center shadow-sm"
                                style={{ backgroundColor: item.colorHex }}
                              >
                                <Shirt size={22} className="text-white drop-shadow-xs" />
                              </span>
                              <span className="text-sm font-semibold text-foreground/85 text-center line-clamp-1">
                                {item.colorName} · {item.fabric}
                              </span>
                            </div>
                          )}
                          <div className="absolute top-2 left-2 rounded-full border border-[#D6B36A]/30 bg-[#090A0D]/76 px-2.5 py-0.5 text-sm font-semibold text-[#FAF6F0] backdrop-blur-md flex items-center gap-1.5">
                            <StudioIcon name={catInfo?.iconKey || 'shirt'} size={11} className="text-[#D6B36A]" />
                            <span>{catInfo?.label || item.category}</span>
                          </div>
                          <div className="absolute top-2 right-2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditForm(item);
                              }}
                              className="rounded-full border border-[#D6B36A]/30 bg-[#090A0D]/76 p-1.5 text-[#FAF6F0] hover:bg-[#D6B36A] hover:text-[#090A0D] transition backdrop-blur-md cursor-pointer"
                              title="Edit details"
                              aria-label="Edit garment"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteItem(item.id);
                              }}
                              className="rounded-full border border-[#D6B36A]/30 bg-[#090A0D]/76 p-1.5 text-[#FAF6F0] hover:bg-[#D6B36A] hover:text-[#090A0D] transition backdrop-blur-md cursor-pointer"
                              title="Remove from closet"
                              aria-label="Delete garment"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        {/* Metadata Body */}
                        <div className="p-3.5 space-y-2">
                          <h4 className="font-display text-sm sm:text-sm font-bold text-foreground leading-snug line-clamp-1">
                            {item.title}
                          </h4>

                          <div className="flex flex-wrap items-center gap-1.5 text-sm">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-secondary/50 backdrop-blur-sm px-2 py-0.5 font-medium text-foreground">
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-black/25 shrink-0"
                                style={{ backgroundColor: item.colorHex }}
                              />
                              <span className="truncate max-w-[110px]">{item.colorName}</span>
                            </span>
                            <span className="rounded-full border border-border/80 bg-secondary/50 backdrop-blur-sm px-2 py-0.5 text-muted-foreground truncate max-w-[125px]">
                              {item.fabric}
                            </span>
                          </div>

                          {(item.seasons?.length > 0 || item.occasions?.length > 0) && (
                            <div className="flex flex-wrap gap-1 text-sm">
                              {item.seasons?.slice(0, 2).map((s) => (
                                <span
                                  key={s}
                                  className="rounded-md bg-primary/12 border border-primary/25 px-1.5 py-0.5 font-semibold text-primary capitalize"
                                >
                                  {s}
                                </span>
                              ))}
                              {item.occasions?.slice(0, 3).map((occ) => (
                                <span
                                  key={occ}
                                  className="rounded-md bg-secondary/70 border border-border px-1.5 py-0.5 text-muted-foreground"
                                >
                                  {occ}
                                </span>
                              ))}
                            </div>
                          )}

                          {item.notes && (
                            <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">
                              {item.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-3.5 pb-3.5 pt-1 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onStyleItem(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/35 bg-primary/12 px-2.5 py-2 text-sm font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition cursor-pointer"
                        >
                          <Wand2 size={13} />
                          <span>Style</span>
                        </button>
                        {onTryOn3D && (
                          <button
                            type="button"
                            onClick={() => onTryOn3D(item)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#D6B36A]/45 bg-[#D6B36A]/15 px-2.5 py-2 text-sm font-semibold text-[#D6B36A] hover:bg-[#D6B36A] hover:text-[#090A0D] transition cursor-pointer whitespace-nowrap"
                          >
                            <Sparkles size={13} />
                            <span>Try 3D</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Add / Edit Form View */
          <form onSubmit={handleSubmitGarment} className="flex-1 overflow-y-auto p-5 space-y-5">
            {formError && (
              <div className="liquid-glass-subcard rounded-2xl border border-foreground/25 bg-foreground/[0.06] px-4 py-2.5 text-sm font-medium text-foreground">
                {formError}
              </div>
            )}

            {analyzeStatusNote && !formError && (
              <div className="rounded-2xl border border-primary/35 bg-primary/10 px-4 py-2.5 text-sm font-medium text-primary flex items-center gap-2">
                <Sparkles size={14} className="shrink-0" />
                <span>{analyzeStatusNote}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Left Column: Snapshot Upload & Preview */}
              <div className="md:col-span-5 space-y-3">
                <div className="relative overflow-hidden rounded-2xl border border-border bg-secondary/35 aspect-[4/5] flex flex-col items-center justify-center">
                  {isCameraOpen ? (
                    <div className="relative h-full w-full bg-black z-20">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`h-full w-full object-cover ${
                          cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                        }`}
                      />
                      <div className="absolute inset-x-0 bottom-0 z-30 flex items-center justify-center gap-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-3">
                        <button
                          type="button"
                          onClick={stopCameraStream}
                          className="liquid-glass-pill rounded-full border border-white/30 bg-black/55 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/75 transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleCaptureCameraFrame}
                          className="inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-md hover:opacity-95 transition cursor-pointer"
                        >
                          <Camera size={13} />
                          <span>Capture</span>
                        </button>
                        {hasMultipleCameras && (
                          <button
                            type="button"
                            onClick={handleFlipCamera}
                            aria-label="Flip camera"
                            className="liquid-glass-pill inline-flex items-center gap-1 rounded-full border border-white/30 bg-black/55 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-black/75 transition cursor-pointer"
                          >
                            <SwitchCamera size={13} />
                            <span>Flip</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : imageDataUrl ? (
                    <>
                      <img
                        src={imageDataUrl}
                        alt={title || 'Garment preview'}
                        className="h-full w-full object-cover"
                      />
                      {isAnalyzing && (
                        <div className="absolute inset-0 bg-[#090A0D]/82 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 p-4 text-center">
                          <RefreshCw size={24} className="animate-spin text-[#D6B36A]" />
                          <span className="text-sm font-bold text-[#FAF6F0]">
                            AI Inspecting Garment...
                          </span>
                          <span className="text-sm text-[#A8A39B]">
                            Detecting category, color swatch, weave &amp; occasions
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="p-6 text-center space-y-3">
                      <Shirt size={36} className="mx-auto text-primary/70" />
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {cameraError ||
                          'Upload or snap a clear photo of a single kurta, waistcoat, trouser, shoe, or dupatta.'}
                      </p>
                    </div>
                  )}
                  {isCameraOpen && cameraError && (
                    <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/95 p-5 text-center text-sm text-foreground">
                      {cameraError}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      stopCameraStream();
                      setCameraError(null);
                      fileUploadRef.current?.click();
                    }}
                    disabled={isAnalyzing}
                    className="liquid-glass-pill inline-flex items-center justify-center gap-1.5 rounded-xl border border-border/80 px-3 py-2 text-sm font-semibold text-foreground hover:border-primary/50 transition cursor-pointer disabled:opacity-50"
                  >
                    <Upload size={13} className="text-primary" />
                    <span>{imageDataUrl ? 'Replace Photo' : 'Choose Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startCameraStream('environment')}
                    disabled={isAnalyzing}
                    className="liquid-glass-pill inline-flex items-center justify-center gap-1.5 rounded-xl border border-border/80 px-3 py-2 text-sm font-semibold text-foreground hover:border-primary/50 transition cursor-pointer disabled:opacity-50"
                  >
                    <Camera size={13} className="text-primary" />
                    <span>Camera</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Editable Garment Tag Fields */}
              <div className="md:col-span-7 space-y-3.5">
                <div>
                  <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                    Garment Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Ivory Ban-Collar Boski Kurta"
                    className="w-full rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md px-3.5 py-2 text-sm text-foreground outline-none focus:border-primary"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                      Category *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as WardrobeCategory)}
                      className="w-full rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                    >
                      {WARDROBE_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                      Fabric / Material *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={fabric}
                      onChange={(e) => setFabric(e.target.value)}
                      placeholder="e.g. 8lb Boski Silk, Khaddar, Leather"
                      className="w-full rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md px-3.5 py-2 text-sm text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>

                {/* Color Name & Hex Swatch */}
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                        Color Name *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={colorName}
                        onChange={(e) => setColorName(e.target.value)}
                        placeholder="e.g. Ivory Cream"
                        className="w-full rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md px-3.5 py-2 text-sm text-foreground outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                        Color Hex Swatch
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={/^#[0-9A-Fa-f]{6}$/.test(colorHex) ? colorHex : '#0F766E'}
                          onChange={(e) => setColorHex(e.target.value.toUpperCase())}
                          className="h-9 w-12 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
                        />
                        <input
                          type="text"
                          maxLength={7}
                          value={colorHex}
                          onChange={(e) => setColorHex(e.target.value.toUpperCase())}
                          placeholder="#0F766E"
                          className="flex-1 rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-primary"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_HEX_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setColorHex(hex)}
                        className={`h-5 w-5 rounded-full border transition cursor-pointer ${
                          colorHex.toUpperCase() === hex
                            ? 'scale-110 ring-2 ring-primary border-foreground'
                            : 'border-black/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </div>

                {/* Seasons */}
                <div>
                  <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
                    Suitable Seasons
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {SEASON_OPTIONS.map((s) => {
                      const active = seasons.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleSeason(s.id)}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm font-semibold transition cursor-pointer ${
                            active
                              ? 'border-primary bg-gradient-brand text-primary-foreground'
                              : 'liquid-glass-pill border-border/80 text-foreground hover:border-primary/40'
                          }`}
                        >
                          <StudioIcon name={s.iconKey} size={12} />
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Occasions */}
                <div>
                  <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">
                    Occasions (up to 8)
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {Array.from(new Set([...PRESET_OCCASIONS, ...occasions])).map((occ) => {
                      const active = occasions.includes(occ);
                      return (
                        <button
                          key={occ}
                          type="button"
                          onClick={() => toggleOccasion(occ)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm font-semibold transition cursor-pointer ${
                            active
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'liquid-glass-pill border-border/80 text-muted-foreground hover:border-primary/40 hover:text-foreground'
                          }`}
                        >
                          {active ? <Check size={11} /> : <Plus size={11} />}
                          <span>{occ}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={customOccasionInput}
                      onChange={(e) => setCustomOccasionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomOccasion();
                        }
                      }}
                      placeholder="Add custom occasion (e.g. Dholki)..."
                      className="flex-1 rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomOccasion}
                      className="rounded-xl border border-border bg-secondary px-3 py-1.5 text-sm font-semibold text-foreground hover:border-primary/50 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Fit / Styling Notes */}
                <div>
                  <label className="text-sm font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                    Tailoring / Styling Note (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. 1.25 inch ban collar, pairs nicely with walnut Peshawari chappal..."
                    className="w-full resize-none rounded-xl border border-border/80 bg-secondary/45 backdrop-blur-md px-3.5 py-2 text-sm text-foreground outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-border/70">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setViewMode('gallery');
                }}
                className="rounded-full border border-border bg-secondary/70 px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || isAnalyzing || !imageDataUrl}
                className="atelier-cta-sheen inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-92 transition disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                <span>{isSaving ? 'Saving...' : editingItemId ? 'Update Piece' : 'Save to Digital Wardrobe'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
