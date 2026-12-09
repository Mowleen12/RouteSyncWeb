import React, { useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { downloadCsv, useApp } from '../../context/AppContext';
import type { Passenger } from '../../types/routesync';

export function AttendanceManagementPage() {
  const { workspace, apiFetch, refreshWorkspace, showToast } = useApp();
  const passengers = workspace?.passengers || [];
  const analytics = workspace?.analytics;
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const handleToggleBoarding = async (p: Passenger) => {
    setUpdatingId(p.id);
    const nextStatus = p.driverVerifiedStatus === 'Boarded' ? 'Not Boarded' : 'Boarded';
    try {
      await apiFetch(`/api/attendance/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ driverVerifiedStatus: nextStatus }),
      });
      await refreshWorkspace();
      showToast('success', `${p.name} marked as ${nextStatus}`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update boarding log');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'routesync-attendance-05dec2026.csv',
      ['Passenger', 'Institution ID', 'Route', 'Pickup Stop', 'Self-Reported', 'Driver-Verified Boarding', 'Timestamp'],
      passengers.map((p) => [
        p.name,
        p.institutionId,
        p.routeName,
        p.pickupStop,
        p.selfReportedStatus,
        p.driverVerifiedStatus,
        p.driverVerifiedTime,
      ])
    );
    showToast('success', 'Attendance report exported as CSV');
  };

  return (
    <AppShell
      title="Attendance"
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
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
      <section>
        <h1 className="font-headline text-headline-lg text-graphite">
          Attendance Overview &amp; Verification
        </h1>
        <p className="font-body text-body-md text-sage-text">
          Passenger self-reported attendance is tracked separately from driver-verified physical
          boarding.
        </p>
      </section>

      {/* Strictly Separated Metric Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col gap-3">
          <span className="font-label text-label-sm text-sage-text">
            PASSENGER SELF-REPORTED (MOBILE APP)
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-md bg-warm-ivory">
              <span className="font-label text-label-sm text-sage-text block">Expected</span>
              <span className="font-stat text-headline-md text-graphite tabular-nums">
                {(analytics?.registeredPassengers ?? 2140).toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-md bg-success-surface">
              <span className="font-label text-label-sm text-success-text block">Present</span>
              <span className="font-stat text-headline-md text-success-text tabular-nums">
                {(analytics?.selfReportedPresent ?? 1892).toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-md bg-light-sage">
              <span className="font-label text-label-sm text-sage-text block">Absent</span>
              <span className="font-stat text-headline-md text-graphite tabular-nums">
                {(analytics?.selfReportedAbsent ?? 146).toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-md bg-warning-surface">
              <span className="font-label text-label-sm text-warning-text block">Pending</span>
              <span className="font-stat text-headline-md text-warning-text tabular-nums">
                {(analytics?.selfReportedPending ?? 102).toLocaleString()}
              </span>
            </div>
          </div>
        </section>

        <section className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col gap-3">
          <span className="font-label text-label-sm text-sage-text">
            DRIVER-VERIFIED BOARDING (PHYSICAL CHECK)
          </span>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-md bg-lime-tint border border-graphite/20">
              <span className="font-label text-label-sm text-graphite block">
                Driver-Verified Boarded
              </span>
              <span className="font-stat text-headline-md text-graphite tabular-nums">
                {(analytics?.driverVerifiedBoarded ?? 1842).toLocaleString()}
              </span>
            </div>
            <div className="p-3 rounded-md bg-coral-surface">
              <span className="font-label text-label-sm text-coral-text block">Not Boarded</span>
              <span className="font-stat text-headline-md text-coral-text tabular-nums">
                {(analytics?.driverVerifiedNotBoarded ?? 298).toLocaleString()}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Passenger-wise Verification Table */}
      <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
        <div className="p-4 border-b border-border-grey flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-headline text-headline-sm text-graphite">
            Passenger Attendance Details · 05 Dec 2026
          </h2>
          <span className="font-label text-label-sm text-sage-text">
            All Active Morning Pickup Routes
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-sage/60 border-b border-border-grey">
              <tr>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Passenger</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Pickup Stop</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Self-Reported</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Driver-Verified Boarding
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Timestamp</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">
                  Verify Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-grey text-body-sm">
              {passengers.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3.5 font-headline text-title-md text-graphite">
                    {p.name}
                  </td>
                  <td className="px-4 py-3.5">{p.pickupStop}</td>
                  <td className="px-4 py-3.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-light-sage text-graphite font-label text-label-sm">
                      {p.selfReportedStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                        p.driverVerifiedStatus === 'Boarded'
                          ? 'bg-success-surface text-success-text'
                          : 'bg-coral-surface text-coral-text'
                      }`}
                    >
                      {p.driverVerifiedStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 tabular-nums text-sage-text">
                    {p.driverVerifiedTime}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={updatingId === p.id}
                      onClick={() => handleToggleBoarding(p)}
                      className="px-2.5 py-1 rounded-sm border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer disabled:opacity-60"
                    >
                      {p.driverVerifiedStatus === 'Boarded' ? 'Mark Not Boarded' : 'Verify Boarding'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
