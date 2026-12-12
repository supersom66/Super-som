import { Shield, X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ isOpen, onClose }: PrivacyPolicyModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030510]/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto fita-scroll rounded-3xl border border-indigo-400/30 bg-[#0A0E27] p-6 shadow-2xl shadow-indigo-950/80 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-indigo-400/15">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Super SOM Privacy Policy
              </h2>
              <p className="text-xs text-slate-400">
                Your Privacy, Security & Data Protection Guarantee
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy policy"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-indigo-500/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-300">
          <div>
            <h3 className="font-semibold text-white">1. Introduction & Commitment</h3>
            <p className="mt-1 text-xs text-slate-400">
              Welcome to Super SOM (Super Saad Osman Mughal — Saad Osman Mughal ka apna AI dost). We take your privacy and data security with the utmost seriousness. This Privacy Policy outlines how your personal data, chat history, voice interactions, and creative outputs are handled, secured, and protected.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-white">2. Secure Data Storage & Firebase</h3>
            <p className="mt-1 text-xs text-slate-400">
              Your conversations, preferences, and workspace records are securely stored in your private, encrypted database (Firebase Firestore). All data transmitted between your device and our servers is encrypted using industry-standard SSL/TLS protocols.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-white">3. API Key & Credential Safety</h3>
            <p className="mt-1 text-xs text-slate-400">
              All Gemini AI API keys and sensitive credentials are kept strictly server-side (`process.env.GEMINI_API_KEY`). They are never exposed to the client-side browser or third parties, ensuring maximum security against unauthorized access.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-white">4. Voice, Image, Video & Music Content</h3>
            <p className="mt-1 text-xs text-slate-400">
              When you use Super SOM AI voice chat, song maker, image maker, or video maker, your inputs are processed securely to generate your requested outputs. We do not sell, rent, or trade your personal creations or voice recordings to any third party.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-white">5. Your Control & Rights</h3>
            <p className="mt-1 text-xs text-slate-400">
              You maintain full control over your data. You can delete individual chat conversations, clear your history, or sign out of your account at any time. Signed-out sessions or local data can be cleared instantly from your browser storage.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-white">6. Contact & Updates</h3>
            <p className="mt-1 text-xs text-slate-400">
              If you have any questions or concerns regarding this Privacy Policy or your data security, you can reach out via your account settings. This policy is updated periodically to ensure continuous alignment with global privacy standards.
            </p>
          </div>
        </div>

        <div className="mt-8 flex items-center justify-end pt-4 border-t border-indigo-400/15">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-xs font-semibold text-white shadow-md hover:opacity-95"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
