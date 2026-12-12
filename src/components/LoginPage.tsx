import { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { AlertCircle, Globe, Mic, ShieldCheck } from 'lucide-react';
import { auth, googleProvider, setGoogleDriveAccessToken } from '../firebase';
import { FitaOrb } from './FitaOrb';

export function LoginPage() {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setError(null);
    setIsSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setGoogleDriveAccessToken(credential.accessToken);
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in was cancelled. Please select your Gmail account to continue.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else {
        setError('Unable to sign in with Gmail right now. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="fita-canvas flex min-h-dvh w-full flex-col items-center justify-center px-4 py-10 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-indigo-400/20 bg-[#0C112B]/90 p-8 shadow-2xl shadow-indigo-950/60 backdrop-blur-md sm:p-10">
        <div className="flex flex-col items-center text-center">
          <FitaOrb size={80} className="mb-6" />

          <span className="font-display text-base font-bold tracking-[0.08em] text-indigo-300">
            Super SOM
          </span>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white text-balance">
            Sign in to Super SOM
          </h1>
          <p className="mt-1.5 text-xs font-medium tracking-wide text-indigo-200/90">
            Saad Osman Mughal ka apna AI dost
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Your all-in-one AI companion — sign in with Gmail for live voice
            chat, coding help, image, video &amp; music studios.
          </p>
        </div>

        <div className="mt-7 space-y-3 border-y border-indigo-400/15 py-5 text-sm text-slate-300">
          <div className="flex items-center gap-3">
            <Mic className="h-4 w-4 shrink-0 text-violet-300" />
            <span>Two-way voice input and spoken replies</span>
          </div>
          <div className="flex items-center gap-3">
            <Globe className="h-4 w-4 shrink-0 text-blue-300" />
            <span>Fluent in every world language</span>
          </div>
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-300" />
            <span>Private chat history tied to your Gmail account</span>
          </div>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-950/35 px-3.5 py-3 text-xs leading-relaxed text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-7">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isSigningIn}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 text-sm font-semibold text-slate-900 shadow-md shadow-indigo-950/50 transition-all hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-70"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 48 48"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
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
            <span className="whitespace-nowrap">
              {isSigningIn ? 'Signing in...' : 'Sign in with Gmail'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
