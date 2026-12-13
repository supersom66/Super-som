import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageSquare,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  createSvgDataUrl,
  renderEditedPhotoDataUrl,
  svgToPngDataUrl,
  type PhotoEditSpec,
} from '../lib/imageRenderer';
import type { ChatImage } from '../types/chat';

interface ImageMakerStudioProps {
  languagePreference: string;
  onImageCreated?: () => void;
  onSendImageToChat: (image: ChatImage, prompt: string) => void;
}

type QualityTier = '1K' | '2K' | '4K';

interface GeneratedArtwork {
  id: string;
  kind: 'created' | 'edited';
  title: string;
  summary: string;
  prompt: string;
  style: string;
  aspectRatio: string;
  quality: QualityTier;
  width: number;
  height: number;
  pngDataUrl: string;
  pngBase64: string;
  svgMarkup?: string;
  svgDataUrl?: string;
  sourcePreviewUrl?: string;
  editSpec?: PhotoEditSpec;
}

const IMAGE_STYLES = [
  'Cinematic Art',
  'Ultra Photoreal',
  'Digital Neon',
  '3D Isometric',
  'Minimalist Poster',
  'Watercolor & Ink',
  'Cosmic & Space',
  'Luxury Gold & Glass',
  'Anime & Fantasy',
  'Architectural Studio',
];

const ASPECT_RATIOS = [
  { value: '1:1', label: '1:1 Square' },
  { value: '4:3', label: '4:3 Classic' },
  { value: '16:9', label: '16:9 Widescreen HD' },
  { value: '9:16', label: '9:16 Mobile / Reel' },
  { value: '3:4', label: '3:4 Studio Portrait' },
];

const QUALITY_TIERS: Array<{ value: QualityTier; label: string; hint: string }> = [
  { value: '1K', label: 'HD 1K', hint: 'Fast render' },
  { value: '2K', label: 'Pro 2K', hint: 'Crisp HD' },
  { value: '4K', label: 'Ultra 4K', hint: 'Max clarity' },
];

const QUICK_IDEAS = [
  'A luminous futuristic metropolis floating above golden and violet clouds at sunset',
  'Crystal glass observatory beneath the Milky Way and glowing Saturn rings',
  'Isometric sunlit luxury botanical conservatory with marble fountains and soft light beams',
  'Sleek futuristic traveler standing before a blazing golden solar eclipse over calm water',
];

const PRO_PHOTO_PRESETS: Array<{
  name: string;
  summary: string;
  spec: PhotoEditSpec;
}> = [
  {
    name: 'Auto HD Clear',
    summary: 'Balanced exposure, crisp edge clarity, and natural vibrant color.',
    spec: {
      brightness: 1.07,
      contrast: 1.15,
      saturate: 1.14,
      warmth: 3,
      clarity: 0.72,
      vignette: 0.14,
      glow: 0.08,
      hueRotate: 0,
      sepia: 0,
      accentColor: '#e0e7ff',
    },
  },
  {
    name: 'Golden Hour',
    summary: 'Warm sunset radiance, golden glow bloom, and cinematic depth.',
    spec: {
      brightness: 1.08,
      contrast: 1.14,
      saturate: 1.24,
      warmth: 24,
      clarity: 0.55,
      vignette: 0.22,
      glow: 0.24,
      hueRotate: 0,
      sepia: 0.08,
      accentColor: '#fbbf24',
    },
  },
  {
    name: 'Crystal Bright',
    summary: 'Clean studio brightness, airy sharpness, and vivid clarity.',
    spec: {
      brightness: 1.14,
      contrast: 1.12,
      saturate: 1.18,
      warmth: -4,
      clarity: 0.85,
      vignette: 0.04,
      glow: 0.14,
      hueRotate: 0,
      sepia: 0,
      accentColor: '#38bdf8',
    },
  },
  {
    name: 'Cyber Neon',
    summary: 'Electric indigo-violet glow, rich shadows, and punchy highlights.',
    spec: {
      brightness: 1.02,
      contrast: 1.28,
      saturate: 1.38,
      warmth: -18,
      clarity: 0.68,
      vignette: 0.34,
      glow: 0.22,
      hueRotate: 10,
      sepia: 0,
      accentColor: '#a855f7',
    },
  },
  {
    name: 'Cinema Drama',
    summary: 'Deep dramatic contrast, soft rim shading, and filmic tone.',
    spec: {
      brightness: 0.97,
      contrast: 1.32,
      saturate: 1.06,
      warmth: 6,
      clarity: 0.72,
      vignette: 0.42,
      glow: 0.1,
      hueRotate: 0,
      sepia: 0.04,
      accentColor: '#f59e0b',
    },
  },
  {
    name: 'Studio B&W',
    summary: 'Crisp high-contrast fine-art monochrome with silky shadows.',
    spec: {
      brightness: 1.06,
      contrast: 1.36,
      saturate: 0,
      warmth: 0,
      clarity: 0.8,
      vignette: 0.3,
      glow: 0.05,
      hueRotate: 0,
      sepia: 0,
      accentColor: '#ffffff',
    },
  },
];

function getTargetDimensions(aspectRatio: string, quality: QualityTier): { w: number; h: number } {
  const baseDimensions: Record<string, { w: number; h: number }> = {
    '1:1': { w: 1024, h: 1024 },
    '16:9': { w: 1280, h: 720 },
    '9:16': { w: 720, h: 1280 },
    '4:3': { w: 1024, h: 768 },
    '3:4': { w: 900, h: 1200 },
  };
  const base = baseDimensions[aspectRatio] ?? baseDimensions['1:1'];
  if (quality === '4K') {
    if (aspectRatio === '16:9') return { w: 3840, h: 2160 };
    if (aspectRatio === '9:16') return { w: 2160, h: 3840 };
    return { w: base.w * 3, h: base.h * 3 };
  }
  if (quality === '2K') {
    return { w: base.w * 2, h: base.h * 2 };
  }
  return base;
}

export function ImageMakerStudio({
  languagePreference,
  onImageCreated,
  onSendImageToChat,
}: ImageMakerStudioProps) {
  const [activeTab, setActiveTab] = useState<'create' | 'edit'>('create');

  // Create state
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState(IMAGE_STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [quality, setQuality] = useState<QualityTier>('2K');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isUpscaling, setIsUpscaling] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GeneratedArtwork[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Edit / Photo enhancer state
  const [sourceImage, setSourceImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    name: string;
  } | null>(null);
  const [editPrompt, setEditPrompt] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const activeArtwork =
    gallery.find((item) => item.id === selectedId) ?? gallery[0] ?? null;

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;

    setError(null);
    setIsGenerating(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch('/api/image/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: prompt.trim(),
          style,
          aspectRatio,
          quality,
          languagePreference,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        summary?: string;
        svg?: string;
        width?: number;
        height?: number;
        error?: string;
      };

      if (!res.ok || !data.svg) {
        throw new Error(data.error || 'Could not generate image.');
      }

      const fallbackDims = getTargetDimensions(aspectRatio, quality);
      const w = data.width || fallbackDims.w;
      const h = data.height || fallbackDims.h;
      const { pngDataUrl, base64 } = await svgToPngDataUrl(data.svg, w, h);
      const svgDataUrl = createSvgDataUrl(data.svg);

      const newItem: GeneratedArtwork = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind: 'created',
        title: data.title || 'Super SOM Pro Artwork',
        summary: data.summary || prompt.trim(),
        prompt: prompt.trim(),
        style,
        aspectRatio,
        quality,
        width: w,
        height: h,
        pngDataUrl,
        pngBase64: base64,
        svgMarkup: data.svg,
        svgDataUrl,
      };

      onImageCreated?.();
      setGallery((prev) => [newItem, ...prev.slice(0, 11)]);
      setSelectedId(newItem.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create image right now.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        const base64 = dataUrl.slice(commaIdx + 1);
        const mimeType = file.type || 'image/png';
        setSourceImage({
          base64,
          mimeType,
          previewUrl: dataUrl,
          name: file.name || 'photo.png',
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyInstantPreset = async (preset: (typeof PRO_PHOTO_PRESETS)[number]) => {
    if (!sourceImage || isEditing) return;
    setEditError(null);
    setIsEditing(true);
    try {
      const maxDim = quality === '4K' ? 3840 : quality === '2K' ? 2048 : 1280;
      const rendered = await renderEditedPhotoDataUrl(
        sourceImage.previewUrl,
        preset.spec,
        maxDim
      );

      const newItem: GeneratedArtwork = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind: 'edited',
        title: `${preset.name} · HD Photo`,
        summary: preset.summary,
        prompt: preset.name,
        style: preset.name,
        aspectRatio: 'Original',
        quality,
        width: rendered.width,
        height: rendered.height,
        pngDataUrl: rendered.pngDataUrl,
        pngBase64: rendered.base64,
        sourcePreviewUrl: sourceImage.previewUrl,
        editSpec: preset.spec,
      };

      onImageCreated?.();
      setGallery((prev) => [newItem, ...prev.slice(0, 11)]);
      setSelectedId(newItem.id);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to apply HD photo preset.'
      );
    } finally {
      setIsEditing(false);
    }
  };

  const handleEditPhoto = async (e: FormEvent) => {
    e.preventDefault();
    if (!sourceImage || !editPrompt.trim() || isEditing) return;

    setEditError(null);
    setIsEditing(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch('/api/image/edit', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: sourceImage.base64,
          mimeType: sourceImage.mimeType,
          editPrompt: editPrompt.trim(),
          style,
          aspectRatio,
          quality,
          languagePreference,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        summary?: string;
        editSpec?: PhotoEditSpec;
        error?: string;
      };

      if (!res.ok || !data.editSpec) {
        throw new Error(data.error || 'Could not edit photo.');
      }

      const maxDim = quality === '4K' ? 3840 : quality === '2K' ? 2048 : 1280;
      const rendered = await renderEditedPhotoDataUrl(
        sourceImage.previewUrl,
        data.editSpec,
        maxDim
      );

      const newItem: GeneratedArtwork = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind: 'edited',
        title: data.title || 'Pro HD Edited Photo',
        summary: data.summary || editPrompt.trim(),
        prompt: editPrompt.trim(),
        style,
        aspectRatio: 'Original',
        quality,
        width: rendered.width,
        height: rendered.height,
        pngDataUrl: rendered.pngDataUrl,
        pngBase64: rendered.base64,
        sourcePreviewUrl: sourceImage.previewUrl,
        editSpec: data.editSpec,
      };

      onImageCreated?.();
      setGallery((prev) => [newItem, ...prev.slice(0, 11)]);
      setSelectedId(newItem.id);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to edit photo right now.'
      );
    } finally {
      setIsEditing(false);
    }
  };

  const handleUpscaleTo4K = async (item: GeneratedArtwork) => {
    if (isUpscaling || item.quality === '4K') return;
    setIsUpscaling(true);
    try {
      if (item.kind === 'created' && item.svgMarkup) {
        const dims = getTargetDimensions(item.aspectRatio, '4K');
        const { pngDataUrl, base64 } = await svgToPngDataUrl(
          item.svgMarkup,
          dims.w,
          dims.h
        );
        setGallery((prev) =>
          prev.map((g) =>
            g.id === item.id
              ? {
                  ...g,
                  quality: '4K',
                  width: dims.w,
                  height: dims.h,
                  pngDataUrl,
                  pngBase64: base64,
                }
              : g
          )
        );
      } else if (item.kind === 'edited' && item.sourcePreviewUrl && item.editSpec) {
        const rendered = await renderEditedPhotoDataUrl(
          item.sourcePreviewUrl,
          item.editSpec,
          3840
        );
        setGallery((prev) =>
          prev.map((g) =>
            g.id === item.id
              ? {
                  ...g,
                  quality: '4K',
                  width: rendered.width,
                  height: rendered.height,
                  pngDataUrl: rendered.pngDataUrl,
                  pngBase64: rendered.base64,
                }
              : g
          )
        );
      }
    } catch {
      // Keep existing artwork cleanly
    } finally {
      setIsUpscaling(false);
    }
  };

  const handleCopyImage = async (item: GeneratedArtwork) => {
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const res = await fetch(item.pngDataUrl);
        const blob = await res.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ [blob.type || 'image/png']: blob }),
        ]);
      } else {
        await navigator.clipboard.writeText(item.pngDataUrl);
      }
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unsupported
    }
  };

  const handleAskInChat = (item: GeneratedArtwork) => {
    onSendImageToChat(
      {
        mimeType: 'image/png',
        data: item.pngBase64,
        previewUrl: item.pngDataUrl,
        name: `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'supersom-image'}.png`,
      },
      `Describe and analyze this HD image I created ("${item.title}") and suggest creative refinements.`
    );
  };

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <ImageIcon className="h-4 w-4" />
              <span>Super SOM Pro Image System</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
              Pro HD Image Studio &amp; Photo Editor
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Crystal-clear HD, 2K &amp; 4K images, all Pro art styles, all aspect ratios, and real AI photo editing — completely free for everyone.
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-300 whitespace-nowrap shrink-0">
            <Sparkles className="h-3.5 w-3.5" />
            <span>100% FREE · HD · Unlimited</span>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="flex rounded-2xl border border-indigo-400/20 bg-[#090F28] p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'create'
                ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Create Pro HD Image</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('edit')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'edit'
                ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wand2 className="h-4 w-4" />
            <span>Photo HD Enhancer &amp; Edit</span>
          </button>
        </div>

        {activeTab === 'create' ? (
          <form
            onSubmit={handleGenerate}
            className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6"
          >
            <div>
              <label
                htmlFor="image-prompt"
                className="mb-2 block text-xs font-medium text-slate-300"
              >
                Describe your HD image
              </label>
              <textarea
                id="image-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. A luminous glass library floating above sapphire ocean waves under aurora sky..."
                className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  className="rounded-xl border border-indigo-400/15 bg-[#080C22] px-3 py-1.5 text-left text-xs text-slate-300 transition-colors hover:border-indigo-400/40 hover:text-white"
                >
                  {idea.length > 52 ? `${idea.slice(0, 52)}...` : idea}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="image-style"
                  className="mb-1.5 block text-xs font-medium text-slate-400"
                >
                  Pro Art Style (All Free)
                </label>
                <select
                  id="image-style"
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
                >
                  {IMAGE_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="image-aspect"
                  className="mb-1.5 block text-xs font-medium text-slate-400"
                >
                  Aspect Ratio (All Free)
                </label>
                <select
                  id="image-aspect"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value)}
                  className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 text-sm text-slate-100 focus:border-indigo-400/55 focus:outline-none"
                >
                  {ASPECT_RATIOS.map((ar) => (
                    <option key={ar.value} value={ar.value}>
                      {ar.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  HD Clarity Quality (All Free)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {QUALITY_TIERS.map((tier) => (
                    <button
                      key={tier.value}
                      type="button"
                      onClick={() => setQuality(tier.value)}
                      title={tier.hint}
                      className={`h-10 rounded-xl border text-xs font-semibold transition-all ${
                        quality === tier.value
                          ? 'border-sky-400 bg-sky-500/25 text-white'
                          : 'border-indigo-400/20 bg-[#070B1E] text-slate-400 hover:text-white'
                      }`}
                    >
                      {tier.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-emerald-300 font-medium">
                Fast HD Rendering · No cost, no limits
              </span>

              <button
                type="submit"
                disabled={isGenerating || !prompt.trim()}
                className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-sm font-semibold text-white shadow-md shadow-indigo-950/60 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating {quality} HD Image...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Create {quality} HD Image</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleEditPhoto}
            className="space-y-4 rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6"
          >
            <div>
              <label className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">
                <Upload className="h-3.5 w-3.5 text-sky-300" />
                <span>Upload any Photo to Enhance in HD &amp; Edit</span>
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-400 file:mr-4 file:rounded-xl file:border-0 file:bg-indigo-500/20 file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-indigo-200 hover:file:bg-indigo-500/30 cursor-pointer"
              />
            </div>

            {sourceImage && (
              <>
                <div className="overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#050816] p-3">
                  <img
                    src={sourceImage.previewUrl}
                    alt={sourceImage.name}
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-[280px] w-auto rounded-xl object-contain"
                  />
                </div>

                {/* Instant 1-Click Pro HD Presets */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Instant 1-Click Pro HD Enhancers (Zero Wait)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {PRO_PHOTO_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        disabled={isEditing}
                        onClick={() => handleApplyInstantPreset(preset)}
                        className="rounded-xl border border-indigo-400/20 bg-[#070B1E] px-3 py-2 text-left transition-all hover:border-sky-400/50 hover:bg-indigo-500/15 disabled:opacity-50"
                      >
                        <div className="text-xs font-semibold text-white">
                          {preset.name}
                        </div>
                        <div className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">
                          {preset.summary}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="edit-prompt"
                className="mb-2 block text-xs font-medium text-slate-300"
              >
                Or describe custom AI Photo Edit (Lighting, Color, Clarity, Glow)
              </label>
              <textarea
                id="edit-prompt"
                rows={3}
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                placeholder="e.g. Make it crystal clear 4K HD, add warm golden sunset sunlight and crisp contrast..."
                className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400/55 focus:outline-none"
              />
            </div>

            {editError && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{editError}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {QUALITY_TIERS.map((tier) => (
                  <button
                    key={tier.value}
                    type="button"
                    onClick={() => setQuality(tier.value)}
                    className={`h-9 rounded-xl border px-2.5 text-xs font-semibold transition-all ${
                      quality === tier.value
                        ? 'border-sky-400 bg-sky-500/25 text-white'
                        : 'border-indigo-400/20 bg-[#070B1E] text-slate-400 hover:text-white'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={isEditing || !sourceImage || !editPrompt.trim()}
                className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-sm font-semibold text-white shadow-md shadow-indigo-950/60 transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isEditing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Enhancing in {quality}...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    <span>Apply AI HD Edit</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {activeArtwork && (
          <div className="space-y-4 rounded-3xl border border-indigo-400/25 bg-[#0D132E]/90 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-semibold text-white">
                    {activeArtwork.title}
                  </h2>
                  <span className="rounded-md bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                    {activeArtwork.quality} HD
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {activeArtwork.style} · {activeArtwork.aspectRatio} ·{' '}
                  <span className="font-mono tabular-nums">
                    {activeArtwork.width}×{activeArtwork.height} px
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeArtwork.quality !== '4K' && (
                  <button
                    type="button"
                    disabled={isUpscaling}
                    onClick={() => handleUpscaleTo4K(activeArtwork)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isUpscaling ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                    <span>Upscale 4K</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyImage(activeArtwork)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#080C22] px-3 text-xs font-medium text-slate-100 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/20 whitespace-nowrap shrink-0"
                >
                  {copiedId === activeArtwork.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleAskInChat(activeArtwork)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#080C22] px-3 text-xs font-medium text-slate-100 transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/20 whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Ask Super SOM</span>
                </button>

                <a
                  href={activeArtwork.pngDataUrl}
                  download={`${activeArtwork.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'supersom-hd-image'}.png`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/30 bg-indigo-500/25 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-500/35 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {activeArtwork.quality} PNG</span>
                </a>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#050816] p-3">
              <img
                src={activeArtwork.pngDataUrl}
                alt={activeArtwork.title}
                referrerPolicy="no-referrer"
                className="mx-auto max-h-[540px] w-auto rounded-xl object-contain"
              />
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              {activeArtwork.summary}
            </p>

            {gallery.length > 1 && (
              <div className="pt-2">
                <div className="mb-2 text-xs font-medium text-slate-400">
                  Recent HD creations ({gallery.length})
                </div>
                <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6">
                  {gallery.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`overflow-hidden rounded-xl border transition-all ${
                        item.id === activeArtwork.id
                          ? 'border-sky-400 ring-1 ring-sky-400/60'
                          : 'border-indigo-400/15 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={item.pngDataUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
