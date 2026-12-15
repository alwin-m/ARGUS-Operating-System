import type { IncomingMessage, ServerResponse } from 'node:http';

export function createArgusApiHandler(options?: {
  dataDir?: string;
}): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
