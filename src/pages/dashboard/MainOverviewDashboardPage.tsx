import React from 'react';
import { AppShell } from '../../components/AppShell';
import { OlaMapView } from '../../components/OlaMapView';
import { downloadCsv, useApp } from '../../context/AppContext';

export function MainOverviewDashboardPage() {
  const { workspace, currentUser, navigate, showToast } = useApp();

  const analytics = workspace?.analytics;
  const institutionName = workspace?.institution.name || 'Sharda University';
  const adminName = currentUser?.name || 'Vikram Mehta';
  const vehicles = workspace?.vehicles || [];
  const activities = workspace?.activityLogs || [];

  const handleExportBrief = () => {
    if (!analytics) return;
    downloadCsv(
      'routesync-daily-brief.csv',
      ['Metric', 'Value'],
      [
        ['Institution', institutionName],
        ['Total Vehicles', analytics.totalVehicles],
        ['Active Vehicles', analytics.activeVehicles],
        ['Vehicles on Route', analytics.vehiclesOnRoute],
        ['Available Vehicles', analytics.availableVehicles],
        ['Total Drivers', analytics.totalDrivers],
        ['Registered Passengers', analytics.registeredPassengers],
        ['Active Trips', analytics.activeTrips],
        ['Delayed Trips', analytics.delayedTrips],
        ['Self-Reported Present', analytics.selfReportedPresent],
        ['Self-Reported Absent', analytics.selfReportedAbsent],
        ['Self-Reported Pending', analytics.selfReportedPending],
        ['Driver-Verified Boarded', analytics.driverVerifiedBoarded],
      ]
    );
    showToast('success', 'Daily operations brief exported as CSV');
  };

  const dlVehicle = vehicles.find((v) => v.registration.includes('1234')) || vehicles[0];
  const delayedVehicle = vehicles.find((v) => v.status === 'Delayed') || vehicles[1];

  return (
    <AppShell title="Overview">
      {/* Page Greeting & Action Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-label text-label-md text-sage-text block mb-1">
            SATURDAY, 05 DEC 2026 · MORNING SHIFT
          </span>
          <h1 className="font-headline text-headline-lg text-graphite">
            Good morning, {adminName}
          </h1>
          <p className="font-body text-body-md text-sage-text">
            {institutionName} Transport Operations · {analytics?.activeVehicles ?? 42} of{' '}
            {analytics?.totalVehicles ?? 48} vehicles currently deployed.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportBrief}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-pure-white text-graphite font-label text-label-md border border-border-grey hover:bg-light-sage transition-colors duration-state-change cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              download
            </span>
            <span>Export Daily Brief</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/live-fleet')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-electric-lime text-on-electric-lime font-label text-label-md border border-graphite/10 hover:bg-lime-tint transition-colors duration-state-change cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              my_location
            </span>
            <span>View Full Fleet</span>
          </button>
        </div>
      </section>

      {/* Key Statistics Row (8 Metrics in Clean Architectural Grid) */}
      <section aria-label="Fleet key statistics" className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-sage-text">Total Vehicles</span>
            <span className="material-symbols-outlined text-sage-text text-lg" aria-hidden="true">
              directions_bus
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-graphite tabular-nums">
              {analytics?.totalVehicles ?? 48}
            </span>
            <span className="font-label text-label-sm text-sage-text">
              {workspace?.campuses.length ?? 3} campuses
            </span>
          </div>
        </article>

        <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-sage-text">Active Vehicles</span>
            <span
              className="w-2.5 h-2.5 rounded-full bg-electric-lime border border-graphite"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-graphite tabular-nums">
              {analytics?.activeVehicles ?? 42}
            </span>
            <span className="font-label text-label-sm text-sage-text tabular-nums">
              {analytics?.fleetUtilisationRate ?? 87.5}% fleet
            </span>
          </div>
        </article>

        <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-sage-text">Vehicles on Route</span>
            <span className="material-symbols-outlined text-sage-text text-lg" aria-hidden="true">
              route
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-graphite tabular-nums">
              {analytics?.vehiclesOnRoute ?? 38}
            </span>
            <span className="font-label text-label-sm text-sage-text tabular-nums">
              {analytics?.idleVehicles ?? 4} idle at hub
            </span>
          </div>
        </article>

        <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-sage-text">Available Vehicles</span>
            <span className="material-symbols-outlined text-sage-text text-lg" aria-hidden="true">
              check_circle
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-graphite tabular-nums">
              {analytics?.availableVehicles ?? 6}
            </span>
            <span className="font-label text-label-sm text-sage-text tabular-nums">
              {analytics?.maintenanceVehicles ?? 2} in maintenance
            </span>
          </div>
        </article>

        <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-sage-text">Total Drivers</span>
            <span className="material-symbols-outlined text-sage-text text-lg" aria-hidden="true">
              badge
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-graphite tabular-nums">
              {analytics?.totalDrivers ?? 54}
            </span>
            <span className="font-label text-label-sm text-sage-text tabular-nums">
              {analytics?.onDutyDrivers ?? 48} on duty
            </span>
          </div>
        </article>

        <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-sage-text">Registered Passengers</span>
            <span className="material-symbols-outlined text-sage-text text-lg" aria-hidden="true">
              group
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-graphite tabular-nums">
              {(analytics?.registeredPassengers ?? 2140).toLocaleString()}
            </span>
            <span className="font-label text-label-sm text-sage-text">Students &amp; Staff</span>
          </div>
        </article>

        <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-sage-text">Active Trips</span>
            <span className="material-symbols-outlined text-sage-text text-lg" aria-hidden="true">
              commute
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-graphite tabular-nums">
              {analytics?.activeTrips ?? 38}
            </span>
            <span className="font-label text-label-sm text-sage-text">Morning pickup</span>
          </div>
        </article>

        <article className="bg-pure-white border border-coral/40 rounded-lg p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-coral-text">Delayed Trips</span>
            <span className="material-symbols-outlined text-coral-text text-lg" aria-hidden="true">
              schedule
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-stat text-stat-lg text-coral-text tabular-nums">
              {analytics?.delayedTrips ?? 3}
            </span>
            <span className="font-label text-label-sm text-coral-text">Avg +11 mins</span>
          </div>
        </article>
      </section>

      {/* Primary Split: Live Fleet Overview + Today's Operations & Attendance */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Live Fleet Overview Map Preview (7 cols) */}
        <div className="xl:col-span-7 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-headline-sm text-graphite">Live Fleet Overview</h2>
              <p className="font-body text-body-sm text-sage-text">
                Real-time corridor positions across Delhi-NCR &amp; Greater Noida
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/live-fleet')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-graphite text-on-graphite font-label text-label-md hover:bg-graphite-hover transition-colors duration-state-change cursor-pointer"
            >
              <span>View Full Fleet</span>
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                open_in_new
              </span>
            </button>
          </header>

          {/* Architectural & Ola Maps Live Preview */}
          <div className="relative rounded-md border border-border-grey bg-warm-ivory overflow-hidden min-h-[290px]">
            <OlaMapView
              mode="overview"
              vehicles={[dlVehicle, delayedVehicle].filter((v): v is NonNullable<typeof dlVehicle> => Boolean(v))}
              stops={workspace?.stops || []}
              heightClass="h-72"
              label="Delhi-NCR & Greater Noida"
            />

            {/* Floating Status Strip */}
            <div className="absolute bottom-3 left-3 right-3 bg-pure-white/95 border border-border-grey rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-graphite tabular-nums">
                  <span className="w-2.5 h-2.5 rounded-full bg-electric-lime border border-graphite" aria-hidden="true" />
                  On Route ({analytics?.vehiclesOnRoute ?? 38})
                </span>
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-coral-text tabular-nums">
                  <span className="w-2.5 h-2.5 rounded-full bg-coral" aria-hidden="true" />
                  Delayed ({analytics?.delayedVehicles ?? 3})
                </span>
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-sage-text tabular-nums">
                  <span className="w-2.5 h-2.5 rounded-full bg-muted-sage" aria-hidden="true" />
                  Idle ({analytics?.idleVehicles ?? 4})
                </span>
              </div>
              <span className="font-label text-label-sm text-sage-text tabular-nums">
                GPS Sync: {analytics?.gpsSyncSecondsAgo ?? 4}s ago
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Today's Operations + Attendance Overview (5 cols) */}
        <div className="xl:col-span-5 flex flex-col gap-6">
          {/* Today's Operations */}
          <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-graphite">Today&apos;s Operations</h2>
              <span className="font-label text-label-sm text-sage-text tabular-nums">
                {analytics?.scheduledTripsToday ?? 86} Total Trips
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-md bg-warm-ivory border border-border-grey">
                <span className="font-label text-label-sm text-sage-text block">Scheduled</span>
                <span className="font-stat text-headline-md text-graphite tabular-nums">
                  {analytics?.scheduledTripsToday ?? 86}
                </span>
              </div>
              <div className="p-3 rounded-md bg-success-surface border border-border-grey">
                <span className="font-label text-label-sm text-success-text block">Completed</span>
                <span className="font-stat text-headline-md text-success-text tabular-nums">
                  {analytics?.completedTripsToday ?? 41}
                </span>
              </div>
              <div className="p-3 rounded-md bg-lime-tint border border-graphite/20">
                <span className="font-label text-label-sm text-graphite block">Ongoing</span>
                <span className="font-stat text-headline-md text-graphite tabular-nums">
                  {analytics?.activeTrips ?? 38}
                </span>
              </div>
              <div className="p-3 rounded-md bg-coral-surface border border-coral/30">
                <span className="font-label text-label-sm text-coral-text block">Delayed</span>
                <span className="font-stat text-headline-md text-coral-text tabular-nums">
                  {analytics?.delayedTrips ?? 3}
                </span>
              </div>
              <div className="p-3 rounded-md bg-light-sage border border-border-grey">
                <span className="font-label text-label-sm text-sage-text block">Cancelled</span>
                <span className="font-stat text-headline-md text-graphite tabular-nums">
                  {analytics?.cancelledTripsToday ?? 4}
                </span>
              </div>
            </div>
          </section>

          {/* Attendance Overview (Strictly separated: Self-reported vs Driver-verified) */}
          <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-headline-sm text-graphite">Attendance Overview</h2>
                <p className="font-body text-body-sm text-sage-text">
                  Morning Pickup · Self-reported status
                </p>
              </div>
              <span className="font-stat text-headline-md text-graphite tabular-nums">
                {(analytics?.registeredPassengers ?? 2140).toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-md bg-warm-ivory border border-border-grey">
                <span className="font-label text-label-sm text-sage-text block">Present</span>
                <span className="font-stat text-headline-sm text-graphite tabular-nums">
                  {(analytics?.selfReportedPresent ?? 1892).toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-md bg-warm-ivory border border-border-grey">
                <span className="font-label text-label-sm text-sage-text block">Absent</span>
                <span className="font-stat text-headline-sm text-graphite tabular-nums">
                  {(analytics?.selfReportedAbsent ?? 146).toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-md bg-warm-ivory border border-border-grey">
                <span className="font-label text-label-sm text-sage-text block">Pending</span>
                <span className="font-stat text-headline-sm text-graphite tabular-nums">
                  {(analytics?.selfReportedPending ?? 102).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-border-grey flex items-center justify-between text-body-sm">
              <span className="text-sage-text">Driver-verified boarding (separate log)</span>
              <button
                type="button"
                onClick={() => navigate('/attendance')}
                className="font-label text-label-md text-graphite tabular-nums hover:underline underline-offset-4 cursor-pointer"
              >
                {(analytics?.driverVerifiedBoarded ?? 1842).toLocaleString()} boarded
              </button>
            </div>
          </section>
        </div>
      </section>

      {/* Bottom Split: Recent Activity + Operational Alerts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Activity (7 cols) */}
        <div className="lg:col-span-7 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Recent Activity</h2>
            <button
              type="button"
              onClick={() => navigate('/trips')}
              className="font-label text-label-md text-graphite hover:underline underline-offset-4 cursor-pointer"
            >
              View all logs
            </button>
          </header>
          <div className="divide-y divide-border-grey">
            {activities.slice(0, 5).map((act) => {
              const badgeCls =
                act.tone === 'lime'
                  ? 'bg-lime-tint border border-border-grey text-graphite'
                  : act.tone === 'coral'
                  ? 'bg-coral-surface text-coral-text'
                  : 'bg-light-sage text-graphite';
              return (
                <div key={act.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span
                      className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${badgeCls}`}
                    >
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">
                        {act.icon}
                      </span>
                    </span>
                    <div>
                      <p className="font-body text-body-md text-graphite font-medium">{act.title}</p>
                      <p className="font-body text-body-sm text-sage-text">{act.subtitle}</p>
                    </div>
                  </div>
                  <span className="font-label text-label-sm text-sage-text tabular-nums shrink-0">
                    {act.timeLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Operational Alerts (5 cols) */}
        <div className="lg:col-span-5 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Operational Alerts</h2>
            <span className="px-2.5 py-1 rounded-full bg-coral-surface text-coral-text font-label text-label-sm tabular-nums">
              4 Active
            </span>
          </header>

          <div className="flex flex-col gap-3">
            <div className="p-3.5 rounded-md bg-coral-surface/60 border border-coral/30 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-coral-text text-lg mt-0.5" aria-hidden="true">
                  gps_off
                </span>
                <div>
                  <span className="font-label text-label-md text-coral-text block">
                    GPS Signal Unavailable
                  </span>
                  <span className="font-body text-body-sm text-graphite">
                    DL 1P C 8821 · Last ping 18 mins ago
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/live-fleet')}
                className="font-label text-label-sm text-coral-text underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Inspect
              </button>
            </div>

            <div className="p-3.5 rounded-md bg-coral-surface/60 border border-coral/30 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-coral-text text-lg mt-0.5" aria-hidden="true">
                  schedule
                </span>
                <div>
                  <span className="font-label text-label-md text-coral-text block">
                    Delayed Trip (+12 mins)
                  </span>
                  <span className="font-body text-body-sm text-graphite">
                    UP 16 BT 4092 · Noida Expressway congestion
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/notifications')}
                className="font-label text-label-sm text-coral-text underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Notify
              </button>
            </div>

            <div className="p-3.5 rounded-md bg-warning-surface/70 border border-border-grey flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-warning-text text-lg mt-0.5" aria-hidden="true">
                  build
                </span>
                <div>
                  <span className="font-label text-label-md text-warning-text block">
                    Maintenance Due in 3 Days
                  </span>
                  <span className="font-body text-body-sm text-graphite">
                    DL 3C AB 1234 · Brake &amp; fitness check
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/vehicles/v1')}
                className="font-label text-label-sm text-graphite underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Schedule
              </button>
            </div>

            <div className="p-3.5 rounded-md bg-warm-ivory border border-border-grey flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-sage-text text-lg mt-0.5" aria-hidden="true">
                  person_off
                </span>
                <div>
                  <span className="font-label text-label-md text-graphite block">
                    Driver Unavailable
                  </span>
                  <span className="font-body text-body-sm text-sage-text">
                    Suresh Yadav on medical leave · Evening shift
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/drivers')}
                className="font-label text-label-sm text-graphite underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Reassign
              </button>
            </div>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
