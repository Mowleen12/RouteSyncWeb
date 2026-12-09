import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';

export function ComplaintsIncidentsPage() {
  const { workspace, apiFetch, refreshWorkspace, showToast } = useApp();
  const complaints = workspace?.complaints || [];

  const [selectedId, setSelectedId] = useState<string>(complaints[0]?.id || 'c1');
  const selected = complaints.find((c) => c.id === selectedId) || complaints[0];

  const [assignedStaff, setAssignedStaff] = useState(
    selected?.assignedStaff || 'Vikram Mehta (Transport Admin)'
  );
  const [resolutionNotes, setResolutionNotes] = useState(selected?.resolutionNotes || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (selected) {
      setAssignedStaff(selected.assignedStaff);
      setResolutionNotes(selected.resolutionNotes);
    }
  }, [selected?.id]);

  const totalCount = complaints.length;
  const openCount = complaints.filter((c) => c.status === 'Open').length;
  const inProgCount = complaints.filter((c) => c.status === 'In Progress').length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
  const incidentCount = complaints.filter((c) => c.isIncident && c.status !== 'Resolved').length;

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await apiFetch(`/api/complaints/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedStaff,
          resolutionNotes,
          status: 'Resolved',
        }),
      });
      await refreshWorkspace();
      showToast('success', `${selected.ticketCode} marked as Resolved & passenger notified`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update complaint');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Complaints & Incidents"
      headerActions={
        <span className="px-3 py-1 rounded-full bg-coral-surface text-coral-text font-label text-label-sm tabular-nums">
          {openCount + inProgCount} Active Tickets
        </span>
      }
    >
      {/* 5 Summary KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <article className="bg-pure-white border border-border-grey rounded-lg p-4">
          <span className="font-label text-label-sm text-sage-text block">Total</span>
          <span className="font-stat text-headline-md text-graphite tabular-nums">
            {totalCount}
          </span>
        </article>
        <article className="bg-pure-white border border-border-grey rounded-lg p-4">
          <span className="font-label text-label-sm text-sage-text block">Open</span>
          <span className="font-stat text-headline-md text-coral-text tabular-nums">
            {openCount}
          </span>
        </article>
        <article className="bg-pure-white border border-border-grey rounded-lg p-4">
          <span className="font-label text-label-sm text-sage-text block">In Progress</span>
          <span className="font-stat text-headline-md text-warning-text tabular-nums">
            {inProgCount}
          </span>
        </article>
        <article className="bg-pure-white border border-border-grey rounded-lg p-4">
          <span className="font-label text-label-sm text-sage-text block">Resolved</span>
          <span className="font-stat text-headline-md text-success-text tabular-nums">
            {resolvedCount}
          </span>
        </article>
        <article className="bg-pure-white border border-coral/40 rounded-lg p-4">
          <span className="font-label text-label-sm text-coral-text block">Active Incidents</span>
          <span className="font-stat text-headline-md text-coral-text tabular-nums">
            {incidentCount}
          </span>
        </article>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-pure-white border border-border-grey rounded-lg overflow-hidden">
          <div className="p-5 border-b border-border-grey">
            <h2 className="font-headline text-headline-sm text-graphite">
              Complaint &amp; Incident Queue
            </h2>
          </div>
          <div className="divide-y divide-border-grey">
            {complaints.map((c) => {
              const isSel = selected?.id === c.id;
              const statusCls =
                c.status === 'Resolved'
                  ? 'bg-success-surface text-success-text'
                  : c.status === 'In Progress'
                  ? 'bg-warning-surface text-warning-text'
                  : 'bg-coral-surface text-coral-text';
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left p-5 flex items-start justify-between gap-4 cursor-pointer transition-colors ${
                    isSel ? 'bg-lime-tint/30' : 'hover:bg-warm-ivory/60'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-label text-label-sm text-graphite tabular-nums">
                        {c.ticketCode}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-coral-surface text-coral-text font-label text-label-sm">
                        {c.priority} · {c.category}
                      </span>
                    </div>
                    <p className="font-headline text-title-md text-graphite">{c.summary}</p>
                    <p className="font-body text-body-sm text-sage-text">{c.meta}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${statusCls}`}
                  >
                    {c.status}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Resolution Workflow Panel */}
        {selected && (
          <form
            onSubmit={handleResolve}
            className="lg:col-span-5 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4 self-start"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-graphite">Resolution Workflow</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-light-sage font-label text-label-sm text-graphite tabular-nums">
                {selected.ticketCode}
              </span>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-graphite">Assign staff</span>
              <select
                value={assignedStaff}
                onChange={(e) => setAssignedStaff(e.target.value)}
                className="px-3 py-2 rounded-md border border-border-grey text-body-md text-graphite"
              >
                <option value="Vikram Mehta (Transport Admin)">
                  Vikram Mehta (Transport Admin)
                </option>
                <option value="Fleet Hardware Team">Fleet Hardware Team</option>
                <option value="Ritu Malhotra (Operations Staff)">
                  Ritu Malhotra (Operations Staff)
                </option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-graphite">Resolution notes</span>
              <textarea
                rows={4}
                required
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Enter investigation steps and resolution remarks..."
                className="px-3 py-2 rounded-md border border-border-grey text-body-md text-graphite"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Updating...' : 'Mark Resolved & Notify Passenger'}
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
