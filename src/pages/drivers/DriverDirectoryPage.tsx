import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';
import type { DriverStatus } from '../../types/routesync';

const DRIVER_BADGE: Record<DriverStatus, string> = {
  'On Route': 'bg-success-surface text-success-text',
  Delayed: 'bg-coral-surface text-coral-text',
  Standby: 'bg-light-sage text-sage-text',
  'On Leave': 'bg-warning-surface text-warning-text',
};

export function DriverDirectoryPage() {
  const { workspace, globalSearch, navigate, apiFetch, refreshWorkspace, showToast } = useApp();
  const drivers = workspace?.drivers || [];
  const vehicles = workspace?.vehicles || [];
  const routes = workspace?.routes || [];

  const [search, setSearch] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingDriver, setEditingDriver] = useState<import('../../types/routesync').Driver | null>(null);
  const [deletingDriver, setDeletingDriver] = useState<import('../../types/routesync').Driver | null>(null);
  const [editDriverForm, setEditDriverForm] = useState({
    phone: '',
    licenceExpiry: '',
    address: '',
    availability: '',
  });

  const [assignForm, setAssignForm] = useState({
    driverId: drivers[2]?.id || drivers[0]?.id || 'd3',
    vehicleId: vehicles[3]?.id || vehicles[0]?.id || 'v4',
    routeId: routes[0]?.id || 'r1',
  });

  const [newDriver, setNewDriver] = useState({
    name: '',
    phone: '',
    licenceNumber: '',
    campusName: 'Greater Noida Main',
  });

  const query = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return drivers.filter((d) => {
      if (!query) return true;
      return `${d.name} ${d.employeeId} ${d.vehicleReg} ${d.routeName}`
        .toLowerCase()
        .includes(query);
    });
  }, [drivers, query]);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/drivers/assign', {
        method: 'POST',
        body: JSON.stringify(assignForm),
      });
      await refreshWorkspace();
      showToast('success', 'Driver assigned to vehicle and route');
      setAssignOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to assign driver');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/drivers', {
        method: 'POST',
        body: JSON.stringify(newDriver),
      });
      await refreshWorkspace();
      showToast('success', `Driver ${newDriver.name} added to directory`);
      setNewDriver({ name: '', phone: '', licenceNumber: '', campusName: 'Greater Noida Main' });
      setAddOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to add driver');
    } finally {
      setSaving(false);
    }
  };

  const openEditDriver = (driver: import('../../types/routesync').Driver) => {
    setEditingDriver(driver);
    setEditDriverForm({
      phone: driver.phone || '',
      licenceExpiry: driver.licenceExpiry || '',
      address: driver.address || '',
      availability: driver.availability || '',
    });
  };

  const handleSaveDriverEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDriver) return;
    setSaving(true);
    try {
      await apiFetch(`/api/drivers/${editingDriver.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editDriverForm),
      });
      await refreshWorkspace();
      showToast('success', `Updated driver ${editingDriver.name}`);
      setEditingDriver(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update driver');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDriver = async () => {
    if (!deletingDriver) return;
    setSaving(true);
    try {
      await apiFetch(`/api/drivers/${deletingDriver.id}`, { method: 'DELETE' });
      await refreshWorkspace();
      showToast('success', `Removed driver ${deletingDriver.name}`);
      setDeletingDriver(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete driver');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Drivers"
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAssignOpen(true)}
            className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
          >
            Assign Driver
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="px-3.5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
          >
            Add Driver
          </button>
        </div>
      }
    >
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-graphite">Driver Directory</h1>
          <p className="font-body text-body-md text-sage-text">
            {workspace?.analytics.totalDrivers ?? drivers.length} verified drivers · Manage driving
            licences, shift availability, and vehicle assignments.
          </p>
        </div>
      </section>

      <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
        <div className="p-4 border-b border-border-grey flex flex-wrap items-center justify-between gap-4">
          <div className="relative w-72">
            <span
              className="material-symbols-outlined text-sage-text text-lg absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search driver name or employee ID..."
              className="w-full pl-9 pr-3 py-2 rounded-md border border-border-grey bg-warm-ivory/60 font-body text-body-sm text-graphite placeholder:text-sage-text focus:border-graphite focus:outline-none"
            />
          </div>
          <span className="font-label text-label-sm text-sage-text tabular-nums">
            {workspace?.analytics.onDutyDrivers ?? 48} on duty · 4 standby · 2 on leave
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-sage/60 border-b border-border-grey">
              <tr>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Driver</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Employee ID</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Contact</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Assigned Vehicle
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Assigned Route
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Availability</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Status</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-grey">
              {filtered.map((d) => (
                <tr
                  key={d.id}
                  onClick={() => navigate(`/drivers/${d.id}`)}
                  className="hover:bg-warm-ivory/60 cursor-pointer"
                >
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={d.avatar}
                        alt={d.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-border-grey"
                      />
                      <span className="font-headline text-title-md text-graphite hover:underline underline-offset-4">
                        {d.name}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                    {d.employeeId}
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                    {d.phone}
                  </td>
                  <td className="px-4 py-3.5 font-label text-label-md text-graphite tabular-nums">
                    {d.vehicleReg}
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-sage-text">
                    {d.routeName}
                  </td>
                  <td className="px-4 py-3.5 font-label text-label-sm text-graphite">
                    {d.availability}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
                        DRIVER_BADGE[d.status]
                      }`}
                    >
                      {d.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditDriver(d)}
                        className="px-2.5 py-1 rounded-sm border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingDriver(d)}
                        className="px-2.5 py-1 rounded-sm bg-coral-surface text-coral-text font-label text-label-sm hover:opacity-85 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Slide-Over Assign Driver Drawer */}
      {assignOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-drawer-title"
          className="fixed inset-0 z-50 bg-graphite/50 flex justify-end"
        >
          <form
            onSubmit={handleAssignSubmit}
            className="w-full max-w-md bg-pure-white min-h-screen border-l border-border-grey p-6 flex flex-col justify-between"
          >
            <div className="flex flex-col gap-5">
              <header className="flex items-center justify-between pb-4 border-b border-border-grey">
                <h2 id="assign-drawer-title" className="font-headline text-headline-md text-graphite">
                  Assign Driver
                </h2>
                <button
                  type="button"
                  onClick={() => setAssignOpen(false)}
                  aria-label="Close drawer"
                  className="w-9 h-9 rounded-md border border-border-grey flex items-center justify-center text-graphite hover:bg-light-sage cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    close
                  </span>
                </button>
              </header>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Select driver</span>
                <select
                  value={assignForm.driverId}
                  onChange={(e) => setAssignForm((f) => ({ ...f, driverId: e.target.value }))}
                  className="px-3.5 py-2.5 rounded-md border border-border-grey text-body-md text-graphite"
                >
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.status} · {d.badgeClass})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Select vehicle</span>
                <select
                  value={assignForm.vehicleId}
                  onChange={(e) => setAssignForm((f) => ({ ...f, vehicleId: e.target.value }))}
                  className="px-3.5 py-2.5 rounded-md border border-border-grey text-body-md text-graphite"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registration} ({v.capacity} seats · {v.availability})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Select route</span>
                <select
                  value={assignForm.routeId}
                  onChange={(e) => setAssignForm((f) => ({ ...f, routeId: e.target.value }))}
                  className="px-3.5 py-2.5 rounded-md border border-border-grey text-body-md text-graphite"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="p-3.5 rounded-md bg-success-surface text-success-text font-body text-body-sm flex items-center gap-2">
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  verified
                </span>
                <span>No conflicting active assignments found for 05 Dec 2026.</span>
              </div>
            </div>

            <footer className="pt-4 border-t border-border-grey flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite hover:bg-light-sage cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </footer>
          </form>
        </div>
      )}

      {/* Add Driver Modal */}
      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center"
        >
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">Add New Driver</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1 text-sage-text hover:text-graphite cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddDriver} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Full name</span>
                <input
                  type="text"
                  required
                  value={newDriver.name}
                  onChange={(e) => setNewDriver((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ramesh Tiwari"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Phone number</span>
                <input
                  type="tel"
                  required
                  value={newDriver.phone}
                  onChange={(e) => setNewDriver((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 98110 77821"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">HMV Licence number</span>
                <input
                  type="text"
                  required
                  value={newDriver.licenceNumber}
                  onChange={(e) => setNewDriver((f) => ({ ...f, licenceNumber: e.target.value }))}
                  placeholder="UP-1620200012345"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Adding...' : 'Add Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Driver Modal */}
      {editingDriver && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">Edit Driver - {editingDriver.name}</h3>
              <button type="button" onClick={() => setEditingDriver(null)} className="p-1 text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveDriverEdit} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Phone number</span>
                <input type="tel" value={editDriverForm.phone} onChange={(e) => setEditDriverForm((f) => ({ ...f, phone: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Licence expiry</span>
                <input type="text" value={editDriverForm.licenceExpiry} onChange={(e) => setEditDriverForm((f) => ({ ...f, licenceExpiry: e.target.value }))} placeholder="e.g. 12 Aug 2028" className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Address</span>
                <input type="text" value={editDriverForm.address} onChange={(e) => setEditDriverForm((f) => ({ ...f, address: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Availability</span>
                <input type="text" value={editDriverForm.availability} onChange={(e) => setEditDriverForm((f) => ({ ...f, availability: e.target.value }))} placeholder="e.g. Morning Shift" className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingDriver(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Driver Confirmation */}
      {deletingDriver && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-graphite">Delete Driver</h3>
            <p className="font-body text-body-md text-sage-text">
              Remove <span className="font-medium text-graphite">{deletingDriver.name}</span> ({deletingDriver.employeeId}) and unassign their vehicle and route?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingDriver(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
              <button type="button" disabled={saving} onClick={handleDeleteDriver} className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-md cursor-pointer disabled:opacity-60">
                {saving ? 'Deleting...' : 'Delete Driver'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
