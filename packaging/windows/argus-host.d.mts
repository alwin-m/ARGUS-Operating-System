import type { Server } from 'node:http';

export function createStaticAndApiServer(distDir?: string, dataDir?: string): Server;
