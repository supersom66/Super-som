import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  connectGoogleDrive,
  getGoogleDriveAccessToken,
  setGoogleDriveAccessToken,
} from '../firebase';
import type { ChatAttachment, ChatImage } from '../types/chat';

interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
}

interface DrivePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttachImage: (image: ChatImage) => void;
  onAttachFile: (attachment: ChatAttachment) => void;
}

function formatBytes(raw?: string): string {
  const bytes = Number(raw || 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Google Doc';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function DrivePickerModal({
  isOpen,
  onClose,
  onAttachImage,
  onAttachFile,
}: DrivePickerModalProps) {
  const [token, setToken] = useState<string | null>(() =>
    getGoogleDriveAccessToken()
  );
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = useCallback(
    async (accessToken: string, queryText: string) => {
      setIsLoading(true);
      setError(null);
      try {
        const cleanQuery = queryText.trim().replace(/'/g, "\\'");
        const qParts = ["trashed = false", "mimeType != 'application/vnd.google-apps.folder'"];
        if (cleanQuery) {
          qParts.push(`name contains '${cleanQuery}'`);
        }
        const params = new URLSearchParams({
          pageSize: '25',
          orderBy: 'modifiedTime desc',
          fields: 'files(id,name,mimeType,size,modifiedTime)',
          q: qParts.join(' and '),
        });
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );

        if (res.status === 401 || res.status === 403) {
          setGoogleDriveAccessToken(null);
          setToken(null);
          setFiles([]);
          setError('Please connect your Google Drive account to browse your files.');
          return;
        }
        if (!res.ok) {
          throw new Error(`Could not list Drive files (${res.status}).`);
        }
        const data = (await res.json()) as { files?: DriveFileItem[] };
        setFiles(Array.isArray(data.files) ? data.files : []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch files from Google Drive.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!isOpen) return;
    const current = getGoogleDriveAccessToken();
    setToken(current);
    setError(null);
    if (current) {
      void loadFiles(current, '');
    }
  }, [isOpen, loadFiles]);

  if (!isOpen) return null;

  const handleConnect = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setError(null);
    try {
      const nextToken = await connectGoogleDrive();
      setToken(nextToken);
      await loadFiles(nextToken, searchQuery);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google Drive sign-in was cancelled or blocked.'
      );
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSelectFile = async (file: DriveFileItem) => {
    if (!token || downloadingId) return;
    setDownloadingId(file.id);
    setError(null);

    try {
      const isGoogleDoc = file.mimeType === 'application/vnd.google-apps.document';
      const isGoogleSheet =
        file.mimeType === 'application/vnd.google-apps.spreadsheet';
      const isGoogleSlides =
        file.mimeType === 'application/vnd.google-apps.presentation';

      if (isGoogleDoc || isGoogleSheet || isGoogleSlides) {
        const exportMime = isGoogleSheet ? 'text/csv' : 'text/plain';
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
            file.id
          )}/export?mimeType=${encodeURIComponent(exportMime)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.ok) {
          throw new Error('Unable to export Google Workspace document.');
        }
        const text = await res.text();
        onAttachFile({
          name: file.name,
          mimeType: exportMime,
          sizeLabel: `${Math.max(1, Math.round(text.length / 1024))} KB`,
          textContent: text.slice(0, 60000),
          source: 'drive',
        });
        onClose();
        return;
      }

      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          file.id
        )}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        throw new Error('Unable to download file from Google Drive.');
      }

      if (file.mimeType.startsWith('image/')) {
        const buf = await res.arrayBuffer();
        const b64 = arrayBufferToBase64(buf);
        onAttachImage({
          mimeType: file.mimeType,
          data: b64,
          previewUrl: `data:${file.mimeType};base64,${b64}`,
          name: file.name,
        });
        onClose();
        return;
      }

      if (file.mimeType === 'application/pdf') {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 8 * 1024 * 1024) {
          throw new Error('PDF file is larger than 8 MB.');
        }
        const b64 = arrayBufferToBase64(buf);
        onAttachFile({
          name: file.name,
          mimeType: 'application/pdf',
          sizeLabel: formatBytes(file.size),
          base64Data: b64,
          source: 'drive',
        });
        onClose();
        return;
      }

      const text = await res.text();
      onAttachFile({
        name: file.name,
        mimeType: file.mimeType || 'text/plain',
        sizeLabel: formatBytes(file.size),
        textContent: text.slice(0, 60000),
        source: 'drive',
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not import selected file from Drive.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030510]/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supersom-drive-title"
    >
      <div className="flex max-h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-indigo-400/25 bg-[#0A0F26] shadow-2xl shadow-indigo-950/80">
        <div className="flex items-center justify-between gap-4 border-b border-indigo-400/15 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/25 bg-[#0F173B]">
              <HardDrive className="h-5 w-5 text-sky-300" />
            </div>
            <div>
              <h2 id="supersom-drive-title" className="font-display text-lg font-semibold text-white">
                Google Drive
              </h2>
              <p className="text-xs text-slate-400">
                Attach docs, sheets, PDFs, or images directly from your Drive
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive picker"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-indigo-500/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="fita-scroll flex-1 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {!token ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-indigo-400/20 bg-[#0E1433]/85 px-6 py-10 text-center">
              <FolderOpen className="mb-3 h-10 w-10 text-sky-300" />
              <h3 className="font-display text-base font-semibold text-white">
                Connect your Google Drive
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300">
                Grant read-only access so Super SOM can list your files and attach the
                ones you choose into chat.
              </p>

              <button
                type="button"
                onClick={handleConnect}
                disabled={isConnecting}
                className="mt-6 inline-flex h-11 items-center justify-center gap-3 rounded-xl bg-white px-5 text-sm font-semibold text-slate-900 shadow-md transition-colors hover:bg-slate-100 disabled:opacity-70"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 48 48"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>
                  {isConnecting ? 'Connecting...' : 'Sign in with Google'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadFiles(token, searchQuery);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search your Google Drive files..."
                    className="h-10 w-full rounded-xl border border-indigo-400/20 bg-[#0E1433] pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400/50 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>Search</span>
                </button>
              </form>

              {isLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
                  <span>Loading your Drive files...</span>
                </div>
              ) : files.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-indigo-400/20 px-4 py-10 text-center text-xs text-slate-400">
                  No matching files found in your Google Drive.
                </div>
              ) : (
                <div className="divide-y divide-indigo-400/10 rounded-2xl border border-indigo-400/15 bg-[#0D1330]/75">
                  {files.map((file) => {
                    const isImg = file.mimeType.startsWith('image/');
                    const isSheet = file.mimeType.includes('spreadsheet');
                    const isBusy = downloadingId === file.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => void handleSelectFile(file)}
                        disabled={Boolean(downloadingId)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-indigo-500/15 disabled:opacity-60"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {isImg ? (
                            <FileImage className="h-4 w-4 shrink-0 text-sky-300" />
                          ) : isSheet ? (
                            <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-300" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0 text-indigo-300" />
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-white">
                              {file.name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400">
                              <span>{formatBytes(file.size)}</span>
                              {file.modifiedTime && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatShortDate(file.modifiedTime)}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-indigo-300">
                          {isBusy ? 'Attaching...' : 'Attach'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
