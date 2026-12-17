# RouteSync Real-Time Multi-Institution Sync — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the RouteSync Android app and the RouteSync website share the same institution-scoped records in near real time, with create/update/delete/modify working for students, faculty, drivers, and institution admins.

**Architecture:** The website API remains the single backend and the only holder of the Supabase service key. Every record carries `institution_id`; every request is scoped by the session institution. A per-institution `sync_revision` is bumped on every mutation. Both clients poll a versioned sync endpoint every 2–3 seconds and replace their scoped snapshot only when the revision changes. The existing JSONB `routesync_records` store is kept as the sync backbone; the app keeps its current OkHttp client and gains no new dependency.

**Tech Stack:** React 19 + Vite + Express (website), Supabase Postgres/Auth, TypeScript, Kotlin + Jetpack Compose + OkHttp (Android).

**Spec:** This document is the approved spec and implementation plan. Website project: `C:\dev\routesyncWeb`. Android project: `C:\dev\routesync`.

## Global Constraints

- Never expose `SUPABASE_SECRET_KEY` / service-role keys to the browser or the Android app.
- Do not run the Android repo's `supabase/migrations/20261205*` files against the shared Supabase project; the website schema is the live schema.
- Preserve the existing `inst-sharda` data and the current website demo dataset.
- Do not remove or rewrite the uncommitted `src/server/olamaps.ts` change in the website repo.
- Do not add new Android dependencies; use OkHttp and the existing Kotlin/Compose stack.
- No new permissions are required on Android.
- Last write wins; the app only writes attendance, trip start/complete, GPS, and chat.
- Do not commit unless the user explicitly asks.

## File Structure

Website (`C:\dev\routesyncWeb`):
- `supabase/migrations/20261216_multi_institution_sync.sql` — additive schema changes.
- `src/types/routesync.ts` — `institutionId`, `institution_admin`, revision/sync response types.
- `src/server/store.ts` — institution-scoped store, payload builders, revision helpers, persistence.
- `src/server/supabase.ts` — expose the schema SQL constant only if needed; no new secret handling.
- `server.ts` — session institution, scoped endpoints, new sync endpoints, revision bumps.
- `src/context/AppContext.tsx` — 3s revision polling, institution switcher state.
- `src/pages/admin/InstitutionSettingsPage.tsx` — user CRUD scoped to institution.
- `src/pages/passengers/PassengerDirectoryPage.tsx` — edit/delete.
- `src/pages/drivers/DriverDirectoryPage.tsx` — edit/delete.
- `src/pages/routes/RouteManagementPage.tsx` — edit/delete.
- `src/pages/operations/ScheduleDashboardPage.tsx` — edit/delete.
- `src/pages/support/NotificationsCentrePage.tsx` — delete.

Android (`C:\dev\routesync`):
- `app/src/main/java/com/example/data/RoutesyncApiRepository.kt` — revision parsing, `/api/mobile/sync`.
- `app/src/main/java/com/example/viewmodel/RouteSyncViewModel.kt` — foreground 3s sync, revision apply, refresh after writes.
- `app/src/main/java/com/example/MainActivity.kt` — start/stop sync with lifecycle.
- `app/src/main/java/com/example/model/RouteSyncModels.kt` — only if a model field is needed.

---

### Task 1: Additive Supabase migration

**Files:**
- Create: `supabase/migrations/20261216_multi_institution_sync.sql`

**Interfaces:**
- Produces: `institutions.sync_revision`, `app_users.institution_id`, `routesync_records.institution_id`, and the `bump_sync_revision(text)` RPC.

- [ ] **Step 1: Write the migration**

```sql
-- RouteSync multi-institution + revision support.
-- Additive only. Existing rows are backfilled to inst-sharda.

alter table public.institutions
  add column if not exists sync_revision bigint not null default 0;

alter table public.app_users
  add column if not exists institution_id text;

update public.app_users
set institution_id = 'inst-sharda'
where institution_id is null;

alter table public.app_users
  alter column institution_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'app_users_institution_id_fkey'
  ) then
    alter table public.app_users
      add constraint app_users_institution_id_fkey
      foreign key (institution_id) references public.institutions(id);
  end if;
end $$;

alter table public.app_users
  drop constraint if exists app_users_role_check;

alter table public.app_users
  add constraint app_users_role_check
  check (role in (
    'super_admin',
    'institution_admin',
    'transport_admin',
    'operations_staff',
    'driver',
    'passenger'
  ));

create index if not exists app_users_institution_role_idx
  on public.app_users (institution_id, role);

alter table public.routesync_records
  add column if not exists institution_id text not null default 'inst-sharda';

create index if not exists routesync_records_institution_updated_idx
  on public.routesync_records (institution_id, record_type, updated_at);

alter table public.vehicles
  add column if not exists institution_id text not null default 'inst-sharda';

create index if not exists vehicles_institution_idx
  on public.vehicles (institution_id);

create or replace function public.bump_sync_revision(p_institution_id text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_revision bigint;
begin
  update public.institutions
  set sync_revision = sync_revision + 1
  where id = p_institution_id
  returning sync_revision into next_revision;

  if next_revision is null then
    raise exception 'Unknown RouteSync institution: %', p_institution_id;
  end if;

  return next_revision;
end;
$$;

revoke all on function public.bump_sync_revision(text) from public, anon, authenticated;
grant execute on function public.bump_sync_revision(text) to service_role;
```

- [ ] **Step 2: Validate the SQL in the staging Supabase SQL editor**

Run the migration in staging. Expected: no errors; `select id, sync_revision from institutions;` shows `inst-sharda` with a numeric revision.

- [ ] **Step 3: Verify the rollback path**

The migration is additive. To roll back only the new RPC:

```sql
drop function if exists public.bump_sync_revision(text);
```

Do not drop columns unless a full restore is intended.

---

### Task 2: Extend shared types

**Files:**
- Modify: `src/types/routesync.ts`

**Interfaces:**
- Produces: `UserRole` includes `institution_admin`; all record interfaces include `institutionId: string`; `InstitutionConfig` includes `syncRevision: number`; `WorkspacePayload` includes `revision: number`; `MobileMePayload` includes `revision: number`; `SyncResponse<T>`.

- [ ] **Step 1: Add the role and fields**

```ts
export type UserRole =
  | 'super_admin'
  | 'institution_admin'
  | 'transport_admin'
  | 'operations_staff'
  | 'driver'
  | 'passenger';
```

Add `institutionId: string;` to `AppUser`, `InstitutionConfig`, `Campus`, `Vehicle`, `MaintenanceRecord`, `Driver`, `RouteStop`, `TransitRoute`, `Passenger`, `ScheduleItem`, `TripRecord`, `NotificationItem`, `SupportTicket`, `ComplaintItem`, `ActivityLog`, `AuditLog`, `ChatMessage`.

Add `syncRevision: number;` to `InstitutionConfig`.

Add:

```ts
export interface SyncResponse<T> {
  revision: number;
  changed: boolean;
  data?: T;
}
```

Add `revision: number;` to `WorkspacePayload` and `MobileMePayload`.

- [ ] **Step 2: Type-check**

Run: `npm run lint`
Expected: only pre-existing errors (if any). New fields may surface missing initializers in `store.ts`; those are fixed in Task 3.

---

### Task 3: Institution-scoped store and revision helpers

**Files:**
- Modify: `src/server/store.ts`

**Interfaces:**
- Produces:
  - `StoreState.institutions: InstitutionConfig[]`
  - `scopedByInstitution<T extends { institutionId: string }>(items: T[], institutionId: string): T[]`
  - `getInstitution(institutionId: string): InstitutionConfig | null`
  - `getInstitutionRevision(institutionId: string): number`
  - `bumpInstitutionRevision(institutionId: string): Promise<number>`
  - `buildWorkspacePayload(institutionId: string, campusFilter?: string): WorkspacePayload`
  - `computeAnalytics(institutionId: string, campusFilter?: string): AnalyticsSnapshot`
  - `buildMobileMePayload(email: string, sessionRole: UserRole, institutionId: string): MobileMePayload | null`

- [ ] **Step 1: Change `StoreState` and seed data**

Replace `institution: InstitutionConfig` with:

```ts
institutions: InstitutionConfig[];
```

In `createInitialState()`, wrap the existing institution object in an array and add `syncRevision: 0` plus `institutionId: 'inst-sharda'` to every seeded collection record. Keep the existing data unchanged.

Add the helpers:

```ts
export function getInstitution(institutionId: string): InstitutionConfig | null {
  return store.institutions.find((i) => i.id === institutionId) ?? null;
}

export function scopedByInstitution<T extends { institutionId: string }>(
  items: T[],
  institutionId: string,
): T[] {
  return items.filter((item) => item.institutionId === institutionId);
}

export function getInstitutionRevision(institutionId: string): number {
  return getInstitution(institutionId)?.syncRevision ?? 0;
}
```

- [ ] **Step 2: Scope payload builders**

`buildWorkspacePayload(institutionId, campusFilter = 'all')` must:

- Resolve `institution` via `getInstitution`.
- Filter every collection with `scopedByInstitution`.
- Pass `institutionId` to `computeAnalytics`.
- Include `revision: getInstitutionRevision(institutionId)`.
- Keep `campuses` filtered by `institutionId`, then by campus filter as before.

`computeAnalytics(institutionId, campusFilter)` must filter all inputs by institution before computing.

`buildMobileMePayload(email, sessionRole, institutionId)` must search only records with `institutionId`, and use the resolved institution in the payload.

- [ ] **Step 3: Scope activity and audit helpers**

Change signatures to:

```ts
export function addActivity(institutionId: string, icon: string, tone: ActivityLog['tone'], title: string, subtitle: string): void
export function addAudit(institutionId: string, actor: string, action: string, target: string, source = 'Admin Console'): void
```

Every created log gets `institutionId`.

- [ ] **Step 4: Update all internal callers**

Search `store.ts` for `store.institution`, `buildWorkspacePayload('all')`, `computeAnalytics('all')`, `addActivity(`, `addAudit(` and update them. `startTelemetryLoop` should iterate institutions and emit per-institution payloads.

- [ ] **Step 5: Type-check**

Run: `npm run lint`
Expected: remaining errors only in `server.ts` call sites, fixed in Tasks 5–7.

---

### Task 4: Persist institution IDs and bump revisions

**Files:**
- Modify: `src/server/store.ts`

**Interfaces:**
- Consumes: `bump_sync_revision` RPC, `getInstitutionRevision`.
- Produces: `persistStoreToSupabase()` writes `institution_id`; `syncFromSupabaseIfConfigured()` restores it; `bumpInstitutionRevision()`.

- [ ] **Step 1: Include institution IDs in persistence rows**

In `persistStoreToSupabaseInternal()`, add `institution_id: record.institutionId` to every `routesync_records` upsert row. Include the institution config row if the store already persists it. For `app_users` and `vehicles` upserts, add `institution_id`.

- [ ] **Step 2: Restore institution IDs**

In `syncFromSupabaseIfConfiguredInternal()`, when restoring `routesync_records`, read `row.institution_id` and assign it to the restored payload; default to `'inst-sharda'` for legacy rows. Restore `institutions` and their `sync_revision` values.

- [ ] **Step 3: Add the revision bump**

```ts
export async function bumpInstitutionRevision(institutionId: string): Promise<number> {
  const institution = getInstitution(institutionId);
  if (!institution) throw new Error(`Unknown RouteSync institution: ${institutionId}`);

  const supabase = getSupabaseAdmin();
  if (supabase && store.supabaseTablesReady) {
    const { data, error } = await supabase.rpc('bump_sync_revision', {
      p_institution_id: institutionId,
    });
    if (error) throw error;
    const revision = Number(data);
    institution.syncRevision = revision;
    return revision;
  }

  institution.syncRevision += 1;
  return institution.syncRevision;
}
```

- [ ] **Step 4: Call the bump after every successful mutation**

In `server.ts`'s persistence middleware, after `persistStoreToSupabase()` succeeds, call `bumpInstitutionRevision(sessionInstitutionId)`. For super-admin mutations, use the target record's institution. Do not bump on failed requests.

- [ ] **Step 5: Verify**

Run: `npm run lint`. Then in staging, create a passenger and check:

```sql
select id, sync_revision from public.institutions where id = 'inst-sharda';
select record_type, record_id, institution_id from public.routesync_records order by updated_at desc limit 5;
```

Expected: revision increments and the new record has `institution_id = 'inst-sharda'`.

---

### Task 5: Put institutionId in the session and login flow

**Files:**
- Modify: `server.ts`

**Interfaces:**
- Produces: `SessionPayload.institutionId: string`; `requireInstitution(req, res, next)`; `requireRoles` accepts `institution_admin`.

- [ ] **Step 1: Extend the token payload**

```ts
interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  institutionId: string;
  exp: number;
}
```

Update every `signToken` call to pass `institutionId`.

- [ ] **Step 2: Resolve the institution on login**

For the passcode, Supabase Auth, and credential paths:

- Find the matching `AppUser`; read `institutionId`.
- For Supabase Auth users, read `user_metadata.institution_id` and fall back to the matching passenger/driver record or `inst-sharda`.
- For passengers/drivers, resolve the institution from the passenger/driver record.
- Reject non-`super_admin` users with no institution.

- [ ] **Step 3: Add the middleware**

```ts
function requireInstitution(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.session?.institutionId) {
    return res.status(403).json({ error: 'No institution is linked to this account.' });
  }
  next();
}
```

Apply `requireAuth` then `requireInstitution` to all data endpoints. `super_admin` may pass `?institutionId=`; otherwise use `req.session.institutionId`.

- [ ] **Step 4: Allow institution admins**

Add `'institution_admin'` wherever `'transport_admin'` is allowed for institution-scoped CRUD. Keep `super_admin`-only operations (platform institution creation, global sync) unchanged.

- [ ] **Step 5: Verify**

Run: `npm run lint`. Sign in as a Sharda admin and call:

```bash
curl -s -H "Authorization: Bearer $TOKEN" https://<host>/api/auth/me
```

Expected: the returned user has `institutionId = 'inst-sharda'`.

---

### Task 6: Scope every CRUD endpoint

**Files:**
- Modify: `server.ts`

**Interfaces:**
- Consumes: `req.session.institutionId`, `scopedByInstitution`, `getInstitutionRevision`.
- Produces: all list/create/update/delete endpoints filtered by institution; missing CRUD endpoints.

- [ ] **Step 1: Add a helper**

```ts
function sessionInstitution(req: AuthedRequest): string {
  const requested = cleanStr(req.query.institutionId, 80);
  if (req.session?.role === 'super_admin' && requested) return requested;
  return req.session!.institutionId;
}
```

- [ ] **Step 2: Scope reads and writes**

For every endpoint, replace `store.<collection>` with `scopedByInstitution(store.<collection>, sessionInstitution(req))`, and replace `find((x) => x.id === id)` with `find((x) => x.id === id && x.institutionId === institutionId)`. On create, set `institutionId: institutionId`.

Touch these endpoints:

- `/api/users` GET/POST/PATCH/DELETE
- `/api/vehicles` POST/PATCH/maintenance
- `/api/drivers` POST/assign/PATCH and new DELETE
- `/api/routes` POST and new PATCH/DELETE
- `/api/stops` POST/DELETE
- `/api/passengers` POST/bulk-import/assign-route and new PATCH/DELETE
- `/api/attendance/:passengerId`
- `/api/schedules` POST and new PATCH/DELETE
- `/api/notifications` POST and new DELETE
- `/api/complaints/:id`
- `/api/institution` PATCH
- `/api/campuses` POST
- `/api/mobile/me`, `/api/mobile/messages`, `/api/mobile/driver/*`
- `/api/workspace`, `/api/analytics`

- [ ] **Step 3: Add missing CRUD**

```ts
app.patch('/api/passengers/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin', 'operations_staff']), ...)
app.delete('/api/passengers/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), ...)
app.delete('/api/drivers/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), ...)
app.patch('/api/routes/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), ...)
app.delete('/api/routes/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), ...)
app.patch('/api/schedules/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), ...)
app.delete('/api/schedules/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), ...)
app.delete('/api/notifications/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), ...)
```

Each mutation: validate, mutate the scoped record, add audit/activity with the institution, persist, bump revision, emit a scoped realtime event, return the record.

- [ ] **Step 4: Add institution endpoints**

```ts
app.get('/api/institutions', async (_req, res) => {
  res.json({ institutions: store.institutions.map(({ id, name, type, address }) => ({ id, name, type, address })) });
});

app.post('/api/institutions', requireAuth, requireRoles(['super_admin']), ...)
app.patch('/api/institutions/:id', requireAuth, requireRoles(['super_admin', 'institution_admin']), ...)
```

- [ ] **Step 5: Verify isolation**

Run `npm run lint`. In staging, create records in two institutions. Call the list endpoints with each admin token. Expected: no cross-institution records; direct `PATCH`/`DELETE` of another institution's ID returns 404.

---

### Task 7: Add versioned sync endpoints

**Files:**
- Modify: `server.ts`

**Interfaces:**
- Produces:
  - `GET /api/workspace?revision=<n>&campus=<...>` → `{ revision, changed, workspace? }`
  - `GET /api/mobile/sync?revision=<n>` → `{ revision, changed, profile? }`
  - `revision` included in `/api/mobile/me` and `/api/workspace`.

- [ ] **Step 1: Update `/api/workspace`**

```ts
app.get('/api/workspace', requireAuth, requireInstitution, async (req, res) => {
  const institutionId = sessionInstitution(req);
  await syncFromSupabaseIfConfigured();
  const revision = getInstitutionRevision(institutionId);
  const requested = Number(req.query.revision);
  if (Number.isFinite(requested) && requested === revision) {
    return res.json({ revision, changed: false });
  }
  const campus = cleanStr(req.query.campus || 'all', 40) || 'all';
  res.json({ revision, changed: true, workspace: buildWorkspacePayload(institutionId, campus) });
});
```

- [ ] **Step 2: Add `/api/mobile/sync`**

```ts
app.get('/api/mobile/sync', requireAuth, requireInstitution, async (req: AuthedRequest, res) => {
  const institutionId = sessionInstitution(req);
  await syncFromSupabaseIfConfigured();
  const revision = getInstitutionRevision(institutionId);
  const requested = Number(req.query.revision);
  if (Number.isFinite(requested) && requested === revision) {
    return res.json({ revision, changed: false });
  }
  const profile = buildMobileMePayload(req.session!.email, req.session!.role, institutionId);
  if (!profile) {
    return res.status(404).json({ error: 'No passenger or driver profile is linked to this account email.' });
  }
  res.json({ revision, changed: true, profile: { ...profile, revision } });
});
```

- [ ] **Step 3: Add revision to existing payloads**

Add `revision: getInstitutionRevision(institutionId)` to `/api/mobile/me` and the workspace payload builder.

- [ ] **Step 4: Verify**

```bash
curl -s -H "Authorization: Bearer $TOKEN" "https://<host>/api/mobile/sync?revision=0"
```

Expected first call: `changed:true` with a profile. Repeat with the returned revision: `changed:false`.

---

### Task 8: Website 3-second revision polling

**Files:**
- Modify: `src/context/AppContext.tsx`

**Interfaces:**
- Consumes: `/api/workspace?revision=`.
- Produces: `institutionId`, `revision`, `setInstitutionId`, live/offline state.

- [ ] **Step 1: Add state**

```ts
const [revision, setRevision] = useState<number | null>(null);
const [institutionId, setInstitutionIdState] = useState<string | null>(null);
```

Expose `revision`, `institutionId`, and `setInstitutionId`.

- [ ] **Step 2: Replace the 15s poll**

Poll every 3000ms while `document.visibilityState === 'visible'` and `token` exists:

```ts
const params = new URLSearchParams({ campus: campusFilter });
if (revision !== null) params.set('revision', String(revision));
const data = await apiFetch<SyncResponse<WorkspacePayload>>(`/api/workspace?${params}`);
if (data.changed && data.data) {
  setWorkspace(data.data);
  setRevision(data.revision);
}
```

Set `realtimeLive` true on success and false on failure. Do not show a toast on every polling failure; show one and retry.

- [ ] **Step 3: Handle visibility**

```ts
const onVisibility = () => {
  if (document.visibilityState === 'visible') refreshWorkspace();
};
document.addEventListener('visibilitychange', onVisibility);
return () => document.removeEventListener('visibilitychange', onVisibility);
```

- [ ] **Step 4: Institution switcher**

For `super_admin`, add a select in `AppShell.tsx` that sets `institutionId` and calls `refreshWorkspace` with `?institutionId=`. For other roles, hide it.

- [ ] **Step 5: Verify**

Run `npm run lint`. In the browser, change a passenger on another tab and confirm the list updates within 3 seconds.

---

### Task 9: Website CRUD UI completion

**Files:**
- Modify: `src/pages/admin/InstitutionSettingsPage.tsx`
- Modify: `src/pages/passengers/PassengerDirectoryPage.tsx`
- Modify: `src/pages/drivers/DriverDirectoryPage.tsx`
- Modify: `src/pages/routes/RouteManagementPage.tsx`
- Modify: `src/pages/operations/ScheduleDashboardPage.tsx`
- Modify: `src/pages/support/NotificationsCentrePage.tsx`

**Interfaces:**
- Consumes: new PATCH/DELETE endpoints.
- Produces: create/edit/delete for every requested record type.

- [ ] **Step 1: Users**

In `InstitutionSettingsPage.tsx`, add an institution filter for `super_admin`, include `institution_admin` in the role options, and send `institutionId` when creating. Keep the existing edit/delete flows.

- [ ] **Step 2: Passengers**

Add an edit dialog (name, role, department, phone, email, route, pickup stop, status) and a delete confirmation calling `PATCH/DELETE /api/passengers/:id`. Refresh the workspace after success.

- [ ] **Step 3: Drivers**

Add an edit dialog (phone, licence expiry, address, availability) and a delete confirmation calling `PATCH/DELETE /api/drivers/:id`.

- [ ] **Step 4: Routes, schedules, notifications**

Add edit/delete controls using the new endpoints. Keep the existing design system classes.

- [ ] **Step 5: Verify**

Run `npm run lint` and `npm run build`. In staging, create, edit, and delete one record of each type; confirm the revision bumps and the lists update.

---

### Task 10: Android revision sync

**Files:**
- Modify: `app/src/main/java/com/example/data/RoutesyncApiRepository.kt`

**Interfaces:**
- Produces: `RoutesyncProfile.revision: Long`; `suspend fun sync(revision: Long?): RoutesyncProfile?`.

- [ ] **Step 1: Add revision to the profile**

Add `val revision: Long` to `RoutesyncProfile` and parse `response.optLong("revision")` in `loadMe`.

- [ ] **Step 2: Add the sync call**

```kotlin
suspend fun sync(revision: Long?): RoutesyncProfile? {
    val suffix = revision?.let { "?revision=$it" } ?: ""
    val response = request(path = "/api/mobile/sync$suffix", method = "GET", session = requireSession())
    if (!response.optBoolean("changed")) return null
    val profile = response.optJSONObject("profile") ?: return null
    return parseProfile(profile)
}
```

Extract the profile parsing from `loadMe` into `private fun parseProfile(response: JSONObject): RoutesyncProfile` so both methods share it. Keep `loadMe` calling `parseProfile`.

- [ ] **Step 3: Verify**

Run: `gradlew assembleDebug`
Expected: build succeeds.

---

### Task 11: Android foreground sync loop

**Files:**
- Modify: `app/src/main/java/com/example/viewmodel/RouteSyncViewModel.kt`
- Modify: `app/src/main/java/com/example/MainActivity.kt`

**Interfaces:**
- Consumes: `RoutesyncApiRepository.sync`.
- Produces: `RouteSyncUiState.syncRevision: Long?`; `setSyncActive(Boolean)`.

- [ ] **Step 1: Add state**

Add `val syncRevision: Long? = null` to `RouteSyncUiState`.

- [ ] **Step 2: Replace the 10s trip-only loop**

```kotlin
private var syncActive = false

fun setSyncActive(active: Boolean) {
    syncActive = active
}

init {
    viewModelScope.launch {
        while (true) {
            delay(3000L)
            if (!syncActive || !_uiState.value.isLoggedIn) continue
            try {
                val updated = backend.sync(_uiState.value.syncRevision)
                if (updated != null) {
                    applySignedInProfile(updated)
                    _uiState.update { it.copy(syncRevision = updated.revision) }
                }
            } catch (error: Exception) {
                setBackendError(error)
            }
        }
    }
}
```

Remove the old 10s `refreshMe` loop. Keep the OTP/trip timer loop.

- [ ] **Step 3: Refresh after own writes**

After `saveAttendance`, `createTrip`, `completeTrip`, `recordBusLocation`, and `sendChatMessage`, call `backend.refreshMe()` and apply it. This makes the app’s own changes visible immediately.

- [ ] **Step 4: Lifecycle**

In `MainActivity`, override `onStart` / `onStop`:

```kotlin
override fun onStart() {
    super.onStart()
    viewModel.setSyncActive(true)
}

override fun onStop() {
    viewModel.setSyncActive(false)
    super.onStop()
}
```

Use the existing ViewModel reference from the Compose screen; if it is created inside a composable, hoist it to the Activity or pass a callback down.

- [ ] **Step 5: Verify**

Run `gradlew testDebugUnitTest` and `gradlew assembleDebug`. Install on the Realme device. Change a passenger’s route on the website and confirm the app updates within 3 seconds while open, and stops polling when backgrounded.

---

### Task 12: Staging verification and rollout

**Files:** none.

- [ ] **Step 1: Seed staging**

Create `inst-sharda` and one second institution. Create a student, faculty, driver, institution admin, and super-admin. Set each Supabase Auth user’s `user_metadata.institution_id`.

- [ ] **Step 2: Run the test matrix**

- Website create/update/delete → app updates within 3s.
- App attendance/trip/GPS/chat → website updates within 3s.
- Institution A cannot read or mutate Institution B.
- `super_admin` can switch institutions.
- Delete removes the record from both clients.
- Suspended user cannot sign in.
- Polling pauses when the app is backgrounded and when the browser tab is hidden.
- SSE unavailable → polling still updates.

- [ ] **Step 3: Run the checks**

```bash
cd C:\dev\routesyncWeb
npm run lint
npm run build

cd C:\dev\routesync
gradlew testDebugUnitTest
gradlew assembleDebug
```

Expected: both projects build; tests pass.

- [ ] **Step 4: Deploy**

1. Back up production Supabase.
2. Apply the migration to production.
3. Deploy the website.
4. Rebuild and install the Android APK.
5. Monitor API errors, revision growth, and polling load.

- [ ] **Step 5: Rollback**

Revert the website deployment. The migration is additive; the old app continues to work against the new API until the APK update.

## Self-Review

- Spec coverage: multi-institution isolation (Tasks 1–7), real-time updates (Tasks 7–8, 10–11), CRUD for students/faculty/drivers/admins (Tasks 6, 9), app own actions (Task 11), verification/rollout (Task 12).
- Placeholder scan: no TBD/TODO; every task names exact files, signatures, and commands.
- Type consistency: `institutionId`, `syncRevision`, `revision`, `SyncResponse`, `sessionInstitution`, and `bumpInstitutionRevision` are defined once and reused consistently.
