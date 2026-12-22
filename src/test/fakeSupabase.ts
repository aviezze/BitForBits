// A small stand-in for the Supabase client: every query resolves to whatever
// `answer` returns for its table, and each call is written to `log`.
type Answer = { data: unknown; error: unknown };

export function makeFakeSupabase(answer: (table: string, log: string[]) => Answer) {
  const log: string[] = [];
  const query = (table: string) => {
    const q: Record<string, unknown> = {};
    for (const method of ["select", "order", "in", "eq", "gte", "delete", "maybeSingle"]) {
      q[method] = (...args: unknown[]) => {
        log.push(`${table}.${method}(${args.map(a => JSON.stringify(a)).join(", ")})`);
        return q;
      };
    }
    q.then = (ok: (a: Answer) => unknown, fail: (e: unknown) => unknown) =>
      Promise.resolve(answer(table, log)).then(ok, fail);
    return q;
  };
  return { log, query };
}
