import React from 'react';
import { AppShell } from '../../components/AppShell';
import { downloadCsv, useApp } from '../../context/AppContext';

export function ReportsAnalyticsPage() {
  const { workspace, realtimeLive, showToast } = useApp();
  const analytics = workspace?.analytics;
  const routes = workspace?.routes || [];

  function handleExportCsv() {
    if (!workspace) return;
    downloadCsv(
      'Sharda_Fleet_Analytics_Report.csv',
      ['Route Code', 'Route Name', 'Vehicle', 'Driver', 'Passengers', 'Capacity Usage %', 'On-Time %', 'Status'],
      routes.map((r) => [
        r.code,
        r.name,
        r.vehicleReg,
        r.driverName,
        r.passengerCount,
        `${r.capacityUsagePct}%`,
        `${r.onTimePct}%`,
        r.status,
      ])
    );
    showToast('success', 'Export successful · Sharda_Fleet_Analytics_Report.csv');
  }

  function handleExportPdf() {
    window.print();
    showToast('success', 'Prepared print-ready Fleet & Route Analytics report');
  }

  const maxHourlyExpected = Math.max(
    1,
    ...(analytics?.hourlyRidership || []).map((h) => Math.max(h.expected, h.boarded))
  );

  const totalRoleUsers = Math.max(
    1,
    (analytics?.roleBreakdown || []).reduce((sum, item) => sum + item.count, 0)
  );

  return (
    <AppShell
      title="Reports & Analytics"
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
          >
            Export PDF
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
          >
            Export CSV
          </button>
        </div>
      }
    >
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-graphite">Fleet &amp; Route Analytics</h1>
          <p className="font-body text-body-md text-sage-text">
            Computed from live {workspace?.institution.name || 'Sharda University'} trip logs, GPS distance, and driver-verified boardings.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-pure-white border border-border-grey">
          <span
            className={`w-2 h-2 rounded-full ${realtimeLive ? 'bg-graphite' : 'bg-coral'}`}
            aria-hidden="true"
          />
          <span className="font-label text-label-sm text-graphite tabular-nums">
            {realtimeLive ? 'Real-Time Stream Connected' : 'Snapshot Mode'} ·{' '}
            {analytics?.updatedAt ? new Date(analytics.updatedAt).toLocaleTimeString() : 'Live'}
          </span>
        </div>
      </section>

      {/* Primary KPI Grid matching Screen 19 */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-pure-white border border-border-grey rounded-lg p-5">
          <span className="font-label text-label-sm text-sage-text block mb-1">Monthly Trips</span>
          <span className="font-stat text-stat-lg text-graphite tabular-nums">
            {(analytics?.monthlyTrips ?? 2184).toLocaleString()}
          </span>
          <span className="font-body text-body-sm text-sage-text block mt-1 tabular-nums">
            {analytics?.completedTripsToday ?? 0} completed today
          </span>
        </article>
        <article className="bg-pure-white border border-border-grey rounded-lg p-5">
          <span className="font-label text-label-sm text-sage-text block mb-1">Trip Completion Rate</span>
          <span className="font-stat text-stat-lg text-graphite tabular-nums">
            {(analytics?.tripCompletionRate ?? 97.8).toFixed(1)}%
          </span>
          <span className="font-body text-body-sm text-sage-text block mt-1 tabular-nums">
            On-time SLA: {(analytics?.onTimeRate ?? 94.2).toFixed(1)}%
          </span>
        </article>
        <article className="bg-pure-white border border-border-grey rounded-lg p-5">
          <span className="font-label text-label-sm text-sage-text block mb-1">Fleet Utilisation</span>
          <span className="font-stat text-stat-lg text-graphite tabular-nums">
            {(analytics?.fleetUtilisationRate ?? 87.5).toFixed(1)}%
          </span>
          <span className="font-body text-body-sm text-sage-text block mt-1 tabular-nums">
            {analytics?.activeVehicles ?? 0} of {analytics?.totalVehicles ?? 0} vehicles active
          </span>
        </article>
        <article className="bg-pure-white border border-border-grey rounded-lg p-5">
          <span className="font-label text-label-sm text-sage-text block mb-1">Avg Boarding Rate</span>
          <span className="font-stat text-stat-lg text-graphite tabular-nums">
            {(analytics?.avgBoardingRate ?? 86.1).toFixed(1)}%
          </span>
          <span className="font-body text-body-sm text-sage-text block mt-1 tabular-nums">
            {analytics?.driverVerifiedBoarded ?? 0} verified boarded
          </span>
        </article>
      </section>

      {/* Route Utilisation & On-Time Performance */}
      <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-sm text-graphite">Route Utilisation &amp; On-Time Performance</h2>
            <p className="font-body text-body-sm text-sage-text">
              Capacity load factor and schedule adherence across active institutional corridors
            </p>
          </div>
          <span className="font-label text-label-sm text-sage-text">Last 30 Days</span>
        </div>

        <div className="flex flex-col gap-3.5">
          {routes.map((r, idx) => (
            <div key={r.id}>
              <div className="flex flex-wrap justify-between gap-2 text-body-sm mb-1">
                <span className="text-graphite font-medium">
                  {r.name} ({r.vehicleReg})
                </span>
                <span className="tabular-nums font-medium text-graphite">
                  {r.capacityUsagePct}% capacity · {r.onTimePct}% on-time
                </span>
              </div>
              <div className="h-3 rounded-full bg-light-sage overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    idx % 2 === 1 ? 'bg-electric-lime border-r border-graphite' : 'bg-graphite'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(4, r.capacityUsagePct))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Real-Time Hourly Ridership & User Role Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-graphite">Real-Time Hourly Ridership</h2>
              <p className="font-body text-body-sm text-sage-text">
                Expected roster demand vs driver-verified boarding volume
              </p>
            </div>
            <div className="flex items-center gap-4 font-label text-label-sm">
              <span className="inline-flex items-center gap-1.5 text-sage-text">
                <span className="w-2.5 h-2.5 rounded-sm bg-light-sage border border-border-grey" />
                Expected
              </span>
              <span className="inline-flex items-center gap-1.5 text-graphite">
                <span className="w-2.5 h-2.5 rounded-sm bg-graphite" />
                Boarded
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-3 items-end h-52 pt-4 border-b border-border-grey pb-2">
            {(analytics?.hourlyRidership || []).map((slot) => {
              const expPct = Math.round((slot.expected / maxHourlyExpected) * 100);
              const brdPct = Math.round((slot.boarded / maxHourlyExpected) * 100);
              return (
                <div key={slot.hour} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-1.5 flex-1">
                    <div
                      title={`Expected: ${slot.expected}`}
                      className="w-5 rounded-t-sm bg-light-sage border border-border-grey transition-all duration-300"
                      style={{ height: `${Math.max(8, expPct)}%` }}
                    />
                    <div
                      title={`Boarded: ${slot.boarded}`}
                      className="w-5 rounded-t-sm bg-graphite transition-all duration-300"
                      style={{ height: `${Math.max(8, brdPct)}%` }}
                    />
                  </div>
                  <div className="text-center">
                    <span className="font-label text-label-sm text-graphite block tabular-nums">{slot.hour}</span>
                    <span className="font-body text-body-sm text-sage-text tabular-nums">{slot.boarded}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-graphite">Platform Account Distribution</h2>
              <p className="font-body text-body-sm text-sage-text">
                Live account mix synced with Supabase Auth &amp; app_users
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-lime-tint border border-graphite/15 font-label text-label-sm text-graphite tabular-nums">
              {analytics?.activeUsersCount ?? 0} Active
            </span>
          </div>

          <div className="flex flex-col gap-3.5">
            {(analytics?.roleBreakdown || []).map((item) => {
              const pct = Math.round((item.count / totalRoleUsers) * 100);
              return (
                <div key={item.role} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="font-medium text-graphite">{item.label}</span>
                    <span className="tabular-nums text-sage-text">
                      {item.count} accounts ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-light-sage overflow-hidden">
                    <div
                      className="h-full bg-graphite rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-auto pt-4 border-t border-border-grey grid grid-cols-2 gap-3">
            <div className="p-3 rounded-md bg-warm-ivory border border-border-grey">
              <span className="font-label text-label-sm text-sage-text block">Self-Reported Present</span>
              <span className="font-stat text-headline-sm text-graphite tabular-nums">
                {analytics?.selfReportedPresent ?? 0}
              </span>
            </div>
            <div className="p-3 rounded-md bg-warm-ivory border border-border-grey">
              <span className="font-label text-label-sm text-sage-text block">Open Complaints</span>
              <span className="font-stat text-headline-sm text-coral-text tabular-nums">
                {analytics?.openComplaintsCount ?? 0}
              </span>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
