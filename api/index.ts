import type { Request, Response } from 'express';
import { createApp } from '../server.ts';

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(req: Request, res: Response): Promise<void> {
  const requestUrl = new URL(req.url || '/', `https://${req.headers.host || 'localhost'}`);
  const routePath = requestUrl.searchParams.get('__route');
  if (routePath !== null) {
    requestUrl.searchParams.delete('__route');
    req.url = `/api/${routePath.replace(/^\/+/, '')}${requestUrl.search}`;
  }

  try {
    appPromise ||= createApp();
    const app = await appPromise;
    app(req, res);
  } catch (error) {
    appPromise = undefined;
    console.error('Failed to initialize RouteSync API:', error);
    if (!res.headersSent) {
      const message = error instanceof Error ? error.message : '';
      const setupError =
        message === 'The RouteSync Supabase schema migration has not been applied.' ||
        message.startsWith('Vercel requires SUPABASE_URL,');
      res.status(setupError ? 503 : 500).json({
        error: setupError ? message : 'RouteSync API failed to initialize.',
      });
    }
  }
}
