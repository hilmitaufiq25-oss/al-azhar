import type { IncomingMessage, ServerResponse } from 'http';
import { app, initDatabase } from '../server.js';

let initPromise: Promise<unknown> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!initPromise) {
    initPromise = Promise.resolve(initDatabase()).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return app(req as any, res as any);
}
