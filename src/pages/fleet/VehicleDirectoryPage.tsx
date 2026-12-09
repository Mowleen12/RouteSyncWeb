import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { downloadCsv, useApp } from '../../context/AppContext';
import type { Vehicle, VehicleStatus } from '../../types/routesync';

const STATUS_CLS: Record<VehicleStatus, string> = {
  'On Route': 'bg-success-surface text-success-text',
  Delayed: 'bg-coral-surface text-coral-text',
  Idle: 'bg-warm-ivory border border-border-grey text-sage-text',
  Maintenance: 'bg-warning-surface text-warning-text',
  Offline: 'bg-light-sage text-sage-text',
};

export function VehicleDirectoryPage() {
  const { workspace, globalSearch, navigate, apiFetch, refreshWorkspace, showToast } = useApp();
  const vehicles = workspace?.vehicles || [];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VehicleStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    registration: '',
    model: '',
    type: 'AC Bus' as Vehicle['type'],
    capacity: 42,
    fuelType: 'CNG' as Vehicle['fuelType'],
    gpsDeviceId: '',
    insuranceExpiry: '2027-08-15',
    fitnessExpiry: '2027-03-20',
    campusName: 'Greater Noida Main',
    status: 'Idle' as VehicleStatus,
  });

  const query = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return vehicles.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (query) {
        const hay = `${v.registration} ${v.model} ${v.driverName} ${v.routeName}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [vehicles, statusFilter, query]);

  const openAdd = () => {
    setEditingVehicle(null);
    setForm({
      registration: '',
      model: '',
      type: 'AC Bus',
      capacity: 42,
      fuelType: 'CNG',
      gpsDeviceId: `RS-GPS-${Math.floor(100000 + Math.random() * 899999)}`,
      insuranceExpiry: '2027-08-15',
      fitnessExpiry: '2027-03-20',
      campusName: 'Greater Noida Main',
      status: 'Idle',
    });
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditingVehicle(v);
    setForm({
      registration: v.registration,
      model: v.model,
      type: v.type,
      capacity: v.capacity,
      fuelType: v.fuelType,
      gpsDeviceId: v.gpsDeviceId,
      insuranceExpiry: v.insuranceExpiry,
      fitnessExpiry: v.fitnessExpiry,
      campusName: v.campusName,
      status: v.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingVehicle) {
        await apiFetch(`/api/vehicles/${editingVehicle.id}`, {
          method: 'PATCH',
          body: JSON.stringify(form),
        });
        showToast('success', `Updated vehicle ${form.registration}`);
      } else {
        await apiFetch('/api/vehicles', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        showToast('success', `Added vehicle ${form.registration} to fleet`);
      }
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save vehicle');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      'routesync-vehicles.csv',
      ['Registration', 'Model', 'Type', 'Capacity', 'Driver', 'Route', 'Availability', 'Status'],
      filtered.map((v) => [
        v.registration,
        v.model,
        v.type,
        v.capacity,
        v.driverName,
        v.routeName,
        v.availability,
        v.status,
      ])
    );
    showToast('success', 'Vehicle inventory exported as CSV');
  };

  return (
    <AppShell title="Vehicles">
      {/* Page Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-graphite">Vehicle Directory</h1>
          <p className="font-body text-body-md text-sage-text">
            Manage institutional buses, seating capacities, GPS hardware, and compliance documents.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-pure-white text-graphite font-label text-label-md border border-border-grey hover:bg-light-sage cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              download
            </span>
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-electric-lime text-on-electric-lime font-label text-label-md border border-graphite/10 hover:bg-lime-tint cursor-pointer"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              add
            </span>
            <span>Add Vehicle</span>
          </button>
        </div>
      </section>

      {/* Interactive Data Table */}
      <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
        <div className="p-4 border-b border-border-grey flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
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
                placeholder="Search registration or model..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-border-grey bg-warm-ivory/60 font-body text-body-sm text-graphite placeholder:text-sage-text focus:border-graphite focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 rounded-md border border-border-grey bg-pure-white font-label text-label-sm text-graphite focus:border-graphite focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="On Route">On Route</option>
              <option value="Delayed">Delayed</option>
              <option value="Idle">Idle</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Offline">Offline</option>
            </select>
          </div>
          <span className="font-label text-label-sm text-sage-text tabular-nums">
            Showing {filtered.length} of {workspace?.analytics.totalVehicles ?? vehicles.length} vehicles
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-sage/60 border-b border-border-grey">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-sage-text">
                  Registration
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-sage-text">
                  Model &amp; Type
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-sage-text">
                  Capacity
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-sage-text">
                  Assigned Driver
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-sage-text">
                  Assigned Route
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-sage-text">
                  Availability
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-md text-sage-text">
                  Status
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 font-label text-label-md text-sage-text text-right"
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-grey">
              {filtered.map((v) => (
                <tr key={v.id} className="hover:bg-warm-ivory/60">
                  <td className="px-4 py-3.5 font-headline text-title-md text-graphite tabular-nums">
                    <button
                      type="button"
                      onClick={() => navigate(`/vehicles/${v.id}`)}
                      className="hover:underline underline-offset-4 cursor-pointer"
                    >
                      {v.registration}
                    </button>
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-graphite">
                    {v.model} · {v.type}
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                    {v.capacity} seats
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-graphite">
                    {v.driverName}
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-sage-text">
                    {v.routeName}
                  </td>
                  <td
                    className={`px-4 py-3.5 font-label text-label-sm ${
                      v.availability === 'GPS Check'
                        ? 'text-coral-text'
                        : v.availability === 'Unavailable'
                        ? 'text-warning-text'
                        : 'text-graphite'
                    }`}
                  >
                    {v.availability}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-sm ${STATUS_CLS[v.status]}`}
                    >
                      {v.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/vehicles/${v.id}`)}
                        className="px-2.5 py-1 rounded-sm border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(v)}
                        className="px-2.5 py-1 rounded-sm border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Vehicle Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vehicle-modal-title"
          className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center"
        >
          <div className="w-full max-w-2xl bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
            <header className="flex items-center justify-between pb-4 border-b border-border-grey">
              <div>
                <h2 id="vehicle-modal-title" className="font-headline text-headline-md text-graphite">
                  {editingVehicle ? `Edit Vehicle · ${editingVehicle.registration}` : 'Add New Vehicle'}
                </h2>
                <p className="font-body text-body-sm text-sage-text">
                  Register or update a vehicle in {workspace?.institution.name || 'Sharda University'}&apos;s fleet inventory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-md border border-border-grey flex items-center justify-center text-graphite hover:bg-light-sage cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Registration number</span>
                <input
                  type="text"
                  required
                  value={form.registration}
                  onChange={(e) => setForm((f) => ({ ...f, registration: e.target.value }))}
                  placeholder="DL 3C AB 1234"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Vehicle model</span>
                <input
                  type="text"
                  required
                  value={form.model}
                  onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                  placeholder="Tata Starbus Ultra"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Vehicle type</span>
                <select
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as any }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                >
                  <option value="AC Bus">AC Bus</option>
                  <option value="Standard Bus">Standard Bus</option>
                  <option value="Shuttle">Shuttle</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Seating capacity</span>
                <input
                  type="number"
                  min={8}
                  max={80}
                  value={form.capacity}
                  onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite tabular-nums focus:border-graphite focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Fuel type</span>
                <select
                  value={form.fuelType}
                  onChange={(e) => setForm((f) => ({ ...f, fuelType: e.target.value as any }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                >
                  <option value="CNG">CNG</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Electric">Electric</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">GPS device ID</span>
                <input
                  type="text"
                  value={form.gpsDeviceId}
                  onChange={(e) => setForm((f) => ({ ...f, gpsDeviceId: e.target.value }))}
                  placeholder="RS-GPS-982104"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Insurance expiry</span>
                <input
                  type="date"
                  value={form.insuranceExpiry}
                  onChange={(e) => setForm((f) => ({ ...f, insuranceExpiry: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Fitness certificate expiry</span>
                <input
                  type="date"
                  value={form.fitnessExpiry}
                  onChange={(e) => setForm((f) => ({ ...f, fitnessExpiry: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Campus assignment</span>
                <select
                  value={form.campusName}
                  onChange={(e) => setForm((f) => ({ ...f, campusName: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                >
                  <option value="Greater Noida Main">Greater Noida Main</option>
                  <option value="Sector 18 Hub">Sector 18 Hub</option>
                </select>
              </label>
              {editingVehicle && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Operational status</span>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as any }))}
                    className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
                  >
                    <option value="On Route">On Route</option>
                    <option value="Delayed">Delayed</option>
                    <option value="Idle">Idle</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Offline">Offline</option>
                  </select>
                </label>
              )}

              <footer className="sm:col-span-2 pt-4 border-t border-border-grey flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite hover:bg-light-sage cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Vehicle'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
