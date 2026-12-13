import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';

interface MarkdownContentProps {
  content: string;
}

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const raw = String(children ?? '').replace(/\n$/, '');
  const match = /language-(\w+)/.exec(className || '');
  const lang = match?.[1] ?? 'code';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-indigo-400/20 bg-[#070B1E]">
      <div className="flex items-center justify-between border-b border-indigo-400/15 bg-[#0D1330] px-3.5 py-2 text-xs text-slate-400">
        <span className="font-mono lowercase">{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-indigo-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-indigo-300" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="fita-scroll overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-slate-200">
        <code>{raw}</code>
      </pre>
    </div>
  );
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  return (
    <div className="text-[15px] leading-[1.7] tracking-[0.01em] text-slate-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-5 mb-2.5 font-display text-xl font-semibold text-white first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 mb-2 font-display text-lg font-semibold text-white first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3.5 mb-1.5 font-display text-base font-semibold text-indigo-100 first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="mb-3 last:mb-0 whitespace-pre-wrap break-words">
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="mb-3 list-disc space-y-1.5 pl-5 marker:text-indigo-400 last:mb-0">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 list-decimal space-y-1.5 pl-5 marker:text-indigo-300 last:mb-0">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="pl-1">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-white">{children}</strong>
          ),
          a: ({ href, children }) => {
            const safeHref = (() => {
              if (!href) return null;
              try {
                const parsed = new URL(href.trim(), 'https://supersom.invalid');
                if (
                  parsed.protocol === 'https:' ||
                  parsed.protocol === 'http:' ||
                  parsed.protocol === 'mailto:'
                ) {
                  return href.trim();
                }
              } catch {
                // Invalid URL
              }
              return null;
            })();
            if (!safeHref) {
              return <span className="text-slate-300">{children}</span>;
            }
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-300 underline decoration-indigo-400/50 underline-offset-3 transition-colors hover:text-indigo-200 hover:decoration-indigo-300"
              >
                {children}
              </a>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="my-3 rounded-xl border border-indigo-400/20 bg-[#0D1330]/75 px-4 py-3 text-slate-200">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-4 border-indigo-400/15" />,
          table: ({ children }) => (
            <div className="fita-scroll my-3 overflow-x-auto rounded-xl border border-indigo-400/20 bg-[#0A0F28]">
              <table className="w-full border-collapse text-left text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-indigo-400/20 bg-[#11193D] text-xs font-semibold text-indigo-100">
              {children}
            </thead>
          ),
          th: ({ children }) => <th className="px-3.5 py-2.5">{children}</th>,
          td: ({ children }) => (
            <td className="border-t border-indigo-400/10 px-3.5 py-2.5 text-slate-200">
              {children}
            </td>
          ),
          code: ({ className, children, ...props }) => {
            const isBlock =
              Boolean(className) || String(children ?? '').includes('\n');
            if (!isBlock) {
              return (
                <code
                  className="rounded-md border border-indigo-400/20 bg-[#12193B] px-1.5 py-0.5 font-mono text-[13px] text-indigo-200"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return <CodeBlock className={className}>{children}</CodeBlock>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
