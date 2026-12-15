import type { Plugin } from 'vite';
import { createArgusApiHandler } from './server/argus-backend.mjs';

export function argusDevBridgePlugin(): Plugin {
  const apiHandler = createArgusApiHandler({ dataDir: process.cwd() });
  return {
    name: 'argus-dev-bridge',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/_argus_api/')) {
          next();
          return;
        }
        void apiHandler(req, res);
      });
    },
  };
}
