import {
  Compass,
  Code2,
  Film,
  Image as ImageIcon,
  Mic,
  Music,
  Sparkles,
  Brain,
  GraduationCap,
  PenTool,
} from 'lucide-react';
import type { WorkspaceMode } from '../types/chat';

interface ExploreStudioProps {
  onSelectMode: (mode: WorkspaceMode) => void;
  onOpenVoiceMode: () => void;
  onSelectStarter: (prompt: string) => void;
}

export function ExploreStudio({
  onSelectMode,
  onOpenVoiceMode,
  onSelectStarter,
}: ExploreStudioProps) {
  const features = [
    {
      title: 'Universal Song Maker',
      category: '30s Free · Longer Paid',
      icon: Music,
      color: 'from-indigo-600 to-purple-600',
      description: 'Create 30-second songs & music tracks free in all voices and languages. Unlock 60s–120s songs with Pro.',
      actionText: 'Open Song Maker',
      action: () => onSelectMode('music'),
    },
    {
      title: 'Live Voice Chat',
      category: 'Conversational AI',
      icon: Mic,
      color: 'from-blue-600 to-indigo-600',
      description: 'Speak in real-time in Urdu, Hindi, English, or any language with natural male/female voices.',
      actionText: 'Start Voice Mode',
      action: () => onOpenVoiceMode(),
    },
    {
      title: 'Pro HD Image & Photo Studio',
      category: '100% Free · HD / 2K / 4K',
      icon: ImageIcon,
      color: 'from-sky-600 to-blue-600',
      description: 'Generate unlimited HD/2K/4K artwork and enhance photos with AI — completely free for all users.',
      actionText: 'Launch Pro Image Studio',
      action: () => onSelectMode('image'),
    },
    {
      title: 'AI Video Director',
      category: '5s Free · Longer Paid',
      icon: Film,
      color: 'from-violet-600 to-indigo-600',
      description: 'Create 5-second motion graphics videos with voiceover for free. Unlock 10s–30s long videos with Pro.',
      actionText: 'Open Video Maker',
      action: () => onSelectMode('video'),
    },
    {
      title: 'Coding Helper & Projects',
      category: 'Software Engineering',
      icon: Code2,
      color: 'from-emerald-600 to-teal-600',
      description: 'Architect full applications, debug complex runtime errors, and generate production files.',
      actionText: 'Open Code Helper',
      action: () => onSelectMode('code'),
    },
    {
      title: 'Deep Thinker & STEM Tutor',
      category: 'Cognitive Reasoning',
      icon: Brain,
      color: 'from-amber-600 to-orange-600',
      description: 'Tackle astrophysics, higher mathematics, philosophy, and system architecture step-by-step.',
      actionText: 'Ask Super SOM in Chat',
      action: () => {
        onSelectMode('chat');
        onSelectStarter('Explain the nature of quantum entanglement and black hole information paradox step-by-step with intuitive analogies.');
      },
    },
  ];

  return (
    <div className="fita-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-300">
            <Compass className="h-4 w-4" />
            <span>Explore Super SOM Universe</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
            Explore All AI Studios
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Discover all creative and intelligent capabilities built into Super SOM by Saad Osman Mughal.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="group flex flex-col justify-between rounded-3xl border border-indigo-400/20 bg-[#0D132E]/90 p-5 sm:p-6 transition-all hover:border-indigo-400/40 hover:bg-[#121A3D]"
              >
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${feat.color} text-white shadow-md`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-indigo-300 uppercase tracking-wider">
                        {feat.category}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {feat.title}
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300 mb-4">
                    {feat.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-indigo-400/10">
                  <button
                    type="button"
                    onClick={feat.action}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 group-hover:text-white transition-colors"
                  >
                    <span>{feat.actionText}</span>
                    <span>→</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
