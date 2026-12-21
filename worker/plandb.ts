// The accounts' database: one Durable Object with its own SQLite (wrangler.jsonc, migration v1), so every request
// sees the last one's writes. It answers /api/* through api.ts; the email goes out through Resend (mail.ts).
import { handleApi, migrate, type Sql } from './api';
import { humanCheck, type HumanEnv } from './human';
import { mailer, type MailEnv } from './mail';

interface State { storage: { sql: Sql }; blockConcurrencyWhile<T>(f: () => Promise<T> | T): Promise<T> }

export class PlanDB {
  private sql: Sql;
  constructor(state: State, private env: MailEnv & HumanEnv) {
    this.sql = state.storage.sql;
    void state.blockConcurrencyWhile(() => migrate(this.sql));
  }
  fetch(req: Request): Promise<Response> {
    return handleApi(req, { sql: this.sql, now: () => Date.now(), send: mailer(this.env), human: humanCheck(this.env) });
  }
}
