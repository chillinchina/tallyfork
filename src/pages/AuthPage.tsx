import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Info,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { listAccounts, signIn, signUp, type AccountRecord } from '../lib/account';
import { RECIPES } from '../../shared/recipes';
import { INGREDIENTS } from '../../shared/catalog';
import { STORES } from '../../shared/stores';
import { Logo, Spinner, cx } from '../components/Ui';

type Mode = 'signup' | 'signin';

/** Returning visitors (an account already exists in this browser) land on Sign in. */
function initialMode(): Mode {
  try {
    return listAccounts().length > 0 ? 'signin' : 'signup';
  } catch {
    return 'signup';
  }
}

const RECIPE_TOTAL = RECIPES.length.toLocaleString('en-US');

const PERKS = [
  'A 7-day meal plan built around your budget, kitchen, and food rules',
  'A priced grocery list with real public prices and marked estimates',
  `${RECIPE_TOTAL} original recipes with photos, long step-by-step instructions, and timers`,
  'A plan you can share as a public link, no sign-in needed to view it',
];

export function AuthPage({
  onAuthenticated,
  initialMode: requestedMode,
  onBack,
}: {
  onAuthenticated: (account: AccountRecord) => void;
  /** Which tab to open on: "signup" or "signin". Defaults to the browser's usual choice. */
  initialMode?: Mode;
  /** When given, shows a link back to the public homepage. */
  onBack?: () => void;
}) {
  const [mode, setMode] = useState<Mode>(() => requestedMode ?? initialMode());
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Coming from the homepage moves focus into the card, so keyboard and screen-reader users land here.
  useEffect(() => {
    if (onBack) titleRef.current?.focus({ preventScroll: true });
  }, [onBack]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setPassword('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signup') {
        const account = await signUp({ name, email, password });
        onAuthenticated(account);
      } else {
        const account = await signIn(email, password);
        onAuthenticated(account);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-brand">
          {onBack ? (
            <button type="button" className="auth-back" onClick={onBack}>
              <ArrowLeft size={15} aria-hidden="true" />
              Back to home
            </button>
          ) : null}
          <Logo onDark />
          <p className="auth-tagline">Meal plans that add up.</p>
          <h1>
            Plan the week.
            <br />
            Price the list.
            <br />
            Cook it your way.
          </h1>
          <ul className="auth-perks">
            {PERKS.map((perk) => (
              <li key={perk}>
                <span className="auth-perk-icon" aria-hidden="true">
                  <Check size={13} strokeWidth={3} />
                </span>
                {perk}
              </li>
            ))}
          </ul>
          <p className="auth-brand-foot">
            <ShieldCheck size={15} aria-hidden="true" />
            No Kroger account or key. Prices come from public data, and estimates are always marked.
          </p>
        </aside>

        <section className="auth-card" aria-labelledby="auth-title">
          <div className="eyebrow">{mode === 'signup' ? 'Step 1 of 2 · Create your account' : 'Welcome back'}</div>
          <h2 id="auth-title" ref={titleRef} tabIndex={-1}>
            {mode === 'signup' ? 'Make your Tallyfork account' : 'Sign in to Tallyfork'}
          </h2>
          <p className="auth-sub">
            {mode === 'signup'
              ? 'Sign up first, then answer a short setup survey. Tallyfork uses your answers to build your plan and grocery list.'
              : 'Use the email and password you signed up with on this browser.'}
          </p>

          <div className="auth-tabs" role="tablist" aria-label="Account">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={cx('auth-tab', mode === 'signup' && 'is-active')}
              onClick={() => switchMode('signup')}
            >
              Create account
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={cx('auth-tab', mode === 'signin' && 'is-active')}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === 'signup' ? (
              <div className="auth-field">
                <label htmlFor="auth-name" className="field-label">
                  Your name
                </label>
                <div className="input-with-icon">
                  <User size={16} aria-hidden="true" />
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Alex"
                    autoComplete="name"
                    maxLength={60}
                    required
                  />
                </div>
              </div>
            ) : null}

            <div className="auth-field">
              <label htmlFor="auth-email" className="field-label">
                Email
              </label>
              <div className="input-with-icon">
                <Mail size={16} aria-hidden="true" />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  maxLength={120}
                  required
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-password" className="field-label">
                Password
              </label>
              <div className="input-with-icon">
                <Lock size={16} aria-hidden="true" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  className="auth-eye"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="inline-alert inline-alert--error auth-error" role="alert">
                {error}
              </div>
            ) : null}

            <button type="submit" className="btn btn--primary auth-submit" disabled={busy}>
              {busy ? <Spinner /> : mode === 'signup' ? <Sparkles size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
              {busy ? 'Checking…' : mode === 'signup' ? 'Create account and start setup' : 'Sign in'}
            </button>
          </form>

          <div className="auth-local-note" role="note">
            <Info size={17} aria-hidden="true" />
            <p>
              <strong>Your account stays in this browser.</strong> Tallyfork is a static site with no server account
              database. Your name, email, and a scrambled (hashed) form of your password are saved on this device only,
              and nothing is sent to us. Use the same browser to sign in again. Shared links still open for anyone
              without an account.
            </button>
            {error ? (
              <div className="inline-alert inline-alert--error auth-error" role="alert">
                {error}
              </div>
            ) : null}
          </p>
          </div>

          <p className="auth-switch">
            {mode === 'signup' ? (
              <>
                Already made an account here?{' '}
                <button type="button" className="inline-link link-btn" onClick={() => switchMode('signin')}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                New here?{' '}
                <button type="button" className="inline-link link-btn" onClick={() => switchMode('signup')}>
                  Create an account
                </button>
              </>
            )}
          </p>
          <p className="auth-foot-mini">
            <BookOpen size={13} aria-hidden="true" /> {RECIPE_TOTAL} recipes · {INGREDIENTS.length} tracked ingredients · {STORES.length} stores
          </p>
        </section>
      </div>
    </div>
  );
}
