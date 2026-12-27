import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { PGlite } from '@electric-sql/pglite';
export interface Local { db: PGlite; count: { sent: number }; web: (req: IncomingMessage, res: ServerResponse) => Promise<void>; isMine: (url?: string) => boolean; close: () => Promise<void> }
export function openLocal(http: Server, o?: { dir?: string; migrations?: string; log?: (...a: unknown[]) => void }): Promise<Local>;
