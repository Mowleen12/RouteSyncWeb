import React, { useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';

export function DriverDetailsPage({ driverId }: { driverId: string }) {
  const { workspace, navigate, apiFetch, refreshWorkspace, showToast } = useApp();
  const drivers = workspace?.drivers || [];
  const driver = drivers.find((d) => d.id === driverId) || drivers[0];

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({
    phone: driver?.phone || '',
    licenceExpiry: driver?.licenceExpiry || '',
    address: driver?.address || '',
    availability: driver?.availability || '',
  });
  const [saving, setSaving] = useState(false);

  if (!driver) {
    return (
      <AppShell title="Driver Profile" parentBreadcrumb={{ label: 'Drivers', to: '/drivers' }}>
        <div className="bg-pure-white border border-border-grey rounded-lg p-8 text-center">
          <p className="font-body text-body-md text-sage-text">Loading driver profile...</p>
        </div>
      </AppShell>
    );
  }

  const openEdit = () => {
    setForm({
      phone: driver.phone,
      licenceExpiry: driver.licenceExpiry,
      address: driver.address,
      availability: driver.availability,
    });
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/drivers/${driver.id}`, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      await refreshWorkspace();
      showToast('success', `Updated profile for ${driver.name}`);
      setEditOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update driver');
    } finally {
      setSaving(false);
    }
  };

  const trips = (workspace?.trips || []).filter((t) => t.driverName === driver.name);

  return (
    <AppShell
      title={driver.name}
      parentBreadcrumb={{ label: 'Drivers', to: '/drivers' }}
      headerActions={
        <button
          type="button"
          onClick={openEdit}
          className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer"
        >
          Edit Driver Profile
        </button>
      }
    >
      <div>
        <button
          type="button"
          onClick={() => navigate('/drivers')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_back
          </span>
          <span>Driver Directory</span>
        </button>
      </div>

      {/* Summary Banner */}
      <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={driver.avatar}
            alt={driver.name}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border border-border-grey"
          />
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-headline text-headline-lg text-graphite">{driver.name}</h1>
              <span className="px-2.5 py-1 rounded-full bg-success-surface text-success-text font-label text-label-sm">
                {driver.status}
              </span>
            </div>
            <p className="font-body text-body-md text-sage-text tabular-nums">
              Employee ID: {driver.employeeId} · {driver.phone} · {driver.email}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
          <div>
            <span className="font-label text-label-sm text-sage-text block">Assigned Vehicle</span>
            <span className="font-headline text-title-md text-graphite tabular-nums">
              {driver.vehicleReg}
            </span>
          </div>
          <div>
            <span className="font-label text-label-sm text-sage-text block">Primary Route</span>
            <span className="font-headline text-title-md text-graphite">{driver.routeName}</span>
          </div>
          <div>
            <span className="font-label text-label-sm text-sage-text block">
              HMV Licence Expiry
            </span>
            <span className="font-headline text-title-md text-graphite tabular-nums">
              {driver.licenceExpiry}
            </span>
          </div>
        </div>
      </section>

      {/* Details Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-graphite">
            Personal &amp; Licence Details
          </h2>
          <dl className="grid grid-cols-2 gap-4 text-body-sm">
            <div>
              <dt className="font-label text-label-sm text-sage-text">Licence Number</dt>
              <dd className="text-graphite font-medium tabular-nums">{driver.licenceNumber}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-sage-text">Badge Class</dt>
              <dd className="text-graphite font-medium">{driver.badgeClass}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-sage-text">Emergency Contact</dt>
              <dd className="text-graphite font-medium tabular-nums">{driver.emergencyContact}</dd>
            </div>
            <div>
              <dt className="font-label text-label-sm text-sage-text">Assigned Campus</dt>
              <dd className="text-graphite font-medium">{driver.campusName}</dd>
            </div>
            <div className="col-span-2">
              <dt className="font-label text-label-sm text-sage-text">Address</dt>
              <dd className="text-graphite">{driver.address}</dd>
            </div>
          </dl>
        </section>

        <section className="lg:col-span-7 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">
              Recent Trip History &amp; Incidents
            </h2>
            <span className="font-label text-label-sm text-sage-text tabular-nums">
              {driver.incidents30d} reported incidents (30d)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-sage/60 border-b border-border-grey">
                <tr>
                  <th className="px-3 py-2.5 font-label text-label-sm text-sage-text">Date</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-sage-text">Route</th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-sage-text">
                    Boarding Verified
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-sm text-sage-text">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-grey text-body-sm">
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-3 tabular-nums">{t.dateLabel}</td>
                    <td className="px-3 py-3">{t.routeName}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {t.boardedCount} / {t.capacity}
                    </td>
                    <td className="px-3 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-success-surface text-success-text font-label text-label-sm">
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {trips.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-sage-text">
                      No recent trips found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Edit Driver Profile Modal */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center"
        >
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">
                Edit Profile · {driver.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1 text-sage-text hover:text-graphite cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Phone</span>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Licence expiry</span>
                <input
                  type="text"
                  value={form.licenceExpiry}
                  onChange={(e) => setForm((f) => ({ ...f, licenceExpiry: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Shift availability</span>
                <input
                  type="text"
                  value={form.availability}
                  onChange={(e) => setForm((f) => ({ ...f, availability: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Address</span>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
