import { useState, useEffect, type FormEvent } from 'react';
import { Check, Sparkles, Sliders, User, MessageSquare } from 'lucide-react';
import { CHAT_PERSONAS, type ChatPersonaId } from '../types/chat';

interface CustomizeStudioProps {
  languagePreference: string;
  persona: ChatPersonaId;
  onChangePersona: (persona: ChatPersonaId) => void;
}

const STORAGE_CUSTOM_INSTRUCTIONS = 'supersom_custom_instructions_v1';
const STORAGE_USER_CONTEXT = 'supersom_user_context_v1';

export function CustomizeStudio({
  languagePreference,
  persona,
  onChangePersona,
}: CustomizeStudioProps) {
  const [userContext, setUserContext] = useState(() => {
    try {
      return (
        localStorage.getItem(STORAGE_USER_CONTEXT) ||
        localStorage.getItem('pita_ai_user_context_v1') ||
        ''
      );
    } catch {
      return '';
    }
  });

  const [responseStyle, setResponseStyle] = useState(() => {
    try {
      return (
        localStorage.getItem(STORAGE_CUSTOM_INSTRUCTIONS) ||
        localStorage.getItem('pita_ai_custom_instructions_v1') ||
        ''
      );
    } catch {
      return '';
    }
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(STORAGE_USER_CONTEXT, userContext);
      localStorage.setItem(STORAGE_CUSTOM_INSTRUCTIONS, responseStyle);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch {
      // Ignore storage error
    }
  };

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-300">
            <Sliders className="h-4 w-4" />
            <span>Super SOM Customization</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
            Custom Instructions & Persona
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Personalize how Super SOM responds to you across all conversations and modes.
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {/* Active persona picker */}
          <div className="rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Sparkles className="h-4 w-4 text-indigo-300" />
              <span>Super SOM Default Intelligence Persona</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {CHAT_PERSONAS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChangePersona(p.id)}
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                    persona === p.id
                      ? 'border-indigo-400/60 bg-indigo-500/20 ring-1 ring-indigo-400/50'
                      : 'border-indigo-400/15 bg-[#070B1E] text-slate-300 hover:border-indigo-400/30'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white text-xs">{p.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{p.description}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* ChatGPT-style custom instructions */}
          <div className="rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6 space-y-5">
            <div>
              <label
                htmlFor="user-context"
                className="flex items-center gap-2 mb-2 text-xs font-semibold text-slate-200"
              >
                <User className="h-4 w-4 text-indigo-300" />
                <span>What would you like Super SOM to know about you to provide better responses?</span>
              </label>
              <textarea
                id="user-context"
                rows={4}
                value={userContext}
                onChange={(e) => setUserContext(e.target.value)}
                placeholder="e.g. Where are you based? What do you do for work? What are your subjects of interest or favorite tech stacks?"
                className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400/50 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="response-style"
                className="flex items-center gap-2 mb-2 text-xs font-semibold text-slate-200"
              >
                <MessageSquare className="h-4 w-4 text-indigo-300" />
                <span>How would you like Super SOM to respond?</span>
              </label>
              <textarea
                id="response-style"
                rows={4}
                value={responseStyle}
                onChange={(e) => setResponseStyle(e.target.value)}
                placeholder="e.g. How formal or casual should Super SOM be? How long or short should responses generally be? Prefer code snippets, bullet points, or deep explanations?"
                className="fita-scroll w-full resize-none rounded-2xl border border-indigo-400/20 bg-[#070B1E] px-4 py-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-400/50 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400">
                Language: <span className="text-indigo-300 font-medium">{languagePreference}</span>
              </span>

              <div className="flex items-center gap-3">
                {savedSuccess && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    <span>Saved!</span>
                  </span>
                )}
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-6 text-xs font-semibold text-white shadow-md hover:opacity-95"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Save Instructions</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
