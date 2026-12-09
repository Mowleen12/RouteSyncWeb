import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { AppUser } from '../../types/routesync';

export function InstitutionRegistrationPage() {
  const { navigate, setSession, refreshBootstrapStatus, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'register' | 'invite'>('register');

  // Register Institution state
  const [institutionName, setInstitutionName] = useState('Sharda University');
  const [institutionType, setInstitutionType] = useState('University');
  const [email, setEmail] = useState('transport@sharda.ac.in');
  const [phone, setPhone] = useState('+91 120 457 0000');
  const [address, setAddress] = useState('Knowledge Park III, Greater Noida, UP');
  const [campusCount, setCampusCount] = useState(3);
  const [regPassword, setRegPassword] = useState('');

  // Invite Acceptance state
  const [invitePassword, setInvitePassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register',
          institutionName,
          institutionType,
          email,
          phone,
          address,
          campusCount,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      setSession(data.token, data.user as AppUser);
      await refreshBootstrapStatus();
      showToast('success', `${institutionName} registered. Complete guided setup.`);
      navigate('/setup');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'invite',
          email: 'vikram.mehta@sharda.ac.in',
          password: invitePassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Activation failed');
      setSession(data.token, data.user as AppUser);
      await refreshBootstrapStatus();
      showToast('success', 'Administrator invitation activated.');
      navigate('/overview');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invitation activation failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-warm-ivory text-graphite font-body antialiased">
      {/* Left Graphite Rail */}
      <aside className="lg:col-span-5 bg-graphite text-on-graphite p-8 lg:p-12 flex flex-col justify-between min-h-[280px] lg:min-h-screen">
        <header className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('/login')} className="flex items-center gap-3 text-left cursor-pointer">
            <div className="w-10 h-10 rounded-md bg-electric-lime flex items-center justify-center text-on-electric-lime">
              <span className="material-symbols-outlined text-2xl" aria-hidden="true">alt_route</span>
            </div>
            <div>
              <span className="font-headline text-headline-sm text-on-graphite block">RouteSync</span>
              <span className="font-label text-label-sm text-sidebar-muted block">Your Journey. Connected.</span>
            </div>
          </button>
        </header>

        <div className="my-10 flex flex-col gap-6">
          <h1 className="font-display text-display-lg text-on-graphite text-balance">
            Onboard your institution in minutes.
          </h1>
          <p className="font-body text-body-lg text-sidebar-muted">
            Built for multi-campus schools, colleges, universities, and corporate offices running daily shuttle operations.
          </p>
          <div className="p-5 rounded-lg border border-sidebar-hover bg-graphite-hover/60 flex flex-col gap-3">
            <span className="font-label text-label-sm text-electric-lime">INCLUDED IN ENTERPRISE</span>
            <ul className="flex flex-col gap-2 text-body-sm text-on-graphite">
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-electric-lime text-base" aria-hidden="true">check_circle</span>
                Multi-campus fleet &amp; route separation
              </li>
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-electric-lime text-base" aria-hidden="true">check_circle</span>
                Role-based access for Admins &amp; Staff
              </li>
              <li className="flex items-center gap-2">
                <span className="material-symbols-outlined text-electric-lime text-base" aria-hidden="true">check_circle</span>
                Live sync with Student &amp; Driver mobile apps
              </li>
            </ul>
          </div>
        </div>

        <footer className="pt-6 border-t border-sidebar-hover text-sidebar-muted flex items-center justify-between">
          <span className="font-body text-body-sm">Already registered?</span>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="font-label text-label-md text-electric-lime hover:underline underline-offset-4 cursor-pointer"
          >
            Sign in
          </button>
        </footer>
      </aside>

      {/* Right Registration & Invitation Form */}
      <main className="lg:col-span-7 bg-warm-ivory p-6 sm:p-12 flex items-center justify-center">
        <div className="w-full max-w-xl bg-pure-white border border-border-grey rounded-lg p-8 flex flex-col gap-6">
          <div className="flex items-center gap-2 p-1 rounded-md bg-warm-ivory border border-border-grey" role="tablist">
            <button
              type="button"
              onClick={() => { setActiveTab('register'); setErrorMsg(''); }}
              className={`flex-1 py-2 rounded-sm font-label text-label-sm cursor-pointer transition-colors ${
                activeTab === 'register' ? 'bg-graphite text-on-graphite' : 'text-sage-text hover:text-graphite'
              }`}
            >
              Register Institution
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('invite'); setErrorMsg(''); }}
              className={`flex-1 py-2 rounded-sm font-label text-label-sm cursor-pointer transition-colors ${
                activeTab === 'invite' ? 'bg-graphite text-on-graphite' : 'text-sage-text hover:text-graphite'
              }`}
            >
              Accept Admin Invitation
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-md bg-coral-surface text-coral-text font-body text-body-sm" role="alert">
              {errorMsg}
            </div>
          )}

          {activeTab === 'register' ? (
            <form onSubmit={handleRegisterSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <h2 className="font-headline text-headline-md text-graphite">Register your institution</h2>
                <p className="font-body text-body-sm text-sage-text">
                  Create a Super Admin workspace and launch the guided setup wizard.
                </p>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Institution name</span>
                <input
                  type="text"
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  required
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite outline-none focus:border-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Institution type</span>
                <select
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value)}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite bg-pure-white"
                >
                  <option>University</option>
                  <option>College</option>
                  <option>School</option>
                  <option>Corporate Office</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Official email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite outline-none focus:border-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Contact number</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite tabular-nums outline-none focus:border-graphite"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Address</span>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite outline-none focus:border-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Number of campuses</span>
                <input
                  type="number"
                  value={campusCount}
                  onChange={(e) => setCampusCount(Number(e.target.value))}
                  min={1}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite tabular-nums outline-none focus:border-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Admin password</span>
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  required
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite outline-none focus:border-graphite"
                />
              </label>
              <div className="sm:col-span-2 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-lg hover:bg-lime-tint cursor-pointer"
                >
                  <span>{submitting ? 'Creating Workspace...' : 'Submit Registration & Continue'}</span>
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleInviteSubmit} className="flex flex-col gap-4">
              <div>
                <h2 className="font-headline text-headline-md text-graphite">Accept administrator invitation</h2>
                <p className="font-body text-body-sm text-sage-text">
                  You have been invited to join <span className="font-medium text-graphite">Sharda University</span> as{' '}
                  <span className="font-medium text-graphite">Transport Administrator</span>.
                </p>
              </div>
              <div className="p-4 rounded-md bg-warm-ivory border border-border-grey flex items-center justify-between">
                <div>
                  <span className="font-label text-label-md text-graphite block">vikram.mehta@sharda.ac.in</span>
                  <span className="font-body text-body-sm text-sage-text">Scope: All Campuses · Invited by Super Admin</span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-success-surface text-success-text font-label text-label-sm">Verified</span>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Create account password</span>
                <input
                  type="password"
                  value={invitePassword}
                  onChange={(e) => setInvitePassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  required
                  className="px-3.5 py-2.5 rounded-md border border-border-grey text-body-md text-graphite outline-none focus:border-graphite"
                />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-lg hover:bg-lime-tint cursor-pointer"
              >
                <span>{submitting ? 'Activating...' : 'Activate Account & Enter Console'}</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
