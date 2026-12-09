import React, { useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';

export function PassengerDetailsPage({ passengerId }: { passengerId: string }) {
  const { workspace, navigate, apiFetch, refreshWorkspace, showToast } = useApp();
  const passengers = workspace?.passengers || [];
  const routes = workspace?.routes || [];
  const passenger = passengers.find((p) => p.id === passengerId) || passengers[0];

  const [editOpen, setEditOpen] = useState(false);
  const [routeId, setRouteId] = useState(passenger?.routeId || routes[0]?.id || 'r1');
  const [pickupStop, setPickupStop] = useState(passenger?.pickupStop || '');
  const [saving, setSaving] = useState(false);

  if (!passenger) {
    return (
      <AppShell
        title="Passenger Details"
        parentBreadcrumb={{ label: 'Passengers', to: '/passengers' }}
      >
        <div className="bg-pure-white border border-border-grey rounded-lg p-8 text-center">
          <p className="font-body text-body-md text-sage-text">Loading passenger details...</p>
        </div>
      </AppShell>
    );
  }

  const handleOpenEdit = () => {
    setRouteId(passenger.routeId);
    setPickupStop(passenger.pickupStop);
    setEditOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/passengers/assign-route', {
        method: 'POST',
        body: JSON.stringify({
          passengerIds: [passenger.id],
          routeId,
          pickupStop,
        }),
      });
      await refreshWorkspace();
      showToast('success', `Updated transit assignment for ${passenger.name}`);
      setEditOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update assignment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title={passenger.name}
      parentBreadcrumb={{ label: 'Passengers', to: '/passengers' }}
      headerActions={
        <button
          type="button"
          onClick={handleOpenEdit}
          className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
        >
          Edit Assignment
        </button>
      }
    >
      <div>
        <button
          type="button"
          onClick={() => navigate('/passengers')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_back
          </span>
          <span>Passenger Directory</span>
        </button>
      </div>

      <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-wrap items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-headline text-headline-lg text-graphite">{passenger.name}</h1>
            <span className="px-2.5 py-1 rounded-full bg-success-surface text-success-text font-label text-label-sm">
              {passenger.status} Pass
            </span>
          </div>
          <p className="font-body text-body-md text-sage-text tabular-nums">
            {passenger.institutionId} · {passenger.role} · {passenger.department} · {passenger.phone}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
          <div>
            <span className="font-label text-label-sm text-sage-text block">Assigned Route</span>
            <span className="font-headline text-title-md text-graphite">
              {passenger.routeName}
            </span>
          </div>
          <div>
            <span className="font-label text-label-sm text-sage-text block">
              Pickup / Drop-off
            </span>
            <span className="font-headline text-title-md text-graphite">
              {passenger.pickupStop}
            </span>
          </div>
          <div>
            <span className="font-label text-label-sm text-sage-text block">Vehicle</span>
            <span className="font-headline text-title-md text-graphite tabular-nums">
              {passenger.vehicleReg}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Strictly Separated Attendance Log */}
        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-graphite">
            Attendance &amp; Boarding Log (Separated)
          </h2>
          <div className="divide-y divide-border-grey text-body-sm">
            <div className="py-3 flex items-center justify-between gap-3">
              <div>
                <span className="font-label text-label-md text-graphite block">
                  05 Dec 2026 · Morning Pickup
                </span>
                <span className="text-sage-text">
                  Self-reported: {passenger.selfReportedStatus} ({passenger.selfReportedTime})
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-label-sm tabular-nums ${
                  passenger.driverVerifiedStatus === 'Boarded'
                    ? 'bg-success-surface text-success-text'
                    : 'bg-warm-ivory border border-border-grey text-sage-text'
                }`}
              >
                Driver Verified: {passenger.driverVerifiedStatus} ({passenger.driverVerifiedTime})
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-3">
              <div>
                <span className="font-label text-label-md text-graphite block">
                  04 Dec 2026 · Evening Drop-off
                </span>
                <span className="text-sage-text">Self-reported: Present (03:50 PM)</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-success-surface text-success-text font-label text-label-sm tabular-nums">
                Driver Verified · 04:22 PM
              </span>
            </div>
          </div>
        </section>

        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-graphite">Transport Complaints</h2>
          <div className="p-4 rounded-md bg-warm-ivory border border-border-grey">
            <span className="font-label text-label-md text-graphite block">
              No open complaints
            </span>
            <span className="font-body text-body-sm text-sage-text">
              1 resolved item from 18 Nov 2026 (Lost ID card recovered by driver Rajesh Kumar).
            </span>
          </div>
        </section>
      </div>

      {/* Edit Assignment Modal */}
      {editOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">
                Edit Assignment · {passenger.name}
              </h3>
              <button type="button" onClick={() => setEditOpen(false)} className="p-1 text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveAssignment} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Assigned Route</span>
                <select value={routeId} onChange={(e) => setRouteId(e.target.value)} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite">
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>{r.code} · {r.name}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Pickup Stop</span>
                <input type="text" required value={pickupStop} onChange={(e) => setPickupStop(e.target.value)} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer">
                  {saving ? 'Saving...' : 'Update Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
