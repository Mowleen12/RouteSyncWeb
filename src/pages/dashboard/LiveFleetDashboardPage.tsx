import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { OlaMapView } from '../../components/OlaMapView';
import { useApp } from '../../context/AppContext';
import type { VehicleStatus } from '../../types/routesync';

const STATUS_BADGE: Record<VehicleStatus, string> = {
  'On Route': 'bg-success-surface text-success-text',
  Delayed: 'bg-coral-surface text-coral-text',
  Idle: 'bg-warm-ivory border border-border-grey text-sage-text',
  Offline: 'bg-light-sage text-sage-text',
  Maintenance: 'bg-warning-surface text-warning-text',
};

export function LiveFleetDashboardPage() {
  const { workspace, globalSearch, navigate, apiFetch, refreshWorkspace, showToast } = useApp();

  const vehicles = workspace?.vehicles || [];
  const routes = workspace?.routes || [];
  const drivers = workspace?.drivers || [];

  const [search, setSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState('all');
  const [driverFilter, setDriverFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VehicleStatus>('all');
  const [selectedId, setSelectedId] = useState<string>('veh-1');
  const [messageModalOpen, setMessageModalOpen] = useState(false);
  const [driverMessage, setDriverMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const effectiveQuery = (search || globalSearch).trim().toLowerCase();

  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (routeFilter !== 'all' && v.routeId !== routeFilter) return false;
      if (driverFilter !== 'all' && v.driverId !== driverFilter) return false;
      if (effectiveQuery) {
        const hay = `${v.registration} ${v.driverName} ${v.routeName} ${v.currentLocation}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [vehicles, statusFilter, routeFilter, driverFilter, effectiveQuery]);

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedId) || filteredVehicles[0] || vehicles[0];

  const statusCounts = useMemo(() => {
    const counts = {
      all: vehicles.length,
      'On Route': 0,
      Delayed: 0,
      Idle: 0,
      Offline: 0,
      Maintenance: 0,
    };
    for (const v of vehicles) {
      counts[v.status] = (counts[v.status] || 0) + 1;
    }
    return counts;
  }, [vehicles]);

  const selectedDriverAvatar =
    drivers.find((d) => d.id === selectedVehicle?.driverId)?.avatar ||
    '/src/assets/images/avatar_rajesh_kumar_1796543572432.jpg';

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle || !driverMessage.trim()) return;
    setSendingMsg(true);
    try {
      await apiFetch('/api/notifications', {
        method: 'POST',
        body: JSON.stringify({
          title: `Dispatch Alert · ${selectedVehicle.registration}`,
          audience: `Driver: ${selectedVehicle.driverName}`,
          message: driverMessage.trim(),
        }),
      });
      await refreshWorkspace();
      showToast('success', `Message dispatched to ${selectedVehicle.driverName}`);
      setDriverMessage('');
      setMessageModalOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to dispatch message');
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <AppShell title="Live Fleet">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left Filter & Vehicle List Panel (4 cols) */}
        <section
          aria-label="Fleet filters and vehicle list"
          className="xl:col-span-4 bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-headline text-headline-md text-graphite">Live Fleet</h1>
              <p className="font-body text-body-sm text-sage-text tabular-nums">
                {workspace?.analytics.totalVehicles ?? vehicles.length} vehicles tracked · Auto-refresh 5s
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-lime-tint border border-graphite/20 font-label text-label-sm text-graphite">
              <span
                className="w-2 h-2 rounded-full bg-electric-lime border border-graphite"
                aria-hidden="true"
              />
              Live GPS
            </span>
          </div>

          {/* Search Vehicle */}
          <div className="relative">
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
              placeholder="Search registration, driver, or route..."
              className="w-full pl-9 pr-3 py-2 rounded-md border border-border-grey bg-warm-ivory/60 font-body text-body-sm text-graphite placeholder:text-sage-text focus:border-graphite focus:outline-none"
            />
          </div>

          {/* Route & Driver Filters */}
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by route"
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-border-grey bg-pure-white font-label text-label-sm text-graphite focus:border-graphite focus:outline-none"
            >
              <option value="all">All Routes ({routes.length})</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} · {r.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by driver"
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-border-grey bg-pure-white font-label text-label-sm text-graphite focus:border-graphite focus:outline-none"
            >
              <option value="all">All Drivers ({drivers.length})</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter Chips */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by vehicle status">
            {(['all', 'On Route', 'Delayed', 'Idle', 'Offline', 'Maintenance'] as const).map(
              (st) => {
                const active = statusFilter === st;
                const label = st === 'all' ? 'All' : st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm tabular-nums cursor-pointer transition-colors ${
                      active
                        ? 'bg-graphite text-on-graphite'
                        : st === 'Delayed'
                        ? 'bg-coral-surface text-coral-text hover:bg-coral/20'
                        : 'bg-warm-ivory text-sage-text border border-border-grey hover:bg-light-sage'
                    }`}
                  >
                    {label} ({statusCounts[st]})
                  </button>
                );
              }
            )}
          </div>

          {/* Vehicle List */}
          <div className="flex flex-col gap-2.5 overflow-y-auto max-h-[540px]">
            {filteredVehicles.map((v) => {
              const selected = selectedVehicle?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedId(v.id)}
                  className={`text-left p-3.5 rounded-md flex flex-col gap-1.5 transition-colors duration-state-change cursor-pointer ${
                    selected
                      ? 'border-2 border-graphite bg-lime-tint/40'
                      : 'border border-border-grey bg-pure-white hover:bg-warm-ivory'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline text-title-md text-graphite tabular-nums">
                      {v.registration}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm ${STATUS_BADGE[v.status]}`}
                    >
                      {v.status}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-graphite">{v.routeName}</span>
                  <div className="flex items-center justify-between text-label-sm text-sage-text">
                    <span>{v.driverName}</span>
                    <span
                      className={`tabular-nums ${
                        v.status === 'Delayed' ? 'text-coral-text font-semibold' : ''
                      }`}
                    >
                      {v.etaLabel}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredVehicles.length === 0 && (
              <div className="p-6 text-center rounded-md border border-border-grey bg-warm-ivory">
                <p className="font-body text-body-sm text-sage-text">
                  No vehicles match the active filters.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Main Interactive Map + Vehicle Live Details Drawer (8 cols) */}
        <section
          aria-label="Interactive fleet map and vehicle details"
          className="xl:col-span-8 bg-pure-white border border-border-grey rounded-lg overflow-hidden flex flex-col relative min-h-[680px]"
        >
          {/* Interactive Ola Maps & Corridor Canvas */}
          <div className="relative flex-1 bg-warm-ivory min-h-[420px] overflow-hidden">
            <OlaMapView
              mode="fleet"
              vehicles={filteredVehicles.length > 0 ? filteredVehicles : vehicles}
              stops={workspace?.stops || []}
              selectedVehicleId={selectedVehicle?.id}
              onSelectVehicle={(id) => setSelectedId(id)}
              heightClass="h-[440px]"
              showControls
              label="Greater Noida & Noida Corridor"
            />
          </div>

          {/* Vehicle Live Details Panel (Screen 08 Inline Drawer) */}
          {selectedVehicle && (
            <div className="bg-pure-white border-t border-border-grey p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-border-grey">
                <div className="flex items-center gap-4">
                  <img
                    src={selectedDriverAvatar}
                    alt={selectedVehicle.driverName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-border-grey"
                  />
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-headline text-headline-sm text-graphite tabular-nums">
                        {selectedVehicle.registration}
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          STATUS_BADGE[selectedVehicle.status]
                        }`}
                      >
                        {selectedVehicle.status}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-sage-text">
                      {selectedVehicle.routeName} · Driver: {selectedVehicle.driverName} (
                      {selectedVehicle.driverPhone || '+91 98110 44210'})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/trips')}
                    className="px-4 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-md text-graphite hover:bg-light-sage cursor-pointer"
                  >
                    View Trip Route
                  </button>
                  <button
                    type="button"
                    onClick={() => setMessageModalOpen(true)}
                    className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer"
                  >
                    Message Driver
                  </button>
                </div>
              </div>

              {/* Telemetry Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-border-grey">
                <div>
                  <span className="font-label text-label-sm text-sage-text block">
                    Current Location
                  </span>
                  <span className="font-body text-body-md text-graphite font-medium">
                    {selectedVehicle.currentLocation}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-sage-text block">
                    Trip Start &amp; Duration
                  </span>
                  <span className="font-body text-body-md text-graphite tabular-nums">
                    {selectedVehicle.tripTiming}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-sage-text block">GPS Status</span>
                  <span className="font-body text-body-md text-graphite tabular-nums">
                    {selectedVehicle.gpsStatusText}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-sage-text block">
                    Onboard Passengers
                  </span>
                  <span className="font-body text-body-md text-graphite tabular-nums">
                    {selectedVehicle.onboardCount} / {selectedVehicle.capacity} seats
                  </span>
                </div>
              </div>

              {/* Upcoming Stops Timeline */}
              <div className="pt-4">
                <span className="font-label text-label-sm text-sage-text block mb-3">
                  UPCOMING STOPS
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-md bg-lime-tint/60 border border-graphite/20 flex items-center justify-between">
                    <div>
                      <span className="font-label text-label-md text-graphite block">
                        Botanical Garden
                      </span>
                      <span className="font-body text-body-sm text-sage-text">
                        Next stop · 14 waiting
                      </span>
                    </div>
                    <span className="font-label text-label-sm text-graphite tabular-nums">
                      08:15 AM
                    </span>
                  </div>
                  <div className="p-3 rounded-md bg-warm-ivory border border-border-grey flex items-center justify-between">
                    <div>
                      <span className="font-label text-label-md text-graphite block">
                        Okhla Bird Sanctuary
                      </span>
                      <span className="font-body text-body-sm text-sage-text">6 waiting</span>
                    </div>
                    <span className="font-label text-label-sm text-sage-text tabular-nums">
                      08:21 AM
                    </span>
                  </div>
                  <div className="p-3 rounded-md bg-warm-ivory border border-border-grey flex items-center justify-between">
                    <div>
                      <span className="font-label text-label-md text-graphite block">
                        University Campus
                      </span>
                      <span className="font-body text-body-sm text-sage-text">
                        Final destination
                      </span>
                    </div>
                    <span className="font-label text-label-sm text-sage-text tabular-nums">
                      08:28 AM
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Dispatch Message to Driver Modal */}
      {messageModalOpen && selectedVehicle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="msg-driver-title"
          className="fixed inset-0 z-50 bg-graphite/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 id="msg-driver-title" className="font-headline text-headline-sm text-graphite">
                Message Driver · {selectedVehicle.driverName}
              </h3>
              <button
                type="button"
                onClick={() => setMessageModalOpen(false)}
                className="p-1 text-sage-text hover:text-graphite cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSendMessage} className="flex flex-col gap-4">
              <p className="font-body text-body-sm text-sage-text">
                Direct dispatch instruction to {selectedVehicle.registration} ({selectedVehicle.routeName}).
              </p>
              <textarea
                rows={3}
                required
                value={driverMessage}
                onChange={(e) => setDriverMessage(e.target.value)}
                placeholder="e.g., Please hold 2 mins at Botanical Garden for late lab group."
                className="w-full rounded-md border border-border-grey px-3.5 py-2.5 font-body text-body-md text-graphite focus:border-graphite focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMessageModalOpen(false)}
                  className="px-4 py-2 rounded-md border border-border-grey bg-pure-white font-label text-label-md text-graphite cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingMsg}
                  className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer disabled:opacity-60"
                >
                  {sendingMsg ? 'Sending...' : 'Send Dispatch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
