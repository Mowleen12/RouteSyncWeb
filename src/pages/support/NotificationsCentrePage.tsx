import React, { useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';
import type { NotificationItem } from '../../types/routesync';

export function NotificationsCentrePage() {
  const { workspace, apiFetch, refreshWorkspace, showToast } = useApp();
  const notifications = workspace?.notifications || [];
  const supportTickets = workspace?.supportTickets || [];
  const routes = workspace?.routes || [];

  const [tab, setTab] = useState<'compose' | 'history' | 'support'>('compose');
  const [title, setTitle] = useState('Route R-04 Delay Notice');
  const [audience, setAudience] = useState('Specific Route: Noida City Centre – Campus');
  const [message, setMessage] = useState(
    'Vehicle UP 16 BT 4092 is delayed by 12 minutes due to DND Flyway congestion. Updated ETA at Botanical Garden: 08:27 AM.'
  );
  const [sending, setSending] = useState(false);
  const [deletingNotification, setDeletingNotification] = useState<NotificationItem | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await apiFetch('/api/notifications', {
        method: 'POST',
        body: JSON.stringify({ title, audience, message }),
      });
      await refreshWorkspace();
      showToast('success', 'Broadcast notification sent to recipients');
      setTab('history');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to send notification');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteNotification = async () => {
    if (!deletingNotification) return;
    setSending(true);
    try {
      await apiFetch(`/api/notifications/${deletingNotification.id}`, { method: 'DELETE' });
      await refreshWorkspace();
      showToast('success', `Deleted notification "${deletingNotification.title}"`);
      setDeletingNotification(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete notification');
    } finally {
      setSending(false);
    }
  };

  return (
    <AppShell
      title="Notifications"
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('compose')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'compose'
                ? 'bg-electric-lime text-on-electric-lime border border-graphite/20'
                : 'bg-pure-white border border-border-grey text-graphite'
            }`}
          >
            Send Announcement
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'history'
                ? 'bg-graphite text-on-graphite'
                : 'bg-pure-white border border-border-grey text-graphite'
            }`}
          >
            History ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('support')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'support'
                ? 'bg-graphite text-on-graphite'
                : 'bg-pure-white border border-border-grey text-graphite'
            }`}
          >
            Reported Support
          </button>
        </div>
      }
    >
      {/* Tab 1: Compose + Mobile Preview */}
      {tab === 'compose' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSend}
            className="lg:col-span-7 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4"
          >
            <h1 className="font-headline text-headline-md text-graphite">Create Announcement</h1>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-graphite">Title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-graphite">Target audience</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
              >
                <option value="All Passengers (2,140)">All Passengers (2,140)</option>
                <option value="All On-Duty Drivers (48)">All On-Duty Drivers (48)</option>
                {routes.map((r) => (
                  <option key={r.id} value={`Specific Route: ${r.name}`}>
                    Specific Route: {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-graphite">Message</span>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={sending}
              className="px-5 py-2.5 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md self-start hover:bg-lime-tint cursor-pointer disabled:opacity-60"
            >
              {sending ? 'Sending...' : 'Send Notification Now'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-graphite text-on-graphite rounded-lg p-6 flex flex-col gap-4">
            <span className="font-label text-label-sm text-electric-lime">MOBILE APP PREVIEW</span>
            <div className="p-4 rounded-md bg-pure-white text-graphite flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-headline text-title-md">{title || 'Untitled Notice'}</span>
                <span className="font-label text-label-sm text-sage-text">Now</span>
              </div>
              <p className="font-body text-body-sm text-sage-text">
                {message || 'Your message preview will appear here...'}
              </p>
              <span className="font-label text-label-sm text-sage-text pt-1 border-t border-border-grey mt-1">
                Audience: {audience}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Tab 2: History */}
      {tab === 'history' && (
        <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
          <div className="p-5 border-b border-border-grey">
            <h2 className="font-headline text-headline-sm text-graphite">Notification History</h2>
          </div>
          <div className="divide-y divide-border-grey px-5 text-body-sm">
            {notifications.map((n) => (
              <div key={n.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="font-headline text-title-md text-graphite block">{n.title}</span>
                  <span className="text-sage-text block">{n.message}</span>
                  <span className="font-label text-label-sm text-sage-text">
                    Target: {n.audience} · {n.sentAt}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2.5 py-0.5 rounded-full bg-success-surface text-success-text font-label text-label-sm shrink-0">
                    {n.deliveredText}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeletingNotification(n)}
                    className="px-2.5 py-1 rounded-sm bg-coral-surface text-coral-text font-label text-label-sm hover:opacity-85 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab 3: Privacy-Guarded Support Escalations */}
      {tab === 'support' && (
        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-headline-sm text-graphite">
                Reported Support Escalations
              </h2>
              <p className="font-body text-body-sm text-sage-text">
                Restricted view: only conversations flagged by passengers or drivers for transport
                desk intervention.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-light-sage font-label text-label-sm text-graphite">
              Privacy Guarded
            </span>
          </div>
          <div className="flex flex-col gap-3">
            {supportTickets.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-md bg-warm-ivory border border-border-grey flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <span className="font-headline text-title-md text-graphite block">
                    Ticket #{t.ticketCode} · {t.title}
                  </span>
                  <span className="font-body text-body-sm text-sage-text">
                    Passenger: {t.passengerName} · Driver: {t.driverName} · Route: {t.routeName}
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-warning-surface text-warning-text font-label text-label-sm">
                  {t.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {deletingNotification && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-graphite">Delete Notification</h3>
            <p className="font-body text-body-md text-sage-text">
              Delete <span className="font-medium text-graphite">{deletingNotification.title}</span> from notification history? It will no longer appear in the mobile inbox.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingNotification(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
              <button type="button" disabled={sending} onClick={handleDeleteNotification} className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-md cursor-pointer disabled:opacity-60">
                {sending ? 'Deleting...' : 'Delete Notification'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
