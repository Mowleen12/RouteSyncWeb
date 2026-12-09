import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { AppUser } from '../../types/routesync';

export function AdminLoginPage() {
  const { navigate, setSession, bootstrapStatus, refreshBootstrapStatus, showToast } = useApp();
  const [email, setEmail] = useState('vikram.mehta@sharda.ac.in');
  const [name, setName] = useState('Vikram Mehta');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isFirstRunSetup = bootstrapStatus.needsSetup;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      const endpoint = isFirstRunSetup ? '/api/auth/claim-admin' : '/api/auth/login';
      const payload = isFirstRunSetup ? { email, name, password } : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const responseText = await res.text();
      let data: { error?: string; token?: string; user?: AppUser };
      try {
        data = JSON.parse(responseText) as typeof data;
      } catch {
        throw new Error(
          res.ok
            ? 'The sign-in service returned an unexpected response. Please try again later.'
            : `The sign-in service is unavailable (HTTP ${res.status}). Please try again later.`
        );
      }
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }
      if (!data.token || !data.user) {
        throw new Error('The sign-in service returned an incomplete response. Please try again later.');
      }
      setSuccessMsg('Credentials verified for Sharda University. Redirecting to Overview...');
      setSession(data.token, data.user);
      await refreshBootstrapStatus();
      showToast('success', `Signed in as ${data.user.name}`);
      navigate('/overview');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-warm-ivory text-graphite font-body antialiased">
      {/* Left Panel: Urban Motion Transport Visual (Graphite) */}
      <aside className="lg:col-span-6 bg-graphite text-on-graphite p-8 lg:p-12 flex flex-col justify-between min-h-[360px] lg:min-h-screen relative overflow-hidden">
        <header className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-electric-lime flex items-center justify-center text-on-electric-lime">
              <span className="material-symbols-outlined text-2xl" aria-hidden="true">alt_route</span>
            </div>
            <div>
              <span className="font-headline text-headline-sm text-on-graphite tracking-tight block">RouteSync</span>
              <span className="font-label text-label-sm text-sidebar-muted block">Your Journey. Connected.</span>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full border border-sidebar-hover bg-graphite-hover font-label text-label-sm text-electric-lime">
            Admin Platform
          </span>
        </header>

        {/* Architectural Transit Network Graphic */}
        <div className="my-10 relative z-10 flex flex-col gap-8">
          <div className="border border-sidebar-hover rounded-lg bg-graphite-hover/60 p-6">
            <div className="flex items-center justify-between mb-4">
              <span className="font-label text-label-md text-sidebar-muted">LIVE CORRIDOR PREVIEW</span>
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-graphite text-electric-lime font-label text-label-sm">
                <span className="w-2 h-2 rounded-full bg-electric-lime" aria-hidden="true" />
                42 Vehicles Active
              </span>
            </div>

            <svg viewBox="0 0 480 220" className="w-full h-48" role="img" aria-label="Minimal institutional transit route diagram">
              <line x1="0" y1="55" x2="480" y2="55" stroke="#2E3130" strokeWidth="1" />
              <line x1="0" y1="110" x2="480" y2="110" stroke="#2E3130" strokeWidth="1" />
              <line x1="0" y1="165" x2="480" y2="165" stroke="#2E3130" strokeWidth="1" />
              <line x1="120" y1="0" x2="120" y2="220" stroke="#2E3130" strokeWidth="1" />
              <line x1="240" y1="0" x2="240" y2="220" stroke="#2E3130" strokeWidth="1" />
              <line x1="360" y1="0" x2="360" y2="220" stroke="#2E3130" strokeWidth="1" />

              <path d="M 40 165 L 150 165 L 220 95 L 430 95" fill="none" stroke="#58605A" strokeWidth="2.5" strokeDasharray="5 5" />
              <path d="M 48 145 L 140 145 L 210 68 L 350 68 L 424 125" fill="none" stroke="#D4F36A" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />

              <circle cx="48" cy="145" r="6" fill="#171A19" stroke="#D4F36A" strokeWidth="2.5" />
              <circle cx="210" cy="68" r="6" fill="#171A19" stroke="#D4F36A" strokeWidth="2.5" />
              <circle cx="350" cy="68" r="7" fill="#D4F36A" />
              <circle cx="424" cy="125" r="6" fill="#171A19" stroke="#FFFFFF" strokeWidth="2.5" />

              <text x="48" y="172" fill="#A9ACAA" fontFamily="DM Sans, sans-serif" fontSize="11">Sector 18</text>
              <text x="176" y="50" fill="#A9ACAA" fontFamily="DM Sans, sans-serif" fontSize="11">Botanical Garden</text>
              <text x="318" y="48" fill="#D4F36A" fontFamily="Sora, sans-serif" fontWeight="600" fontSize="11">DL 3C AB 1234</text>
              <text x="355" y="150" fill="#FFFFFF" fontFamily="DM Sans, sans-serif" fontSize="11">University Campus</text>
            </svg>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-sidebar-hover mt-2">
              <div>
                <span className="font-label text-label-sm text-sidebar-muted block">On-Time Rate</span>
                <span className="font-stat text-headline-sm text-on-graphite tabular-nums">96.4%</span>
              </div>
              <div>
                <span className="font-label text-label-sm text-sidebar-muted block">Verified Boarding</span>
                <span className="font-stat text-headline-sm text-on-graphite tabular-nums">1,842</span>
              </div>
              <div>
                <span className="font-label text-label-sm text-sidebar-muted block">Active Routes</span>
                <span className="font-stat text-headline-sm text-electric-lime tabular-nums">18</span>
              </div>
            </div>
          </div>

          <div className="max-w-lg">
            <h1 className="font-display text-display-lg text-on-graphite text-balance mb-3">
              Centralised institutional fleet command.
            </h1>
            <p className="font-body text-body-lg text-sidebar-muted text-pretty">
              Coordinate daily campus routes, live GPS telemetry, driver verification, and student attendance from one connected workspace.
            </p>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-sidebar-hover text-sidebar-muted relative z-10">
          <span className="font-body text-body-sm">Connected with RouteSync Mobile App v4.2</span>
          <span className="font-label text-label-sm">
            {bootstrapStatus.supabaseConnected ? `Supabase Sync: ${bootstrapStatus.supabaseHost}` : 'Multi-Campus Enterprise Ready'}
          </span>
        </footer>
      </aside>

      {/* Right Panel: Login Form (Warm Ivory + Pure White Card) */}
      <main className="lg:col-span-6 bg-warm-ivory p-6 sm:p-12 flex items-center justify-center">
        <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-8">
          <div className="mb-7">
            <span className="font-label text-label-md text-sage-text block mb-2">
              {isFirstRunSetup ? 'INITIAL WORKSPACE SETUP' : 'ADMINISTRATOR SIGN IN'}
            </span>
            <h2 className="font-headline text-headline-lg text-graphite mb-2">
              {isFirstRunSetup ? 'Claim Super Admin access' : 'Welcome back'}
            </h2>
            <p className="font-body text-body-md text-sage-text">
              {isFirstRunSetup
                ? 'Choose your administrator password (min. 8 characters) to initialize Sharda University Console.'
                : 'Sign in with your institution credentials to access your fleet operations console.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {isFirstRunSetup && (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Administrator name</span>
                <div className="relative flex items-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-sage-text text-lg absolute left-3.5 pointer-events-none">person</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white font-body text-body-md text-graphite placeholder:text-sage-text focus:border-graphite focus:ring-1 focus:ring-graphite outline-none"
                  />
                </div>
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-graphite">Work email</span>
              <div className="relative flex items-center">
                <span aria-hidden="true" className="material-symbols-outlined text-sage-text text-lg absolute left-3.5 pointer-events-none">mail</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@institution.edu"
                  inputMode="email"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white font-body text-body-md text-graphite placeholder:text-sage-text focus:border-graphite focus:ring-1 focus:ring-graphite outline-none"
                />
              </div>
            </label>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="font-label text-label-md text-graphite">
                  {isFirstRunSetup ? 'Create password' : 'Password'}
                </label>
                {!isFirstRunSetup && (
                  <button
                    type="button"
                    onClick={() => navigate('/forgot-password')}
                    className="font-label text-label-md text-graphite underline underline-offset-4 hover:text-sage-text cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <span aria-hidden="true" className="material-symbols-outlined text-sage-text text-lg absolute left-3.5 pointer-events-none">lock</span>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isFirstRunSetup ? 'Minimum 8 characters' : 'Enter your password'}
                  autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
                  required
                  className="w-full pl-10 pr-11 py-2.5 rounded-md border border-border-grey bg-pure-white font-body text-body-md text-graphite placeholder:text-sage-text focus:border-graphite focus:ring-1 focus:ring-graphite outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 text-sage-text hover:text-graphite p-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepSignedIn}
                  onChange={(e) => setKeepSignedIn(e.target.checked)}
                  className="rounded border-border-grey text-graphite focus:ring-graphite"
                />
                <span className="font-body text-body-sm text-graphite">Keep me signed in on this workstation</span>
              </label>
            </div>

            <div className="p-3.5 rounded-md bg-warm-ivory border border-border-grey flex items-start gap-3">
              <span className="material-symbols-outlined text-graphite text-lg mt-0.5" aria-hidden="true">verified_user</span>
              <div>
                <span className="font-label text-label-sm text-graphite block">Role-Based Access Control</span>
                <span className="font-body text-body-sm text-sage-text">
                  Modules adapt automatically for Super Admin, Transport Admin, and Operations Staff.
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-electric-lime text-on-electric-lime font-label text-label-lg border border-graphite/10 hover:bg-lime-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-graphite transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>{submitting ? 'Verifying...' : isFirstRunSetup ? 'Claim Admin & Sign In' : 'Sign In to Console'}</span>
              <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span>
            </button>

            {errorMsg && (
              <div className="p-3 rounded-md bg-coral-surface text-coral-text font-body text-body-sm flex items-center gap-2" role="alert">
                <span className="material-symbols-outlined text-lg" aria-hidden="true">error</span>
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-md bg-success-surface text-success-text font-body text-body-sm flex items-center gap-2" role="status">
                <span className="material-symbols-outlined text-lg" aria-hidden="true">check_circle</span>
                <span>{successMsg}</span>
              </div>
            )}
          </form>

          <div className="mt-8 pt-6 border-t border-border-grey flex flex-wrap items-center justify-between gap-3">
            <span className="font-body text-body-sm text-sage-text">New institution?</span>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="font-label text-label-md text-graphite hover:underline underline-offset-4 cursor-pointer"
            >
              Register your institution
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
