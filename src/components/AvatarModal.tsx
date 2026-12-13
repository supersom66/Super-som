import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Send,
  Sparkles,
  UserCircle2,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { svgToPngDataUrl } from '../lib/imageRenderer';
import type { ChatImage } from '../types/chat';

interface AvatarModalProps {
  isOpen: boolean;
  languagePreference: string;
  onClose: () => void;
  onAttachAvatar: (image: ChatImage) => void;
}

const AVATAR_STYLES = [
  { label: '3D Avatar', style: '3D Isometric' },
  { label: 'Anime', style: 'Anime & Fantasy' },
  { label: 'Neon Cyber', style: 'Digital Neon' },
  { label: 'Studio Portrait', style: 'Ultra Photoreal' },
  { label: 'Luxury Gold', style: 'Luxury Gold & Glass' },
  { label: 'Minimal', style: 'Minimalist Poster' },
];

const AVATAR_PRESETS = [
  'Friendly futuristic tech creator wearing sleek glowing glasses',
  'Cosmic space explorer helmet reflecting glowing nebulae and stars',
  'Stylized anime hero portrait with electric blue aura',
  'Minimalist luxury gold & obsidian geometric profile emblem',
];

export function AvatarModal({
  isOpen,
  languagePreference,
  onClose,
  onAttachAvatar,
}: AvatarModalProps) {
  const [prompt, setPrompt] = useState(AVATAR_PRESETS[0]);
  const [selectedStyle, setSelectedStyle] = useState(AVATAR_STYLES[0].style);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedAvatar, setGeneratedAvatar] = useState<ChatImage | null>(null);

  if (!isOpen) return null;

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    setError(null);
    setIsGenerating(true);

    try {
      const fullPrompt = `Centered square profile avatar portrait: ${prompt.trim()}`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch('/api/image/create', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: fullPrompt,
          style: selectedStyle,
          aspectRatio: '1:1',
          quality: '2K',
          languagePreference,
        }),
      });
      const data = (await res.json()) as {
        svg?: string;
        width?: number;
        height?: number;
        error?: string;
      };
      if (!res.ok || !data.svg) {
        throw new Error(data.error || 'Unable to generate avatar.');
      }
      const { pngDataUrl, base64 } = await svgToPngDataUrl(
        data.svg,
        data.width || 1024,
        data.height || 1024
      );
      setGeneratedAvatar({
        mimeType: 'image/png',
        data: base64,
        previewUrl: pngDataUrl,
        name: `supersom-avatar-${Date.now()}.png`,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create avatar right now.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030510]/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supersom-avatar-title"
    >
      <div className="fita-scroll max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-indigo-400/25 bg-[#0A0F26] p-5 shadow-2xl shadow-indigo-950/80 sm:p-6">
        <div className="flex items-center justify-between border-b border-indigo-400/15 pb-4">
          <div className="flex items-center gap-2.5">
            <UserCircle2 className="h-5 w-5 text-violet-300" />
            <div>
              <h2 id="supersom-avatar-title" className="font-display text-lg font-semibold text-white">
                Create AI Avatar
              </h2>
              <p className="text-xs text-slate-400">
                100% Free HD profile avatar ready to attach to chat or download
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close avatar creator"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-indigo-500/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="mt-4 space-y-4">
          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-300">
              Avatar Style
            </div>
            <div className="grid grid-cols-3 gap-2">
              {AVATAR_STYLES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setSelectedStyle(item.style)}
                  className={`h-9 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                    selectedStyle === item.style
                      ? 'border-violet-400 bg-violet-500/25 text-white'
                      : 'border-indigo-400/20 bg-[#0E1433] text-slate-300 hover:border-indigo-400/45 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="supersom-avatar-prompt"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Describe your Avatar
            </label>
            <textarea
              id="supersom-avatar-prompt"
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe appearance, colors, outfit, or theme..."
              className="w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#0E1433] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400/50 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {AVATAR_PRESETS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(preset)}
                  className="rounded-lg border border-indigo-400/15 bg-[#0E1433]/80 px-2.5 py-1 text-[11px] text-slate-300 hover:border-indigo-400/40 hover:text-white"
                >
                  Preset {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-950/35 px-3 py-2 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating HD Avatar...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generate Avatar</span>
              </>
            )}
          </button>
        </form>

        {generatedAvatar && (
          <div className="mt-5 flex flex-col items-center gap-4 rounded-2xl border border-indigo-400/20 bg-[#0D1330]/85 p-4 sm:flex-row">
            <img
              src={generatedAvatar.previewUrl}
              alt="Generated Super SOM Avatar"
              referrerPolicy="no-referrer"
              className="h-32 w-32 shrink-0 rounded-2xl border border-indigo-400/30 object-cover"
            />
            <div className="flex flex-1 flex-col gap-2.5 text-center sm:text-left">
              <div className="text-sm font-semibold text-white">
                Your HD Avatar is Ready
              </div>
              <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={() => {
                    onAttachAvatar(generatedAvatar);
                    onClose();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Attach to Chat</span>
                </button>
                <a
                  href={generatedAvatar.previewUrl}
                  download={generatedAvatar.name || 'supersom-avatar.png'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#080C22] px-3.5 text-xs font-medium text-slate-200 hover:border-indigo-400/50 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
