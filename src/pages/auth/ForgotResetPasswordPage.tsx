import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';

export function ForgotResetPasswordPage() {
  const { navigate, showToast } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('vikram.mehta@sharda.ac.in');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [previewHint, setPreviewHint] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [updated, setUpdated] = useState(false);

  async function handleSendOtp() {
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send code');
      if (data.previewCode) {
        setPreviewHint(`Verification code: ${data.previewCode}`);
      }
      showToast('success', `Verification code sent to ${email}`);
      setStep(2);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send code');
    }
  }

  async function handleVerifyOtp() {
    setErrorMsg('');
    const code = digits.join('');
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid verification code');
      setStep(3);
    } catch (err: any) {
      setErrorMsg(err?.message || 'OTP verification failed');
    }
  }

  async function handleResetSubmit() {
    setErrorMsg('');
    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: digits.join(''), password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update password');
      setUpdated(true);
      showToast('success', 'Administrator password updated.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Password reset failed');
    }
  }

  function updateDigit(idx: number, val: string) {
    const clean = val.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-warm-ivory text-graphite font-body antialiased">
      {/* Left Panel: Urban Motion Security Visual (Graphite) */}
      <aside className="lg:col-span-5 bg-graphite text-on-graphite p-8 lg:p-12 flex flex-col justify-between min-h-[280px] lg:min-h-screen">
        <header className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('/login')} className="flex items-center gap-3 text-left cursor-pointer">
            <div className="w-10 h-10 rounded-md bg-electric-lime flex items-center justify-center text-on-electric-lime">
              <span className="material-symbols-outlined text-2xl" aria-hidden="true">alt_route</span>
            </div>
            <div>
              <span className="font-headline text-headline-sm text-on-graphite tracking-tight block">RouteSync</span>
              <span className="font-label text-label-sm text-sidebar-muted block">Your Journey. Connected.</span>
            </div>
          </button>
          <span className="px-3 py-1 rounded-full border border-sidebar-hover bg-graphite-hover font-label text-label-sm text-electric-lime">
            Account Recovery
          </span>
        </header>

        <div className="my-10 flex flex-col gap-6">
          <div className="p-6 rounded-lg border border-sidebar-hover bg-graphite-hover/60 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-md bg-graphite border border-sidebar-hover flex items-center justify-center text-electric-lime">
                <span className="material-symbols-outlined text-xl" aria-hidden="true">shield_lock</span>
              </span>
              <div>
                <span className="font-headline text-title-md text-on-graphite block">Zero-Trust Admin Recovery</span>
                <span className="font-body text-body-sm text-sidebar-muted">Protected by 6-digit OTP &amp; session audit</span>
              </div>
            </div>
            <ol className="flex flex-col gap-3 pt-3 border-t border-sidebar-hover">
              {[
                { num: 1, text: 'Verify work email address' },
                { num: 2, text: 'Enter 6-digit verification code' },
                { num: 3, text: 'Set new administrator password' },
              ].map((item) => (
                <li
                  key={item.num}
                  className={`flex items-center gap-3 font-label text-label-md ${
                    step === item.num ? 'text-electric-lime' : 'text-sidebar-muted'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-label-sm tabular-nums ${
                      step === item.num
                        ? 'bg-electric-lime text-on-electric-lime'
                        : 'border border-sidebar-muted'
                    }`}
                  >
                    {item.num}
                  </span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h1 className="font-headline text-headline-lg text-on-graphite mb-2">Restore console access safely.</h1>
            <p className="font-body text-body-md text-sidebar-muted">
              Active fleet operations continue uninterrupted while you verify your administrator credentials.
            </p>
          </div>
        </div>

        <footer className="pt-6 border-t border-sidebar-hover flex items-center justify-between text-sidebar-muted">
          <span className="font-body text-body-sm">Sharda University Transport Portal</span>
          <span className="font-label text-label-sm">SOC2 Audit Enabled</span>
        </footer>
      </aside>

      {/* Right Panel: Recovery Workflow */}
      <main className="lg:col-span-7 bg-warm-ivory p-6 sm:p-12 flex items-center justify-center">
        <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-8">
          <div className="flex items-center gap-2 mb-6 p-1 rounded-md bg-warm-ivory border border-border-grey" role="tablist">
            {[
              { id: 1 as const, label: '1. Email' },
              { id: 2 as const, label: '2. OTP Code' },
              { id: 3 as const, label: '3. New Password' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStep(t.id)}
                className={`flex-1 py-1.5 rounded-sm font-label text-label-sm cursor-pointer transition-colors ${
                  step === t.id ? 'bg-graphite text-on-graphite' : 'text-sage-text hover:text-graphite'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-md bg-coral-surface text-coral-text font-body text-body-sm" role="alert">
              {errorMsg}
            </div>
          )}

          {step === 1 && (
            <section className="flex flex-col gap-5">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 1 OF 3</span>
                <h2 className="font-headline text-headline-md text-graphite mb-1">Forgot your password?</h2>
                <p className="font-body text-body-md text-sage-text">
                  Enter your registered institution email and we will send a 6-digit verification code.
                </p>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Work email</span>
                <div className="relative flex items-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-sage-text text-lg absolute left-3.5 pointer-events-none">mail</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white font-body text-body-md text-graphite focus:border-graphite outline-none"
                  />
                </div>
              </label>
              <button
                type="button"
                onClick={handleSendOtp}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-electric-lime text-on-electric-lime font-label text-label-lg border border-graphite/10 hover:bg-lime-tint cursor-pointer"
              >
                <span>Send Verification Code</span>
                <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span>
              </button>
            </section>
          )}

          {step === 2 && (
            <section className="flex flex-col gap-5">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 2 OF 3</span>
                <h2 className="font-headline text-headline-md text-graphite mb-1">Enter verification code</h2>
                <p className="font-body text-body-md text-sage-text">
                  We sent a 6-digit code to <span className="font-medium text-graphite">{email}</span>.
                </p>
                {previewHint && (
                  <p className="mt-2 px-3 py-1.5 rounded-md bg-lime-tint border border-graphite/15 font-label text-label-sm text-graphite tabular-nums">
                    {previewHint}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit verification code">
                {digits.map((d, idx) => (
                  <input
                    key={idx}
                    type="text"
                    maxLength={1}
                    value={d}
                    onChange={(e) => updateDigit(idx, e.target.value)}
                    aria-label={`Digit ${idx + 1}`}
                    className="text-center py-3 rounded-md border border-graphite bg-pure-white font-stat text-headline-sm text-graphite tabular-nums focus:ring-1 focus:ring-graphite outline-none"
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleVerifyOtp}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-electric-lime text-on-electric-lime font-label text-label-lg border border-graphite/10 hover:bg-lime-tint cursor-pointer"
              >
                <span>Verify &amp; Continue</span>
                <span className="material-symbols-outlined text-lg" aria-hidden="true">check</span>
              </button>

              <div className="flex items-center justify-between text-body-sm">
                <span className="text-sage-text">Didn&apos;t receive the code?</span>
                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="font-label text-label-md text-graphite underline underline-offset-4 cursor-pointer"
                >
                  Resend OTP
                </button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="flex flex-col gap-5">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 3 OF 3</span>
                <h2 className="font-headline text-headline-md text-graphite mb-1">Set a new password</h2>
                <p className="font-body text-body-md text-sage-text">
                  Choose a strong password with at least 8 characters.
                </p>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">New password</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white font-body text-body-md text-graphite focus:border-graphite outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Confirm new password</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white font-body text-body-md text-graphite focus:border-graphite outline-none"
                />
              </label>
              <button
                type="button"
                onClick={handleResetSubmit}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-electric-lime text-on-electric-lime font-label text-label-lg border border-graphite/10 hover:bg-lime-tint cursor-pointer"
              >
                <span>Update Password</span>
              </button>

              {updated && (
                <div className="p-3.5 rounded-md bg-success-surface text-success-text font-body text-body-sm flex items-center gap-2" role="status">
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">check_circle</span>
                  <span>Password updated. You can now sign in to Sharda University Console.</span>
                </div>
              )}
            </section>
          )}

          <div className="mt-8 pt-5 border-t border-border-grey flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-1.5 font-label text-label-md text-graphite hover:underline underline-offset-4 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_back</span>
              <span>Back to Admin Login</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
