import React, { useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';

export function VehicleDetailsPage({ vehicleId }: { vehicleId: string }) {
  const { workspace, navigate, apiFetch, refreshWorkspace, showToast } = useApp();
  const vehicles = workspace?.vehicles || [];
  const vehicle = vehicles.find((v) => v.id === vehicleId) || vehicles[0];

  const [tab, setTab] = useState<'overview' | 'maintenance' | 'documents'>('overview');
  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [maintForm, setMaintForm] = useState({
    title: '',
    subtitle: 'Sharda Fleet Workshop Bay 1',
    dateLabel: '12 Dec 2026',
    status: 'Scheduled' as 'Scheduled' | 'Completed',
  });
  const [saving, setSaving] = useState(false);

  if (!vehicle) {
    return (
      <AppShell title="Vehicle Details" parentBreadcrumb={{ label: 'Vehicles', to: '/vehicles' }}>
        <div className="bg-pure-white border border-border-grey rounded-lg p-8 text-center">
          <p className="font-body text-body-md text-sage-text">Loading vehicle details...</p>
        </div>
      </AppShell>
    );
  }

  const maintenanceRecords = (workspace?.maintenanceRecords || []).filter(
    (m) => m.vehicleId === vehicle.id
  );
  const trips = (workspace?.trips || []).filter((t) => t.vehicleReg === vehicle.registration);

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/vehicles/${vehicle.id}/maintenance`, {
        method: 'POST',
        body: JSON.stringify(maintForm),
      });
      await refreshWorkspace();
      showToast('success', 'Maintenance record logged');
      setMaintForm({
        title: '',
        subtitle: 'Sharda Fleet Workshop Bay 1',
        dateLabel: '12 Dec 2026',
        status: 'Scheduled',
      });
      setMaintModalOpen(false);
      setTab('maintenance');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to add maintenance record');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title={vehicle.registration}
      parentBreadcrumb={{ label: 'Vehicles', to: '/vehicles' }}
      headerActions={
        <button
          type="button"
          onClick={() => setMaintModalOpen(true)}
          className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer"
        >
          Add Maintenance Record
        </button>
      }
    >
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/vehicles')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_back
          </span>
          <span>Vehicle Directory</span>
        </button>
      </div>

      {/* Vehicle Summary Banner */}
      <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-lg bg-graphite text-electric-lime flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-3xl" aria-hidden="true">
              directions_bus
            </span>
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-headline text-headline-lg text-graphite tabular-nums">
                {vehicle.registration}
              </h1>
              <span className="px-2.5 py-1 rounded-full bg-success-surface text-success-text font-label text-label-sm">
                {vehicle.status}
              </span>
            </div>
            <p className="font-body text-body-md text-sage-text">
              {vehicle.model} · {vehicle.capacity} Seats · {vehicle.fuelType} · GPS ID:{' '}
              {vehicle.gpsDeviceId}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
          <div>
            <span className="font-label text-label-sm text-sage-text block">Assigned Driver</span>
            <span className="font-headline text-title-md text-graphite">{vehicle.driverName}</span>
          </div>
          <div>
            <span className="font-label text-label-sm text-sage-text block">Assigned Route</span>
            <span className="font-headline text-title-md text-graphite">{vehicle.routeName}</span>
          </div>
          <div>
            <span className="font-label text-label-sm text-sage-text block">Next Service Due</span>
            <span className="font-headline text-title-md text-warning-text tabular-nums">
              {vehicle.nextServiceDue}
            </span>
          </div>
        </div>
      </section>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border-grey pb-3" role="tablist">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`px-4 py-2 rounded-md font-label text-label-md cursor-pointer ${
            tab === 'overview'
              ? 'bg-graphite text-on-graphite'
              : 'bg-pure-white border border-border-grey text-graphite hover:bg-light-sage'
          }`}
        >
          Overview &amp; Trip History
        </button>
        <button
          type="button"
          onClick={() => setTab('maintenance')}
          className={`px-4 py-2 rounded-md font-label text-label-md cursor-pointer ${
            tab === 'maintenance'
              ? 'bg-graphite text-on-graphite'
              : 'bg-pure-white border border-border-grey text-graphite hover:bg-light-sage'
          }`}
        >
          Maintenance &amp; Service
        </button>
        <button
          type="button"
          onClick={() => setTab('documents')}
          className={`px-4 py-2 rounded-md font-label text-label-md cursor-pointer ${
            tab === 'documents'
              ? 'bg-graphite text-on-graphite'
              : 'bg-pure-white border border-border-grey text-graphite hover:bg-light-sage'
          }`}
        >
          Vehicle Documents
        </button>
      </div>

      {/* Tab 1: Overview & Trip History */}
      {tab === 'overview' && (
        <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
          <header className="p-5 border-b border-border-grey flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Recent Trip History</h2>
            <span className="font-label text-label-sm text-sage-text tabular-nums">
              {trips.length} recorded trips
            </span>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-sage/60 border-b border-border-grey">
                <tr>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Trip ID</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Date &amp; Shift</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Driver</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Distance</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Boarded</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-grey">
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-label text-label-md text-graphite tabular-nums">
                      {t.tripCode}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-graphite tabular-nums">
                      {t.dateLabel} · {t.timingLabel}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-graphite">{t.driverName}</td>
                    <td className="px-4 py-3 font-body text-body-sm text-graphite tabular-nums">
                      {t.distanceKm} km
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-graphite tabular-nums">
                      {t.boardedCount} / {t.capacity}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-success-surface text-success-text font-label text-label-sm">
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {trips.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-body-sm text-sage-text">
                      No trips recorded for this vehicle yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 2: Maintenance */}
      {tab === 'maintenance' && (
        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">
              Maintenance Schedule &amp; Service History
            </h2>
            <span className="px-3 py-1 rounded-full bg-warning-surface text-warning-text font-label text-label-sm">
              Next service {vehicle.nextServiceDue}
            </span>
          </div>
          <div className="divide-y divide-border-grey">
            {maintenanceRecords.map((m) => (
              <div key={m.id} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-headline text-title-md text-graphite block">{m.title}</span>
                  <span className="font-body text-body-sm text-sage-text">
                    {m.status} · {m.subtitle}
                  </span>
                </div>
                <span
                  className={`font-label text-label-md tabular-nums ${
                    m.status === 'Scheduled' ? 'text-warning-text' : 'text-sage-text'
                  }`}
                >
                  {m.dateLabel}
                </span>
              </div>
            ))}
            {maintenanceRecords.length === 0 && (
              <p className="py-6 text-center text-body-sm text-sage-text">
                No maintenance records logged yet.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Tab 3: Documents */}
      {tab === 'documents' && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col gap-2">
            <span className="font-label text-label-sm text-sage-text">INSURANCE POLICY</span>
            <span className="font-headline text-title-md text-graphite">
              Valid until {vehicle.insuranceExpiry}
            </span>
            <span className="font-body text-body-sm text-sage-text">Policy #ICICI-FLT-90124</span>
          </article>
          <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col gap-2">
            <span className="font-label text-label-sm text-sage-text">FITNESS CERTIFICATE</span>
            <span className="font-headline text-title-md text-graphite">
              Valid until {vehicle.fitnessExpiry}
            </span>
            <span className="font-body text-body-sm text-sage-text">RTO Greater Noida Verified</span>
          </article>
          <article className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col gap-2">
            <span className="font-label text-label-sm text-sage-text">PUC &amp; ROUTE PERMIT</span>
            <span className="font-headline text-title-md text-graphite">
              Valid until {vehicle.pucExpiry}
            </span>
            <span className="font-body text-body-sm text-sage-text">NCR Institutional Permit</span>
          </article>
        </section>
      )}

      {/* Add Maintenance Record Modal */}
      {maintModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center"
        >
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">
                Log Maintenance Record
              </h3>
              <button
                type="button"
                onClick={() => setMaintModalOpen(false)}
                className="p-1 text-sage-text hover:text-graphite cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddMaintenance} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Service title</span>
                <input
                  type="text"
                  required
                  value={maintForm.title}
                  onChange={(e) => setMaintForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Quarterly Brake & Suspension Check"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Workshop / Notes</span>
                <input
                  type="text"
                  value={maintForm.subtitle}
                  onChange={(e) => setMaintForm((f) => ({ ...f, subtitle: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Date</span>
                  <input
                    type="text"
                    value={maintForm.dateLabel}
                    onChange={(e) => setMaintForm((f) => ({ ...f, dateLabel: e.target.value }))}
                    className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Status</span>
                  <select
                    value={maintForm.status}
                    onChange={(e) =>
                      setMaintForm((f) => ({
                        ...f,
                        status: e.target.value as 'Scheduled' | 'Completed',
                      }))
                    }
                    className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed">Completed</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMaintModalOpen(false)}
                  className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
