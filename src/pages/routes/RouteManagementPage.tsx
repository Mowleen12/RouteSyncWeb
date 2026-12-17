import React, { useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { OlaMapView } from '../../components/OlaMapView';
import { useApp } from '../../context/AppContext';
import type { RouteStop, TransitRoute } from '../../types/routesync';

export function RouteManagementPage() {
  const { workspace, apiFetch, refreshWorkspace, showToast } = useApp();
  const routes = workspace?.routes || [];
  const stops = workspace?.stops || [];
  const vehicles = workspace?.vehicles || [];
  const drivers = workspace?.drivers || [];

  const [tab, setTab] = useState<'directory' | 'builder' | 'stops'>('directory');
  const [routeName, setRouteName] = useState('Sector 18 – University Campus');
  const [builderVehicle, setBuilderVehicle] = useState(vehicles[0]?.registration || 'DL 3C AB 1234');
  const [builderDriver, setBuilderDriver] = useState(drivers[0]?.name || 'Rajesh Kumar');
  const [builderStops, setBuilderStops] = useState<
    Array<{ id: string; name: string; timing: string; type: 'Pickup' | 'Drop-off'; lat: number; lng: number }>
  >([
    { id: 'bs-1', name: 'Sector 18 Metro', timing: 'Origin · 07:45 AM', type: 'Pickup', lat: 28.5708, lng: 77.3261 },
    { id: 'bs-2', name: 'Botanical Garden', timing: 'Stop 2 · 08:02 AM', type: 'Pickup', lat: 28.5642, lng: 77.3342 },
    { id: 'bs-3', name: 'Okhla Bird Sanctuary', timing: 'Stop 3 · 08:15 AM', type: 'Pickup', lat: 28.5561, lng: 77.3094 },
    { id: 'bs-4', name: 'Sharda University Main Gate', timing: 'Destination · 08:28 AM', type: 'Drop-off', lat: 28.4729, lng: 77.4844 },
  ]);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]> | undefined>(undefined);
  const [routeDistanceText, setRouteDistanceText] = useState('24.8 km');
  const [routeDurationText, setRouteDurationText] = useState('43 min');
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [saving, setSaving] = useState(false);

  const [addStopOpen, setAddStopOpen] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeSuggestions, setPlaceSuggestions] = useState<
    Array<{ place_id: string; description: string; lat?: number; lng?: number }>
  >([]);
  const [stopForm, setStopForm] = useState({
    name: '',
    routeId: routes[0]?.id || 'r1',
    coordinates: '28.5642° N, 77.3342° E',
    designation: 'Pickup' as 'Pickup' | 'Drop-off',
    estArrival: '08:10 AM',
    passengerCount: 10,
  });
  const [deleteStopTarget, setDeleteStopTarget] = useState<RouteStop | null>(null);
  const [editingRoute, setEditingRoute] = useState<TransitRoute | null>(null);
  const [deletingRoute, setDeletingRoute] = useState<TransitRoute | null>(null);
  const [editRouteForm, setEditRouteForm] = useState({
    name: '',
    vehicleReg: '',
    driverName: '',
    distanceKm: '',
    durationMin: '',
    status: 'Active' as 'Active' | 'Draft' | 'Paused',
  });

  const handleCalculateOlaRoute = async () => {
    if (builderStops.length < 2) return;
    setCalculatingRoute(true);
    try {
      const origin = `${builderStops[0].lat},${builderStops[0].lng}`;
      const destination = `${builderStops[builderStops.length - 1].lat},${builderStops[builderStops.length - 1].lng}`;
      const mid = builderStops.slice(1, -1).map((s) => `${s.lat},${s.lng}`).join('|');
      const res = await apiFetch<{
        coordinates: Array<[number, number]>;
        distanceText?: string;
        durationText?: string;
        source: 'olamaps' | 'fallback';
      }>('/api/olamaps/directions', {
        method: 'POST',
        body: JSON.stringify({ origin, destination, waypoints: mid || undefined }),
      });
      if (res.coordinates?.length) setRouteCoords(res.coordinates);
      if (res.distanceText) setRouteDistanceText(res.distanceText);
      if (res.durationText) setRouteDurationText(res.durationText);
      showToast(
        'success',
        res.source === 'olamaps'
          ? 'Route polyline synced from Ola Maps Directions API'
          : 'Route corridor calculated along Greater Noida Expressway'
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to compute route directions');
    } finally {
      setCalculatingRoute(false);
    }
  };

  const handleSearchPlace = async (query: string) => {
    setPlaceQuery(query);
    if (query.trim().length < 2) {
      setPlaceSuggestions([]);
      return;
    }
    try {
      const data = await apiFetch<{
        predictions: Array<{ place_id: string; description: string; lat?: number; lng?: number }>;
      }>(`/api/olamaps/autocomplete?input=${encodeURIComponent(query)}`);
      setPlaceSuggestions(data.predictions || []);
    } catch {
      setPlaceSuggestions([]);
    }
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    const next = [...builderStops];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setBuilderStops(next);
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/routes', {
        method: 'POST',
        body: JSON.stringify({
          name: routeName,
          vehicleReg: builderVehicle,
          driverName: builderDriver,
          stops: builderStops,
          distanceKm: 24.8,
          durationMin: 43,
        }),
      });
      await refreshWorkspace();
      showToast('success', `Route "${routeName}" saved and published`);
      setTab('directory');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save route');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/stops', {
        method: 'POST',
        body: JSON.stringify(stopForm),
      });
      await refreshWorkspace();
      showToast('success', `Stop "${stopForm.name}" added`);
      setStopForm({
        name: '',
        routeId: routes[0]?.id || 'r1',
        coordinates: '28.5642° N, 77.3342° E',
        designation: 'Pickup',
        estArrival: '08:10 AM',
        passengerCount: 10,
      });
      setAddStopOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to add stop');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStop = async () => {
    if (!deleteStopTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/api/stops/${deleteStopTarget.id}`, { method: 'DELETE' });
      await refreshWorkspace();
      showToast('success', `Removed stop "${deleteStopTarget.name}"`);
      setDeleteStopTarget(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete stop');
    } finally {
      setSaving(false);
    }
  };

  const openEditRoute = (route: TransitRoute) => {
    setEditingRoute(route);
    setEditRouteForm({
      name: route.name,
      vehicleReg: route.vehicleReg,
      driverName: route.driverName,
      distanceKm: String(route.distanceKm),
      durationMin: String(route.durationMin),
      status: route.status,
    });
  };

  const handleSaveRouteEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoute) return;
    setSaving(true);
    try {
      await apiFetch(`/api/routes/${editingRoute.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...editRouteForm,
          distanceKm: Number(editRouteForm.distanceKm) || undefined,
          durationMin: Number(editRouteForm.durationMin) || undefined,
        }),
      });
      await refreshWorkspace();
      showToast('success', `Updated route ${editRouteForm.name}`);
      setEditingRoute(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update route');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoute = async () => {
    if (!deletingRoute) return;
    setSaving(true);
    try {
      await apiFetch(`/api/routes/${deletingRoute.id}`, { method: 'DELETE' });
      await refreshWorkspace();
      showToast('success', `Deleted route ${deletingRoute.name}`);
      setDeletingRoute(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to delete route');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Routes & Stops"
      headerActions={
        <div className="flex items-center gap-2" role="tablist">
          <button
            type="button"
            onClick={() => setTab('directory')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'directory'
                ? 'bg-graphite text-on-graphite'
                : 'bg-pure-white border border-border-grey text-graphite hover:bg-light-sage'
            }`}
          >
            Route Directory
          </button>
          <button
            type="button"
            onClick={() => setTab('builder')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'builder'
                ? 'bg-electric-lime text-on-electric-lime border border-graphite/20'
                : 'bg-electric-lime/80 text-on-electric-lime border border-graphite/10 hover:bg-lime-tint'
            }`}
          >
            Create Route
          </button>
          <button
            type="button"
            onClick={() => setTab('stops')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'stops'
                ? 'bg-graphite text-on-graphite'
                : 'bg-pure-white border border-border-grey text-graphite hover:bg-light-sage'
            }`}
          >
            Stop Management
          </button>
        </div>
      }
    >
      {/* Tab 1: Route Directory */}
      {tab === 'directory' && (
        <section className="flex flex-col gap-5">
          <div>
            <h1 className="font-headline text-headline-lg text-graphite">Route Directory</h1>
            <p className="font-body text-body-md text-sage-text">
              {routes.length} active institutional routes across Delhi, Noida, and Greater Noida.
            </p>
          </div>

          <div className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-sage/60 border-b border-border-grey">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Route ID</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Route Name</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Stops</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">
                      Assigned Vehicle
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Driver</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Passengers</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Status</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-grey">
                  {routes.map((r) => (
                    <tr key={r.id} className="hover:bg-warm-ivory/60">
                      <td className="px-4 py-3.5 font-label text-label-md text-graphite tabular-nums">
                        {r.code}
                      </td>
                      <td className="px-4 py-3.5 font-headline text-title-md text-graphite">
                        {r.name}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                        {r.stopCount} stops
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                        {r.vehicleReg}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-graphite">
                        {r.driverName}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                        {r.passengerCount}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="px-2.5 py-1 rounded-full bg-success-surface text-success-text font-label text-label-sm">
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditRoute(r)}
                            className="px-2.5 py-1 rounded-sm border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRoute(r)}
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
          </div>
        </section>
      )}

      {/* Tab 2: Interactive Route Builder */}
      {tab === 'builder' && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveRoute}
            className="xl:col-span-5 bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4"
          >
            <h2 className="font-headline text-headline-md text-graphite">Create Route</h2>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-graphite">Route name</span>
              <input
                type="text"
                required
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite focus:border-graphite focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Assign Vehicle</span>
                <select
                  value={builderVehicle}
                  onChange={(e) => setBuilderVehicle(e.target.value)}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm text-graphite"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.registration}>
                      {v.registration}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Assign Driver</span>
                <select
                  value={builderDriver}
                  onChange={(e) => setBuilderDriver(e.target.value)}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm text-graphite"
                >
                  {drivers.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="font-label text-label-md text-graphite">
                Ordered Stops (Reorder)
              </span>
              <span className="font-label text-label-sm text-sage-text tabular-nums">
                {routeDistanceText} · {routeDurationText}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {builderStops.map((st, idx) => (
                <div
                  key={st.id}
                  className={`p-3 rounded-md border flex items-center justify-between gap-2 ${
                    st.type === 'Drop-off'
                      ? 'bg-lime-tint/50 border-graphite/20'
                      : 'bg-warm-ivory border-border-grey'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-sage-text text-lg" aria-hidden="true">
                      {st.type === 'Drop-off' ? 'flag' : 'drag_indicator'}
                    </span>
                    <div className="min-w-0">
                      <span className="font-label text-label-md text-graphite block truncate">
                        {st.name}
                      </span>
                      <span className="font-body text-body-sm text-sage-text tabular-nums">
                        {st.timing}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveStop(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move stop up"
                      className="p-1 rounded border border-border-grey bg-pure-white text-graphite disabled:opacity-40 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">arrow_upward</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStop(idx, 1)}
                      disabled={idx === builderStops.length - 1}
                      aria-label="Move stop down"
                      className="p-1 rounded border border-border-grey bg-pure-white text-graphite disabled:opacity-40 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">arrow_downward</span>
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                        st.type === 'Drop-off'
                          ? 'bg-graphite text-electric-lime'
                          : 'bg-pure-white border border-border-grey text-graphite'
                      }`}
                    >
                      {st.type}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={calculatingRoute}
                onClick={handleCalculateOlaRoute}
                className="flex-1 py-2.5 px-3 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer disabled:opacity-60"
              >
                {calculatingRoute ? 'Calculating...' : 'Sync Ola Maps Route'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 px-3 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md hover:bg-lime-tint cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Publishing Route...' : 'Save Route'}
              </button>
            </div>
          </form>

          <div className="xl:col-span-7 bg-pure-white border border-border-grey rounded-lg overflow-hidden min-h-[420px]">
            <OlaMapView
              mode="route-builder"
              stops={builderStops.map((s) => ({
                id: s.id,
                name: s.name,
                lat: s.lat,
                lng: s.lng,
                designation: s.type,
              }))}
              routeCoordinates={routeCoords}
              heightClass="h-[480px]"
              showControls
              label={`${routeName} (${routeDistanceText})`}
            />
          </div>
        </section>
      )}

      {/* Tab 3: Stop Management */}
      {tab === 'stops' && (
        <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
          <div className="p-5 border-b border-border-grey flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Stop Directory</h2>
            <button
              type="button"
              onClick={() => setAddStopOpen(true)}
              className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
            >
              Add Stop
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-sage/60 border-b border-border-grey">
                <tr>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Stop Name</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Coordinates</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Designation</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Passengers</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text">Est. Arrival</th>
                  <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-grey">
                {stops.map((s) => (
                  <tr key={s.id} className="hover:bg-warm-ivory/60">
                    <td className="px-4 py-3.5 font-headline text-title-md text-graphite">
                      {s.name}
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-sm text-sage-text tabular-nums">
                      {s.coordinates}
                    </td>
                    <td className="px-4 py-3.5 font-label text-label-sm text-graphite">
                      {s.designation}
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                      {s.passengerCount}
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-sm text-graphite tabular-nums">
                      {s.estArrival}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteStopTarget(s)}
                        className="px-2.5 py-1 rounded-sm border border-coral/40 bg-coral-surface/60 text-coral-text font-label text-label-sm hover:bg-coral-surface cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Stop Modal */}
      {addStopOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">Add Transit Stop</h3>
              <button type="button" onClick={() => setAddStopOpen(false)} className="p-1 text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleAddStop} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5 relative">
                <span className="font-label text-label-sm text-sage-text">OLA MAPS PLACE SEARCH</span>
                <input
                  type="search"
                  value={placeQuery}
                  onChange={(e) => handleSearchPlace(e.target.value)}
                  placeholder="Search Noida / Greater Noida stop via Ola Maps..."
                  className="px-3.5 py-2 rounded-md border border-border-grey bg-warm-ivory/60 text-body-sm text-graphite focus:border-graphite focus:outline-none"
                />
                {placeSuggestions.length > 0 && (
                  <div className="border border-border-grey rounded-md bg-pure-white divide-y divide-border-grey max-h-36 overflow-y-auto">
                    {placeSuggestions.map((p) => (
                      <button
                        key={p.place_id}
                        type="button"
                        onClick={() => {
                          const shortName = p.description.split(',')[0].trim();
                          const coordText =
                            typeof p.lat === 'number' && typeof p.lng === 'number'
                              ? `${p.lat.toFixed(4)}° N, ${p.lng.toFixed(4)}° E`
                              : stopForm.coordinates;
                          setStopForm((f) => ({ ...f, name: shortName, coordinates: coordText }));
                          setPlaceQuery(p.description);
                          setPlaceSuggestions([]);
                        }}
                        className="w-full text-left px-3 py-2 text-body-sm text-graphite hover:bg-warm-ivory cursor-pointer"
                      >
                        {p.description}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Stop name</span>
                <input
                  type="text"
                  required
                  value={stopForm.name}
                  onChange={(e) => setStopForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Mahamaya Flyover"
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-graphite">Coordinates</span>
                <input
                  type="text"
                  value={stopForm.coordinates}
                  onChange={(e) => setStopForm((f) => ({ ...f, coordinates: e.target.value }))}
                  className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Designation</span>
                  <select
                    value={stopForm.designation}
                    onChange={(e) => setStopForm((f) => ({ ...f, designation: e.target.value as any }))}
                    className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                  >
                    <option value="Pickup">Pickup</option>
                    <option value="Drop-off">Drop-off</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-graphite">Est. Arrival</span>
                  <input
                    type="text"
                    value={stopForm.estArrival}
                    onChange={(e) => setStopForm((f) => ({ ...f, estArrival: e.target.value }))}
                    className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddStopOpen(false)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer">
                  {saving ? 'Adding...' : 'Add Stop'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Stop Confirmation Dialog */}
      {deleteStopTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-graphite">
              Delete &ldquo;{deleteStopTarget.name}&rdquo;?
            </h3>
            <p className="font-body text-body-sm text-sage-text">
              Removing this stop will detach it from the active route schedule and notify affected passengers.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteStopTarget(null)}
                className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteStop}
                disabled={saving}
                className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-md cursor-pointer"
              >
                {saving ? 'Deleting...' : 'Delete Stop'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Route Modal */}
      {editingRoute && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border-grey mb-4">
              <h3 className="font-headline text-headline-sm text-graphite">Edit Route {editingRoute.code}</h3>
              <button type="button" onClick={() => setEditingRoute(null)} className="p-1 text-sage-text hover:text-graphite cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveRouteEdit} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-graphite">Route name</span>
                <input type="text" required value={editRouteForm.name} onChange={(e) => setEditRouteForm((f) => ({ ...f, name: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Assigned vehicle</span>
                  <select value={editRouteForm.vehicleReg} onChange={(e) => setEditRouteForm((f) => ({ ...f, vehicleReg: e.target.value }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md text-graphite">
                    {!vehicles.some((v) => v.registration === editRouteForm.vehicleReg) && (
                      <option value={editRouteForm.vehicleReg}>{editRouteForm.vehicleReg}</option>
                    )}
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.registration}>{v.registration}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Assigned driver</span>
                  <select value={editRouteForm.driverName} onChange={(e) => setEditRouteForm((f) => ({ ...f, driverName: e.target.value }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md text-graphite">
                    {!drivers.some((d) => d.name === editRouteForm.driverName) && (
                      <option value={editRouteForm.driverName}>{editRouteForm.driverName}</option>
                    )}
                    {drivers.map((d) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Distance (km)</span>
                  <input type="number" min="0" step="0.1" value={editRouteForm.distanceKm} onChange={(e) => setEditRouteForm((f) => ({ ...f, distanceKm: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Duration (min)</span>
                  <input type="number" min="1" value={editRouteForm.durationMin} onChange={(e) => setEditRouteForm((f) => ({ ...f, durationMin: e.target.value }))} className="px-3.5 py-2 rounded-md border border-border-grey text-body-md text-graphite" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-graphite">Status</span>
                  <select value={editRouteForm.status} onChange={(e) => setEditRouteForm((f) => ({ ...f, status: e.target.value as 'Active' | 'Draft' | 'Paused' }))} className="px-3 py-2 rounded-md border border-border-grey text-body-md text-graphite">
                    <option value="Active">Active</option>
                    <option value="Draft">Draft</option>
                    <option value="Paused">Paused</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingRoute(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-md cursor-pointer disabled:opacity-60">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Route Confirmation */}
      {deletingRoute && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-graphite/60 p-4 flex items-center justify-center">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-graphite">Delete Route {deletingRoute.code}?</h3>
            <p className="font-body text-body-md text-sage-text">
              Delete <span className="font-medium text-graphite">{deletingRoute.name}</span> and its {deletingRoute.stopCount} stops? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingRoute(null)} className="px-4 py-2 rounded-md border border-border-grey font-label text-label-md text-graphite cursor-pointer">Cancel</button>
              <button type="button" disabled={saving} onClick={handleDeleteRoute} className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-md cursor-pointer disabled:opacity-60">
                {saving ? 'Deleting...' : 'Delete Route'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
