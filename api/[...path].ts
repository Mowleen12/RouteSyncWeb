import type { Request, Response } from 'express';
import { createApp } from '../server.ts';

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(req: Request, res: Response): Promise<void> {
  try {
    appPromise ||= createApp();
    const app = await appPromise;
    app(req, res);
  } catch (error) {
    console.error('Failed to initialize RouteSync API:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'RouteSync API failed to initialize.' });
    }
  }
}
