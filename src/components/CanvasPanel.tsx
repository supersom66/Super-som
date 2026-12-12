import { useState } from 'react';
import { Check, Copy, Download, FileCode2, X } from 'lucide-react';

interface CanvasPanelProps {
  isOpen: boolean;
  title: string;
  content: string;
  onChangeTitle: (title: string) => void;
  onChangeContent: (content: string) => void;
  onClose: () => void;
}

export function CanvasPanel({
  isOpen,
  title,
  content,
  onChangeTitle,
  onChangeContent,
  onClose,
}: CanvasPanelProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = () => {
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'supersom-canvas';
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <aside
      aria-label="Super SOM Canvas editor"
      className="fixed inset-0 z-40 flex flex-col border-l border-indigo-400/20 bg-[#080D24] lg:static lg:z-auto lg:w-[44%] lg:max-w-[600px]"
    >
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-indigo-400/15 px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <FileCode2 className="h-4 w-4 shrink-0 text-cyan-300" />
          <input
            type="text"
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            aria-label="Canvas document title"
            className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-400/20 bg-[#0E1535] px-2.5 text-xs font-medium text-slate-200 hover:border-indigo-400/45 hover:text-white"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-400/20 bg-[#0E1535] px-2.5 text-xs font-medium text-slate-200 hover:border-indigo-400/45 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Canvas panel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-indigo-500/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-3.5">
        <textarea
          value={content}
          onChange={(e) => onChangeContent(e.target.value)}
          placeholder="Ask Super SOM in Canvas mode to draft articles, specs, essays, or full code here — or write and edit directly..."
          aria-label="Canvas editor content"
          className="fita-scroll h-full w-full flex-1 resize-none rounded-2xl border border-indigo-400/15 bg-[#050817] p-4 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-indigo-400/45 focus:outline-none"
        />
      </div>
    </aside>
  );
}
