import React, { useEffect, useState } from 'react';
import { AppShell } from '../../components/AppShell';
import { useApp } from '../../context/AppContext';
import type { AccountStatus, AppUser, UserRole } from '../../types/routesync';

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  institution_admin: 'Institution Admin',
  transport_admin: 'Transport Admin',
  operations_staff: 'Operations Staff',
  driver: 'Driver',
  passenger: 'Passenger',
};

export function InstitutionSettingsPage() {
  const { workspace, currentUser, navigate, apiFetch, refreshWorkspace, showToast, institutionId } = useApp();

  // User management state
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [userSearch, setUserSearch] = useState('');
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [submittingUser, setSubmittingUser] = useState(false);

  // Create user form fields
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('operations_staff');
  const [newCampusScope, setNewCampusScope] = useState('All Campuses');
  const [newPhone, setNewPhone] = useState('');
  const [newExternalId, setNewExternalId] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Edit user form fields
  const [editRole, setEditRole] = useState<UserRole>('operations_staff');
  const [editStatus, setEditStatus] = useState<AccountStatus>('Active');
  const [editCampusScope, setEditCampusScope] = useState('All Campuses');

  // Supabase schema inspection
  const [showSchemaSql, setShowSchemaSql] = useState(false);
  const [schemaSql, setSchemaSql] = useState('');
  const [syncingSupabase, setSyncingSupabase] = useState(false);

  // Institution & campus forms
  const [instName, setInstName] = useState('');
  const [instEmail, setInstEmail] = useState('');
  const [instPhone, setInstPhone] = useState('');
  const [morningWindow, setMorningWindow] = useState('');
  const [eveningWindow, setEveningWindow] = useState('');
  const [newCampusName, setNewCampusName] = useState('');
  const [newCampusSubtitle, setNewCampusSubtitle] = useState('');
  const [savingInstitution, setSavingInstitution] = useState(false);

  useEffect(() => {
    if (workspace?.institution) {
      setInstName(workspace.institution.name);
      setInstEmail(workspace.institution.email);
      setInstPhone(workspace.institution.phone);
      setMorningWindow(workspace.institution.morningWindow);
      setEveningWindow(workspace.institution.eveningWindow);
    }
  }, [workspace?.institution]);

  useEffect(() => {
    let active = true;
    apiFetch<{ schemaSql: string }>('/api/supabase/status')
      .then((res) => {
        if (active && res.schemaSql) setSchemaSql(res.schemaSql);
      })
      .catch(() => {
        // Handled cleanly by workspace status
      });
    return () => {
      active = false;
    };
  }, [apiFetch]);

  const users = workspace?.users || [];
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.externalId || '').toLowerCase().includes(q) ||
        (u.campusScope || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const canManageUsers =
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'institution_admin' ||
    currentUser?.role === 'transport_admin';
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const isInstitutionAdmin = currentUser?.role === 'institution_admin';

  async function handleSyncSupabase() {
    setSyncingSupabase(true);
    try {
      const result = await apiFetch<{ usersCount: number; vehiclesCount: number }>('/api/supabase/sync', {
        method: 'POST',
      });
      await refreshWorkspace();
      showToast('success', `Supabase synced (${result.usersCount} users, ${result.vehiclesCount} vehicles)`);
    } catch (err: any) {
      showToast('warning', err?.message || 'Configure Supabase credentials in Settings -> Secrets to sync');
    } finally {
      setSyncingSupabase(false);
    }
  }

  async function handleCopySchemaSql() {
    if (!schemaSql) return;
    try {
      await navigator.clipboard.writeText(schemaSql);
      showToast('success', 'Postgres & Supabase schema SQL copied to clipboard');
    } catch {
      showToast('warning', 'Unable to copy automatically; select the SQL block below');
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingUser(true);
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          role: newRole,
          campusScope: newCampusScope,
          phone: newPhone,
          externalId: newExternalId || undefined,
          password: newPassword || undefined,
          institutionId: institutionId || undefined,
        }),
      });
      await refreshWorkspace();
      showToast('success', `Account created for ${newName}`);
      setShowCreateUserModal(false);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewExternalId('');
      setNewPassword('');
    } catch (err: any) {
      showToast('error', err?.message || 'Could not create user account');
    } finally {
      setSubmittingUser(false);
    }
  }

  async function handleSaveUserEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setSubmittingUser(true);
    try {
      await apiFetch(`/api/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: editRole,
          status: editStatus,
          campusScope: editCampusScope,
        }),
      });
      await refreshWorkspace();
      showToast('success', `Updated permissions for ${editingUser.name}`);
      setEditingUser(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update user');
    } finally {
      setSubmittingUser(false);
    }
  }

  async function handleToggleUserStatus(user: AppUser) {
    const nextStatus: AccountStatus = user.status === 'Suspended' ? 'Active' : 'Suspended';
    try {
      await apiFetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await refreshWorkspace();
      showToast('success', `${user.name} marked ${nextStatus}`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to change account status');
    }
  }

  async function handleDeleteUser() {
    if (!deletingUser) return;
    setSubmittingUser(true);
    try {
      await apiFetch(`/api/users/${deletingUser.id}`, { method: 'DELETE' });
      await refreshWorkspace();
      showToast('success', `Removed account ${deletingUser.email}`);
      setDeletingUser(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Delete requires Super Admin role');
    } finally {
      setSubmittingUser(false);
    }
  }

  async function handleSaveInstitution(e: React.FormEvent) {
    e.preventDefault();
    setSavingInstitution(true);
    try {
      await apiFetch('/api/institution', {
        method: 'PATCH',
        body: JSON.stringify({
          name: instName,
          email: instEmail,
          phone: instPhone,
          morningWindow,
          eveningWindow,
        }),
      });
      await refreshWorkspace();
      showToast('success', 'Institution profile updated');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save institution details');
    } finally {
      setSavingInstitution(false);
    }
  }

  async function handleAddCampus(e: React.FormEvent) {
    e.preventDefault();
    if (!newCampusName.trim()) return;
    try {
      await apiFetch('/api/campuses', {
        method: 'POST',
        body: JSON.stringify({
          name: newCampusName.trim(),
          subtitle: newCampusSubtitle.trim() || 'Configured Hub · Active',
        }),
      });
      await refreshWorkspace();
      setNewCampusName('');
      setNewCampusSubtitle('');
      showToast('success', 'New campus hub added');
    } catch (err: any) {
      showToast('error', err?.message || 'Adding campuses requires Super Admin permissions');
    }
  }

  const supabase = workspace?.supabase;

  return (
    <AppShell
      title="Institution Settings"
      headerActions={
        <button
          type="button"
          onClick={() => navigate('/system-states')}
          className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
        >
          View System States
        </button>
      }
    >
      <section>
        <h1 className="font-headline text-headline-lg text-graphite">
          Institution Settings, User Accounts &amp; RBAC
        </h1>
        <p className="font-body text-body-md text-sage-text">
          Manage {workspace?.institution.name || 'Sharda University'} user accounts synced with Supabase, campus hubs, RBAC permissions, and audit logs.
        </p>
      </section>

      {/* Supabase Connection & Real-Time Sync Panel */}
      <section className="bg-pure-white border border-border-grey rounded-lg p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-md bg-graphite text-electric-lime flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">database</span>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-headline text-headline-sm text-graphite">Supabase Database &amp; Auth Sync</h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                    supabase?.connected
                      ? 'bg-success-surface text-success-text'
                      : 'bg-warning-surface text-warning-text'
                  }`}
                >
                  {supabase?.connected ? `Connected · ${supabase.urlHost}` : 'Local Seeded Mode'}
                </span>
                {supabase?.realtimeActive && (
                  <span className="px-2.5 py-0.5 rounded-full bg-lime-tint border border-graphite/15 font-label text-label-sm text-graphite">
                    Postgres Realtime Active
                  </span>
                )}
              </div>
              <p className="font-body text-body-sm text-sage-text mt-0.5">
                {supabase?.connected
                  ? `Admin CRUD writes directly to Supabase Auth & app_users. Last synced ${new Date(supabase.lastSyncedAt).toLocaleTimeString()}.`
                  : 'Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY in the Vercel environment. Keep the secret key server-side and run the Supabase schema SQL before syncing.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSchemaSql((prev) => !prev)}
              className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
            >
              {showSchemaSql ? 'Hide SQL Schema' : 'View Postgres Schema'}
            </button>
            <button
              type="button"
              disabled={syncingSupabase || !canManageUsers}
              onClick={handleSyncSupabase}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">sync</span>
              <span>{syncingSupabase ? 'Syncing...' : 'Sync Supabase Now'}</span>
            </button>
          </div>
        </div>

        {showSchemaSql && (
          <div className="border border-border-grey rounded-md bg-warm-ivory p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-graphite">
                Run this SQL in your Supabase SQL Editor to provision all RouteSync tables
              </span>
              <button
                type="button"
                onClick={handleCopySchemaSql}
                className="px-3 py-1 rounded-sm bg-graphite text-on-graphite font-label text-label-sm cursor-pointer"
              >
                Copy SQL
              </button>
            </div>
            <pre className="text-xs font-mono text-graphite bg-pure-white border border-border-grey rounded-sm p-3 overflow-x-auto max-h-60">
              {schemaSql || 'Loading schema SQL...'}
            </pre>
          </div>
        )}

        {/* Ola Maps Integration Row */}
        <div className="pt-4 border-t border-border-grey flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-md bg-warm-ivory border border-border-grey text-graphite flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">map</span>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-headline text-title-md text-graphite">Ola Maps Vector Tiles, Places &amp; Routing</h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                    workspace?.olaMaps?.configured
                      ? 'bg-success-surface text-success-text'
                      : 'bg-lime-tint border border-graphite/15 text-graphite'
                  }`}
                >
                  {workspace?.olaMaps?.configured ? 'Live Ola Maps Active' : 'Corridor Fallback Active'}
                </span>
              </div>
              <p className="font-body text-body-sm text-sage-text mt-0.5">
                {workspace?.olaMaps?.configured
                  ? 'Live fleet maps, route builder directions, and stop autocomplete are proxied securely via OLA_MAPS_API_KEY.'
                  : 'Add OLA_MAPS_API_KEY in AI Studio Settings -> Secrets to switch from the corridor vector view to live Ola Maps street tiles and directions.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/live-fleet')}
            className="px-3.5 py-2 rounded-md bg-pure-white border border-border-grey font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
          >
            Open Live Map
          </button>
        </div>
      </section>

      {/* Admin User Account Management (Supabase Auth + app_users) */}
      <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
        <div className="p-5 border-b border-border-grey flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-graphite">User Account Directory</h2>
            <p className="font-body text-body-sm text-sage-text">
              Create, update roles, suspend, or revoke user accounts across administrators, staff, drivers, and passengers.
            </p>
          </div>
          {canManageUsers && (
            <button
              type="button"
              onClick={() => setShowCreateUserModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">person_add</span>
              <span>Add / Invite User</span>
            </button>
          )}
        </div>

        <div className="p-4 border-b border-border-grey bg-warm-ivory/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `All (${users.length})` },
                { key: 'super_admin', label: 'Super Admin' },
                { key: 'institution_admin', label: 'Institution Admin' },
                { key: 'transport_admin', label: 'Transport Admin' },
                { key: 'operations_staff', label: 'Operations Staff' },
                { key: 'driver', label: 'Drivers' },
                { key: 'passenger', label: 'Passengers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRoleFilter(tab.key)}
                className={`px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer transition-colors ${
                  roleFilter === tab.key
                    ? 'bg-graphite text-on-graphite'
                    : 'bg-pure-white border border-border-grey text-sage-text hover:text-graphite'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex items-center w-full sm:w-64">
            <span aria-hidden="true" className="material-symbols-outlined text-sage-text text-lg absolute left-3 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search name, email, ID..."
              className="w-full pl-9 pr-3 py-1.5 rounded-md border border-border-grey bg-pure-white font-body text-body-sm text-graphite outline-none focus:border-graphite"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-sage/60 border-b border-border-grey">
              <tr>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Account</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Role</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Campus Scope</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Status</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Sync &amp; Activity</th>
                <th className="px-4 py-3 font-label text-label-md text-sage-text text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-grey text-body-sm">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-warm-ivory/40">
                  <td className="px-4 py-3">
                    <span className="font-medium text-graphite block">{user.name}</span>
                    <span className="text-sage-text block">{user.email} · {user.externalId}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-light-sage text-graphite font-label text-label-sm">
                      {ROLE_LABELS[user.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-graphite">{user.campusScope}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                        user.status === 'Active'
                          ? 'bg-success-surface text-success-text'
                          : user.status === 'Invited'
                            ? 'bg-warning-surface text-warning-text'
                            : 'bg-coral-surface text-coral-text'
                      }`}
                    >
                      {user.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-graphite block tabular-nums">{user.lastActiveAt}</span>
                    <span className="text-sage-text text-xs">
                      {user.supabaseAuthId ? 'Supabase Auth Synced' : 'Directory Record'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      {canManageUsers && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(user);
                              setEditRole(user.role);
                              setEditStatus(user.status);
                              setEditCampusScope(user.campusScope);
                            }}
                            className="px-2.5 py-1 rounded-sm border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(user)}
                            className="px-2.5 py-1 rounded-sm border border-border-grey bg-pure-white font-label text-label-sm text-graphite hover:bg-light-sage cursor-pointer"
                          >
                            {user.status === 'Suspended' ? 'Activate' : 'Suspend'}
                          </button>
                        </>
                      )}
                      {(isSuperAdmin || isInstitutionAdmin) && user.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => setDeletingUser(user)}
                          className="px-2.5 py-1 rounded-sm bg-coral-surface text-coral-text font-label text-label-sm hover:opacity-85 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sage-text">
                    No user accounts match the current role filter or search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Roles & Permissions Matrix matching Screen 20 */}
      <section className="bg-pure-white border border-border-grey rounded-lg overflow-hidden">
        <div className="p-5 border-b border-border-grey flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-graphite">Role-Based Access Control (RBAC)</h2>
          <span className="font-label text-label-sm text-sage-text">3 Administrative Tiers</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-sage/60 border-b border-border-grey">
              <tr>
                <th className="px-4 py-3 font-label text-label-md text-sage-text">Permission</th>
                <th className="px-4 py-3 font-label text-label-md text-graphite">Role A: Super Admin</th>
                <th className="px-4 py-3 font-label text-label-md text-graphite">Role B: Transport Admin</th>
                <th className="px-4 py-3 font-label text-label-md text-graphite">Role C: Operations Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-grey text-body-sm">
              <tr>
                <td className="px-4 py-3 font-medium">View Live Fleet &amp; Trips</td>
                <td className="px-4 py-3">Full Access</td>
                <td className="px-4 py-3">Full Access</td>
                <td className="px-4 py-3">Assigned Campus</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Edit Vehicles &amp; Drivers</td>
                <td className="px-4 py-3">Full Access</td>
                <td className="px-4 py-3">Full Access</td>
                <td className="px-4 py-3 text-sage-text">Read Only</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Manage Complaints &amp; Announcements</td>
                <td className="px-4 py-3">Full Access</td>
                <td className="px-4 py-3">Full Access</td>
                <td className="px-4 py-3">Permitted</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Institution Billing, Users &amp; Campuses</td>
                <td className="px-4 py-3">Full Access</td>
                <td className="px-4 py-3">User Invites Only</td>
                <td className="px-4 py-3 text-sage-text">Restricted</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Institution Profile & Campuses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveInstitution} className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Institution Profile &amp; Windows</h2>
            <span className="font-label text-label-sm text-sage-text">{workspace?.institution.type}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Institution Name</span>
              <input
                type="text"
                value={instName}
                onChange={(e) => setInstName(e.target.value)}
                disabled={!canManageUsers}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm text-graphite bg-pure-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Official Email</span>
              <input
                type="email"
                value={instEmail}
                onChange={(e) => setInstEmail(e.target.value)}
                disabled={!canManageUsers}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm text-graphite bg-pure-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Helpline Phone</span>
              <input
                type="text"
                value={instPhone}
                onChange={(e) => setInstPhone(e.target.value)}
                disabled={!canManageUsers}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm text-graphite tabular-nums bg-pure-white"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Morning Window</span>
              <input
                type="text"
                value={morningWindow}
                onChange={(e) => setMorningWindow(e.target.value)}
                disabled={!canManageUsers}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm text-graphite tabular-nums bg-pure-white"
              />
            </label>
            <label className="sm:col-span-2 flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Evening Drop-off Window</span>
              <input
                type="text"
                value={eveningWindow}
                onChange={(e) => setEveningWindow(e.target.value)}
                disabled={!canManageUsers}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm text-graphite tabular-nums bg-pure-white"
              />
            </label>
          </div>
          {canManageUsers && (
            <button
              type="submit"
              disabled={savingInstitution}
              className="self-start px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm hover:bg-lime-tint cursor-pointer"
            >
              {savingInstitution ? 'Saving...' : 'Save Institution Settings'}
            </button>
          )}
        </form>

        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Configured Campuses</h2>
            <span className="font-label text-label-sm text-sage-text tabular-nums">
              {workspace?.campuses.length || 0} Hubs
            </span>
          </div>
          <div className="flex flex-col gap-2.5">
            {(workspace?.campuses || []).map((c) => (
              <div
                key={c.id}
                className="p-3 rounded-md bg-warm-ivory border border-border-grey flex items-center justify-between gap-2"
              >
                <div>
                  <span className="font-label text-label-md text-graphite block">{c.name}</span>
                  <span className="font-body text-body-sm text-sage-text">{c.subtitle}</span>
                </div>
                {c.isPrimary && (
                  <span className="px-2.5 py-0.5 rounded-full bg-graphite text-electric-lime font-label text-label-sm">
                    Primary
                  </span>
                )}
              </div>
            ))}
          </div>
          {isSuperAdmin && (
            <form onSubmit={handleAddCampus} className="pt-2 border-t border-border-grey flex flex-wrap gap-2">
              <input
                type="text"
                value={newCampusName}
                onChange={(e) => setNewCampusName(e.target.value)}
                placeholder="New campus hub name"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-md border border-border-grey text-body-sm bg-pure-white"
              />
              <input
                type="text"
                value={newCampusSubtitle}
                onChange={(e) => setNewCampusSubtitle(e.target.value)}
                placeholder="Hub subtitle / zone"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-md border border-border-grey text-body-sm bg-pure-white"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-md bg-graphite text-on-graphite font-label text-label-sm cursor-pointer"
              >
                Add Hub
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Separate Subscription & Security Summary matching Screen 20 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Subscription &amp; Plan</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-graphite text-electric-lime font-label text-label-sm">
              {workspace?.institution.planName || 'Enterprise Campus'}
            </span>
          </div>
          <p className="font-body text-body-sm text-sage-text tabular-nums">
            {workspace?.analytics.totalVehicles ?? 0} / {workspace?.institution.vehicleLimit ?? 75} Vehicles ·{' '}
            {workspace?.analytics.registeredPassengers ?? 0} / {workspace?.institution.passengerLimit ?? 5000} Passengers ·
            Renews {workspace?.institution.renewalDate || '01 Apr 2027'}
          </p>
        </section>

        <section className="bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-graphite">Security &amp; Audit Logs</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-success-surface text-success-text font-label text-label-sm">
              2FA Enforced
            </span>
          </div>
          <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
            {(workspace?.auditLogs || []).slice(0, 6).map((log) => (
              <div key={log.id} className="text-body-sm text-sage-text flex items-center justify-between gap-2">
                <span>
                  <span className="font-medium text-graphite">{log.actor}</span> · {log.action} ({log.target})
                </span>
                <span className="tabular-nums text-xs shrink-0">{log.timestamp}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Create / Invite User Modal */}
      {showCreateUserModal && (
        <div className="fixed inset-0 z-50 bg-graphite/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreateUser}
            className="w-full max-w-lg bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-sm text-graphite">Add / Invite User Account</h3>
              <button
                type="button"
                onClick={() => setShowCreateUserModal(false)}
                className="text-sage-text hover:text-graphite cursor-pointer"
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Full Name</span>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Ritu Kapoor"
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Work / Institution Email</span>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@sharda.ac.in"
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Assigned Role</span>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm bg-pure-white"
                >
                  {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                  {(isSuperAdmin || isInstitutionAdmin) && (
                    <option value="institution_admin">Institution Admin</option>
                  )}
                  <option value="transport_admin">Transport Admin</option>
                  <option value="operations_staff">Operations Staff</option>
                  <option value="driver">Driver</option>
                  <option value="passenger">Passenger</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Campus Scope</span>
                <select
                  value={newCampusScope}
                  onChange={(e) => setNewCampusScope(e.target.value)}
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm bg-pure-white"
                >
                  <option value="All Campuses">All Campuses</option>
                  {(workspace?.campuses || []).map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Phone Number</span>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98110 XXXXX"
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">Employee / Student ID</span>
                <input
                  type="text"
                  value={newExternalId}
                  onChange={(e) => setNewExternalId(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm text-graphite">
                  Initial Password (optional — leave blank to send invite status)
                </span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 8 characters for immediate Active login"
                  className="px-3 py-2 rounded-md border border-border-grey text-body-sm"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateUserModal(false)}
                className="px-4 py-2 rounded-md border border-border-grey font-label text-label-sm text-graphite cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingUser}
                className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm cursor-pointer"
              >
                {submittingUser ? 'Creating...' : 'Create User Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-graphite/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveUserEdit}
            className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4"
          >
            <h3 className="font-headline text-headline-sm text-graphite">Edit User · {editingUser.name}</h3>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Role</span>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as UserRole)}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm bg-pure-white"
              >
                {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                {(isSuperAdmin || isInstitutionAdmin) && (
                  <option value="institution_admin">Institution Admin</option>
                )}
                <option value="transport_admin">Transport Admin</option>
                <option value="operations_staff">Operations Staff</option>
                <option value="driver">Driver</option>
                <option value="passenger">Passenger</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Campus Scope</span>
              <select
                value={editCampusScope}
                onChange={(e) => setEditCampusScope(e.target.value)}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm bg-pure-white"
              >
                <option value="All Campuses">All Campuses</option>
                {(workspace?.campuses || []).map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-graphite">Account Status</span>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                className="px-3 py-2 rounded-md border border-border-grey text-body-sm bg-pure-white"
              >
                <option value="Active">Active</option>
                <option value="Invited">Invited</option>
                <option value="Suspended">Suspended</option>
              </select>
            </label>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-md border border-border-grey font-label text-label-sm text-graphite cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingUser}
                className="px-4 py-2 rounded-md bg-electric-lime text-on-electric-lime border border-graphite/10 font-label text-label-sm cursor-pointer"
              >
                {submittingUser ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 bg-graphite/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-pure-white border border-border-grey rounded-lg p-6 flex flex-col gap-4">
            <h3 className="font-headline text-headline-sm text-graphite">Revoke &amp; Delete Account</h3>
            <p className="font-body text-body-sm text-sage-text">
              Permanently remove <span className="font-medium text-graphite">{deletingUser.name}</span> ({deletingUser.email}) from RouteSync and Supabase Auth?
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-4 py-2 rounded-md border border-border-grey font-label text-label-sm text-graphite cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingUser}
                onClick={handleDeleteUser}
                className="px-4 py-2 rounded-md bg-coral text-on-coral font-label text-label-sm cursor-pointer"
              >
                {submittingUser ? 'Removing...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
