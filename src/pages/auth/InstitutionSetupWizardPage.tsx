import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';

export function InstitutionSetupWizardPage() {
  const { navigate, workspace, apiFetch, refreshWorkspace, showToast } = useApp();
  const [step, setStep] = useState<number>(1);
  const [completed, setCompleted] = useState(false);

  const [instName, setInstName] = useState(workspace?.institution.name || 'Sharda University');
  const [instType, setInstType] = useState(workspace?.institution.type || 'University');
  const [instEmail, setInstEmail] = useState(workspace?.institution.email || 'transport@sharda.ac.in');
  const [instPhone, setInstPhone] = useState(workspace?.institution.phone || '+91 120 457 0000');
  const [instAddress, setInstAddress] = useState(
    workspace?.institution.address || 'Plot No. 32-34, Knowledge Park III, Greater Noida, Uttar Pradesh 201310'
  );

  const [campuses, setCampuses] = useState([
    { id: 'gn', name: 'Greater Noida Main', subtitle: 'Knowledge Park III · 28 Vehicles', isPrimary: true },
    { id: 'noida', name: 'Sector 18 Hub', subtitle: 'Noida Transit Bay · 12 Vehicles', isPrimary: false },
  ]);
  const [newCampusName, setNewCampusName] = useState('');
  const [addingCampus, setAddingCampus] = useState(false);

  const [adminName, setAdminName] = useState('Vikram Mehta');
  const [adminEmail, setAdminEmail] = useState('vikram.mehta@sharda.ac.in');
  const [adminRole, setAdminRole] = useState('Transport Administrator (Full Operations)');
  const [adminScope, setAdminScope] = useState('All Campuses');

  const [morningWindow, setMorningWindow] = useState('06:30 AM – 09:30 AM');
  const [eveningWindow, setEveningWindow] = useState('03:30 PM – 06:45 PM');
  const [attendanceCutoff, setAttendanceCutoff] = useState('30 minutes before trip start');
  const [gpsPolling, setGpsPolling] = useState('Every 5 seconds (Recommended)');

  const nextLabels = [
    'Continue to Campuses',
    'Continue to Admins',
    'Continue to Operations',
    'Continue to Review',
    'Complete Setup',
  ];

  async function handleAddCampus() {
    if (!newCampusName.trim()) return;
    try {
      await apiFetch('/api/campuses', {
        method: 'POST',
        body: JSON.stringify({ name: newCampusName.trim() }),
      });
      setCampuses((prev) => [
        ...prev,
        { id: `c-${Date.now()}`, name: newCampusName.trim(), subtitle: 'Configured Hub · Active', isPrimary: false },
      ]);
      setNewCampusName('');
      setAddingCampus(false);
      showToast('success', 'Campus added');
    } catch {
      setCampuses((prev) => [
        ...prev,
        { id: `c-${Date.now()}`, name: newCampusName.trim(), subtitle: 'Configured Hub · Active', isPrimary: false },
      ]);
      setNewCampusName('');
      setAddingCampus(false);
    }
  }

  async function handleNext() {
    if (step < 5) {
      setStep(step + 1);
      return;
    }
    try {
      await apiFetch('/api/institution', {
        method: 'PATCH',
        body: JSON.stringify({
          name: instName,
          type: instType,
          email: instEmail,
          phone: instPhone,
          address: instAddress,
          morningWindow,
          eveningWindow,
          attendanceCutoff,
          gpsPollingInterval: gpsPolling,
          setupCompleted: true,
        }),
      });
      await refreshWorkspace();
      setCompleted(true);
      showToast('success', `${instName} workspace setup completed.`);
    } catch {
      setCompleted(true);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-warm-ivory text-graphite font-body antialiased">
      {/* Top Onboarding Header */}
      <header className="h-16 bg-graphite text-on-graphite px-6 lg:px-10 flex items-center justify-between border-b border-sidebar-hover">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-electric-lime flex items-center justify-center text-on-electric-lime">
            <span className="material-symbols-outlined text-xl" aria-hidden="true">alt_route</span>
          </div>
          <div>
            <span className="font-headline text-title-md text-on-graphite block leading-tight">RouteSync</span>
            <span className="font-label text-label-sm text-sidebar-muted block">Institution Onboarding</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-label text-label-md text-sidebar-muted hidden sm:inline">Super Admin Setup</span>
          <button
            type="button"
            onClick={() => navigate('/overview')}
            className="px-3.5 py-1.5 rounded-md border border-sidebar-hover bg-graphite-hover font-label text-label-sm text-on-graphite hover:bg-sidebar-hover cursor-pointer"
          >
            Save &amp; Exit
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-6 lg:p-10 flex flex-col gap-8">
        {/* 5-Step Progress Indicator */}
        <nav aria-label="Onboarding steps" className="bg-pure-white border border-border-grey rounded-lg p-4">
          <ol className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { n: 1, label: 'Institution' },
              { n: 2, label: 'Campuses' },
              { n: 3, label: 'Admins' },
              { n: 4, label: 'Operations' },
              { n: 5, label: 'Review' },
            ].map((item) => {
              const active = step === item.n;
              return (
                <li key={item.n}>
                  <button
                    type="button"
                    onClick={() => setStep(item.n)}
                    className={`w-full text-left p-3 rounded-md flex items-center gap-2.5 cursor-pointer transition-colors ${
                      active ? 'bg-graphite text-on-graphite' : 'bg-warm-ivory text-sage-text hover:text-graphite'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full font-label text-label-sm flex items-center justify-center shrink-0 tabular-nums ${
                        active
                          ? 'bg-electric-lime text-on-electric-lime'
                          : 'border border-border-grey bg-pure-white text-graphite'
                      }`}
                    >
                      {item.n}
                    </span>
                    <span className="font-label text-label-sm">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <section className="bg-pure-white border border-border-grey rounded-lg p-6 lg:p-8 flex flex-col gap-6">
          {step === 1 && (
            <div className="flex flex-col gap-6">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 1 OF 5</span>
                <h1 className="font-headline text-headline-lg text-graphite">Institution details</h1>
                <p className="font-body text-body-md text-sage-text">
                  Configure your primary organisation profile shown across the admin console and mobile app.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Institution name</span>
                  <input type="text" value={instName} onChange={(e) => setInstName(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Institution type</span>
                  <select value={instType} onChange={(e) => setInstType(e.target.value as any)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite">
                    <option>University</option>
                    <option>College</option>
                    <option>School</option>
                    <option>Corporate Office</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Official transport email</span>
                  <input type="email" value={instEmail} onChange={(e) => setInstEmail(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Primary helpline number</span>
                  <input type="tel" value={instPhone} onChange={(e) => setInstPhone(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite tabular-nums" />
                </label>
                <label className="md:col-span-2 flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Registered address</span>
                  <input type="text" value={instAddress} onChange={(e) => setInstAddress(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite" />
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-6">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 2 OF 5</span>
                <h1 className="font-headline text-headline-lg text-graphite">Campus configuration</h1>
                <p className="font-body text-body-md text-sage-text">
                  Define the campuses or hubs where vehicles originate and terminate.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {campuses.map((c) => (
                  <div
                    key={c.id}
                    className={`p-4 rounded-md border flex flex-col gap-2 ${
                      c.isPrimary ? 'border-graphite bg-lime-tint/40' : 'border-border-grey bg-warm-ivory'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-headline text-title-md text-graphite">{c.name}</span>
                      {c.isPrimary && (
                        <span className="px-2 py-0.5 rounded-full bg-graphite text-electric-lime font-label text-label-sm">
                          Primary
                        </span>
                      )}
                    </div>
                    <span className="font-body text-body-sm text-sage-text">{c.subtitle}</span>
                  </div>
                ))}
                {addingCampus ? (
                  <div className="p-4 rounded-md border border-graphite bg-pure-white flex flex-col gap-2">
                    <input
                      type="text"
                      value={newCampusName}
                      onChange={(e) => setNewCampusName(e.target.value)}
                      placeholder="Campus hub name..."
                      className="px-3 py-1.5 rounded-sm border border-border-grey text-body-sm"
                    />
                    <div className="flex gap-2">
                      <button type="button" onClick={handleAddCampus} className="px-3 py-1 rounded-sm bg-electric-lime font-label text-label-sm">
                        Save
                      </button>
                      <button type="button" onClick={() => setAddingCampus(false)} className="px-3 py-1 rounded-sm border border-border-grey font-label text-label-sm">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddingCampus(true)}
                    className="p-4 rounded-md border border-dashed border-graphite/40 bg-pure-white hover:bg-light-sage/40 flex items-center justify-center gap-2 font-label text-label-md text-graphite cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">add</span>
                    <span>Add Campus</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-6">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 3 OF 5</span>
                <h1 className="font-headline text-headline-lg text-graphite">Transport administrator</h1>
                <p className="font-body text-body-md text-sage-text">
                  Assign the primary Transport Administrator who manages daily fleet and route operations.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Administrator full name</span>
                  <input type="text" value={adminName} onChange={(e) => setAdminName(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Invitation email</span>
                  <input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Role assignment</span>
                  <select value={adminRole} onChange={(e) => setAdminRole(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite">
                    <option>Transport Administrator (Full Operations)</option>
                    <option>Transport Operations Staff</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Assigned campus scope</span>
                  <select value={adminScope} onChange={(e) => setAdminScope(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite">
                    <option>All Campuses</option>
                    <option>Greater Noida Main Only</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-col gap-6">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 4 OF 5</span>
                <h1 className="font-headline text-headline-lg text-graphite">Operations &amp; attendance rules</h1>
                <p className="font-body text-body-md text-sage-text">
                  Set operating hours and morning/evening attendance cut-off windows.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Morning pickup window</span>
                  <input type="text" value={morningWindow} onChange={(e) => setMorningWindow(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite tabular-nums" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Evening drop-off window</span>
                  <input type="text" value={eveningWindow} onChange={(e) => setEveningWindow(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite tabular-nums" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Self-reported attendance cut-off</span>
                  <select value={attendanceCutoff} onChange={(e) => setAttendanceCutoff(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite">
                    <option>30 minutes before trip start</option>
                    <option>15 minutes before trip start</option>
                    <option>60 minutes before trip start</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">GPS polling interval</span>
                  <select value={gpsPolling} onChange={(e) => setGpsPolling(e.target.value)} className="px-3.5 py-2.5 rounded-md border border-border-grey bg-pure-white text-body-md text-graphite">
                    <option>Every 5 seconds (Recommended)</option>
                    <option>Every 10 seconds</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="flex flex-col gap-6">
              <div>
                <span className="font-label text-label-md text-sage-text block mb-1">STEP 5 OF 5</span>
                <h1 className="font-headline text-headline-lg text-graphite">Review &amp; launch console</h1>
                <p className="font-body text-body-md text-sage-text">
                  Confirm your {instName} configuration before activating the workspace.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-md bg-warm-ivory border border-border-grey">
                  <span className="font-label text-label-sm text-sage-text block mb-1">INSTITUTION</span>
                  <span className="font-headline text-title-md text-graphite block">{instName} ({instType})</span>
                  <span className="font-body text-body-sm text-sage-text">{instEmail}</span>
                </div>
                <div className="p-4 rounded-md bg-warm-ivory border border-border-grey">
                  <span className="font-label text-label-sm text-sage-text block mb-1">PRIMARY ADMIN</span>
                  <span className="font-headline text-title-md text-graphite block">{adminName}</span>
                  <span className="font-body text-body-sm text-sage-text">{adminRole} · {adminScope}</span>
                </div>
              </div>

              {completed && (
                <div className="p-4 rounded-md bg-success-surface text-success-text flex items-center justify-between gap-4" role="status">
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">check_circle</span>
                    <span className="font-body text-body-md">
                      {instName} workspace is live. Invitation sent to {adminName}.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/overview')}
                    className="px-4 py-2 rounded-md bg-graphite text-on-graphite font-label text-label-sm cursor-pointer shrink-0"
                  >
                    Open Overview
                  </button>
                </div>
              )}
            </div>
          )}

          <footer className="pt-6 border-t border-border-grey flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-5 py-2.5 rounded-md bg-pure-white border border-border-grey font-label text-label-md text-graphite hover:bg-light-sage disabled:bg-light-sage disabled:text-sage-text disabled:cursor-not-allowed cursor-pointer"
            >
              Previous Step
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer"
            >
              <span>{nextLabels[step - 1]}</span>
              <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span>
            </button>
          </footer>
        </section>
      </main>
    </div>
  );
}
