import initSqlJs, { SqlJsStatic } from 'sql.js';
import { CodeTestCase, SqlAssertion } from '../../types/curriculum';
import { CodeRunner, RunnerResult, RunnerRunOptions, SqlTableOutput } from './types';

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlEngine(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
  }
  return sqlPromise;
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

class SqlWasmRunner implements CodeRunner {
  async run(
    code: string,
    tests: CodeTestCase[],
    _stdin?: string,
    _timeoutMs = 5000,
    options?: RunnerRunOptions,
  ): Promise<RunnerResult> {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    try {
      const SQL = await getSqlEngine();
      const db = new SQL.Database();

      try {
        if (options?.setupSql) {
          db.run(options.setupSql);
        }

        const results = db.exec(code);
        const lastRes = results.length > 0 ? results[results.length - 1] : null;
        const tableOutput: SqlTableOutput = lastRes
          ? {
              columns: lastRes.columns,
              rows: lastRes.values as Array<Array<string | number | null>>,
            }
          : { columns: [], rows: [] };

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
      } finally {
        db.close();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        passed: false,
        ok: false,
        stdout: '',
        stderr: msg,
        timedOut: false,
        passedTests: 0,
        totalTests: tests?.length || 0,
        friendlyError: {
          errorType: 'SqlSyntaxError',
          titleAr: 'خطأ في صيغة SQL',
          explanationAr: msg,
          titleEn: 'SQL Syntax Error',
          explanationEn: msg,
          lineNumber: null,
          rawTraceback: msg,
        },
      };
    }
  }
}

export const sqlRunner = new SqlWasmRunner();
