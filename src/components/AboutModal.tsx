import { Award, Mail, Shield, Sparkles, X } from 'lucide-react';
import { FitaOrb } from './FitaOrb';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPrivacyPolicy: () => void;
}

export function AboutModal({
  isOpen,
  onClose,
  onOpenPrivacyPolicy,
}: AboutModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030510]/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto fita-scroll rounded-3xl border border-indigo-400/30 bg-[#0A0E27] p-6 shadow-2xl shadow-indigo-950/80 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-indigo-400/15">
          <div className="flex items-center gap-3">
            <FitaOrb size={36} />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                About Super SOM
              </h2>
              <p className="text-xs text-indigo-300">
                Super Saad Osman Mughal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-indigo-500/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 space-y-5 text-sm text-slate-300">
          <div className="rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#12183C] to-[#1A1440] p-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/25 text-indigo-200 mb-2">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="font-display text-lg font-semibold text-white">
              Super SOM v1.0
            </h3>
            <p className="mt-1 text-xs text-indigo-200 font-medium">
              Made By: Saad Osman Mughal · Saad Osman Mughal ka apna AI dost
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-indigo-400/15 bg-[#080C22] p-3">
              <div className="text-slate-400">Made By</div>
              <div className="mt-1 font-semibold text-white">Saad Osman Mughal</div>
            </div>
            <div className="rounded-xl border border-indigo-400/15 bg-[#080C22] p-3">
              <div className="text-slate-400">Full Form</div>
              <div className="mt-1 font-semibold text-white">Super Saad Osman Mughal</div>
            </div>
          </div>

          <div className="space-y-2 text-xs text-slate-400 leading-relaxed">
            <p>
              Super SOM (Super Saad Osman Mughal — Saad Osman Mughal ka apna AI dost) is the ultimate all-in-one multilingual AI assistant, featuring real working two-way live voice chat, multilingual translation, AI coding helper, HD image studio, video maker, and universal music composer.
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t border-indigo-400/15">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrivacyPolicy();
              }}
              className="flex h-10 w-full items-center justify-between rounded-xl border border-indigo-400/20 bg-[#0E1433] px-4 text-xs font-medium text-slate-200 transition-colors hover:border-indigo-400/40 hover:text-white"
            >
              <span className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-indigo-300" />
                <span>Privacy Policy & Security</span>
              </span>
              <span>→</span>
            </button>

            <div className="flex h-10 w-full items-center justify-between rounded-xl border border-indigo-400/20 bg-[#0E1433] px-4 text-xs font-medium text-slate-200">
              <span className="flex items-center gap-2">
                <Award className="h-4 w-4 text-indigo-300" />
                <span>Terms of Service</span>
              </span>
              <span className="text-slate-400">Standard V1.0</span>
            </div>

            <div className="flex h-10 w-full items-center justify-between rounded-xl border border-indigo-400/20 bg-[#0E1433] px-4 text-xs font-medium text-slate-200">
              <span className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-indigo-300" />
                <span>Support & Contact</span>
              </span>
              <span className="text-indigo-300">support@supersom.ai</span>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-indigo-400/15 text-center">
          <p className="text-[11px] text-slate-400 font-medium">
            Copyright © 2026 Super SOM (Saad Osman Mughal). All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
