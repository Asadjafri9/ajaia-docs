import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileUp,
  Layers,
  Loader2,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import type { User } from '../types';

interface DemoMeta {
  badge: string;
  context: string;
}

const DEMO_META: Record<string, DemoMeta> = {
  'alice@ajaia.io': { badge: 'Owner', context: 'Product Lead' },
  'bob@ajaia.io': { badge: 'Editor', context: 'Engineering' },
  'claire@ajaia.io': { badge: 'Viewer', context: 'Design' },
  'david@ajaia.io': { badge: 'Clean', context: 'Operations' },
};

const FALLBACK_DEMO_USERS: Array<User & DemoMeta> = [
  {
    id: 'demo-alice',
    email: 'alice@ajaia.io',
    name: 'Alice Chen',
    avatar_color: '#1A1918',
    badge: 'Owner',
    context: 'Product Lead',
  },
  {
    id: 'demo-bob',
    email: 'bob@ajaia.io',
    name: 'Bob Martinez',
    avatar_color: '#C45335',
    badge: 'Editor',
    context: 'Engineering',
  },
  {
    id: 'demo-claire',
    email: 'claire@ajaia.io',
    name: 'Claire Patel',
    avatar_color: '#3D6354',
    badge: 'Viewer',
    context: 'Design',
  },
  {
    id: 'demo-david',
    email: 'david@ajaia.io',
    name: 'David Kim',
    avatar_color: '#7A6352',
    badge: 'Clean',
    context: 'Operations',
  },
];

const CAPABILITIES = [
  {
    step: '01',
    icon: Layers,
    title: 'Rich-Text Editor',
    description:
      'Calm TipTap writing canvas with headings, inline formatting, lists, quotes, and debounced autosave.',
  },
  {
    step: '02',
    icon: FileUp,
    title: 'Smart File Import',
    description:
      'Convert .txt, .md, and .docx files straight into clean, structured documents ready for editing.',
  },
  {
    step: '03',
    icon: Share2,
    title: 'Role-Based Sharing',
    description:
      'Clear separation between My Documents and Shared with me with Owner, Editor, and View-only roles.',
  },
  {
    step: '04',
    icon: Download,
    title: 'Live Sync & Export',
    description:
      'Sub-100ms WebSocket collaboration, online presence indicators, and one-click Markdown or PDF export.',
  },
];

export function LoginModal() {
  const { workspaceUsers, authProviders, login, signUp, signIn, isSwitching, authError } =
    useAuth();
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [customEmail, setCustomEmail] = useState('');
  const [customName, setCustomName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [selectedDemoEmail, setSelectedDemoEmail] = useState<string>(
    'alice@ajaia.io'
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const loginPanelRef = useRef<HTMLDivElement | null>(null);

  const demoList = workspaceUsers.filter(
    (u) => !u.auth_provider || u.auth_provider === 'demo'
  );

  const demoAccounts =
    demoList.length > 0
      ? demoList.slice(0, 4).map((u) => {
          const meta = DEMO_META[u.email.toLowerCase()] || {
            badge: 'Member',
            context: 'Workspace',
          };
          return {
            ...u,
            badge: meta.badge,
            context: meta.context,
          };
        })
      : FALLBACK_DEMO_USERS;

  async function handleDemoLogin(email: string) {
    setLocalError(null);
    setGoogleNotice(null);
    setSelectedDemoEmail(email);
    setPendingEmail(email);
    try {
      await login(email);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setPendingEmail(null);
    }
  }

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setGoogleNotice(null);
    const trimmedEmail = customEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (authMode === 'signup') {
      if (!customName.trim()) {
        setLocalError('Please enter your display name.');
        return;
      }
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }
    } else if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    setLocalError(null);
    setPendingEmail(trimmedEmail);
    try {
      if (authMode === 'signup') {
        await signUp(trimmedEmail, customName.trim(), password);
      } else {
        await signIn(trimmedEmail, password);
      }
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : authMode === 'signup'
            ? 'Account creation failed'
            : 'Sign in failed'
      );
    } finally {
      setPendingEmail(null);
    }
  }

  function handleGoogleLogin() {
    setLocalError(null);
    setGoogleNotice(null);
    if (authProviders.google_enabled && authProviders.supabase_url) {
      const redirectTo = encodeURIComponent(window.location.origin);
      window.location.assign(
        `${authProviders.supabase_url}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`
      );
      return;
    }
    setGoogleNotice(
      'Google OAuth is wired to Supabase Auth, but Google Client ID/Secret has not been enabled in Supabase Dashboard → Authentication → Providers → Google yet. Use Create account, Sign in, or the 1-click Demo Accounts above.'
    );
  }

  function focusLoginPanel(mode: 'signin' | 'signup' = 'signin') {
    setAuthMode(mode);
    setLocalError(null);
    setGoogleNotice(null);
    loginPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      emailInputRef.current?.focus();
    }, 250);
  }

  const errorMessage = localError || authError;

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1918] relative overflow-x-hidden">
      {/* Subtle Paper Dot-Grid Texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[640px] bg-paper-dots opacity-[0.03] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />

      {/* Sticky Navigation Bar */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#E3DFD6] bg-[#F7F5F0]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display text-[15px] font-semibold tracking-tight text-[#1A1918]">
              Ajaia Docs
            </span>
            <span className="hidden sm:inline-flex items-center rounded-full border border-[#E3DFD6] bg-[#EFECE4] px-2.5 py-0.5 text-[11px] font-medium text-[#57534E]">
              Team Workspace
            </span>
          </div>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]"
          >
            <a
              href="#features"
              className="nav-hairline hover:text-[#1A1918] transition-colors"
            >
              Features
            </a>
            <a
              href="#preview"
              className="nav-hairline hover:text-[#1A1918] transition-colors"
            >
              Workspace Preview
            </a>
            <a
              href="#login"
              className="nav-hairline hover:text-[#1A1918] transition-colors"
            >
              Demo Accounts
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => focusLoginPanel('signin')}
              className="hidden sm:inline-flex items-center rounded-lg border border-[#D0C9BC] bg-transparent px-4 py-2 text-sm font-medium text-[#1A1918] hover:bg-[#EFECE4] transition-colors cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              disabled={isSwitching}
              onClick={() => void handleDemoLogin('alice@ajaia.io')}
              className="group inline-flex items-center gap-1.5 rounded-lg bg-[#1A1918] px-4 py-2 text-sm font-medium text-[#FCFBF8] hover:bg-[#2E2B29] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>Launch Demo</span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-7xl px-4 pt-8 pb-20 sm:px-6 lg:px-8 lg:pt-10">
        {/* Hero 12-Column Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pb-14 lg:pb-20">
          {/* Left Column: Editorial Value Proposition */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#357A5E] animate-pulse" />
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#57534E]">
                Built for product &amp; engineering teams
              </span>
            </div>

            <div className="space-y-4">
              <h1 className="font-display text-[clamp(2.45rem,4.3vw,3.75rem)] font-bold leading-[1.07] tracking-[-0.035em] text-[#1A1918]">
                Write, import, and{' '}
                <br className="hidden lg:inline" />
                <span className="whitespace-nowrap">share team&nbsp;docs</span>{' '}
                <br className="hidden lg:inline" />
                <span className="font-editorial italic font-normal text-[#C45335] underline decoration-[#C45335]/30 decoration-[1.5px] underline-offset-[6px] whitespace-nowrap">
                  without the bloat.
                </span>
              </h1>
              <p className="text-[16px] sm:text-[17px] leading-[1.6] text-[#57534E] max-w-[54ch] text-pretty">
                Ajaia Docs pairs a calm rich-text editor with instant{' '}
                <code className="font-mono text-[13px] text-[#1A1918] bg-[#EFECE4] border border-[#DDD7CB] px-1.5 py-0.5 rounded-md shadow-[0_1px_0_#D0C9BC]">
                  .docx
                </code>
                ,{' '}
                <code className="font-mono text-[13px] text-[#1A1918] bg-[#EFECE4] border border-[#DDD7CB] px-1.5 py-0.5 rounded-md shadow-[0_1px_0_#D0C9BC]">
                  .md
                </code>
                , and{' '}
                <code className="font-mono text-[13px] text-[#1A1918] bg-[#EFECE4] border border-[#DDD7CB] px-1.5 py-0.5 rounded-md shadow-[0_1px_0_#D0C9BC]">
                  .txt
                </code>{' '}
                imports, PostgreSQL persistence, and clear owner vs. shared
                access controls.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isSwitching}
                onClick={() => void handleDemoLogin('alice@ajaia.io')}
                className="group inline-flex items-center gap-2 rounded-xl bg-[#C45335] px-6 py-3 text-sm font-medium text-[#FCFBF8] shadow-[0_1px_2px_rgba(26,25,24,0.12),inset_0_1px_0_rgba(255,255,255,0.15)] hover:bg-[#A94328] disabled:opacity-60 transition-all cursor-pointer"
              >
                <span>Enter Workspace as Alice</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
              <a
                href="#preview"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D8D2C6] bg-[#FCFBF8] px-6 py-3 text-sm font-medium text-[#1A1918] hover:bg-[#EFECE4] transition-colors"
              >
                See How It Works
              </a>
            </div>

            {/* Clean Hairline Capability Strip */}
            <div className="pt-2 flex flex-wrap items-center gap-y-2 text-[13px] text-[#57534E]">
              <div className="flex items-center gap-2 pr-4">
                <CheckCircle2
                  className="h-[15px] w-[15px] text-[#57534E] shrink-0"
                  strokeWidth={1.5}
                />
                <span>Debounced autosave</span>
              </div>
              <span
                aria-hidden="true"
                className="hidden sm:inline-block h-4 w-px bg-[#E3DFD6]"
              />
              <div className="flex items-center gap-2 sm:px-4 pr-4">
                <ShieldCheck
                  className="h-[15px] w-[15px] text-[#57534E] shrink-0"
                  strokeWidth={1.5}
                />
                <span>Owner · Editor · Viewer</span>
              </div>
              <span
                aria-hidden="true"
                className="hidden sm:inline-block h-4 w-px bg-[#E3DFD6]"
              />
              <div className="flex items-center gap-2 sm:pl-4">
                <RefreshCw
                  className="h-[15px] w-[15px] text-[#57534E] shrink-0"
                  strokeWidth={1.5}
                />
                <span>1-click account switch</span>
              </div>
            </div>
          </div>

          {/* Right Column: Elevated Sign-In & Demo Switcher Card */}
          <div
            id="login"
            ref={loginPanelRef}
            className="lg:col-span-6 w-full rounded-2xl border border-[#E3DFD6] bg-[#FCFBF8] p-6 shadow-[0_1px_2px_rgba(26,25,24,0.04),0_12px_32px_-8px_rgba(26,25,24,0.07)]"
          >
            {/* Card Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E3DFD6]">
              <div>
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#1A1918]">
                  Sign in to Ajaia Docs
                </h2>
                <p className="text-[13.5px] text-[#57534E] mt-0.5">
                  Pick a seeded teammate to test sharing or sign in with email
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE0D6] bg-[#EAF2EE] px-2.5 py-1 text-xs font-medium text-[#2B644D] shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-[#357A5E] animate-pulse" />
                Live DB
              </span>
            </div>

            <div className="pt-4 space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#C45335]/30 bg-[#F9EBE6] px-4 py-2.5 text-xs font-medium text-[#A94328]"
                >
                  {errorMessage}
                </div>
              )}

              {/* One-Click Demo Accounts */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8A837A]">
                    One-Click Demo Accounts
                  </h3>
                  <span className="text-xs text-[#8A837A]">
                    Switch anytime inside the app
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {demoAccounts.map((account) => {
                    const isPending =
                      pendingEmail === account.email && isSwitching;
                    const isSelected =
                      selectedDemoEmail.toLowerCase() ===
                      account.email.toLowerCase();

                    return (
                      <button
                        key={account.email}
                        type="button"
                        disabled={isSwitching}
                        onMouseEnter={() => setSelectedDemoEmail(account.email)}
                        onFocus={() => setSelectedDemoEmail(account.email)}
                        onClick={() => void handleDemoLogin(account.email)}
                        className={`group rounded-xl border p-3.5 text-left transition-all duration-200 disabled:opacity-60 cursor-pointer ${
                          isSelected
                            ? 'border-[#C45335]/50 bg-[#F9EBE6]/40 ring-1 ring-[#C45335]/15'
                            : 'border-[#E3DFD6] bg-[#FCFBF8] hover:border-[#C8C0B2] hover:bg-[#F7F5F0] hover:-translate-y-[1px]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              name={account.name}
                              color={account.avatar_color}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="text-[14px] font-semibold leading-tight text-[#1A1918] truncate">
                                {account.name}
                              </div>
                              <div className="font-mono text-[11.5px] leading-tight text-[#8A837A] mt-0.5 truncate">
                                {account.email}
                              </div>
                            </div>
                          </div>
                          {isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C45335] shrink-0" />
                          ) : (
                            <ArrowRight
                              className={`h-3.5 w-3.5 shrink-0 transition-all duration-200 ${
                                isSelected
                                  ? 'text-[#C45335] opacity-100'
                                  : 'text-[#57534E] opacity-40 group-hover:opacity-100 group-hover:translate-x-0.5'
                              }`}
                            />
                          )}
                        </div>

                        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#EFECE4]">
                          <span className="text-[12px] text-[#57534E]">
                            {account.context}
                          </span>
                          <span className="font-mono text-[10.5px] bg-[#EFECE4] text-[#57534E] px-1.5 py-0.5 rounded shrink-0">
                            {account.badge}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hairline Divider */}
              <div className="relative my-3.5">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-[#E3DFD6]" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-[#FCFBF8] px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-[#8A837A]">
                    Or continue with your account
                  </span>
                </div>
              </div>

              {/* Continue with Google */}
              <button
                type="button"
                disabled={isSwitching}
                onClick={handleGoogleLogin}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#D8D2C6] bg-[#FCFBF8] hover:bg-[#EFECE4] px-4 py-2.5 text-sm font-medium text-[#1A1918] transition-colors disabled:opacity-60 cursor-pointer"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.08.72-2.46 1.15-4.225 1.15-3.25 0-6.005-2.19-6.99-5.14H1.01v3.14C3.025 21.14 7.19 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.01 14a7.17 7.17 0 0 1 0-4.56V6.3H1.01a11.99 11.99 0 0 0 0 10.84L5.01 14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.86c1.795 0 3.405.62 4.675 1.83l3.5-3.5C18.075 1.19 15.295 0 12 0 7.19 0 3.025 2.86 1.01 7l4 3.14c.985-2.95 3.74-5.28 6.99-5.28Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              {googleNotice && (
                <div
                  role="status"
                  className="rounded-xl border border-[#D8D2C6] bg-[#F7F5F0] px-3.5 py-2.5 text-xs text-[#57534E] leading-relaxed"
                >
                  {googleNotice}
                </div>
              )}

              {/* Sign in / Create account Tabs */}
              <div
                role="tablist"
                aria-label="Email authentication mode"
                className="grid grid-cols-2 gap-1 rounded-xl bg-[#EFECE4] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signin'}
                  onClick={() => {
                    setAuthMode('signin');
                    setLocalError(null);
                    setGoogleNotice(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    authMode === 'signin'
                      ? 'bg-[#FCFBF8] text-[#1A1918] shadow-[0_1px_2px_rgba(26,25,24,0.06)]'
                      : 'text-[#57534E] hover:text-[#1A1918]'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signup'}
                  onClick={() => {
                    setAuthMode('signup');
                    setLocalError(null);
                    setGoogleNotice(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-[#FCFBF8] text-[#1A1918] shadow-[0_1px_2px_rgba(26,25,24,0.06)]'
                      : 'text-[#57534E] hover:text-[#1A1918]'
                  }`}
                >
                  Create account
                </button>
              </div>

              {/* Email + Password Auth Form */}
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="login-name"
                      className="block text-[12.5px] font-medium text-[#1A1918] mb-1"
                    >
                      Display Name
                    </label>
                    <input
                      id="login-name"
                      type="text"
                      required
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0]/60 px-3.5 py-2 text-sm text-[#1A1918] placeholder:text-[#8A837A] focus:border-[#C45335] focus:bg-[#FCFBF8] focus:outline-none focus:ring-4 focus:ring-[#C45335]/15 transition-all"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-[12.5px] font-medium text-[#1A1918] mb-1"
                    >
                      Work Email
                    </label>
                    <input
                      ref={emailInputRef}
                      id="login-email"
                      type="email"
                      required
                      value={customEmail}
                      onChange={(e) => setCustomEmail(e.target.value)}
                      placeholder="you@ajaia.io"
                      className="w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0]/60 px-3.5 py-2 text-sm text-[#1A1918] placeholder:text-[#8A837A] focus:border-[#C45335] focus:bg-[#FCFBF8] focus:outline-none focus:ring-4 focus:ring-[#C45335]/15 transition-all"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-[12.5px] font-medium text-[#1A1918] mb-1"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={authMode === 'signup' ? 6 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          authMode === 'signup'
                            ? 'Min 6 characters'
                            : 'Enter password'
                        }
                        className="w-full rounded-xl border border-[#D8D2C6] bg-[#F7F5F0]/60 pl-3.5 pr-9 py-2 text-sm text-[#1A1918] placeholder:text-[#8A837A] focus:border-[#C45335] focus:bg-[#FCFBF8] focus:outline-none focus:ring-4 focus:ring-[#C45335]/15 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A837A] hover:text-[#1A1918] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isSwitching}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-[#FCFBF8] disabled:opacity-60 transition-colors cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-[#C45335] hover:bg-[#A94328]'
                      : 'bg-[#1A1918] hover:bg-[#2E2B29]'
                  }`}
                >
                  {isSwitching && pendingEmail === customEmail.trim() && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {authMode === 'signup'
                    ? 'Create Account'
                    : 'Sign in to Workspace'}
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Core Capabilities Section */}
        <section id="features" className="pt-4 pb-20 border-t border-[#E3DFD6]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-12 mb-10">
            <div className="space-y-2">
              <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#C45335]">
                01 · Core Capabilities
              </div>
              <h2 className="font-display text-[clamp(1.85rem,3vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.03em] text-[#1A1918] max-w-2xl">
                Everything teams need to collaborate on shared work
              </h2>
            </div>
            <p className="font-mono text-xs text-[#8A837A]">
              React · TypeScript · TipTap · FastAPI · Supabase PostgreSQL
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="group rounded-2xl border border-[#E3DFD6] bg-[#FCFBF8] p-6 transition-all duration-200 hover:border-[#D0C9BC] hover:-translate-y-[1px]"
                >
                  <div className="flex items-center justify-between">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E3DFD6] bg-[#EFECE4] text-[#1A1918] group-hover:border-[#C45335]/30 group-hover:bg-[#F9EBE6] group-hover:text-[#C45335] transition-colors">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                    </div>
                    <span className="font-mono text-[11px] text-[#8A837A]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[#1A1918] mt-5">
                    {item.title}
                  </h3>
                  <p className="text-[14px] leading-[1.6] text-[#57534E] mt-2">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Dark Editorial Workspace Preview */}
        <section id="preview" className="pt-2">
          <div className="rounded-3xl border border-[#33302D] bg-[#1A1918] text-[#FCFBF8] p-6 sm:p-10 lg:p-12 shadow-[0_20px_50px_-15px_rgba(26,25,24,0.28)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-5 space-y-5">
                <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#C45335]">
                  02 · Interactive Workspace Preview
                </div>
                <h2 className="font-display text-[clamp(1.85rem,3vw,2.55rem)] font-bold leading-[1.12] tracking-[-0.03em] text-[#FCFBF8]">
                  Built for clarity{' '}
                  <span className="font-editorial italic font-normal text-[#E89B84]">
                    from first draft to team handoff.
                  </span>
                </h2>
                <p className="text-[15px] leading-[1.6] text-[#C7C1B7] max-w-[44ch]">
                  Test the full sharing lifecycle in seconds: edit{' '}
                  <strong className="font-semibold text-[#FCFBF8]">
                    Q3 Product Roadmap
                  </strong>{' '}
                  as Alice or Bob, then switch to Claire to inspect view-only
                  enforcement.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    disabled={isSwitching}
                    onClick={() => void handleDemoLogin('bob@ajaia.io')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#C45335] px-4 py-2.5 text-xs font-medium text-[#FCFBF8] hover:bg-[#A94328] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    Try as Bob (Editor)
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isSwitching}
                    onClick={() => void handleDemoLogin('claire@ajaia.io')}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#33302D] bg-[#242220] px-4 py-2.5 text-xs font-medium text-[#EAE6DF] hover:bg-[#2F2C29] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    Try as Claire (View-only)
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-2xl border border-[#33302D] bg-[#242220] p-4 shadow-2xl">
                  {/* Window Top Chrome */}
                  <div className="flex items-center justify-between border-b border-[#33302D] pb-3 mb-3.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#44403C]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#44403C]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#44403C]" />
                      <span className="ml-2 font-mono text-[11.5px] text-[#C7C1B7]">
                        Q3 Product Roadmap
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2B644D]/60 bg-[#2B644D]/20 px-2.5 py-0.5 text-[10.5px] font-medium text-[#A8D5C2]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#499C7A]" />
                        Live Sync · Saved
                      </span>
                      <div className="flex -space-x-1.5">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1A1918] border border-[#44403C] text-[9px] font-semibold text-[#FCFBF8]">
                          AC
                        </span>
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#C45335] border border-[#242220] text-[9px] font-semibold text-[#FCFBF8]">
                          BM
                        </span>
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#3D6354] border border-[#242220] text-[9px] font-semibold text-[#FCFBF8]">
                          CP
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Mock Workspace Body */}
                  <div className="grid grid-cols-12 gap-3 text-xs">
                    <div className="col-span-4 rounded-xl border border-[#33302D] bg-[#1A1918] p-3 space-y-2">
                      <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8A837A]">
                        My Documents
                      </div>
                      <div className="rounded-lg border border-[#C45335]/50 bg-[#C45335]/15 px-2.5 py-1.5 text-[#FCFBF8] font-medium truncate">
                        Q3 Product Roadmap
                      </div>
                      <div className="px-2.5 py-1 text-[#A8A29E] truncate">
                        Ajaia Launch Notes
                      </div>
                      <div className="pt-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#8A837A]">
                        Shared with me
                      </div>
                      <div className="px-2.5 py-1 text-[#D6D3CD] flex items-center justify-between gap-1.5">
                        <span className="truncate">Onboarding</span>
                        <span className="font-mono text-[9.5px] rounded bg-[#2A2724] border border-[#33302D] px-1.5 py-0.5 text-[#A8A29E]">
                          View
                        </span>
                      </div>
                    </div>

                    <div className="col-span-8 rounded-xl border border-[#E3DFD6] bg-[#FCFBF8] text-[#1A1918] p-4 sm:p-5 space-y-2.5">
                      <div className="font-display text-sm font-bold tracking-tight text-[#1A1918]">
                        Q3 Priorities &amp; Milestones
                      </div>
                      <div className="text-[12px] text-[#57534E] leading-relaxed">
                        Ship fast collaborative editing with clean Markdown &amp;
                        DOCX import, PostgreSQL persistence, and role-based
                        access.
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="font-mono rounded-md border border-[#E3DFD6] bg-[#EFECE4] px-2 py-0.5 text-[10px] text-[#57534E]">
                          Rich Text
                        </span>
                        <span className="font-mono rounded-md border border-[#C45335]/30 bg-[#F9EBE6] px-2 py-0.5 text-[10px] text-[#A94328]">
                          .docx Import
                        </span>
                        <span className="font-mono rounded-md border border-[#CBE0D6] bg-[#EAF2EE] px-2 py-0.5 text-[10px] text-[#2B644D]">
                          RBAC Sharing
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
