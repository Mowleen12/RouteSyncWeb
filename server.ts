import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  DEFAULT_INSTITUTION_ID,
  addActivity,
  addAudit,
  buildMobileMePayload,
  buildWorkspacePayload,
  bumpInstitutionRevision,
  computeAnalytics,
  emitRealtime,
  getInstitution,
  getInstitutionRevision,
  getSupabaseStatus,
  getWorkspaceStorageErrorCode,
  hashPassword,
  isWorkspaceStorageReady,
  normalizeTenantId,
  persistStoreToSupabase,
  runWithStoreLock,
  scopedByInstitution,
  startTelemetryLoop,
  store,
  subscribeRealtime,
  syncFromSupabaseIfConfigured,
  verifyPasswordHash,
} from './src/server/store.ts';
import {
  getSupabaseAdmin,
  getSupabaseAnon,
  getSupabaseConfig,
  SUPABASE_SCHEMA_SQL,
} from './src/server/supabase.ts';
import {
  fetchOlaAutocomplete,
  fetchOlaDirections,
  getOlaMapsConfig,
  getOlaMapsStatus,
  isAllowedOlaUrl,
  rewriteOlaUrlsToProxy,
  withOlaApiKey,
} from './src/server/olamaps.ts';
import type { AppUser, ChatMessage, Driver, InstitutionConfig, Passenger, UserRole, Vehicle } from './src/types/routesync.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  institutionId: string;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function signToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = header.slice('Bearer '.length).trim();
  const session = verifyToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Session expired or invalid' });
  }
  session.institutionId = normalizeTenantId(session.institutionId);
  req.session = session;
  next();
}

function requireInstitution(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.session?.institutionId) {
    return res.status(403).json({ error: 'No institution is linked to this account.' });
  }
  next();
}

function sessionInstitution(req: AuthedRequest): string {
  const requested =
    req.session?.role === 'super_admin' ? cleanStr(req.query.institutionId, 80) : '';
  return requested || req.session?.institutionId || DEFAULT_INSTITUTION_ID;
}

function requireRoles(allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.session || !allowed.includes(req.session.role)) {
      return res.status(403).json({ error: 'Insufficient role permissions for this operation' });
    }
    next();
  };
}

function cleanStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isSetupNeeded(): boolean {
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) return false;
  const supabaseAdminExists = store.users.some(
    (user) => user.role === 'super_admin' && Boolean(user.supabaseAuthId)
  );
  return store.adminCredentials.size === 0 && !supabaseAdminExists;
}

export async function createApp(): Promise<Express> {
  if (process.env.VERCEL && (!getSupabaseConfig().configured || !getSupabaseAnon())) {
    throw new Error(
      'Vercel requires SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SECRET_KEY.'
    );
  }

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  await syncFromSupabaseIfConfigured();
  if (process.env.VERCEL && !isWorkspaceStorageReady()) {
    const errorCode = getWorkspaceStorageErrorCode() || 'unknown';
    throw new Error(
      `RouteSync Supabase workspace table is unavailable (Supabase error ${errorCode}). Verify the migration ran in the configured project and that Supabase API access is available.`
    );
  }
  if (!process.env.VERCEL) {
    startTelemetryLoop();
  }

  app.use((req, res, next) => {
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) || !req.path.startsWith('/api/')) {
      return next();
    }

    void runWithStoreLock(async () => {
      if (getSupabaseConfig().configured) {
        await syncFromSupabaseIfConfigured();
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        const settle = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };

        res.once('finish', settle);
        res.once('close', settle);

        const sendJson = res.json.bind(res);
        res.json = ((body: unknown) => {
          if (res.statusCode >= 400 || !getSupabaseConfig().configured) {
            return sendJson(body);
          }

          void persistStoreToSupabase().then(
            async () => {
              try {
                await bumpInstitutionRevision(sessionInstitution(req as AuthedRequest));
              } catch (error: unknown) {
                console.error('Sync revision bump error:', error);
              }
              sendJson(body);
            },
            (error: unknown) => {
              console.error('Supabase workspace persistence error:', error);
              if (!res.headersSent) {
                res.status(500);
                sendJson({ error: 'Could not persist the workspace change to Supabase.' });
              }
            }
          );
          return res;
        }) as Response['json'];

        next();
      });
    }).catch((error: unknown) => {
      console.error('Supabase workspace pre-write sync error:', error);
      if (!res.headersSent) {
        res.status(503).json({ error: 'Could not load the current workspace from Supabase.' });
      }
    });
  });

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      supabase: getSupabaseStatus(),
      olaMaps: getOlaMapsStatus(),
    });
  });

  // Auth Bootstrap Status
  app.get('/api/auth/bootstrap-status', async (_req, res) => {
    const cfg = getSupabaseConfig();
    if (cfg.configured) {
      await syncFromSupabaseIfConfigured();
    }
    res.json({
      needsSetup: isSetupNeeded(),
      passcodeConfigured: Boolean((process.env.ADMIN_PASSCODE || '').trim()),
      supabaseConnected: cfg.configured,
      supabaseHost: cfg.urlHost,
    });
  });

  // One-time atomic first-run Super Admin claim
  app.post('/api/auth/claim-admin', async (req, res) => {
    if (!isSetupNeeded()) {
      return res.status(403).json({ error: 'Administrator account is already claimed. Sign in instead.' });
    }
    const email = cleanStr(req.body?.email || 'vikram.mehta@sharda.ac.in', 120).toLowerCase();
    const name = cleanStr(req.body?.name || 'Vikram Mehta', 100);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid work email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    let supabaseAuthId: string | undefined;
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const { data: created, error } = await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { name, role: 'super_admin' },
        });
        if (error || !created.user) {
          console.error('Supabase admin bootstrap error:', error);
          return res.status(409).json({ error: 'Could not create the initial Supabase administrator.' });
        }
        supabaseAuthId = created.user.id;
      } catch (err: any) {
        console.error('Supabase admin bootstrap exception:', err);
        return res.status(500).json({ error: err?.message || 'Could not create the initial Supabase administrator.' });
      }
    }

    const { hash, salt } = hashPassword(password);
    store.adminCredentials.set(email, {
      email,
      name,
      role: 'super_admin',
      passwordHash: hash,
      salt,
    });

    const existing = store.users.find((u) => u.email.toLowerCase() === email);
    const user: AppUser = existing
      ? {
          ...existing,
          name,
          role: 'super_admin',
          status: 'Active',
          lastActiveAt: 'Online now',
          ...(supabaseAuthId ? { supabaseAuthId } : {}),
        }
      : {
          id: `usr-${Date.now()}`,
          tenantId: DEFAULT_INSTITUTION_ID,
          ...(supabaseAuthId ? { supabaseAuthId } : {}),
          name,
          email,
          role: 'super_admin',
          status: 'Active',
          campusScope: 'All Campuses',
          phone: '+91 98100 00101',
          externalId: 'SU-ADM-001',
          lastActiveAt: 'Online now',
          createdAt: new Date().toISOString().slice(0, 10),
        };
    if (!existing) store.users.unshift(user);
    else Object.assign(existing, user);

    if (supabase && store.supabaseTablesReady) {
      try {
        await supabase.from('app_users').upsert({
          id: user.id,
          institution_id: normalizeTenantId(user.tenantId),
          supabase_auth_id: user.supabaseAuthId || null,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          campus_scope: user.campusScope,
          phone: user.phone,
          external_id: user.externalId,
          last_active_at: user.lastActiveAt,
        });
      } catch (err) {
        console.error('Supabase app_users upsert warning:', err);
      }
    }

    addAudit(name, 'Claimed initial Super Admin access', store.institution.name, 'Workspace Setup');
    const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role, institutionId: normalizeTenantId(user.tenantId) });
    res.json({ token, user });
  });

  // Login
  app.post('/api/auth/login', async (req, res) => {
    const email = cleanStr(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // 1. Check ADMIN_PASSCODE override if configured
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPasscode);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const matched =
          store.users.find((u) => u.email.toLowerCase() === email) || store.users[0];
        if (matched) {
          matched.lastActiveAt = 'Online now';
          const token = signToken({
            userId: matched.id,
            email: matched.email,
            name: matched.name,
            role: matched.role,
            institutionId: normalizeTenantId(matched.tenantId),
          });
          addAudit(matched.name, 'Signed in via admin passcode', store.institution.name);
          return res.json({ token, user: matched });
        }
      }
    }

    // 2. Check Supabase Auth if configured with ANON key
    const sbAnon = getSupabaseAnon();
    if (sbAnon) {
      try {
        const { data, error } = await sbAnon.auth.signInWithPassword({ email, password });
        if (!error && data.user) {
          let appUser = store.users.find((u) => u.email.toLowerCase() === email);
          const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
          if (!appUser) {
            appUser = {
              id: `sb-${data.user.id.slice(0, 8)}`,
              tenantId: normalizeTenantId(meta.institution_id),
              supabaseAuthId: data.user.id,
              name: typeof meta.name === 'string' ? meta.name : email.split('@')[0],
              email,
              role: (typeof meta.role === 'string' ? meta.role : 'transport_admin') as UserRole,
              status: 'Active',
              campusScope: 'All Campuses',
              phone: data.user.phone || '',
              externalId: `SB-${data.user.id.slice(0, 6).toUpperCase()}`,
              lastActiveAt: 'Online now',
              createdAt: data.user.created_at.slice(0, 10),
            };
            store.users.unshift(appUser);
          } else if (!appUser.supabaseAuthId) {
            appUser.supabaseAuthId = data.user.id;
          }
          if (appUser.status === 'Suspended') {
            return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
          }
          appUser.lastActiveAt = 'Online now';
          const token = signToken({
            userId: appUser.id,
            email: appUser.email,
            name: appUser.name,
            role: appUser.role,
            institutionId: normalizeTenantId(appUser.tenantId),
          });
          addAudit(appUser.name, 'Signed in via Supabase Auth', store.institution.name);
          return res.json({ token, user: appUser });
        }
      } catch (err) {
        console.error('Supabase Auth sign-in error:', err);
      }
    }

    // 3. Check claimed server scrypt credential (when Supabase Auth is not active for this account)
    const cred = store.adminCredentials.get(email);
    const existingUser = store.users.find((u) => u.email.toLowerCase() === email);
    const supabaseAuthActive = Boolean(sbAnon && existingUser?.supabaseAuthId);
    if (!supabaseAuthActive && cred && verifyPasswordHash(password, cred.salt, cred.passwordHash)) {
      const appUser = existingUser;
      if (appUser?.status === 'Suspended') {
        return res.status(403).json({ error: 'This account has been suspended.' });
      }
      const userObj: AppUser = appUser || {
        id: `usr-${Date.now()}`,
        tenantId: DEFAULT_INSTITUTION_ID,
        name: cred.name,
        email: cred.email,
        role: cred.role,
        status: 'Active',
        campusScope: 'All Campuses',
        phone: '+91 98100 00101',
        externalId: 'SU-ADM-001',
        lastActiveAt: 'Online now',
        createdAt: new Date().toISOString().slice(0, 10),
      };
      userObj.lastActiveAt = 'Online now';
      const token = signToken({
        userId: userObj.id,
        email: userObj.email,
        name: userObj.name,
        role: userObj.role,
        institutionId: normalizeTenantId(userObj.tenantId),
      });
      addAudit(userObj.name, 'Verified admin session', store.institution.name);
      return res.json({ token, user: userObj });
    }

    if (isSetupNeeded()) {
      return res.status(401).json({
        error: 'Workspace not claimed yet. Use "Claim Super Admin" to set your initial password.',
      });
    }

    return res.status(401).json({ error: 'Invalid email or password.' });
  });

  // Register Institution or Accept Invitation
  app.post('/api/auth/register', async (req: AuthedRequest, res) => {
    const mode = req.body?.mode === 'invite' ? 'invite' : 'register';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const supabase = getSupabaseAdmin();

    if (mode === 'invite') {
      const email = cleanStr(req.body?.email || 'vikram.mehta@sharda.ac.in', 120).toLowerCase();
      let user = store.users.find((u) => u.email.toLowerCase() === email);
      if (supabase) {
        try {
          if (user?.supabaseAuthId && user.status === 'Invited') {
            await supabase.auth.admin.updateUserById(user.supabaseAuthId, {
              password,
              email_confirm: true,
            });
          } else if (!user?.supabaseAuthId) {
            const { data: created, error } = await supabase.auth.admin.createUser({
              email,
              password,
              email_confirm: true,
              user_metadata: { name: user?.name || 'Vikram Mehta', role: user?.role || 'transport_admin' },
            });
            if (!error && created.user && user) {
              user.supabaseAuthId = created.user.id;
            }
          }
        } catch (err: any) {
          return res.status(500).json({ error: err?.message || 'Failed to activate Supabase Auth account.' });
        }
      }

      const { hash, salt } = hashPassword(password);
      store.adminCredentials.set(email, {
        email,
        name: user?.name || 'Vikram Mehta',
        role: user?.role || 'transport_admin',
        passwordHash: hash,
        salt,
      });
      if (!user) {
        user = {
          id: `usr-${Date.now()}`,
          tenantId: DEFAULT_INSTITUTION_ID,
          name: 'Vikram Mehta',
          email,
          role: 'transport_admin',
          status: 'Active',
          campusScope: 'All Campuses',
          phone: '+91 98100 00101',
          externalId: 'SU-ADM-002',
          lastActiveAt: 'Online now',
          createdAt: new Date().toISOString().slice(0, 10),
        };
        store.users.unshift(user);
      } else {
        user.status = 'Active';
        user.lastActiveAt = 'Online now';
      }
      if (supabase && store.supabaseTablesReady) {
        try {
          await supabase.from('app_users').upsert({
            id: user.id,
            institution_id: normalizeTenantId(user.tenantId),
            supabase_auth_id: user.supabaseAuthId || null,
            name: user.name,
            email: user.email,
            role: user.role,
            status: user.status,
            campus_scope: user.campusScope,
            phone: user.phone,
            external_id: user.externalId,
            last_active_at: user.lastActiveAt,
          });
        } catch (err) {
          console.error('Supabase app_users upsert warning:', err);
        }
      }
      const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role, institutionId: normalizeTenantId(user.tenantId) });
      addAudit(user.name, 'Accepted administrator invitation', store.institution.name);
      return res.json({ token, user });
    }

    const instName = cleanStr(req.body?.institutionName || 'Sharda University', 120);
    const instType = cleanStr(req.body?.institutionType || 'University', 60) as any;
    const email = cleanStr(req.body?.email || 'transport@sharda.ac.in', 120).toLowerCase();
    const phone = cleanStr(req.body?.phone || '+91 120 457 0000', 40);
    const address = cleanStr(req.body?.address || store.institution.address, 240);
    const campusCount = Math.max(1, Math.min(50, Number(req.body?.campusCount || 3)));

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'A valid official email address is required.' });
    }
    if (store.users.some((user) => user.email.toLowerCase() === email)) {
      return res.status(409).json({ error: 'An account already exists for this email address.' });
    }

    const institutionId = `inst-${crypto.randomUUID()}`;

    let supabaseAuthId: string | undefined;
    if (supabase) {
      try {
        const { data: created, error } = await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            name: 'Super Admin',
            role: 'super_admin',
            campus_scope: 'All Campuses',
            phone,
            institution_id: institutionId,
          },
        });
        if (error) {
          return res.status(409).json({ error: error.message || 'Could not register administrator in Supabase Auth.' });
        }
        supabaseAuthId = created.user?.id;
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || 'Failed to create Supabase Auth user.' });
      }
    }

    const institution: InstitutionConfig = {
      id: institutionId,
      tenantId: institutionId,
      name: instName || 'New Institution',
      type: instType || 'University',
      email,
      phone,
      address,
      campusCount,
      morningWindow: '06:30 AM – 09:30 AM',
      eveningWindow: '03:30 PM – 06:45 PM',
      attendanceCutoff: '30 minutes before trip start',
      gpsPollingInterval: 'Every 5 seconds',
      setupCompleted: false,
      planName: 'Enterprise Campus',
      vehicleLimit: 75,
      passengerLimit: 5000,
      renewalDate: '01 Apr 2027',
      syncRevision: 0,
    };
    if (supabase && store.supabaseTablesReady) {
      try {
        const { error } = await supabase.from('institutions').insert({
          id: institution.id,
          name: institution.name,
          type: institution.type,
          email: institution.email,
          phone: institution.phone,
          address: institution.address,
          campus_count: institution.campusCount,
          morning_window: institution.morningWindow,
          evening_window: institution.eveningWindow,
          attendance_cutoff: institution.attendanceCutoff,
          gps_polling_interval: institution.gpsPollingInterval,
          setup_completed: institution.setupCompleted,
          plan_name: institution.planName,
          vehicle_limit: institution.vehicleLimit,
          passenger_limit: institution.passengerLimit,
          renewal_date: institution.renewalDate,
          sync_revision: institution.syncRevision,
        });
        if (error) throw error;
      } catch (error) {
        if (supabaseAuthId) {
          const { error: cleanupError } = await supabase.auth.admin.deleteUser(supabaseAuthId);
          if (cleanupError) console.error('Supabase Auth cleanup warning:', cleanupError);
        }
        console.error('Supabase institution creation error:', error);
        return res.status(500).json({ error: 'Could not create the institution workspace.' });
      }
    }
    store.institutions.push(institution);

    const { hash, salt } = hashPassword(password);
    store.adminCredentials.set(email, {
      email,
      name: 'Super Admin',
      role: 'super_admin',
      passwordHash: hash,
      salt,
    });

    const user: AppUser = {
      id: `usr-${crypto.randomUUID()}`,
      tenantId: institutionId,
      ...(supabaseAuthId ? { supabaseAuthId } : {}),
      name: 'Super Admin',
      email,
      role: 'super_admin',
      status: 'Active',
      campusScope: 'All Campuses',
      phone,
      externalId: '',
      lastActiveAt: 'Online now',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    store.users.unshift(user);

    if (supabase && store.supabaseTablesReady) {
      try {
        await supabase.from('app_users').upsert({
          id: user.id,
          institution_id: normalizeTenantId(user.tenantId),
          supabase_auth_id: user.supabaseAuthId || null,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          campus_scope: user.campusScope,
          phone: user.phone,
          external_id: user.externalId,
          last_active_at: user.lastActiveAt,
        });
      } catch (err) {
        console.error('Supabase app_users upsert warning:', err);
      }
    }

    const session = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      institutionId,
    };
    req.session = { ...session, exp: Date.now() + 1000 * 60 * 60 * 12 };
    const token = signToken(session);
    addAudit(user.name, 'Registered institution workspace', instName, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ token, user, institution });
  });

  // Forgot & Reset Password
  app.post('/api/auth/forgot-password', (req, res) => {
    const email = cleanStr(req.body?.email, 120).toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid work email is required.' });
    }
    const code = String(crypto.randomInt(100000, 999999));
    store.resetOtps.set(email, { code, expiresAt: Date.now() + 10 * 60 * 1000 });
    res.json({
      sent: true,
      message: `6-digit verification code generated for ${email}.`,
      previewCode: process.env.NODE_ENV !== 'production' ? code : undefined,
    });
  });

  app.post('/api/auth/verify-otp', (req, res) => {
    const email = cleanStr(req.body?.email, 120).toLowerCase();
    const code = cleanStr(req.body?.code, 10);
    const record = store.resetOtps.get(email);
    if (!record || record.expiresAt < Date.now() || record.code !== code) {
      return res.status(400).json({ error: 'Invalid or expired verification code.' });
    }
    res.json({ verified: true });
  });

  app.post('/api/auth/otp-login', (req: AuthedRequest, res) => {
    const email = cleanStr(req.body?.email, 120).toLowerCase();
    const code = cleanStr(req.body?.code, 10);
    const record = store.resetOtps.get(email);
    if (!record || record.expiresAt < Date.now() || record.code !== code) {
      return res.status(400).json({ error: 'Invalid or expired verification code.' });
    }
    const user = store.users.find((u) => u.email.toLowerCase() === email);
    if (!user) return res.status(404).json({ error: 'No RouteSync account found for this email.' });
    if (user.status === 'Suspended') {
      return res.status(403).json({ error: 'This account has been suspended.' });
    }
    store.resetOtps.delete(email);
    const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role, institutionId: normalizeTenantId(user.tenantId) });
    res.json({ token, user });
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const email = cleanStr(req.body?.email, 120).toLowerCase();
    const code = cleanStr(req.body?.code, 10);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const record = store.resetOtps.get(email);
    if (!record || record.expiresAt < Date.now() || record.code !== code) {
      return res.status(400).json({ error: 'Verification code is invalid or expired.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const existing = store.users.find((u) => u.email.toLowerCase() === email);
    if (!existing) {
      return res.status(404).json({ error: 'No account found for this email address.' });
    }
    const supabase = getSupabaseAdmin();
    if (supabase && existing.supabaseAuthId) {
      try {
        const { error } = await supabase.auth.admin.updateUserById(existing.supabaseAuthId, {
          password,
        });
        if (error) {
          return res.status(500).json({ error: error.message || 'Could not update Supabase Auth password.' });
        }
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || 'Could not update Supabase Auth password.' });
      }
    }
    const { hash, salt } = hashPassword(password);
    store.adminCredentials.set(email, {
      email,
      name: existing.name,
      role: existing.role,
      passwordHash: hash,
      salt,
    });
    store.resetOtps.delete(email);
    addAudit(existing.name, 'Completed password reset', email);
    res.json({ updated: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = store.users.find((u) => u.email.toLowerCase() === req.session!.email.toLowerCase()) || {
      id: req.session!.userId,
      name: req.session!.name,
      email: req.session!.email,
      role: req.session!.role,
      status: 'Active' as const,
      campusScope: 'All Campuses',
      phone: '',
      externalId: '',
      lastActiveAt: 'Online now',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    res.json({ user });
  });

  // Authenticated Real-Time SSE Stream
  app.get('/api/realtime/stream', requireAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    sendEvent('connected', {
      analytics: computeAnalytics(sessionInstitution(req)),
      supabase: getSupabaseStatus(),
    });

    const unsub = subscribeRealtime(sendEvent);
    req.on('close', () => {
      unsub();
    });
  });

  // Workspace & Analytics
  app.get('/api/workspace', requireAuth, requireInstitution, async (req: AuthedRequest, res) => {
    await syncFromSupabaseIfConfigured();
    const institutionId = sessionInstitution(req);
    const revision = getInstitutionRevision(institutionId);
    const requested = Number(req.query.revision);
    if (Number.isFinite(requested) && requested === revision) {
      return res.json({ revision, changed: false });
    }
    const campus = cleanStr(req.query.campus || 'all', 40) || 'all';
    res.json({
      revision,
      changed: true,
      data: buildWorkspacePayload(institutionId, campus),
    });
  });

  // Mobile app contract: the website is the source of truth; the app reads outcomes here.
  app.get('/api/mobile/me', requireAuth, requireInstitution, async (req: AuthedRequest, res) => {
    await syncFromSupabaseIfConfigured();
    const institutionId = sessionInstitution(req);
    const payload = buildMobileMePayload(req.session!.email, req.session!.role, institutionId);
    if (!payload) {
      return res.status(404).json({
        error: 'No passenger or driver profile is linked to this account email.',
      });
    }
    res.json({ ...payload, revision: getInstitutionRevision(institutionId) });
  });

  app.get('/api/mobile/sync', requireAuth, requireInstitution, async (req: AuthedRequest, res) => {
    await syncFromSupabaseIfConfigured();
    const institutionId = sessionInstitution(req);
    const revision = getInstitutionRevision(institutionId);
    const requested = Number(req.query.revision);
    if (Number.isFinite(requested) && requested === revision) {
      return res.json({ revision, changed: false });
    }
    const profile = buildMobileMePayload(req.session!.email, req.session!.role, institutionId);
    if (!profile) {
      return res.status(404).json({
        error: 'No passenger or driver profile is linked to this account email.',
      });
    }
    res.json({
      revision,
      changed: true,
      profile: { ...profile, revision },
    });
  });

  app.get('/api/mobile/messages', requireAuth, requireInstitution, (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const routeId = cleanStr(req.query.routeId, 80);
    const scoped = scopedByInstitution(store.chatMessages, institutionId);
    const messages = routeId ? scoped.filter((m) => m.routeId === routeId) : scoped;
    res.json({ messages: messages.slice(-100) });
  });

  app.post('/api/mobile/messages', requireAuth, requireInstitution, (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const routeId = cleanStr(req.body?.routeId, 80);
    const text = cleanStr(req.body?.text, 1000);
    if (!routeId || !text) {
      return res.status(400).json({ error: 'routeId and text are required.' });
    }
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      tenantId: institutionId,
      routeId,
      senderEmail: req.session!.email,
      senderName: req.session!.name,
      text,
      sentAt: new Date().toISOString(),
    };
    store.chatMessages.push(message);
    if (store.chatMessages.length > 500) {
      store.chatMessages.splice(0, store.chatMessages.length - 500);
    }
    emitRealtime('chat_message', message);
    res.status(201).json({ message });
  });

  app.get('/api/analytics', requireAuth, requireInstitution, async (req: AuthedRequest, res) => {
    await syncFromSupabaseIfConfigured();
    const institutionId = sessionInstitution(req);
    const campus = cleanStr(req.query.campus || 'all', 40) || 'all';
    res.json({
      analytics: computeAnalytics(institutionId, campus),
      revision: getInstitutionRevision(institutionId),
      supabase: getSupabaseStatus(),
    });
  });

  // Supabase Integration Status & Schema SQL
  app.get('/api/supabase/status', requireAuth, (_req, res) => {
    res.json({
      supabase: getSupabaseStatus(),
      schemaSql: SUPABASE_SCHEMA_SQL,
    });
  });

  // Ola Maps Integration Status, Secure Tile/Style Proxy, Places Autocomplete & Routing
  app.get('/api/olamaps/status', requireAuth, (_req, res) => {
    res.json(getOlaMapsStatus());
  });

  app.get('/api/olamaps/style', requireAuth, async (req, res) => {
    const { apiKey, configured } = getOlaMapsConfig();
    if (!configured) {
      return res.status(503).json({ error: 'OLA_MAPS_API_KEY is not configured in Settings -> Secrets.' });
    }
    try {
      const styleUrl = withOlaApiKey(
        'https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json',
        apiKey
      );
      const upstream = await fetch(styleUrl);
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: 'Failed to load Ola Maps style definition.' });
      }
      const rawStyle = await upstream.json();
      const proxied = rewriteOlaUrlsToProxy(rawStyle);
      res.json(proxied);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Ola Maps style proxy error' });
    }
  });

  app.get('/api/olamaps/upstream/*', requireAuth, async (req, res) => {
    const { apiKey, configured } = getOlaMapsConfig();
    if (!configured) {
      return res.status(503).json({ error: 'OLA_MAPS_API_KEY is not configured.' });
    }
    const subPath = (req.params as Record<string, string>)[0] || '';
    if (!subPath || subPath.includes('..') || subPath.startsWith('http')) {
      return res.status(400).json({ error: 'Invalid Ola Maps upstream path.' });
    }
    const targetObj = new URL(`https://api.olamaps.io/${subPath}`);
    for (const [key, val] of Object.entries(req.query)) {
      if (key !== 'api_key' && typeof val === 'string') {
        targetObj.searchParams.set(key, val);
      }
    }
    const targetUrl = targetObj.toString();
    if (!isAllowedOlaUrl(targetUrl)) {
      return res.status(400).json({ error: 'Invalid Ola Maps upstream URL.' });
    }
    try {
      const upstream = await fetch(withOlaApiKey(targetUrl, apiKey));
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      if (contentType.includes('application/json')) {
        const json = await upstream.json();
        return res.json(rewriteOlaUrlsToProxy(json));
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.send(buf);
    } catch (err: any) {
      return res.status(502).json({ error: err?.message || 'Ola Maps upstream error' });
    }
  });

  app.get('/api/olamaps/proxy', requireAuth, async (req, res) => {
    const { apiKey, configured } = getOlaMapsConfig();
    if (!configured) {
      return res.status(503).json({ error: 'OLA_MAPS_API_KEY is not configured.' });
    }
    const target = typeof req.query.target === 'string' ? req.query.target : '';
    if (!target || !isAllowedOlaUrl(target)) {
      return res.status(400).json({ error: 'Invalid Ola Maps upstream URL.' });
    }
    try {
      const upstream = await fetch(withOlaApiKey(target, apiKey));
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      if (contentType.includes('application/json')) {
        const json = await upstream.json();
        return res.json(rewriteOlaUrlsToProxy(json));
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.send(buf);
    } catch (err: any) {
      return res.status(502).json({ error: err?.message || 'Ola Maps upstream error' });
    }
  });

  app.get('/api/olamaps/autocomplete', requireAuth, async (req, res) => {
    const input = cleanStr(req.query.input || '', 120);
    try {
      const predictions = await fetchOlaAutocomplete(input);
      res.json({ predictions, configured: getOlaMapsConfig().configured });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Ola Maps autocomplete error' });
    }
  });

  app.post('/api/olamaps/directions', requireAuth, async (req, res) => {
    const origin = cleanStr(req.body?.origin || '28.5708,77.3261', 60);
    const destination = cleanStr(req.body?.destination || '28.4729,77.4844', 60);
    const waypoints = typeof req.body?.waypoints === 'string' ? cleanStr(req.body.waypoints, 400) : undefined;
    const result = await fetchOlaDirections(origin, destination, waypoints);
    res.json(result);
  });

  app.post('/api/supabase/sync', requireAuth, requireInstitution, requireRoles(['super_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(400).json({
        error: 'Supabase environment variables (SUPABASE_URL and SUPABASE_SECRET_KEY) are not configured in Settings -> Secrets.',
      });
    }
    const institutionId = sessionInstitution(req);
    await syncFromSupabaseIfConfigured();
    addAudit(req.session!.name, 'Synchronized Supabase database', getSupabaseConfig().urlHost || 'Supabase', 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({
      supabase: getSupabaseStatus(),
      usersCount: scopedByInstitution(store.users, institutionId).length,
      vehiclesCount: scopedByInstitution(store.vehicles, institutionId).length,
    });
  });

  // User Account Management (Supabase Auth Admin + app_users)
  app.get('/api/users', requireAuth, requireInstitution, async (req: AuthedRequest, res) => {
    await syncFromSupabaseIfConfigured();
    const institutionId = sessionInstitution(req);
    const role = cleanStr(req.query.role || 'all', 40);
    const scoped = scopedByInstitution(store.users, institutionId);
    const list = role && role !== 'all' ? scoped.filter((u) => u.role === role) : scoped;
    res.json({ users: list, supabase: getSupabaseStatus() });
  });

  app.post('/api/users', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const name = cleanStr(req.body?.name, 100);
    const email = cleanStr(req.body?.email, 120).toLowerCase();
    const role = cleanStr(req.body?.role || 'operations_staff', 40) as UserRole;
    const campusScope = cleanStr(req.body?.campusScope || 'All Campuses', 80);
    const phone = cleanStr(req.body?.phone || '', 40);
    const externalId = cleanStr(req.body?.externalId || `SU-USR-${Math.floor(100 + Math.random() * 899)}`, 40);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !email || !email.includes('@')) {
      return res.status(400).json({ error: 'Name and a valid email address are required.' });
    }
    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    let supabaseAuthId: string | undefined;
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const { data: created, error } = await supabase.auth.admin.createUser({
          email,
          password: password.length >= 8 ? password : crypto.randomBytes(16).toString('hex'),
          email_confirm: password.length >= 8,
          user_metadata: { name, role, campus_scope: campusScope, phone, external_id: externalId, institution_id: institutionId },
        });
        if (error) {
          return res.status(400).json({ error: error.message });
        }
        supabaseAuthId = created.user?.id;
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || 'Failed to create Supabase Auth user' });
      }
    } else if (password.length >= 8) {
      const { hash, salt } = hashPassword(password);
      store.adminCredentials.set(email, { email, name, role, passwordHash: hash, salt });
    }

    const newUser: AppUser = {
      id: `usr-${Date.now()}`,
      tenantId: institutionId,
      supabaseAuthId,
      name,
      email,
      role,
      status: password.length >= 8 ? 'Active' : 'Invited',
      campusScope,
      phone,
      externalId,
      lastActiveAt: password.length >= 8 ? 'Ready' : 'Invite pending',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    if (supabase && store.supabaseTablesReady) {
      await supabase.from('app_users').upsert({
        id: newUser.id,
        institution_id: institutionId,
        supabase_auth_id: supabaseAuthId || null,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        status: newUser.status,
        campus_scope: newUser.campusScope,
        phone: newUser.phone,
        external_id: newUser.externalId,
        last_active_at: newUser.lastActiveAt,
      });
    }

    store.users.unshift(newUser);
    addActivity('person_add', 'lime', `User account created · ${name}`, `${role.replace('_', ' ')} · ${campusScope}`, institutionId);
    addAudit(req.session!.name, 'Created user account', `${name} (${role})`, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.status(201).json({ user: newUser });
  });

  app.patch('/api/users/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const target = scopedByInstitution(store.users, institutionId).find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found' });

    if (req.body?.name) target.name = cleanStr(req.body.name, 100);
    if (req.body?.role) target.role = cleanStr(req.body.role, 40) as UserRole;
    if (req.body?.status) target.status = cleanStr(req.body.status, 30) as AppUser['status'];
    if (req.body?.campusScope) target.campusScope = cleanStr(req.body.campusScope, 80);
    if (typeof req.body?.phone === 'string') target.phone = cleanStr(req.body.phone, 40);

    const supabase = getSupabaseAdmin();
    if (supabase && target.supabaseAuthId) {
      try {
        await supabase.auth.admin.updateUserById(target.supabaseAuthId, {
          ban_duration: target.status === 'Suspended' ? '87600h' : 'none',
          user_metadata: {
            name: target.name,
            role: target.role,
            campus_scope: target.campusScope,
            phone: target.phone,
            external_id: target.externalId,
          },
        });
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || 'Failed to update Supabase Auth user' });
      }
    }
    if (supabase && store.supabaseTablesReady) {
      try {
        await supabase
          .from('app_users')
          .update({
            name: target.name,
            role: target.role,
            status: target.status,
            campus_scope: target.campusScope,
            phone: target.phone,
          })
          .eq('id', target.id);
      } catch (err) {
        console.error('Supabase app_users update warning:', err);
      }
    }

    addAudit(req.session!.name, 'Updated user account', `${target.name} -> ${target.role} (${target.status})`, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ user: target });
  });

  app.delete('/api/users/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin']), async (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const removed = scopedByInstitution(store.users, institutionId).find((u) => u.id === req.params.id);
    const idx = removed ? store.users.indexOf(removed) : -1;
    if (idx < 0 || !removed) return res.status(404).json({ error: 'User not found' });
    store.users.splice(idx, 1);

    const supabase = getSupabaseAdmin();
    if (supabase && removed.supabaseAuthId) {
      try {
        await supabase.auth.admin.deleteUser(removed.supabaseAuthId);
      } catch (err: any) {
        console.error('Supabase Auth deleteUser warning:', err);
      }
    }
    if (supabase && store.supabaseTablesReady) {
      try {
        await supabase.from('app_users').delete().eq('id', removed.id);
      } catch (err) {
        console.error('Supabase app_users delete warning:', err);
      }
    }

    addAudit(req.session!.name, 'Deleted user account', removed.email, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ deleted: true });
  });

  // Vehicles
  app.post('/api/vehicles', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const registration = cleanStr(req.body?.registration, 40).toUpperCase();
    const model = cleanStr(req.body?.model, 80);
    if (!registration || !model) {
      return res.status(400).json({ error: 'Registration number and vehicle model are required.' });
    }
    const campusName = cleanStr(req.body?.campusName || 'Greater Noida Main', 80);
    const campusId = campusName.includes('18') ? 'noida' : 'gn';

    const newVehicle: Vehicle = {
      id: `veh-${Date.now()}`,
      tenantId: institutionId,
      registration,
      model,
      type: (cleanStr(req.body?.type || 'AC Bus', 30) as Vehicle['type']) || 'AC Bus',
      capacity: Math.max(8, Math.min(80, Number(req.body?.capacity || 42))),
      fuelType: (cleanStr(req.body?.fuelType || 'CNG', 20) as Vehicle['fuelType']) || 'CNG',
      gpsDeviceId: cleanStr(req.body?.gpsDeviceId || `RS-GPS-${Math.floor(100000 + Math.random() * 899999)}`, 40),
      driverId: null,
      driverName: 'Unassigned',
      routeId: null,
      routeName: 'Main Transport Bay',
      campusId,
      campusName,
      availability: 'Available',
      status: 'Idle',
      insuranceExpiry: cleanStr(req.body?.insuranceExpiry || '2027-08-15', 20),
      fitnessExpiry: cleanStr(req.body?.fitnessExpiry || '2027-03-20', 20),
      pucExpiry: '2027-06-01',
      nextServiceDue: '15 Feb 2027',
      currentLocation: 'Main Transport Bay',
      tripTiming: 'Standby',
      gpsStatusText: 'Active · 2s ago',
      onboardCount: 0,
      etaLabel: 'Ready',
      mapX: 640,
      mapY: 165,
    };

    const supabase = getSupabaseAdmin();
    if (supabase && store.supabaseTablesReady) {
      try {
        await supabase.from('vehicles').insert({
          id: newVehicle.id,
          institution_id: institutionId,
          registration: newVehicle.registration,
          model: newVehicle.model,
          type: newVehicle.type,
          capacity: newVehicle.capacity,
          fuel_type: newVehicle.fuelType,
          gps_device_id: newVehicle.gpsDeviceId,
          campus_id: newVehicle.campusId,
          campus_name: newVehicle.campusName,
          availability: newVehicle.availability,
          status: newVehicle.status,
        });
      } catch (err) {
        console.error('Supabase vehicles insert warning:', err);
      }
    }

    store.vehicles.unshift(newVehicle);
    addActivity('directions_bus', 'lime', `Vehicle added · ${registration}`, `${model} · ${newVehicle.capacity} seats`, institutionId);
    addAudit(req.session!.name, 'Added vehicle', registration, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.status(201).json({ vehicle: newVehicle });
  });

  app.patch('/api/vehicles/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const v = scopedByInstitution(store.vehicles, institutionId).find((item) => item.id === req.params.id);
    if (!v) return res.status(404).json({ error: 'Vehicle not found' });

    if (req.body?.registration) v.registration = cleanStr(req.body.registration, 40).toUpperCase();
    if (req.body?.model) v.model = cleanStr(req.body.model, 80);
    if (req.body?.type) v.type = cleanStr(req.body.type, 30) as Vehicle['type'];
    if (req.body?.capacity) v.capacity = Number(req.body.capacity);
    if (req.body?.fuelType) v.fuelType = cleanStr(req.body.fuelType, 20) as Vehicle['fuelType'];
    if (req.body?.gpsDeviceId) v.gpsDeviceId = cleanStr(req.body.gpsDeviceId, 40);
    if (req.body?.insuranceExpiry) v.insuranceExpiry = cleanStr(req.body.insuranceExpiry, 20);
    if (req.body?.fitnessExpiry) v.fitnessExpiry = cleanStr(req.body.fitnessExpiry, 20);
    if (req.body?.status) v.status = cleanStr(req.body.status, 30) as Vehicle['status'];
    if (req.body?.campusName) {
      v.campusName = cleanStr(req.body.campusName, 80);
      v.campusId = v.campusName.includes('18') ? 'noida' : 'gn';
    }

    addAudit(req.session!.name, 'Updated vehicle', v.registration, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ vehicle: v });
  });

  app.post('/api/vehicles/:id/maintenance', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const v = scopedByInstitution(store.vehicles, institutionId).find((item) => item.id === req.params.id);
    if (!v) return res.status(404).json({ error: 'Vehicle not found' });
    const title = cleanStr(req.body?.title, 120);
    const subtitle = cleanStr(req.body?.subtitle || 'Sharda Fleet Workshop', 160);
    const dateLabel = cleanStr(req.body?.dateLabel || '12 Dec 2026', 40);
    const status = req.body?.status === 'Completed' ? 'Completed' : 'Scheduled';
    if (!title) return res.status(400).json({ error: 'Service title is required' });

    const record = { id: `mnt-${Date.now()}`, tenantId: institutionId, vehicleId: v.id, title, subtitle, dateLabel, status: status as 'Scheduled' | 'Completed' };
    store.maintenanceRecords.unshift(record);
    addAudit(req.session!.name, 'Logged maintenance record', `${v.registration}: ${title}`, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.status(201).json({ record });
  });

  // Drivers
  app.post('/api/drivers', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const name = cleanStr(req.body?.name, 100);
    const phone = cleanStr(req.body?.phone, 40);
    const licenceNumber = cleanStr(req.body?.licenceNumber || 'UP-1620200012345', 40);
    if (!name || !phone) return res.status(400).json({ error: 'Driver name and phone are required' });

    const drv: Driver = {
      id: `drv-${Date.now()}`,
      tenantId: institutionId,
      name,
      employeeId: cleanStr(req.body?.employeeId || `RS-DRV-${Math.floor(200 + Math.random() * 799)}`, 30),
      phone,
      email: cleanStr(req.body?.email || `${name.toLowerCase().replace(/\s+/g, '.')}@sharda.ac.in`, 120),
      avatar: '/src/assets/images/avatar_rajesh_kumar_1796543572432.jpg',
      vehicleId: null,
      vehicleReg: 'Unassigned',
      routeId: null,
      routeName: 'Unassigned',
      availability: 'Available',
      status: 'Standby',
      licenceNumber,
      badgeClass: 'HMV Commercial',
      licenceExpiry: cleanStr(req.body?.licenceExpiry || '15 Aug 2028', 30),
      emergencyContact: phone,
      campusName: cleanStr(req.body?.campusName || 'Greater Noida Main', 80),
      address: cleanStr(req.body?.address || 'Greater Noida, UP', 160),
      incidents30d: 0,
    };
    store.drivers.unshift(drv);
    addAudit(req.session!.name, 'Added driver', drv.name, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.status(201).json({ driver: drv });
  });

  app.post('/api/drivers/assign', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const driverId = cleanStr(req.body?.driverId, 60);
    const vehicleId = cleanStr(req.body?.vehicleId, 60);
    const routeId = cleanStr(req.body?.routeId, 60);

    const drv = scopedByInstitution(store.drivers, institutionId).find((d) => d.id === driverId);
    const veh = scopedByInstitution(store.vehicles, institutionId).find((v) => v.id === vehicleId);
    const rte = scopedByInstitution(store.routes, institutionId).find((r) => r.id === routeId);
    if (!drv || !veh || !rte) {
      return res.status(400).json({ error: 'Driver, vehicle, and route must all be selected.' });
    }

    drv.vehicleId = veh.id;
    drv.vehicleReg = veh.registration;
    drv.routeId = rte.id;
    drv.routeName = rte.name;
    drv.status = 'On Route';
    drv.availability = 'Morning & Evening';

    veh.driverId = drv.id;
    veh.driverName = drv.name;
    veh.driverPhone = drv.phone;
    veh.routeId = rte.id;
    veh.routeName = rte.name;
    veh.status = 'On Route';
    veh.availability = 'In Trip';

    rte.vehicleReg = veh.registration;
    rte.driverName = drv.name;

    addActivity('badge', 'lime', `Driver assigned · ${drv.name}`, `${veh.registration} on ${rte.name}`, institutionId);
    addAudit(req.session!.name, 'Assigned driver to vehicle & route', `${drv.name} -> ${veh.registration}`, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ driver: drv, vehicle: veh });
  });

  app.patch('/api/drivers/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const drv = scopedByInstitution(store.drivers, institutionId).find((d) => d.id === req.params.id);
    if (!drv) return res.status(404).json({ error: 'Driver not found' });
    if (req.body?.phone) drv.phone = cleanStr(req.body.phone, 40);
    if (req.body?.licenceExpiry) drv.licenceExpiry = cleanStr(req.body.licenceExpiry, 30);
    if (req.body?.address) drv.address = cleanStr(req.body.address, 160);
    if (req.body?.availability) drv.availability = cleanStr(req.body.availability, 60);
    addAudit(req.session!.name, 'Updated driver profile', drv.name, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ driver: drv });
  });

  app.delete('/api/drivers/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const drv = scopedByInstitution(store.drivers, institutionId).find((d) => d.id === req.params.id);
    const idx = drv ? store.drivers.indexOf(drv) : -1;
    if (idx < 0 || !drv) return res.status(404).json({ error: 'Driver not found' });
    store.drivers.splice(idx, 1);
    for (const vehicle of scopedByInstitution(store.vehicles, institutionId)) {
      if (vehicle.driverId === drv.id) {
        vehicle.driverId = null;
        vehicle.driverName = 'Unassigned';
        vehicle.driverPhone = '';
      }
    }
    addAudit(req.session!.name, 'Deleted driver', drv.name, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ deleted: true });
  });

  // Routes & Stops
  app.post('/api/routes', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const name = cleanStr(req.body?.name, 120);
    if (!name) return res.status(400).json({ error: 'Route name is required.' });
    const newRoute = {
      id: `r-${Date.now()}`,
      tenantId: institutionId,
      code: `R-${String(scopedByInstitution(store.routes, institutionId).length + 10).padStart(2, '0')}`,
      name,
      campusId: 'gn',
      vehicleReg: cleanStr(req.body?.vehicleReg || 'UP 16 AT 1190', 40),
      driverName: cleanStr(req.body?.driverName || 'Anil Chauhan', 80),
      passengerCount: 0,
      stopCount: Array.isArray(req.body?.stops) ? req.body.stops.length : 3,
      distanceKm: Number(req.body?.distanceKm || 21.5),
      durationMin: Number(req.body?.durationMin || 38),
      status: 'Active' as const,
      capacityUsagePct: 68,
      onTimePct: 97,
    };
    store.routes.unshift(newRoute);
    addActivity('route', 'lime', `New route published · ${newRoute.code}`, name, institutionId);
    addAudit(req.session!.name, 'Created route', `${newRoute.code} ${name}`, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.status(201).json({ route: newRoute });
  });

  app.patch('/api/routes/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const route = scopedByInstitution(store.routes, institutionId).find((r) => r.id === req.params.id);
    if (!route) return res.status(404).json({ error: 'Route not found' });
    if (req.body?.name) route.name = cleanStr(req.body.name, 120);
    if (req.body?.vehicleReg) route.vehicleReg = cleanStr(req.body.vehicleReg, 40);
    if (req.body?.driverName) route.driverName = cleanStr(req.body.driverName, 80);
    if (req.body?.distanceKm !== undefined) route.distanceKm = Number(req.body.distanceKm) || route.distanceKm;
    if (req.body?.durationMin !== undefined) route.durationMin = Number(req.body.durationMin) || route.durationMin;
    if (req.body?.status && ['Active', 'Draft', 'Paused'].includes(req.body.status)) route.status = req.body.status;
    addAudit(req.session!.name, 'Updated route', `${route.code} ${route.name}`, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ route });
  });

  app.delete('/api/routes/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const route = scopedByInstitution(store.routes, institutionId).find((r) => r.id === req.params.id);
    const idx = route ? store.routes.indexOf(route) : -1;
    if (idx < 0 || !route) return res.status(404).json({ error: 'Route not found' });
    store.routes.splice(idx, 1);
    store.stops = store.stops.filter((s) => s.routeId !== route.id);
    addAudit(req.session!.name, 'Deleted route', `${route.code} ${route.name}`, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ deleted: true });
  });

  app.post('/api/stops', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin', 'operations_staff']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const name = cleanStr(req.body?.name, 100);
    if (!name) return res.status(400).json({ error: 'Stop name is required.' });
    const newStop = {
      id: `stp-${Date.now()}`,
      tenantId: institutionId,
      routeId: cleanStr(req.body?.routeId || 'r1', 60),
      name,
      coordinates: cleanStr(req.body?.coordinates || '28.5410° N, 77.3620° E', 60),
      designation: (req.body?.designation === 'Drop-off' ? 'Drop-off' : 'Pickup') as 'Pickup' | 'Drop-off',
      estArrival: cleanStr(req.body?.estArrival || '08:10 AM', 20),
      passengerCount: Number(req.body?.passengerCount || 8),
      orderIndex: scopedByInstitution(store.stops, institutionId).length + 1,
      mapX: 320,
      mapY: 230,
    };
    store.stops.push(newStop);
    addAudit(req.session!.name, 'Added transit stop', name, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.status(201).json({ stop: newStop });
  });

  app.delete('/api/stops/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const institutionId = sessionInstitution(req);
    const stop = scopedByInstitution(store.stops, institutionId).find((s) => s.id === req.params.id);
    const idx = stop ? store.stops.indexOf(stop) : -1;
    if (idx < 0 || !stop) return res.status(404).json({ error: 'Stop not found' });
    store.stops.splice(idx, 1);
    addAudit(req.session!.name, 'Removed stop', stop.name, 'Admin Console', institutionId);
    emitRealtime('workspace_update', buildWorkspacePayload(institutionId));
    res.json({ deleted: true });
  });

  // Passengers & Attendance
  app.post('/api/passengers', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin', 'operations_staff']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const name = cleanStr(req.body?.name, 100);
    const studentId = cleanStr(req.body?.institutionId || `SU-2026-${Math.floor(1000 + Math.random() * 8999)}`, 40);
    if (!name) return res.status(400).json({ error: 'Passenger name is required.' });
    const tenantRoutes = scopedByInstitution(store.routes, tenantId);
    const route = tenantRoutes.find((r) => r.id === req.body?.routeId) || tenantRoutes[0];
    if (!route) return res.status(409).json({ error: 'Create a route before adding passengers.' });
    const p: Passenger = {
      id: `pas-${Date.now()}`,
      tenantId,
      name,
      institutionId: studentId,
      role: (cleanStr(req.body?.role || 'Student', 20) as Passenger['role']) || 'Student',
      department: cleanStr(req.body?.department || 'Engineering', 80),
      phone: cleanStr(req.body?.phone || '+91 98710 00000', 40),
      email: cleanStr(req.body?.email || `${name.toLowerCase().replace(/\s+/g, '.')}@sharda.ac.in`, 120),
      routeId: route.id,
      routeName: route.name,
      pickupStop: cleanStr(req.body?.pickupStop || 'Botanical Garden', 80),
      vehicleReg: route.vehicleReg,
      campusId: route.campusId,
      status: 'Active',
      selfReportedStatus: 'Pending',
      selfReportedTime: '—',
      driverVerifiedStatus: 'Not Boarded',
      driverVerifiedTime: '—',
    };
    store.passengers.unshift(p);
    addActivity('person_add', 'neutral', `Passenger added · ${name}`, `${p.role} assigned to ${route.name}`, tenantId);
    addAudit(req.session!.name, 'Added passenger', `${name} (${studentId})`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.status(201).json({ passenger: p });
  });

  app.patch('/api/passengers/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin', 'operations_staff']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const passenger = scopedByInstitution(store.passengers, tenantId).find((p) => p.id === req.params.id);
    if (!passenger) return res.status(404).json({ error: 'Passenger not found' });
    if (req.body?.name) passenger.name = cleanStr(req.body.name, 100);
    if (req.body?.role && ['Student', 'Faculty', 'Employee'].includes(req.body.role)) passenger.role = req.body.role;
    if (req.body?.department) passenger.department = cleanStr(req.body.department, 80);
    if (req.body?.phone) passenger.phone = cleanStr(req.body.phone, 40);
    if (req.body?.email) passenger.email = cleanStr(req.body.email, 120);
    if (req.body?.pickupStop) passenger.pickupStop = cleanStr(req.body.pickupStop, 80);
    if (req.body?.status && ['Active', 'Inactive'].includes(req.body.status)) passenger.status = req.body.status;
    if (req.body?.institutionId) passenger.institutionId = cleanStr(req.body.institutionId, 40);
    if (req.body?.routeId) {
      const route = scopedByInstitution(store.routes, tenantId).find((r) => r.id === req.body.routeId);
      if (!route) return res.status(400).json({ error: 'Route not found for this institution.' });
      passenger.routeId = route.id;
      passenger.routeName = route.name;
      passenger.vehicleReg = route.vehicleReg;
      passenger.campusId = route.campusId;
    }
    addAudit(req.session!.name, 'Updated passenger', `${passenger.name} (${passenger.institutionId})`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ passenger });
  });

  app.delete('/api/passengers/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const passenger = scopedByInstitution(store.passengers, tenantId).find((p) => p.id === req.params.id);
    const idx = passenger ? store.passengers.indexOf(passenger) : -1;
    if (idx < 0 || !passenger) return res.status(404).json({ error: 'Passenger not found' });
    store.passengers.splice(idx, 1);
    addAudit(req.session!.name, 'Deleted passenger', `${passenger.name} (${passenger.institutionId})`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ deleted: true });
  });

  app.post('/api/passengers/bulk-import', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const defaultRoute = scopedByInstitution(store.routes, tenantId)[0];
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const imported: Passenger[] = [];
    for (const r of rows.slice(0, 50)) {
      const name = cleanStr(r?.name, 100);
      if (!name) continue;
      const p: Passenger = {
        id: `pas-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        tenantId,
        name,
        institutionId: cleanStr(r?.institutionId || `SU-CSV-${Math.floor(1000 + Math.random() * 8999)}`, 40),
        role: (cleanStr(r?.role || 'Student', 20) as Passenger['role']) || 'Student',
        department: cleanStr(r?.department || 'Imported Roster', 80),
        phone: cleanStr(r?.phone || '+91 98700 11223', 40),
        email: cleanStr(r?.email || '', 120),
        routeId: defaultRoute?.id || 'r1',
        routeName: cleanStr(r?.routeName || 'Sector 18 – University Campus', 100),
        pickupStop: cleanStr(r?.pickupStop || 'Botanical Garden', 80),
        vehicleReg: 'DL 3C AB 1234',
        campusId: 'gn',
        status: 'Active',
        selfReportedStatus: 'Pending',
        selfReportedTime: '—',
        driverVerifiedStatus: 'Not Boarded',
        driverVerifiedTime: '—',
      };
      store.passengers.unshift(p);
      imported.push(p);
    }
    addActivity('upload_file', 'lime', `Bulk CSV import completed`, `${imported.length} passenger records added`, tenantId);
    addAudit(req.session!.name, 'Bulk imported passengers', `${imported.length} records`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ importedCount: imported.length });
  });

  app.post('/api/passengers/assign-route', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin', 'operations_staff']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const ids = Array.isArray(req.body?.passengerIds) ? (req.body.passengerIds as string[]) : [];
    const route = scopedByInstitution(store.routes, tenantId).find((r) => r.id === req.body?.routeId);
    const stopName = cleanStr(req.body?.pickupStop || '', 80);
    if (!route || ids.length === 0) {
      return res.status(400).json({ error: 'Select passengers and a target route.' });
    }
    for (const p of scopedByInstitution(store.passengers, tenantId)) {
      if (ids.includes(p.id)) {
        p.routeId = route.id;
        p.routeName = route.name;
        p.vehicleReg = route.vehicleReg;
        if (stopName) p.pickupStop = stopName;
      }
    }
    addAudit(req.session!.name, 'Updated route assignment', `${ids.length} passenger(s) -> ${route.name}`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ updatedCount: ids.length });
  });

  app.patch('/api/attendance/:passengerId', requireAuth, requireInstitution, (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const p = scopedByInstitution(store.passengers, tenantId).find((item) => item.id === req.params.passengerId);
    if (!p) return res.status(404).json({ error: 'Passenger not found' });
    const role = req.session!.role;
    const isAdmin = role === 'super_admin' || role === 'institution_admin' || role === 'transport_admin' || role === 'operations_staff';
    const isSelf = role === 'passenger' && p.email.toLowerCase() === req.session!.email.toLowerCase();
    const assignedDriver = role === 'driver' && scopedByInstitution(store.drivers, tenantId).some(
      (driver) =>
        driver.email.toLowerCase() === req.session!.email.toLowerCase() &&
        driver.routeId === p.routeId
    );
    if (!isAdmin && !isSelf && !assignedDriver) {
      return res.status(403).json({ error: 'You are not assigned to update this passenger record.' });
    }
    if (
      req.body?.selfReportedStatus &&
      !['Present', 'Absent', 'Pending'].includes(req.body.selfReportedStatus)
    ) {
      return res.status(400).json({ error: 'Self-reported attendance status is invalid.' });
    }
    if (
      req.body?.driverVerifiedStatus &&
      !['Boarded', 'Not Boarded'].includes(req.body.driverVerifiedStatus)
    ) {
      return res.status(400).json({ error: 'Driver boarding status is invalid.' });
    }
    if (req.body?.selfReportedStatus && !isAdmin && !isSelf) {
      return res.status(403).json({ error: 'Only the passenger can update self-reported attendance.' });
    }
    if (req.body?.driverVerifiedStatus && !isAdmin && !assignedDriver) {
      return res.status(403).json({ error: 'Only the assigned driver can update boarding verification.' });
    }
    if (req.body?.driverVerifiedStatus) {
      p.driverVerifiedStatus = req.body.driverVerifiedStatus === 'Boarded' ? 'Boarded' : 'Not Boarded';
      p.driverVerifiedTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    }
    if (req.body?.selfReportedStatus) {
      p.selfReportedStatus = req.body.selfReportedStatus;
    }
    if (req.body?.driverVerifiedStatus) {
      addAudit(req.session!.name, 'Updated boarding verification', `${p.name} -> ${p.driverVerifiedStatus}`, 'Admin Console', tenantId);
    } else if (req.body?.selfReportedStatus) {
      addAudit(req.session!.name, 'Updated self-reported attendance', `${p.name} -> ${p.selfReportedStatus}`, 'Admin Console', tenantId);
    }
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ passenger: p });
  });

  // Schedules
  app.post('/api/schedules', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const tenantRoutes = scopedByInstitution(store.routes, tenantId);
    const route = tenantRoutes.find((r) => r.id === req.body?.routeId) || tenantRoutes[0];
    if (!route) return res.status(409).json({ error: 'Create a route before adding schedules.' });
    const sched = {
      id: `sch-${Date.now()}`,
      tenantId,
      routeId: route.id,
      routeName: route.name,
      shift: (req.body?.shift === 'Evening Drop-off' ? 'Evening Drop-off' : 'Morning Pickup') as 'Morning Pickup' | 'Evening Drop-off',
      departureTime: cleanStr(req.body?.departureTime || '07:45 AM', 20),
      estArrival: cleanStr(req.body?.estArrival || '08:28 AM', 20),
      vehicleReg: route.vehicleReg,
      driverName: route.driverName,
      operatingDays: cleanStr(req.body?.operatingDays || 'Mon – Sat', 40),
      status: 'Active' as const,
    };
    store.schedules.unshift(sched);
    if (req.body?.notifyPassengers) {
      store.notifications.unshift({
        id: `not-${Date.now()}`,
        tenantId,
        title: `Schedule Updated · ${route.code}`,
        audience: `Route: ${route.name}`,
        message: `${sched.shift} updated to ${sched.departureTime} (${sched.operatingDays}).`,
        deliveredText: 'Delivered · 100% Sent',
        sentAt: `05 Dec 2026 · ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`,
      });
    }
    addAudit(req.session!.name, 'Created schedule', `${route.name} (${sched.departureTime})`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.status(201).json({ schedule: sched });
  });

  app.patch('/api/schedules/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const sched = scopedByInstitution(store.schedules, tenantId).find((s) => s.id === req.params.id);
    if (!sched) return res.status(404).json({ error: 'Schedule not found' });
    if (req.body?.shift && ['Morning Pickup', 'Evening Drop-off'].includes(req.body.shift)) sched.shift = req.body.shift;
    if (req.body?.departureTime) sched.departureTime = cleanStr(req.body.departureTime, 20);
    if (req.body?.estArrival) sched.estArrival = cleanStr(req.body.estArrival, 20);
    if (req.body?.operatingDays) sched.operatingDays = cleanStr(req.body.operatingDays, 40);
    if (req.body?.status && ['Active', 'Paused'].includes(req.body.status)) sched.status = req.body.status;
    addAudit(req.session!.name, 'Updated schedule', `${sched.routeName} (${sched.departureTime})`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ schedule: sched });
  });

  app.delete('/api/schedules/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const sched = scopedByInstitution(store.schedules, tenantId).find((s) => s.id === req.params.id);
    const idx = sched ? store.schedules.indexOf(sched) : -1;
    if (idx < 0 || !sched) return res.status(404).json({ error: 'Schedule not found' });
    store.schedules.splice(idx, 1);
    addAudit(req.session!.name, 'Deleted schedule', `${sched.routeName} (${sched.departureTime})`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ deleted: true });
  });

  // Notifications
  app.post('/api/notifications', requireAuth, requireInstitution, (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const title = cleanStr(req.body?.title, 120);
    const audience = cleanStr(req.body?.audience || 'All Passengers (2,140)', 120);
    const message = cleanStr(req.body?.message, 500);
    if (!title || !message) {
      return res.status(400).json({ error: 'Announcement title and message are required.' });
    }
    const item = {
      id: `not-${Date.now()}`,
      tenantId,
      title,
      audience,
      message,
      deliveredText: 'Delivered · Live Broadcast',
      sentAt: `05 Dec 2026 · ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`,
    };
    store.notifications.unshift(item);
    addActivity('notifications', 'neutral', `Announcement sent · ${title}`, `Target: ${audience}`, tenantId);
    addAudit(req.session!.name, 'Sent broadcast notification', `${title} -> ${audience}`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.status(201).json({ notification: item });
  });

  app.delete('/api/notifications/:id', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const item = scopedByInstitution(store.notifications, tenantId).find((n) => n.id === req.params.id);
    const idx = item ? store.notifications.indexOf(item) : -1;
    if (idx < 0 || !item) return res.status(404).json({ error: 'Notification not found' });
    store.notifications.splice(idx, 1);
    addAudit(req.session!.name, 'Deleted broadcast notification', item.title, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ deleted: true });
  });

  app.post('/api/mobile/driver/trip/start', requireAuth, requireInstitution, requireRoles(['driver']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const driver = scopedByInstitution(store.drivers, tenantId).find((item) => item.email.toLowerCase() === req.session!.email.toLowerCase());
    if (!driver?.routeId || !driver.vehicleId) {
      return res.status(409).json({ error: 'Assign this driver a route and vehicle before starting a trip.' });
    }
    const route = scopedByInstitution(store.routes, tenantId).find((item) => item.id === driver.routeId);
    const vehicle = scopedByInstitution(store.vehicles, tenantId).find((item) => item.id === driver.vehicleId);
    if (!route || !vehicle) {
      return res.status(409).json({ error: 'The assigned route or vehicle is no longer available.' });
    }
    const existingTrip = scopedByInstitution(store.trips, tenantId).find(
      (trip) => trip.routeId === route.id && (trip.status === 'On Route' || trip.status === 'Delayed')
    );
    if (existingTrip && existingTrip.driverName !== driver.name) {
      return res.status(409).json({ error: 'Another driver already has an active trip on this route.' });
    }

    const now = new Date();
    const timeLabel = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const trip = existingTrip || {
      id: `trp-${crypto.randomUUID()}`,
      tenantId,
      tripCode: `TRP-${now.getFullYear()}-${String(now.getTime()).slice(-3)}`,
      routeId: route.id,
      routeName: route.name,
      vehicleReg: vehicle.registration,
      driverName: driver.name,
      dateLabel: now.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) + ` · ${timeLabel}`,
      timingLabel: `${timeLabel} – Ongoing`,
      distanceKm: route.distanceKm,
      boardedCount: scopedByInstitution(store.passengers, tenantId).filter(
        (passenger) => passenger.routeId === route.id && passenger.driverVerifiedStatus === 'Boarded'
      ).length,
      capacity: vehicle.capacity,
      status: 'On Route' as const,
      progressPct: 0,
    };
    if (!existingTrip) store.trips.unshift(trip);
    vehicle.status = 'On Route';
    vehicle.availability = 'In Trip';
    vehicle.driverName = driver.name;
    vehicle.currentLocation = 'Trip started';
    vehicle.tripTiming = `${timeLabel} · Ongoing`;
    vehicle.gpsStatusText = 'Awaiting GPS update';
    driver.status = 'On Route';
    addAudit(driver.name, 'Started trip', route.name, 'Mobile App', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ trip });
  });

  app.post('/api/mobile/driver/trip/complete', requireAuth, requireInstitution, requireRoles(['driver']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const driver = scopedByInstitution(store.drivers, tenantId).find((item) => item.email.toLowerCase() === req.session!.email.toLowerCase());
    if (!driver?.routeId || !driver.vehicleId) {
      return res.status(409).json({ error: 'No route and vehicle are assigned to this driver.' });
    }
    const trip = scopedByInstitution(store.trips, tenantId).find(
      (item) =>
        item.routeId === driver.routeId &&
        item.driverName === driver.name &&
        (item.status === 'On Route' || item.status === 'Delayed')
    );
    if (!trip) return res.status(409).json({ error: 'There is no active trip to complete.' });
    const vehicle = scopedByInstitution(store.vehicles, tenantId).find((item) => item.id === driver.vehicleId);
    const timeLabel = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    trip.status = 'Completed';
    trip.progressPct = 100;
    trip.timingLabel = `${trip.timingLabel.split(' – ')[0]} – ${timeLabel}`;
    if (vehicle) {
      vehicle.status = 'Idle';
      vehicle.availability = 'Available';
      vehicle.currentLocation = 'Trip completed';
      vehicle.tripTiming = trip.timingLabel;
    }
    driver.status = 'Standby';
    const note = cleanStr(req.body?.note, 500);
    addAudit(driver.name, 'Completed trip', note ? `${trip.routeName} · ${note}` : trip.routeName, 'Mobile App', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ trip });
  });

  app.post('/api/mobile/driver/location', requireAuth, requireInstitution, requireRoles(['driver']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const driver = scopedByInstitution(store.drivers, tenantId).find((item) => item.email.toLowerCase() === req.session!.email.toLowerCase());
    const vehicle = driver?.vehicleId
      ? scopedByInstitution(store.vehicles, tenantId).find((item) => item.id === driver.vehicleId)
      : undefined;
    const latitude = req.body?.latitude;
    const longitude = req.body?.longitude;
    if (!vehicle || !driver?.routeId) {
      return res.status(409).json({ error: 'Assign this driver a route and vehicle before sharing GPS.' });
    }
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({ error: 'A valid GPS latitude and longitude are required.' });
    }
    const activeTrip = scopedByInstitution(store.trips, tenantId).some(
      (trip) =>
        trip.routeId === driver.routeId &&
        trip.driverName === driver.name &&
        (trip.status === 'On Route' || trip.status === 'Delayed')
    );
    if (!activeTrip) {
      return res.status(409).json({ error: 'Start an active trip before sharing live GPS.' });
    }
    vehicle.lat = latitude;
    vehicle.lng = longitude;
    vehicle.currentLocation = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    vehicle.gpsStatusText = 'Active · now';
    store.gpsSyncSecondsAgo = 0;
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ updated: true });
  });

  // Complaints
  app.patch('/api/complaints/:id', requireAuth, requireInstitution, (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const cmp = scopedByInstitution(store.complaints, tenantId).find((c) => c.id === req.params.id);
    if (!cmp) return res.status(404).json({ error: 'Complaint not found' });
    if (req.body?.assignedStaff) cmp.assignedStaff = cleanStr(req.body.assignedStaff, 100);
    if (typeof req.body?.resolutionNotes === 'string') cmp.resolutionNotes = cleanStr(req.body.resolutionNotes, 500);
    if (req.body?.status) cmp.status = cleanStr(req.body.status, 30) as any;
    addAudit(req.session!.name, 'Updated complaint workflow', `${cmp.ticketCode} -> ${cmp.status}`, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ complaint: cmp });
  });

  // Platform institutions
  app.get('/api/institutions', requireAuth, (_req, res) => {
    res.json({
      institutions: store.institutions.map(({ id, name, type, address }) => ({ id, name, type, address })),
    });
  });

  app.post('/api/institutions', requireAuth, requireRoles(['super_admin']), (req: AuthedRequest, res) => {
    const name = cleanStr(req.body?.name, 120);
    if (!name) return res.status(400).json({ error: 'Institution name is required.' });
    const requestedId = cleanStr(req.body?.id, 80);
    const id = requestedId || `inst-${Date.now()}`;
    if (store.institutions.some((institution) => institution.id === id)) {
      return res.status(409).json({ error: 'An institution with this ID already exists.' });
    }
    const institution: InstitutionConfig = {
      id,
      tenantId: id,
      name,
      type: ['University', 'College', 'School', 'Corporate Office'].includes(req.body?.type) ? req.body.type : 'University',
      email: cleanStr(req.body?.email || '', 120),
      phone: cleanStr(req.body?.phone || '', 40),
      address: cleanStr(req.body?.address || '', 240),
      campusCount: 0,
      morningWindow: cleanStr(req.body?.morningWindow || '06:30 AM - 09:30 AM', 60),
      eveningWindow: cleanStr(req.body?.eveningWindow || '03:30 PM - 06:45 PM', 60),
      attendanceCutoff: cleanStr(req.body?.attendanceCutoff || '30 minutes before trip start', 80),
      gpsPollingInterval: cleanStr(req.body?.gpsPollingInterval || 'Every 5 seconds', 60),
      setupCompleted: true,
      planName: cleanStr(req.body?.planName || 'Enterprise Campus', 80),
      vehicleLimit: 75,
      passengerLimit: 5000,
      renewalDate: cleanStr(req.body?.renewalDate || '01 Apr 2027', 40),
      syncRevision: 0,
    };
    store.institutions.push(institution);
    addAudit(req.session!.name, 'Created institution', institution.name, 'Admin Console', id);
    emitRealtime('workspace_update', buildWorkspacePayload(id));
    req.query.institutionId = id;
    res.status(201).json({ institution });
  });

  app.patch('/api/institutions/:id', requireAuth, requireRoles(['super_admin', 'institution_admin']), (req: AuthedRequest, res) => {
    const target = store.institutions.find((institution) => institution.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Institution not found' });
    const sessionInstitutionId = sessionInstitution(req);
    if (req.session!.role !== 'super_admin' && target.id !== sessionInstitutionId) {
      return res.status(404).json({ error: 'Institution not found' });
    }
    const b = req.body || {};
    if (b.name) target.name = cleanStr(b.name, 120);
    if (b.type && ['University', 'College', 'School', 'Corporate Office'].includes(b.type)) target.type = b.type;
    if (b.email) target.email = cleanStr(b.email, 120);
    if (b.phone) target.phone = cleanStr(b.phone, 40);
    if (b.address) target.address = cleanStr(b.address, 240);
    if (b.morningWindow) target.morningWindow = cleanStr(b.morningWindow, 60);
    if (b.eveningWindow) target.eveningWindow = cleanStr(b.eveningWindow, 60);
    if (b.attendanceCutoff) target.attendanceCutoff = cleanStr(b.attendanceCutoff, 80);
    if (b.gpsPollingInterval) target.gpsPollingInterval = cleanStr(b.gpsPollingInterval, 60);
    if (typeof b.setupCompleted === 'boolean') target.setupCompleted = b.setupCompleted;
    if (b.planName) target.planName = cleanStr(b.planName, 80);
    if (Number.isFinite(Number(b.vehicleLimit))) target.vehicleLimit = Math.max(0, Math.floor(Number(b.vehicleLimit)));
    if (Number.isFinite(Number(b.passengerLimit))) target.passengerLimit = Math.max(0, Math.floor(Number(b.passengerLimit)));
    if (b.renewalDate) target.renewalDate = cleanStr(b.renewalDate, 40);
    if (req.session!.role === 'super_admin') req.query.institutionId = target.id;
    addAudit(req.session!.name, 'Updated institution', target.name, 'Admin Console', target.id);
    emitRealtime('workspace_update', buildWorkspacePayload(target.id));
    res.json({ institution: target });
  });

  // Institution & Campuses
  app.patch('/api/institution', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const institution = getInstitution(tenantId) ?? store.institution;
    const b = req.body || {};
    if (b.name) institution.name = cleanStr(b.name, 120);
    if (b.type) institution.type = cleanStr(b.type, 40) as any;
    if (b.email) institution.email = cleanStr(b.email, 120);
    if (b.phone) institution.phone = cleanStr(b.phone, 40);
    if (b.address) institution.address = cleanStr(b.address, 240);
    if (b.morningWindow) institution.morningWindow = cleanStr(b.morningWindow, 60);
    if (b.eveningWindow) institution.eveningWindow = cleanStr(b.eveningWindow, 60);
    if (b.attendanceCutoff) institution.attendanceCutoff = cleanStr(b.attendanceCutoff, 80);
    if (b.gpsPollingInterval) institution.gpsPollingInterval = cleanStr(b.gpsPollingInterval, 60);
    if (typeof b.setupCompleted === 'boolean') institution.setupCompleted = b.setupCompleted;
    addAudit(req.session!.name, 'Updated institution configuration', institution.name, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.json({ institution });
  });

  app.post('/api/campuses', requireAuth, requireInstitution, requireRoles(['super_admin', 'institution_admin']), (req: AuthedRequest, res) => {
    const tenantId = sessionInstitution(req);
    const institution = getInstitution(tenantId) ?? store.institution;
    const name = cleanStr(req.body?.name, 100);
    const subtitle = cleanStr(req.body?.subtitle || 'New Transit Hub · 0 Vehicles', 120);
    if (!name) return res.status(400).json({ error: 'Campus name is required' });
    const campus = { id: `cmp-${Date.now()}`, tenantId, name, subtitle, vehicleCount: 0, isPrimary: false };
    store.campuses.push(campus);
    institution.campusCount = scopedByInstitution(store.campuses, tenantId).length;
    addAudit(req.session!.name, 'Added campus hub', name, 'Admin Console', tenantId);
    emitRealtime('workspace_update', buildWorkspacePayload(tenantId));
    res.status(201).json({ campus });
  });

  if (!process.env.VERCEL) {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        const indexFile = path.resolve(distDir, 'index.html');
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send('Build output not found. Run npm run build first.');
        }
      });
    }
  }

  return app;
}

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3000;
  createApp()
    .then((app) => {
      app.listen(port, '0.0.0.0', () => {
        console.log(`RouteSync server listening on http://0.0.0.0:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start RouteSync server:', err);
      process.exit(1);
    });
}
