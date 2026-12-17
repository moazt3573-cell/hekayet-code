/// <reference lib="webworker" />

interface JsWorkerRequest {
  id: string;
  code: string;
  tests: Array<{
    stdin?: string;
    expectedStdout?: string;
    assertion?: string;
    description?: string;
  }>;
}

function formatValue(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'object') {
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

function normalizeOutput(str: string): string {
  return str
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...callArgs: unknown[]) => Promise<unknown>;

self.onmessage = async (event: MessageEvent<JsWorkerRequest>) => {
  const { id, code, tests } = event.data;

  const runSingle = async (stdinStr?: string, assertionExpr?: string) => {
    const logs: string[] = [];
    const errors: string[] = [];
    const stdinLines = (stdinStr || '').split(/\r?\n/);
    let stdinIndex = 0;

    const customConsole = {
      log: (...args: unknown[]) => logs.push(args.map(formatValue).join(' ')),
      info: (...args: unknown[]) => logs.push(args.map(formatValue).join(' ')),
      warn: (...args: unknown[]) => logs.push(args.map(formatValue).join(' ')),
      error: (...args: unknown[]) => errors.push(args.map(formatValue).join(' ')),
    };
    const promptFn = () => {
      if (stdinIndex < stdinLines.length) {
        return stdinLines[stdinIndex++];
      }
      return '';
    };

    try {
      let assertionWrapped = '';
      if (assertionExpr) {
        if (assertionExpr.includes(';')) {
          const parts = assertionExpr
            .split(';')
            .map((p) => p.trim())
            .filter(Boolean);
          const last = parts.pop() || 'true';
          const bodyPrefix = parts.join(';\n');
          assertionWrapped = `\n;${bodyPrefix}${bodyPrefix ? ';' : ''}\nreturn Boolean(${last});`;
        } else {
          assertionWrapped = `\n;return Boolean(${assertionExpr});`;
        }
      }
      const wrappedBody = `"use strict";\n${code}${assertionWrapped}`;

      const fn = new AsyncFunction('console', 'prompt', wrappedBody);
      const assertionResult = await fn(customConsole, promptFn);
      return {
        ok: true,
        stdout: logs.join('\n'),
        stderr: errors.join('\n'),
        assertionResult: assertionExpr ? Boolean(assertionResult) : true,
      };
    } catch (err) {
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      return {
        ok: false,
        stdout: logs.join('\n'),
        stderr: msg,
        assertionResult: false,
      };
    }
  };

  if (!tests || tests.length === 0) {
    const res = await runSingle();
    self.postMessage({
      id,
      passed: res.ok,
      ok: res.ok,
      stdout: res.stdout,
      stderr: res.stderr,
      passedTests: res.ok ? 1 : 0,
      totalTests: 0,
    });
    return;
  }

  let passedTests = 0;
  let lastStdout = '';
  let lastStderr = '';
  let expectedStdout: string | undefined;
  let failedDescription: string | undefined;

  for (const t of tests) {
    const res = await runSingle(t.stdin, t.assertion);
    lastStdout = res.stdout;
    lastStderr = res.stderr;

    if (!res.ok) {
      failedDescription = t.description || res.stderr;
      break;
    }

    let testOk = true;
    if (t.expectedStdout !== undefined) {
      const actualNorm = normalizeOutput(res.stdout);
      const expectedNorm = normalizeOutput(t.expectedStdout);
      if (actualNorm !== expectedNorm) {
        testOk = false;
        expectedStdout = t.expectedStdout;
        failedDescription = t.description;
      }
    }
    if (testOk && t.assertion && !res.assertionResult) {
      testOk = false;
      failedDescription = t.description || 'الشرط البرمجي لم يتحقق بعد.';
    }

    if (testOk) {
      passedTests++;
    } else {
      break;
    }
  }

  self.postMessage({
    id,
    passed: passedTests === tests.length,
    ok: !lastStderr,
    stdout: lastStdout,
    stderr: lastStderr,
    passedTests,
    totalTests: tests.length,
    expectedStdout,
    failedDescription,
  });
};
