import type { IncomingMessage, ServerResponse } from 'http';
import { app, initDatabase } from '../server.ts';

let initialized = false;

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (!initialized) {
    initDatabase();
    initialized = true;
  }
  return app(req as any, res as any);
}
