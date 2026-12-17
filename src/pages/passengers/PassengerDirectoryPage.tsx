import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';
import type { Passenger } from '../../types/routesync';

export function PassengerDirectoryPage() {
  const { workspace, globalSearch, navigate, apiFetch, refreshWorkspace, showToast } = useApp();
  const passengers = workspace?.passengers || [];
  const routes = workspace?.routes || [];

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Passenger['role']>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>(['p1']);
  const [csvOpen, setCsvOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingPassenger, setEditingPassenger] = useState<Passenger | null>(null);
  const [deletingPassenger, setDeletingPassenger] = useState<Passenger | null>(null);
  const [editPassengerForm, setEditPassengerForm] = useState({
    name: '',
    institutionId: '',
    role: 'Student' as Passenger['role'],
    department: '',
    phone: '',
    email: '',
    routeId: '',
    pickupStop: '',
    status: 'Active' as Passenger['status'],
  });

  const [csvText, setCsvText] = useState(
    'Rohan Gupta,SU-2026-9012,Student,B.Tech ME,Botanical Garden\nSneha Iyer,SU-FAC-312,Faculty,Biotechnology,Sector 18 Metro'
  );
  const [assignRouteId, setAssignRouteId] = useState(routes[0]?.id || 'r1');
  const [assignStop, setAssignStop] = useState('Botanical Garden');
  const [newPassenger, setNewPassenger] = useState({
    name: '',
    institutionId: '',
    role: 'Student' as Passenger['role'],
    department: '',
    phone: '',
    routeId: routes[0]?.id || 'r1',
    pickupStop: 'Botanical Garden',
  });

  const query = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return passengers.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (query) {
        const hay = `${p.name} ${p.institutionId} ${p.department} ${p.routeName} ${p.pickupStop}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [passengers, roleFilter, query]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  };

  const handleBulkImport = async () => {
    setSaving(true);
    try {
      const rows = csvText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [name, institutionId, role, department, pickupStop] = line
            .split(',')
            .map((s) => s.trim());
          return { name, institutionId, role: role || 'Student', department, pickupStop };
        });
      const res = await apiFetch<{ importedCount: number }>('/api/passengers/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      await refreshWorkspace();
      showToast('success', `Imported ${res.importedCount} passenger record(s)`);
      setCsvOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'CSV import failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      showToast('warning', 'Select at least one passenger first');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/api/passengers/assign-route', {
        method: 'POST',
        body: JSON.stringify({
          passengerIds: selectedIds,
          routeId: assignRouteId,
          pickupStop: assignStop,
        }),
      });
      await refreshWorkspace();
      showToast('success', `Assigned ${selectedIds.length} passenger(s) to route`);
      setAssignOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to assign route');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPassenger = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/passengers', {
        method: 'POST',
        body: JSON.stringify(newPassenger),
      });
      await refreshWorkspace();
      showToast('success', `Added ${newPassenger.name} to passenger roster`);
      setNewPassenger({
        name: '',
        institutionId: '',
        role: 'Student',
        department: '',
        phone: '',
        routeId: routes[0]?.id || 'r1',
        pickupStop: 'Botanical Garden',
      });
      setAddOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to add passenger');
    } finally {
      setSaving(false);
    }
  };

  const openEditPassenger = (p: Passenger) => {
    setEditingPassenger(p);
    setEditPassengerForm({
      name: p.name,
      institutionId: p.institutionId,
      role: p.role,
      department: p.department || '',
      phone: p.phone || '',
      email: p.email || '',
      routeId: p.routeId,
      pickupStop: p.pickupStop || '',
      status: p.status,
    });
  };

  const handleSavePassengerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPassenger) return;
    setSaving(true);
    try {
      await apiFetch(`/api/passengers/${editingPassenger.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editPassengerForm),
      });
      await refreshWorkspace();
      showToast('success', `Updated ${editPassengerForm.name}`);
      setEditingPassenger(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update passenger');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePassenger = async () => {
    if (!deletingPassenger) return;
    setSaving(true);
    try {
      await apiFetch(`/api/passengers/${deletingPassenger.id}`, { method: 'DELETE' });
      await refreshWorkspace();
      setSelectedIds((prev) => prev.filter((id) => id !== deletingPassenger.id));
      showToast('success', `Removed passenger ${deletingPassenger.name}`);
      setDeletingPassenger(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete passenger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Passengers"
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
          >
            Bulk Import CSV
          </button>
          <button
            type="button"
            onClick={() => setAssignOpen(true)}
            className="px-3.5 py-2 rounded-md bg-graphite text-on-graphite font-label text-label-sm hover:bg-graphite-hover cursor-pointer"
          >
            Assign Route
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="px-3.5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
          >
            Add Passenger
          </button>
        </div>
      }
    >
      <section>
        <h1 className="font-headline text-headline-lg text-graphite">Passenger Directory</h1>
        <p className="font-body text-body-md text-sage-text">
          {(workspace?.analytics.registeredPassengers ?? 2140).toLocaleString()} registered students,
          faculty, and staff across {routes.length} active routes.
        </p>
      </section>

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
                placeholder="Search name or institution ID..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-border-grey bg-warm-ivory/60 font-body text-body-sm text-graphite focus:border-graphite focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as any)}
              className="px-3 py-2 rounded-md border border-border-grey font-label text-label-sm text-graphite bg-pure-white"
            >
              <option value="all">All Roles</option>
              <option value="Student">Student</option>
              <option value="Faculty">Faculty</option>
              <option value="Employee">Employee</option>
            </select>
          </div>
          <span className="font-label text-label-sm text-sage-text tabular-nums">
            {selectedIds.length} selected for bulk assignment
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-sage/60 border-b border-border-grey">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedIds.length === filtered.length}
                    onChange={toggleAll}
                    aria-label="Select all passengers"
                    className="rounded border-border-grey text-graphite cursor-pointer"
                  />
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Name</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Institution ID
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Role &amp; Dept
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Assigned Route
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Pickup Stop</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Status</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-grey text-body-sm">
              {filtered.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <tr
                    key={p.id}
                    className={checked ? 'bg-lime-tint/40' : 'hover:bg-warm-ivory/60'}
                  >
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(p.id)}
                        aria-label={`Select ${p.name}`}
                        className="rounded border-border-grey text-graphite cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3.5 font-headline text-title-md text-graphite">
                      <button
                        type="button"
                        onClick={() => navigate(`/passengers/${p.id}`)}
                        className="hover:underline underline-offset-4 cursor-pointer"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 tabular-nums">{p.institutionId}</td>
                    <td className="px-4 py-3.5">
                      {p.role} · {p.department}
                    </td>
                    <td className="px-4 py-3.5 text-sage-text">{p.routeName}</td>
                    <td className="px-4 py-3.5">{p.pickupStop}</td>
                    <td className="px-4 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-success-surface text-success-text font-label text-label-sm">
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditPassenger(p)}
                          className="px-2.5 py-1 rounded-sm border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingPassenger(p)}
                          className="px-2.5 py-1 rounded-sm bg-coral-surface text-coral-text font-label text-label-sm hover:opacity-85 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bulk CSV Import Modal */}
      {csvOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-lg bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-graphite">
                Bulk Import Passengers (CSV)
              </h2>
              <button type="button" onClick={() => setCsvOpen(false)} className="text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-4 rounded-md border border-dashed border-graphite/40 bg-warm-ivory flex flex-col gap-2">
              <span className="font-label text-label-md text-graphite">
                Paste Sharda University CSV roster rows
              </span>
              <span className="font-body text-body-sm text-sage-text">
                Columns: Name, Institution ID, Role, Department, Pickup Stop
              </span>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-md border border-border-grey bg-pure-white p-2.5 font-body text-body-sm text-graphite"
              />
            </div>
            <button
              type="button"
              onClick={handleBulkImport}
              disabled={saving}
              className="w-full py-2.5 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Importing...' : 'Validate & Import'}
            </button>
          </div>
        </div>
      )}

      {/* Assign Route Modal */}
      {assignOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">
                Assign Route ({selectedIds.length} Selected)
              </h3>
              <button type="button" onClick={() => setAssignOpen(false)} className="p-1 text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAssignRoute} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Target Route</span>
                <select
                  value={assignRouteId}
                  onChange={(e) => setAssignRouteId(e.target.value)}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Pickup Stop</span>
                <input
                  type="text"
                  value={assignStop}
                  onChange={(e) => setAssignStop(e.target.value)}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAssignOpen(false)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer">
                  {saving ? 'Assigning...' : 'Apply Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Passenger Modal */}
      {addOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">Add Passenger</h3>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddPassenger} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Full name</span>
                <input type="text" required value={newPassenger.name} onChange={(e) => setNewPassenger((f) => ({ ...f, name: e.target.value }))} placeholder="Ananya Verma" className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Institution ID</span>
                  <input type="text" value={newPassenger.institutionId} onChange={(e) => setNewPassenger((f) => ({ ...f, institutionId: e.target.value }))} placeholder="SU-2026-4410" className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Role</span>
                  <select value={newPassenger.role} onChange={(e) => setNewPassenger((f) => ({ ...f, role: e.target.value as any }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite">
                    <option value="Student">Student</option>
                    <option value="Faculty">Faculty</option>
                    <option value="Employee">Employee</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Department</span>
                <input type="text" value={newPassenger.department} onChange={(e) => setNewPassenger((f) => ({ ...f, department: e.target.value }))} placeholder="B.Tech CSE" className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Assigned Route</span>
                <select value={newPassenger.routeId} onChange={(e) => setNewPassenger((f) => ({ ...f, routeId: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite">
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>{r.code} · {r.name}</option>
                  ))}
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer">
                  {saving ? 'Adding...' : 'Save Passenger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Passenger Modal */}
      {editingPassenger && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-lg bg-pure-white border border-border-grey rounded-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">Edit Passenger</h3>
              <button type="button" onClick={() => setEditingPassenger(null)} className="p-1 text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSavePassengerEdit} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Full name</span>
                  <input type="text" required value={editPassengerForm.name} onChange={(e) => setEditPassengerForm((f) => ({ ...f, name: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Institution ID</span>
                  <input type="text" value={editPassengerForm.institutionId} onChange={(e) => setEditPassengerForm((f) => ({ ...f, institutionId: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Role</span>
                  <select value={editPassengerForm.role} onChange={(e) => setEditPassengerForm((f) => ({ ...f, role: e.target.value as Passenger['role'] }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite bg-pure-white">
                    <option value="Student">Student</option>
                    <option value="Faculty">Faculty</option>
                    <option value="Employee">Employee</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Status</span>
                  <select value={editPassengerForm.status} onChange={(e) => setEditPassengerForm((f) => ({ ...f, status: e.target.value as Passenger['status'] }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite bg-pure-white">
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Department</span>
                  <input type="text" value={editPassengerForm.department} onChange={(e) => setEditPassengerForm((f) => ({ ...f, department: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Phone</span>
                  <input type="tel" value={editPassengerForm.phone} onChange={(e) => setEditPassengerForm((f) => ({ ...f, phone: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-md text-graphite">Email</span>
                  <input type="email" value={editPassengerForm.email} onChange={(e) => setEditPassengerForm((f) => ({ ...f, email: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Assigned Route</span>
                  <select value={editPassengerForm.routeId} onChange={(e) => setEditPassengerForm((f) => ({ ...f, routeId: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite bg-pure-white">
                    {!routes.some((r) => r.id === editPassengerForm.routeId) && (
                      <option value={editPassengerForm.routeId}>{editingPassenger.routeName}</option>
                    )}
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>{r.code} - {r.name}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Pickup Stop</span>
                  <input type="text" value={editPassengerForm.pickupStop} onChange={(e) => setEditPassengerForm((f) => ({ ...f, pickupStop: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingPassenger(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Passenger Confirmation */}
      {deletingPassenger && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-graphite">Delete Passenger</h3>
            <p className="font-body text-body-md text-sage-text">
              Remove <span className="font-medium text-graphite">{deletingPassenger.name}</span> ({deletingPassenger.institutionId}) from this institution's roster?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingPassenger(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
              <button type="button" disabled={saving} onClick={handleDeletePassenger} className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-md cursor-pointer disabled:opacity-60">
                {saving ? 'Deleting...' : 'Delete Passenger'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
