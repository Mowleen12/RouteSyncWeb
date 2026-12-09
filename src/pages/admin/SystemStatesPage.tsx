import React, { useState } from 'react';
import { downloadCsv, useApp } from '../../context/AppContext';

export function SystemStatesPage() {
  const { navigate, logout, refreshWorkspace, showToast } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(true);

  return (
    <div className="min-h-screen bg-warm-ivory text-graphite font-body antialiased p-6 lg:p-10">
      <div className="max-w-6xl mx-auto flex flex-col gap-8">
        <header className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-border-grey">
          <div>
            <span className="font-label text-label-md text-sage-text block mb-1">ROUTESYNC URBAN MOTION</span>
            <h1 className="font-headline text-headline-lg text-graphite">
              System States, Empty Views &amp; Recovery Dialogs
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="px-4 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
            >
              Institution Settings
            </button>
            <button
              type="button"
              onClick={() => navigate('/overview')}
              className="px-4 py-2 rounded-md bg-graphite text-on-graphite font-label text-label-sm cursor-pointer"
            >
              Back to Overview
            </button>
          </div>
        </header>

        {/* Empty States & Loading Skeleton */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col items-start gap-3">
            <span className="w-10 h-10 rounded-md bg-light-sage flex items-center justify-center text-graphite">
              <span className="material-symbols-outlined">directions_bus</span>
            </span>
            <h2 className="font-headline text-title-md text-graphite">No active vehicles</h2>
            <p className="font-body text-body-sm text-sage-text">
              No vehicles are currently deployed on Greater Noida routes.
            </p>
            <button
              type="button"
              onClick={() => navigate('/schedules')}
              className="px-3.5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
            >
              Deploy Scheduled Fleet
            </button>
          </article>

          <article className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col items-start gap-3">
            <span className="w-10 h-10 rounded-md bg-coral-surface flex items-center justify-center text-coral-text">
              <span className="material-symbols-outlined">gps_off</span>
            </span>
            <h2 className="font-headline text-title-md text-graphite">GPS signal unavailable</h2>
            <p className="font-body text-body-sm text-sage-text">
              Telemetry lost for DL 1P C 8821. Last verified ping was 18 minutes ago.
            </p>
            <button
              type="button"
              onClick={() => navigate('/drivers')}
              className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
            >
              Contact Driver
            </button>
          </article>

          <article className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-3">
            <span className="font-label text-label-sm text-sage-text">LOADING SKELETON</span>
            <div className="h-5 w-2/3 rounded bg-light-sage animate-pulse" />
            <div className="h-4 w-full rounded bg-warm-ivory animate-pulse" />
            <div className="h-4 w-4/5 rounded bg-warm-ivory animate-pulse" />
          </article>
        </section>

        {/* Critical System Errors & Access States */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="bg-pure-white border border-coral/40 rounded-lg p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-coral-text">
              <span className="material-symbols-outlined">lock</span>
              <h2 className="font-headline text-title-md">Access denied (RBAC)</h2>
            </div>
            <p className="font-body text-body-sm text-sage-text">
              Operations Staff accounts cannot modify Institution Billing settings.
            </p>
            <button
              type="button"
              onClick={() => navigate('/overview')}
              className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite self-start hover:bg-light-sage cursor-pointer"
            >
              Return to Overview
            </button>
          </article>

          <article className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-graphite">
              <span className="material-symbols-outlined">wifi_off</span>
              <h2 className="font-headline text-title-md">Connection lost</h2>
            </div>
            <p className="font-body text-body-sm text-sage-text">
              Live fleet updates paused. Reconnecting to RouteSync telemetry server...
            </p>
            <button
              type="button"
              onClick={async () => {
                await refreshWorkspace();
                showToast('success', 'Telemetry connection verified');
              }}
              className="px-3.5 py-2 rounded-md bg-graphite text-on-graphite font-label text-label-sm self-start cursor-pointer"
            >
              Retry Connection
            </button>
          </article>

          <article className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-warning-text">
              <span className="material-symbols-outlined">timer_off</span>
              <h2 className="font-headline text-title-md">Session expired</h2>
            </div>
            <p className="font-body text-body-sm text-sage-text">
              For security, your administrator session timed out after 30 minutes.
            </p>
            <button
              type="button"
              onClick={logout}
              className="px-3.5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm self-start hover:bg-lime-tint cursor-pointer"
            >
              Sign In Again
            </button>
          </article>
        </section>

        {/* Confirmation Dialogs & Toasts */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <article className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h2 className="font-headline text-title-md text-graphite">Delete Confirmation Dialog</h2>
            {confirmOpen ? (
              <>
                <p className="font-body text-body-sm text-sage-text">
                  Remove stop <span className="font-medium text-graphite">Botanical Garden</span> from Route R-01? 14 assigned passengers will require reassignment.
                </p>
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmOpen(false);
                      showToast('warning', 'Stop removal cancelled');
                    }}
                    className="px-4 py-2 rounded-md border border-border-grey font-label text-label-sm text-graphite cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      showToast('error', 'Preview dialog · Manage stops inside Routes & Stops');
                      navigate('/routes');
                    }}
                    className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-sm cursor-pointer"
                  >
                    Remove Stop
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-sage-text">Confirmation dismissed.</span>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="px-3.5 py-1.5 rounded-md border border-border-grey font-label text-label-sm text-graphite cursor-pointer"
                >
                  Reset Preview
                </button>
              </div>
            )}
          </article>

          <div className="flex flex-col gap-3">
            <div className="p-4 rounded-md bg-success-surface text-success-text border border-border-grey flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined">check_circle</span>
                <span className="font-label text-label-md">Export successful · Sharda_Fleet_Report.csv</span>
              </div>
              <button
                type="button"
                onClick={() => showToast('success', 'Export successful · Sharda_Fleet_Report.csv')}
                className="font-label text-label-sm underline cursor-pointer"
              >
                Trigger
              </button>
            </div>
            <div className="p-4 rounded-md bg-coral-surface text-coral-text border border-coral/30 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined">error</span>
                <span className="font-label text-label-md">CSV import failed · Row 14 missing stop name</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'CSV_Import_Error_Log.csv',
                    ['Row', 'Field', 'Error'],
                    [['14', 'pickupStop', 'Missing stop name for passenger record']]
                  )
                }
                className="font-label text-label-sm underline cursor-pointer"
              >
                Download Log
              </button>
            </div>
            <div className="p-4 rounded-md bg-warning-surface text-warning-text border border-border-grey flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined">warning</span>
                <span className="font-label text-label-md">Unsaved changes on Route R-01</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  showToast('success', 'Route R-01 changes saved');
                  navigate('/routes');
                }}
                className="font-label text-label-sm underline cursor-pointer"
              >
                Save Now
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
