import initSqlJs, { SqlJsStatic } from 'sql.js';
import { CodeTestCase, SqlAssertion } from '../../types/curriculum';
import { CodeRunner, RunnerResult, RunnerRunOptions, SqlTableOutput } from './types';

let fallbackSqlPromise: Promise<SqlJsStatic> | null = null;

function getFallbackSqlEngine(): Promise<SqlJsStatic> {
  if (!fallbackSqlPromise) {
    fallbackSqlPromise = initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
  }
  return fallbackSqlPromise;
}

function normalizeCell(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  return String(val).trim();
}

function compareSqlResult(
  actual: SqlTableOutput,
  assertion: SqlAssertion,
  isEn: boolean,
): { ok: boolean; reason?: string } {
  if (assertion.expectedColumns && assertion.expectedColumns.length > 0) {
    const actualCols = actual.columns.map((c) => c.toLowerCase());
    const expCols = assertion.expectedColumns.map((c) => c.toLowerCase());
    if (
      actualCols.length !== expCols.length ||
      actualCols.some((c, i) => c !== expCols[i])
    ) {
      return {
        ok: false,
        reason: isEn
          ? `Expected columns: (${assertion.expectedColumns.join(', ')}) — actual: (${actual.columns.join(', ')})`
          : `الأعمدة المتوقعة: (${assertion.expectedColumns.join(', ')}) — الأعمدة الظاهرة: (${actual.columns.join(', ')})`,
      };
    }
  }

  const actualSerialized = actual.rows.map((r) => r.map(normalizeCell).join(' | '));
  const expSerialized = assertion.expectedRows.map((r) => r.map(normalizeCell).join(' | '));

  if (actualSerialized.length !== expSerialized.length) {
    return {
      ok: false,
      reason: isEn
        ? `Expected ${expSerialized.length} rows, but got ${actualSerialized.length} rows.`
        : `عدد الصفوف المتوقع ${expSerialized.length} ولكن الناتج يحتوي على ${actualSerialized.length} صفوف.`,
    };
  }

  if (assertion.orderSensitive) {
    for (let i = 0; i < expSerialized.length; i++) {
      if (actualSerialized[i] !== expSerialized[i]) {
        return {
          ok: false,
          reason:
            assertion.description ||
            (isEn
              ? `Row ${i + 1} values or ordering do not match.`
              : `ترتيب أو قيم الصف ${i + 1} غير مطابقة للمطلوب.`),
        };
      }
    }
  } else {
    const aSorted = [...actualSerialized].sort();
    const eSorted = [...expSerialized].sort();
    for (let i = 0; i < eSorted.length; i++) {
      if (aSorted[i] !== eSorted[i]) {
        return {
          ok: false,
          reason:
            assertion.description ||
            (isEn
              ? 'Returned rows do not match expected results.'
              : 'البيانات الناتجة لا تطابق النتائج المتوقعة.'),
        };
      }
    }
  }

  return { ok: true };
}

interface SqlWorkerResponse {
  id: string;
  ok: boolean;
  tableOutput?: SqlTableOutput;
  error?: string;
}

class SqlWasmRunner implements CodeRunner {
  private worker: Worker | null = null;
  private reqCounter = 0;

  private ensureWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    if (!this.worker) {
      this.worker = new Worker(new URL('../../workers/sqlRunner.worker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return this.worker;
  }

  private resetWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private execInWorkerOrFallback(
    code: string,
    setupSql: string | undefined,
    timeoutMs: number,
  ): Promise<{ ok: true; tableOutput: SqlTableOutput } | { ok: false; timedOut: boolean; error: string }> {
    const worker = this.ensureWorker();
    if (!worker) {
      // Fallback for environments without Web Workers (e.g., Node tests)
      return (async () => {
        try {
          const SQL = await getFallbackSqlEngine();
          const db = new SQL.Database();
          try {
            if (setupSql) db.run(setupSql);
            const results = db.exec(code);
            const lastRes = results.length > 0 ? results[results.length - 1] : null;
            return {
              ok: true as const,
              tableOutput: lastRes
                ? {
                    columns: lastRes.columns,
                    rows: lastRes.values as Array<Array<string | number | null>>,
                  }
                : { columns: [], rows: [] },
            };
          } finally {
            db.close();
          }
        } catch (err) {
          return {
            ok: false as const,
            timedOut: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      })();
    }

    const id = `sql_${++this.reqCounter}_${Date.now()}`;
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
        this.resetWorker();
        resolve({
          ok: false,
          timedOut: true,
          error: 'SQL execution exceeded 5s timeout limit.',
        });
      }, timeoutMs);

      const onMsg = (ev: MessageEvent<SqlWorkerResponse>) => {
        if (!ev.data || ev.data.id !== id || settled) return;
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
        if (ev.data.ok && ev.data.tableOutput) {
          resolve({ ok: true, tableOutput: ev.data.tableOutput });
        } else {
          resolve({
            ok: false,
            timedOut: false,
            error: ev.data.error || 'SQL execution failed.',
          });
        }
      };

      const onErr = (ev: ErrorEvent) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
        this.resetWorker();
        resolve({
          ok: false,
          timedOut: false,
          error: ev.message || 'SQL worker crashed.',
        });
      };

      worker.addEventListener('message', onMsg);
      worker.addEventListener('error', onErr);
      worker.postMessage({ id, code, setupSql });
    });
  }

  async run(
    code: string,
    tests: CodeTestCase[],
    _stdin?: string,
    timeoutMs = 5000,
    options?: RunnerRunOptions,
  ): Promise<RunnerResult> {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const execResult = await this.execInWorkerOrFallback(code, options?.setupSql, timeoutMs);

    if (execResult.ok === false) {
      if (execResult.timedOut) {
        return {
          passed: false,
          ok: false,
          stdout: '',
          stderr: isEn
            ? 'SQL execution timed out (5s) — check for infinite recursive queries.'
            : 'انتهت مهلة تنفيذ الاستعلام (5 ثوانٍ) — تأكد من عدم وجود استعلام متكرر لا نهائي.',
          timedOut: true,
          passedTests: 0,
          totalTests: tests?.length || 0,
          friendlyError: {
            errorType: 'TimeoutError',
            titleAr: 'انتهت مهلة تنفيذ SQL (5 ثوانٍ)',
            explanationAr:
              'توقف تنفيذ الاستعلام بعد 5 ثوانٍ لحماية المتصفح (مثلاً بسبب CTE تكراري بدون شرط إيقاف).',
            titleEn: 'SQL execution timed out (5s)',
            explanationEn:
              'SQL execution stopped after 5 seconds to protect the browser (e.g., an unbounded recursive CTE).',
            lineNumber: null,
            rawTraceback: execResult.error,
          },
        };
      }

      return {
        passed: false,
        ok: false,
        stdout: '',
        stderr: execResult.error,
        timedOut: false,
        passedTests: 0,
        totalTests: tests?.length || 0,
        friendlyError: {
          errorType: 'SqlSyntaxError',
          titleAr: 'خطأ في صيغة SQL',
          explanationAr: execResult.error,
          titleEn: 'SQL Syntax Error',
          explanationEn: execResult.error,
          lineNumber: null,
          rawTraceback: execResult.error,
        },
      };
    }

    const tableOutput = execResult.tableOutput;
    const stdoutLines =
      tableOutput.columns.length > 0
        ? [
            tableOutput.columns.join(' | '),
            ...tableOutput.rows.map((r) => r.map(normalizeCell).join(' | ')),
          ]
        : [
            isEn
              ? '(Query executed successfully — no rows returned)'
              : '(تم تنفيذ الاستعلام بنجاح — لا توجد صفوف مرجعة)',
          ];

    const sqlTests = (tests || []).filter((t) => Boolean(t.sqlAssertion));
    if (sqlTests.length === 0) {
      return {
        passed: true,
        ok: true,
        stdout: stdoutLines.join('\n'),
        stderr: '',
        timedOut: false,
        passedTests: 1,
        totalTests: 0,
        sqlResult: tableOutput,
      };
    }

    let passedTests = 0;
    let failedReason: string | undefined;
    for (const t of sqlTests) {
      const check = compareSqlResult(tableOutput, t.sqlAssertion!, isEn);
      if (check.ok) {
        passedTests++;
      } else {
        failedReason = check.reason;
        break;
      }
    }

    return {
      passed: passedTests === sqlTests.length,
      ok: true,
      stdout: stdoutLines.join('\n'),
      stderr: failedReason || '',
      timedOut: false,
      passedTests,
      totalTests: sqlTests.length,
      failedDescription: failedReason,
      sqlResult: tableOutput,
    };
  }
}

export const sqlRunner = new SqlWasmRunner();
