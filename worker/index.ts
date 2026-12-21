// plan.kontoro.app: the page's files (dist/, with dist/_headers) and, under /api/, the accounts (plandb.ts).
// wrangler.jsonc sends only /api/* here (run_worker_first); every other address is served from the files directly.
import type { HumanEnv } from './human';
import type { MailEnv } from './mail';
export { PlanDB } from './plandb';

interface Env extends MailEnv, HumanEnv {
  ASSETS: { fetch(req: Request): Promise<Response> };
  PLAN_DB: { idFromName(name: string): unknown; get(id: unknown): { fetch(req: Request): Promise<Response> } };
}

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    if (new URL(req.url).pathname.startsWith('/api/')) return env.PLAN_DB.get(env.PLAN_DB.idFromName('accounts')).fetch(req);
    return env.ASSETS.fetch(req);
  },
};
