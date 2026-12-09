import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { OlaMapView } from '../../components/OlaMapView';
import { useApp } from '../../context/AppContext';

export function TripManagementPage() {
  const { workspace } = useApp();
  const trips = workspace?.trips || [];

  const [tab, setTab] = useState<'list' | 'playback'>('list');
  const [selectedTripId, setSelectedTripId] = useState<string>(trips[2]?.id || trips[0]?.id || 't3');
  const [progress, setProgress] = useState<number>(42);
  const [playing, setPlaying] = useState<boolean>(false);

  const activeTrip = trips.find((t) => t.id === selectedTripId) || trips[0];

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setPlaying(false);
          return 100;
        }
        return prev + 2;
      });
    }, 180);
    return () => clearInterval(timer);
  }, [playing]);

  // Interpolate bus marker along corridor path Sector 18 [28.5708, 77.3261] -> Sharda University [28.4729, 77.4844]
  const ratio = Math.max(0, Math.min(1, progress / 100));
  const playLat = Number((28.5708 + ratio * (28.4729 - 28.5708)).toFixed(5));
  const playLng = Number((77.3261 + ratio * (77.4844 - 77.3261)).toFixed(5));
  const elapsedMin = Math.round(ratio * 41);
  const elapsedSec = Math.round(((ratio * 41) % 1) * 60);
  const currentStopLabel =
    ratio < 0.25
      ? '07:45 AM · Sector 18 Origin'
      : ratio < 0.55
      ? '08:02 AM · Botanical Garden'
      : ratio < 0.85
      ? '08:16 AM · Okhla Bird Sanctuary'
      : '08:26 AM · Sharda University Gate';

  return (
    <AppShell
      title="Trips & Playback"
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'list'
                ? 'bg-graphite text-on-graphite'
                : 'bg-pure-white border border-border-grey text-graphite hover:bg-light-sage'
            }`}
          >
            Trip Log
          </button>
          <button
            type="button"
            onClick={() => setTab('playback')}
            className={`px-3.5 py-2 rounded-md font-label text-label-sm cursor-pointer ${
              tab === 'playback'
                ? 'bg-electric-lime text-on-electric-lime border border-graphite/20'
                : 'bg-electric-lime/80 text-on-electric-lime border border-graphite/10 hover:bg-lime-tint'
            }`}
          >
            Trip Playback
          </button>
        </div>
      }
    >
      {tab === 'list' && (
        <section className="flex flex-col gap-5">
          <div>
            <h1 className="font-headline text-headline-lg text-graphite">Trip Management</h1>
            <p className="font-body text-body-md text-sage-text">
              Monitor active, completed, delayed, and cancelled trips with historical GPS playback.
            </p>
          </div>
          <div className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-sage/60 border-b border-border-grey">
                  <tr>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Trip ID</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Route</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">
                      Vehicle &amp; Driver
                    </th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Timing</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Boarding</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text">Status</th>
                    <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">
                      Replay
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-grey text-body-sm">
                  {trips.map((t) => {
                    const stCls =
                      t.status === 'On Route'
                        ? 'bg-success-surface text-success-text'
                        : t.status === 'Delayed'
                        ? 'bg-coral-surface text-coral-text'
                        : 'bg-light-sage text-graphite';
                    return (
                      <tr key={t.id} className="hover:bg-warm-ivory/60">
                        <td className="px-4 py-3.5 font-label text-label-md text-graphite tabular-nums">
                          {t.tripCode}
                        </td>
                        <td className="px-4 py-3.5 font-headline text-title-md text-graphite">
                          {t.routeName}
                        </td>
                        <td className="px-4 py-3.5">
                          {t.vehicleReg} · {t.driverName}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums">{t.timingLabel}</td>
                        <td className="px-4 py-3.5 tabular-nums">
                          {t.boardedCount} / {t.capacity}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${stCls}`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTripId(t.id);
                              setProgress(t.progressPct);
                              setTab('playback');
                            }}
                            className="px-2.5 py-1 rounded-sm border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                          >
                            Playback
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {tab === 'playback' && activeTrip && (
        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-headline text-headline-md text-graphite">
                Trip Playback · {activeTrip.tripCode}
              </h2>
              <p className="font-body text-body-sm text-sage-text">
                {activeTrip.vehicleReg} · {activeTrip.driverName} · {activeTrip.dateLabel} (
                {activeTrip.distanceKm} km in 41 min)
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-light-sage font-label text-label-sm text-graphite tabular-nums">
              {currentStopLabel}
            </span>
          </div>

          <div className="rounded-md border border-border-grey bg-warm-ivory overflow-hidden">
            <OlaMapView
              mode="playback"
              stops={workspace?.stops || []}
              playbackMarker={{
                lat: playLat,
                lng: playLng,
                label: activeTrip.vehicleReg,
                progressPct: progress,
              }}
              heightClass="h-72"
              showControls
              label={`${activeTrip.routeName} Replay`}
            />
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                if (progress >= 100) setProgress(0);
                setPlaying((p) => !p);
              }}
              aria-label={playing ? 'Pause trip replay' : 'Play trip replay'}
              className="w-10 h-10 rounded-md bg-graphite text-electric-lime flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined">
                {playing ? 'pause' : 'play_arrow'}
              </span>
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={progress}
              onChange={(e) => {
                setPlaying(false);
                setProgress(Number(e.target.value));
              }}
              aria-label="Trip playback timeline"
              className="flex-1 accent-graphite cursor-pointer"
            />
            <span className="font-label text-label-sm text-graphite tabular-nums">
              {String(elapsedMin).padStart(2, '0')}:{String(elapsedSec).padStart(2, '0')} / 41:00
            </span>
          </div>
        </section>
      )}
    </AppShell>
  );
}
