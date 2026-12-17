import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/app';

const apiApp = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  apiApp(req, res);
}
