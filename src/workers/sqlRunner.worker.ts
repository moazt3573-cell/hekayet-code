/// <reference lib="webworker" />
import initSqlJs, { SqlJsStatic } from 'sql.js';

interface SqlWorkerRequest {
  id: string;
  code: string;
  setupSql?: string;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlEngine(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    const origin =
      typeof self !== 'undefined' && self.location && self.location.origin
        ? self.location.origin
        : '';
    const wasmUrl = origin ? `${origin}/sql-wasm.wasm` : '/sql-wasm.wasm';
    sqlPromise = initSqlJs({
      locateFile: () => wasmUrl,
    });
  }
  return sqlPromise;
}

self.onmessage = async (event: MessageEvent<SqlWorkerRequest>) => {
  const { id, code, setupSql } = event.data;
  try {
    const SQL = await getSqlEngine();
    const db = new SQL.Database();
    try {
      if (setupSql) {
        db.run(setupSql);
      }
      const results = db.exec(code);
      const lastRes = results.length > 0 ? results[results.length - 1] : null;
      self.postMessage({
        id,
        ok: true,
        tableOutput: lastRes
          ? {
              columns: lastRes.columns,
              rows: lastRes.values as Array<Array<string | number | null>>,
            }
          : { columns: [], rows: [] },
      });
    } finally {
      db.close();
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
