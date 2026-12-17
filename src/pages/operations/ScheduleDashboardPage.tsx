import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';
import type { ScheduleItem } from '../../types/routesync';

export function ScheduleDashboardPage() {
  const { workspace, apiFetch, refreshWorkspace, showToast } = useApp();
  const schedules = workspace?.schedules || [];
  const routes = workspace?.routes || [];

  const [shiftFilter, setShiftFilter] = useState<'Morning Pickup' | 'Evening Drop-off'>('Morning Pickup');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    routeId: routes[0]?.id || 'r1',
    shift: 'Morning Pickup' as 'Morning Pickup' | 'Evening Drop-off',
    departureTime: '07:45 AM',
    estArrival: '08:28 AM',
    operatingDays: 'Mon – Sat',
    notifyPassengers: true,
  });
  const [editingSchedule, setEditingSchedule] = useState<ScheduleItem | null>(null);
  const [deletingSchedule, setDeletingSchedule] = useState<ScheduleItem | null>(null);
  const [editForm, setEditForm] = useState({
    shift: 'Morning Pickup' as 'Morning Pickup' | 'Evening Drop-off',
    departureTime: '',
    estArrival: '',
    operatingDays: '',
    status: 'Active' as 'Active' | 'Paused',
  });

  const filtered = useMemo(() => {
    const matches = schedules.filter((s) => s.shift === shiftFilter);
    return matches.length > 0 ? matches : schedules;
  }, [schedules, shiftFilter]);

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/schedules', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await refreshWorkspace();
      showToast('success', 'Schedule saved and synced');
      setModalOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to create schedule');
    } finally {
      setSaving(false);
    }
  };

  const openEditSchedule = (sched: ScheduleItem) => {
    setEditingSchedule(sched);
    setEditForm({
      shift: sched.shift,
      departureTime: sched.departureTime,
      estArrival: sched.estArrival,
      operatingDays: sched.operatingDays,
      status: sched.status,
    });
  };

  const handleSaveScheduleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchedule) return;
    setSaving(true);
    try {
      await apiFetch(`/api/schedules/${editingSchedule.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      await refreshWorkspace();
      showToast('success', `Updated schedule for ${editingSchedule.routeName}`);
      setEditingSchedule(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update schedule');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSchedule = async () => {
    if (!deletingSchedule) return;
    setSaving(true);
    try {
      await apiFetch(`/api/schedules/${deletingSchedule.id}`, { method: 'DELETE' });
      await refreshWorkspace();
      showToast('success', `Deleted schedule for ${deletingSchedule.routeName}`);
      setDeletingSchedule(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete schedule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Schedules"
      headerActions={
        <button
          type="button"
          onClick={() => {
            setForm((f) => ({ ...f, routeId: routes[0]?.id || 'r1', shift: shiftFilter }));
            setModalOpen(true);
          }}
          className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
        >
          Create Schedule
        </button>
      }
    >
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-graphite">Schedule Calendar</h1>
          <p className="font-body text-body-md text-sage-text">
            Morning pickup and evening drop-off timetables across Mon–Sat operating days.
          </p>
        </div>
        <div className="flex items-center gap-2 p-1 rounded-md bg-pure-white border border-border-grey">
          <button
            type="button"
            onClick={() => setShiftFilter('Morning Pickup')}
            className={`px-3 py-1.5 rounded-sm font-label text-label-sm cursor-pointer ${
              shiftFilter === 'Morning Pickup'
                ? 'bg-graphite text-on-graphite'
                : 'text-sage-text hover:text-graphite'
            }`}
          >
            Morning Pickup
          </button>
          <button
            type="button"
            onClick={() => setShiftFilter('Evening Drop-off')}
            className={`px-3 py-1.5 rounded-sm font-label text-label-sm cursor-pointer ${
              shiftFilter === 'Evening Drop-off'
                ? 'bg-graphite text-on-graphite'
                : 'text-sage-text hover:text-graphite'
            }`}
          >
            Evening Drop-off
          </button>
        </div>
      </section>

      <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-sage/60 border-b border-border-grey">
              <tr>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Route</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Shift</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Departure</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Est. Arrival</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Vehicle &amp; Driver
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">
                  Operating Days
                </th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Status</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-grey text-body-sm">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-warm-ivory/60">
                  <td className="px-4 py-3.5 font-headline text-title-md text-graphite">
                    {s.routeName}
                  </td>
                  <td className="px-4 py-3.5 text-sage-text">{s.shift}</td>
                  <td className="px-4 py-3.5 tabular-nums font-medium">{s.departureTime}</td>
                  <td className="px-4 py-3.5 tabular-nums">{s.estArrival}</td>
                  <td className="px-4 py-3.5">
                    {s.vehicleReg} · {s.driverName}
                  </td>
                  <td className="px-4 py-3.5">{s.operatingDays}</td>
                  <td className="px-4 py-3.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-success-surface text-success-text font-label text-label-sm">
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditSchedule(s)}
                        className="px-2.5 py-1 rounded-sm border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingSchedule(s)}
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

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center"
        >
          <form
            onSubmit={handleCreateSchedule}
            className="w-full max-w-lg bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border-grey">
              <h2 className="font-headline text-headline-md text-graphite">Create Schedule</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-sage-text hover:text-graphite cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-md">Route</span>
                <select
                  value={form.routeId}
                  onChange={(e) => setForm((f) => ({ ...f, routeId: e.target.value }))}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-md"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-md">Shift</span>
                <select
                  value={form.shift}
                  onChange={(e) => setForm((f) => ({ ...f, shift: e.target.value as any }))}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-md"
                >
                  <option value="Morning Pickup">Morning Pickup</option>
                  <option value="Evening Drop-off">Evening Drop-off</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Departure time</span>
                <input
                  type="text"
                  value={form.departureTime}
                  onChange={(e) => setForm((f) => ({ ...f, departureTime: e.target.value }))}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Expected arrival</span>
                <input
                  type="text"
                  value={form.estArrival}
                  onChange={(e) => setForm((f) => ({ ...f, estArrival: e.target.value }))}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-md"
                />
              </label>
              <label className="sm:col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.notifyPassengers}
                  onChange={(e) => setForm((f) => ({ ...f, notifyPassengers: e.target.checked }))}
                  className="rounded border-border-grey text-graphite"
                />
                <span className="font-body text-body-sm text-graphite">
                  Notify assigned passengers of schedule update
                </span>
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Schedule'}
            </button>
          </form>
        </div>
      )}

      {editingSchedule && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <form onSubmit={handleSaveScheduleEdit} className="w-full max-w-lg bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey">
              <h2 className="font-headline text-headline-md text-graphite">Edit Schedule - {editingSchedule.routeName}</h2>
              <button type="button" onClick={() => setEditingSchedule(null)} className="text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Shift</span>
                <select value={editForm.shift} onChange={(e) => setEditForm((f) => ({ ...f, shift: e.target.value as 'Morning Pickup' | 'Evening Drop-off' }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md">
                  <option value="Morning Pickup">Morning Pickup</option>
                  <option value="Evening Drop-off">Evening Drop-off</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Status</span>
                <select value={editForm.status} onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value as 'Active' | 'Paused' }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md">
                  <option value="Active">Active</option>
                  <option value="Paused">Paused</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Departure time</span>
                <input type="text" required value={editForm.departureTime} onChange={(e) => setEditForm((f) => ({ ...f, departureTime: e.target.value }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">Expected arrival</span>
                <input type="text" required value={editForm.estArrival} onChange={(e) => setEditForm((f) => ({ ...f, estArrival: e.target.value }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md" />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-md">Operating days</span>
                <input type="text" value={editForm.operatingDays} onChange={(e) => setEditForm((f) => ({ ...f, operatingDays: e.target.value }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingSchedule(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60">
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingSchedule && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-graphite">Delete Schedule</h3>
            <p className="font-body text-body-md text-sage-text">
              Delete the {deletingSchedule.shift} schedule for <span className="font-medium text-graphite">{deletingSchedule.routeName}</span> ({deletingSchedule.departureTime} departure)?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingSchedule(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
              <button type="button" disabled={saving} onClick={handleDeleteSchedule} className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-md cursor-pointer disabled:opacity-60">
                {saving ? 'Deleting...' : 'Delete Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
