import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  addActivity,
  addAudit,
  buildMobileMePayload,
  buildWorkspacePayload,
  computeAnalytics,
  emitRealtime,
  getSupabaseStatus,
  getWorkspaceStorageErrorCode,
  hashPassword,
  isWorkspaceStorageReady,
  persistStoreToSupabase,
  runWithStoreLock,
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
import type { AppUser, ChatMessage, Driver, Passenger, UserRole, Vehicle } from './src/types/routesync.ts';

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
  req.session = session;
  next();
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
            () => sendJson(body),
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
    const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role });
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
  app.post('/api/auth/register', async (req, res) => {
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
      const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role });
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

    let supabaseAuthId: string | undefined;
    if (supabase) {
      try {
        const { data: created, error } = await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { name: 'Super Admin', role: 'super_admin', campus_scope: 'All Campuses', phone },
        });
        if (error) {
          return res.status(409).json({ error: error.message || 'Could not register administrator in Supabase Auth.' });
        }
        supabaseAuthId = created.user?.id;
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || 'Failed to create Supabase Auth user.' });
      }
    }

    store.institution = {
      ...store.institution,
      name: instName || store.institution.name,
      type: instType || 'University',
      email,
      phone,
      address,
      campusCount,
      setupCompleted: false,
    };

    const { hash, salt } = hashPassword(password);
    store.adminCredentials.set(email, {
      email,
      name: 'Super Admin',
      role: 'super_admin',
      passwordHash: hash,
      salt,
    });

    const existingUser = store.users.find((u) => u.email.toLowerCase() === email);
    const user: AppUser = existingUser
      ? {
          ...existingUser,
          ...(supabaseAuthId ? { supabaseAuthId } : {}),
          role: 'super_admin',
          status: 'Active',
          phone,
          lastActiveAt: 'Online now',
        }
      : {
          id: `usr-${Date.now()}`,
          ...(supabaseAuthId ? { supabaseAuthId } : {}),
          name: 'Super Admin',
          email,
          role: 'super_admin',
          status: 'Active',
          campusScope: 'All Campuses',
          phone,
          externalId: 'SU-ADM-001',
          lastActiveAt: 'Online now',
          createdAt: new Date().toISOString().slice(0, 10),
        };
    if (!existingUser) store.users.unshift(user);
    else Object.assign(existingUser, user);

    if (supabase && store.supabaseTablesReady) {
      try {
        await supabase.from('app_users').upsert({
          id: user.id,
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

    const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role });
    addAudit(user.name, 'Registered institution workspace', instName);
    res.json({ token, user, institution: store.institution });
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
    const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role });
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
      analytics: computeAnalytics('all'),
      supabase: getSupabaseStatus(),
    });

    const unsub = subscribeRealtime(sendEvent);
    req.on('close', () => {
      unsub();
    });
  });

  // Workspace & Analytics
  app.get('/api/workspace', requireAuth, async (req, res) => {
    await syncFromSupabaseIfConfigured();
    const campus = cleanStr(req.query.campus || 'all', 40) || 'all';
    res.json(buildWorkspacePayload(campus));
  });

  // Mobile app contract: the website is the source of truth; the app reads outcomes here.
  app.get('/api/mobile/me', requireAuth, async (req: AuthedRequest, res) => {
    await syncFromSupabaseIfConfigured();
    const payload = buildMobileMePayload(req.session!.email, req.session!.role);
    if (!payload) {
      return res.status(404).json({
        error: 'No passenger or driver profile is linked to this account email.',
      });
    }
    res.json(payload);
  });

  app.get('/api/mobile/messages', requireAuth, (req: AuthedRequest, res) => {
    const routeId = cleanStr(req.query.routeId, 80);
    const messages = routeId
      ? store.chatMessages.filter((m) => m.routeId === routeId)
      : store.chatMessages;
    res.json({ messages: messages.slice(-100) });
  });

  app.post('/api/mobile/messages', requireAuth, (req: AuthedRequest, res) => {
    const routeId = cleanStr(req.body?.routeId, 80);
    const text = cleanStr(req.body?.text, 1000);
    if (!routeId || !text) {
      return res.status(400).json({ error: 'routeId and text are required.' });
    }
    const message: ChatMessage = {
      id: crypto.randomUUID(),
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

  app.get('/api/analytics', requireAuth, async (req, res) => {
    await syncFromSupabaseIfConfigured();
    const campus = cleanStr(req.query.campus || 'all', 40) || 'all';
    res.json({
      analytics: computeAnalytics(campus),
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

  app.post('/api/supabase/sync', requireAuth, requireRoles(['super_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(400).json({
        error: 'Supabase environment variables (SUPABASE_URL and SUPABASE_SECRET_KEY) are not configured in Settings -> Secrets.',
      });
    }
    await syncFromSupabaseIfConfigured();
    addAudit(req.session!.name, 'Synchronized Supabase database', getSupabaseConfig().urlHost || 'Supabase');
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({
      supabase: getSupabaseStatus(),
      usersCount: store.users.length,
      vehiclesCount: store.vehicles.length,
    });
  });

  // User Account Management (Supabase Auth Admin + app_users)
  app.get('/api/users', requireAuth, async (req, res) => {
    await syncFromSupabaseIfConfigured();
    const role = cleanStr(req.query.role || 'all', 40);
    const list = role && role !== 'all' ? store.users.filter((u) => u.role === role) : store.users;
    res.json({ users: list, supabase: getSupabaseStatus() });
  });

  app.post('/api/users', requireAuth, requireRoles(['super_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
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
          user_metadata: { name, role, campus_scope: campusScope, phone, external_id: externalId },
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
    addActivity('person_add', 'lime', `User account created · ${name}`, `${role.replace('_', ' ')} · ${campusScope}`);
    addAudit(req.session!.name, 'Created user account', `${name} (${role})`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ user: newUser });
  });

  app.patch('/api/users/:id', requireAuth, requireRoles(['super_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const target = store.users.find((u) => u.id === req.params.id);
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

    addAudit(req.session!.name, 'Updated user account', `${target.name} -> ${target.role} (${target.status})`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ user: target });
  });

  app.delete('/api/users/:id', requireAuth, requireRoles(['super_admin']), async (req: AuthedRequest, res) => {
    const idx = store.users.findIndex((u) => u.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'User not found' });
    const [removed] = store.users.splice(idx, 1);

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

    addAudit(req.session!.name, 'Deleted user account', removed.email);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ deleted: true });
  });

  // Vehicles
  app.post('/api/vehicles', requireAuth, requireRoles(['super_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const registration = cleanStr(req.body?.registration, 40).toUpperCase();
    const model = cleanStr(req.body?.model, 80);
    if (!registration || !model) {
      return res.status(400).json({ error: 'Registration number and vehicle model are required.' });
    }
    const campusName = cleanStr(req.body?.campusName || 'Greater Noida Main', 80);
    const campusId = campusName.includes('18') ? 'noida' : 'gn';

    const newVehicle: Vehicle = {
      id: `veh-${Date.now()}`,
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
    addActivity('directions_bus', 'lime', `Vehicle added · ${registration}`, `${model} · ${newVehicle.capacity} seats`);
    addAudit(req.session!.name, 'Added vehicle', registration);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ vehicle: newVehicle });
  });

  app.patch('/api/vehicles/:id', requireAuth, requireRoles(['super_admin', 'transport_admin']), async (req: AuthedRequest, res) => {
    const v = store.vehicles.find((item) => item.id === req.params.id);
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

    addAudit(req.session!.name, 'Updated vehicle', v.registration);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ vehicle: v });
  });

  app.post('/api/vehicles/:id/maintenance', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const v = store.vehicles.find((item) => item.id === req.params.id);
    if (!v) return res.status(404).json({ error: 'Vehicle not found' });
    const title = cleanStr(req.body?.title, 120);
    const subtitle = cleanStr(req.body?.subtitle || 'Sharda Fleet Workshop', 160);
    const dateLabel = cleanStr(req.body?.dateLabel || '12 Dec 2026', 40);
    const status = req.body?.status === 'Completed' ? 'Completed' : 'Scheduled';
    if (!title) return res.status(400).json({ error: 'Service title is required' });

    const record = { id: `mnt-${Date.now()}`, vehicleId: v.id, title, subtitle, dateLabel, status: status as 'Scheduled' | 'Completed' };
    store.maintenanceRecords.unshift(record);
    addAudit(req.session!.name, 'Logged maintenance record', `${v.registration}: ${title}`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ record });
  });

  // Drivers
  app.post('/api/drivers', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const name = cleanStr(req.body?.name, 100);
    const phone = cleanStr(req.body?.phone, 40);
    const licenceNumber = cleanStr(req.body?.licenceNumber || 'UP-1620200012345', 40);
    if (!name || !phone) return res.status(400).json({ error: 'Driver name and phone are required' });

    const drv: Driver = {
      id: `drv-${Date.now()}`,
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
    addAudit(req.session!.name, 'Added driver', drv.name);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ driver: drv });
  });

  app.post('/api/drivers/assign', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const driverId = cleanStr(req.body?.driverId, 60);
    const vehicleId = cleanStr(req.body?.vehicleId, 60);
    const routeId = cleanStr(req.body?.routeId, 60);

    const drv = store.drivers.find((d) => d.id === driverId);
    const veh = store.vehicles.find((v) => v.id === vehicleId);
    const rte = store.routes.find((r) => r.id === routeId);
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

    addActivity('badge', 'lime', `Driver assigned · ${drv.name}`, `${veh.registration} on ${rte.name}`);
    addAudit(req.session!.name, 'Assigned driver to vehicle & route', `${drv.name} -> ${veh.registration}`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ driver: drv, vehicle: veh });
  });

  app.patch('/api/drivers/:id', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const drv = store.drivers.find((d) => d.id === req.params.id);
    if (!drv) return res.status(404).json({ error: 'Driver not found' });
    if (req.body?.phone) drv.phone = cleanStr(req.body.phone, 40);
    if (req.body?.licenceExpiry) drv.licenceExpiry = cleanStr(req.body.licenceExpiry, 30);
    if (req.body?.address) drv.address = cleanStr(req.body.address, 160);
    if (req.body?.availability) drv.availability = cleanStr(req.body.availability, 60);
    addAudit(req.session!.name, 'Updated driver profile', drv.name);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ driver: drv });
  });

  // Routes & Stops
  app.post('/api/routes', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const name = cleanStr(req.body?.name, 120);
    if (!name) return res.status(400).json({ error: 'Route name is required.' });
    const newRoute = {
      id: `r-${Date.now()}`,
      code: `R-${String(store.routes.length + 10).padStart(2, '0')}`,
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
    addActivity('route', 'lime', `New route published · ${newRoute.code}`, name);
    addAudit(req.session!.name, 'Created route', `${newRoute.code} ${name}`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ route: newRoute });
  });

  app.post('/api/stops', requireAuth, requireRoles(['super_admin', 'transport_admin', 'operations_staff']), (req: AuthedRequest, res) => {
    const name = cleanStr(req.body?.name, 100);
    if (!name) return res.status(400).json({ error: 'Stop name is required.' });
    const newStop = {
      id: `stp-${Date.now()}`,
      routeId: cleanStr(req.body?.routeId || 'r1', 60),
      name,
      coordinates: cleanStr(req.body?.coordinates || '28.5410° N, 77.3620° E', 60),
      designation: (req.body?.designation === 'Drop-off' ? 'Drop-off' : 'Pickup') as 'Pickup' | 'Drop-off',
      estArrival: cleanStr(req.body?.estArrival || '08:10 AM', 20),
      passengerCount: Number(req.body?.passengerCount || 8),
      orderIndex: store.stops.length + 1,
      mapX: 320,
      mapY: 230,
    };
    store.stops.push(newStop);
    addAudit(req.session!.name, 'Added transit stop', name);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ stop: newStop });
  });

  app.delete('/api/stops/:id', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const idx = store.stops.findIndex((s) => s.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Stop not found' });
    const [removed] = store.stops.splice(idx, 1);
    addAudit(req.session!.name, 'Removed stop', removed.name);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ deleted: true });
  });

  // Passengers & Attendance
  app.post('/api/passengers', requireAuth, requireRoles(['super_admin', 'transport_admin', 'operations_staff']), (req: AuthedRequest, res) => {
    const name = cleanStr(req.body?.name, 100);
    const institutionId = cleanStr(req.body?.institutionId || `SU-2026-${Math.floor(1000 + Math.random() * 8999)}`, 40);
    if (!name) return res.status(400).json({ error: 'Passenger name is required' });
    const route = store.routes.find((r) => r.id === req.body?.routeId) || store.routes[0];
    const p: Passenger = {
      id: `pas-${Date.now()}`,
      name,
      institutionId,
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
    addActivity('person_add', 'neutral', `Passenger added · ${name}`, `${p.role} assigned to ${route.name}`);
    addAudit(req.session!.name, 'Added passenger', `${name} (${institutionId})`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ passenger: p });
  });

  app.post('/api/passengers/bulk-import', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const imported: Passenger[] = [];
    for (const r of rows.slice(0, 50)) {
      const name = cleanStr(r?.name, 100);
      if (!name) continue;
      const p: Passenger = {
        id: `pas-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        name,
        institutionId: cleanStr(r?.institutionId || `SU-CSV-${Math.floor(1000 + Math.random() * 8999)}`, 40),
        role: (cleanStr(r?.role || 'Student', 20) as Passenger['role']) || 'Student',
        department: cleanStr(r?.department || 'Imported Roster', 80),
        phone: cleanStr(r?.phone || '+91 98700 11223', 40),
        email: cleanStr(r?.email || '', 120),
        routeId: 'r1',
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
    addActivity('upload_file', 'lime', `Bulk CSV import completed`, `${imported.length} passenger records added`);
    addAudit(req.session!.name, 'Bulk imported passengers', `${imported.length} records`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ importedCount: imported.length });
  });

  app.post('/api/passengers/assign-route', requireAuth, requireRoles(['super_admin', 'transport_admin', 'operations_staff']), (req: AuthedRequest, res) => {
    const ids = Array.isArray(req.body?.passengerIds) ? (req.body.passengerIds as string[]) : [];
    const route = store.routes.find((r) => r.id === req.body?.routeId);
    const stopName = cleanStr(req.body?.pickupStop || '', 80);
    if (!route || ids.length === 0) {
      return res.status(400).json({ error: 'Select passengers and a target route.' });
    }
    for (const p of store.passengers) {
      if (ids.includes(p.id)) {
        p.routeId = route.id;
        p.routeName = route.name;
        p.vehicleReg = route.vehicleReg;
        if (stopName) p.pickupStop = stopName;
      }
    }
    addAudit(req.session!.name, 'Updated route assignment', `${ids.length} passenger(s) -> ${route.name}`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ updatedCount: ids.length });
  });

  app.patch('/api/attendance/:passengerId', requireAuth, (req: AuthedRequest, res) => {
    const p = store.passengers.find((item) => item.id === req.params.passengerId);
    if (!p) return res.status(404).json({ error: 'Passenger not found' });
    const role = req.session!.role;
    const isAdmin = role === 'super_admin' || role === 'transport_admin' || role === 'operations_staff';
    const isSelf = role === 'passenger' && p.email.toLowerCase() === req.session!.email.toLowerCase();
    const assignedDriver = role === 'driver' && store.drivers.some(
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
      addAudit(req.session!.name, 'Updated boarding verification', `${p.name} -> ${p.driverVerifiedStatus}`);
    } else if (req.body?.selfReportedStatus) {
      addAudit(req.session!.name, 'Updated self-reported attendance', `${p.name} -> ${p.selfReportedStatus}`);
    }
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ passenger: p });
  });

  // Schedules
  app.post('/api/schedules', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const route = store.routes.find((r) => r.id === req.body?.routeId) || store.routes[0];
    const sched = {
      id: `sch-${Date.now()}`,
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
        title: `Schedule Updated · ${route.code}`,
        audience: `Route: ${route.name}`,
        message: `${sched.shift} updated to ${sched.departureTime} (${sched.operatingDays}).`,
        deliveredText: 'Delivered · 100% Sent',
        sentAt: `05 Dec 2026 · ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`,
      });
    }
    addAudit(req.session!.name, 'Created schedule', `${route.name} (${sched.departureTime})`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ schedule: sched });
  });

  // Notifications
  app.post('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const title = cleanStr(req.body?.title, 120);
    const audience = cleanStr(req.body?.audience || 'All Passengers (2,140)', 120);
    const message = cleanStr(req.body?.message, 500);
    if (!title || !message) {
      return res.status(400).json({ error: 'Announcement title and message are required.' });
    }
    const item = {
      id: `not-${Date.now()}`,
      title,
      audience,
      message,
      deliveredText: 'Delivered · Live Broadcast',
      sentAt: `05 Dec 2026 · ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`,
    };
    store.notifications.unshift(item);
    addActivity('notifications', 'neutral', `Announcement sent · ${title}`, `Target: ${audience}`);
    addAudit(req.session!.name, 'Sent broadcast notification', `${title} -> ${audience}`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.status(201).json({ notification: item });
  });

  app.post('/api/mobile/driver/trip/start', requireAuth, requireRoles(['driver']), (req: AuthedRequest, res) => {
    const driver = store.drivers.find((item) => item.email.toLowerCase() === req.session!.email.toLowerCase());
    if (!driver?.routeId || !driver.vehicleId) {
      return res.status(409).json({ error: 'Assign this driver a route and vehicle before starting a trip.' });
    }
    const route = store.routes.find((item) => item.id === driver.routeId);
    const vehicle = store.vehicles.find((item) => item.id === driver.vehicleId);
    if (!route || !vehicle) {
      return res.status(409).json({ error: 'The assigned route or vehicle is no longer available.' });
    }
    const existingTrip = store.trips.find(
      (trip) => trip.routeId === route.id && (trip.status === 'On Route' || trip.status === 'Delayed')
    );
    if (existingTrip && existingTrip.driverName !== driver.name) {
      return res.status(409).json({ error: 'Another driver already has an active trip on this route.' });
    }

    const now = new Date();
    const timeLabel = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const trip = existingTrip || {
      id: `trp-${crypto.randomUUID()}`,
      tripCode: `TRP-${now.getFullYear()}-${String(now.getTime()).slice(-3)}`,
      routeId: route.id,
      routeName: route.name,
      vehicleReg: vehicle.registration,
      driverName: driver.name,
      dateLabel: now.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) + ` · ${timeLabel}`,
      timingLabel: `${timeLabel} – Ongoing`,
      distanceKm: route.distanceKm,
      boardedCount: store.passengers.filter(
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
    addAudit(driver.name, 'Started trip', route.name);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ trip });
  });

  app.post('/api/mobile/driver/trip/complete', requireAuth, requireRoles(['driver']), (req: AuthedRequest, res) => {
    const driver = store.drivers.find((item) => item.email.toLowerCase() === req.session!.email.toLowerCase());
    if (!driver?.routeId || !driver.vehicleId) {
      return res.status(409).json({ error: 'No route and vehicle are assigned to this driver.' });
    }
    const trip = store.trips.find(
      (item) =>
        item.routeId === driver.routeId &&
        item.driverName === driver.name &&
        (item.status === 'On Route' || item.status === 'Delayed')
    );
    if (!trip) return res.status(409).json({ error: 'There is no active trip to complete.' });
    const vehicle = store.vehicles.find((item) => item.id === driver.vehicleId);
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
    addAudit(driver.name, 'Completed trip', note ? `${trip.routeName} · ${note}` : trip.routeName);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ trip });
  });

  app.post('/api/mobile/driver/location', requireAuth, requireRoles(['driver']), (req: AuthedRequest, res) => {
    const driver = store.drivers.find((item) => item.email.toLowerCase() === req.session!.email.toLowerCase());
    const vehicle = driver?.vehicleId
      ? store.vehicles.find((item) => item.id === driver.vehicleId)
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
    const activeTrip = store.trips.some(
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
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ updated: true });
  });

  // Complaints
  app.patch('/api/complaints/:id', requireAuth, (req: AuthedRequest, res) => {
    const cmp = store.complaints.find((c) => c.id === req.params.id);
    if (!cmp) return res.status(404).json({ error: 'Complaint not found' });
    if (req.body?.assignedStaff) cmp.assignedStaff = cleanStr(req.body.assignedStaff, 100);
    if (typeof req.body?.resolutionNotes === 'string') cmp.resolutionNotes = cleanStr(req.body.resolutionNotes, 500);
    if (req.body?.status) cmp.status = cleanStr(req.body.status, 30) as any;
    addAudit(req.session!.name, 'Updated complaint workflow', `${cmp.ticketCode} -> ${cmp.status}`);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ complaint: cmp });
  });

  // Institution & Campuses
  app.patch('/api/institution', requireAuth, requireRoles(['super_admin', 'transport_admin']), (req: AuthedRequest, res) => {
    const b = req.body || {};
    if (b.name) store.institution.name = cleanStr(b.name, 120);
    if (b.type) store.institution.type = cleanStr(b.type, 40) as any;
    if (b.email) store.institution.email = cleanStr(b.email, 120);
    if (b.phone) store.institution.phone = cleanStr(b.phone, 40);
    if (b.address) store.institution.address = cleanStr(b.address, 240);
    if (b.morningWindow) store.institution.morningWindow = cleanStr(b.morningWindow, 60);
    if (b.eveningWindow) store.institution.eveningWindow = cleanStr(b.eveningWindow, 60);
    if (b.attendanceCutoff) store.institution.attendanceCutoff = cleanStr(b.attendanceCutoff, 80);
    if (b.gpsPollingInterval) store.institution.gpsPollingInterval = cleanStr(b.gpsPollingInterval, 60);
    if (typeof b.setupCompleted === 'boolean') store.institution.setupCompleted = b.setupCompleted;
    addAudit(req.session!.name, 'Updated institution configuration', store.institution.name);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
    res.json({ institution: store.institution });
  });

  app.post('/api/campuses', requireAuth, requireRoles(['super_admin']), (req: AuthedRequest, res) => {
    const name = cleanStr(req.body?.name, 100);
    const subtitle = cleanStr(req.body?.subtitle || 'New Transit Hub · 0 Vehicles', 120);
    if (!name) return res.status(400).json({ error: 'Campus name is required' });
    const campus = { id: `cmp-${Date.now()}`, name, subtitle, vehicleCount: 0, isPrimary: false };
    store.campuses.push(campus);
    store.institution.campusCount = store.campuses.length;
    addAudit(req.session!.name, 'Added campus hub', name);
    emitRealtime('workspace_update', buildWorkspacePayload('all'));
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
