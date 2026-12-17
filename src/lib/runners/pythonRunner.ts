import { CodeTestCase } from '../../types/curriculum';
import { pyodideRunner } from '../pyodideRunner';
import { CodeRunner, RunnerResult, RunnerRunOptions } from './types';

class PythonCodeRunner implements CodeRunner {
  async run(
    code: string,
    tests: CodeTestCase[],
    _stdin?: string,
    _timeoutMs = 5000,
    options?: RunnerRunOptions,
  ): Promise<RunnerResult> {
    if (options?.interactive) {
      const res = await pyodideRunner.runCode(code, {
        interactive: true,
        stdinLines: options.stdinLines || [],
      });
      return {
        passed: res.ok,
        ok: res.ok,
        stdout: res.stdout,
        stderr: res.stderr,
        timedOut: Boolean(res.timedOut),
        passedTests: res.ok ? 1 : 0,
        totalTests: 0,
        friendlyError: res.friendlyError,
      };
    }

    const evalRes = await pyodideRunner.evaluateTests(code, tests);
    return {
      passed: evalRes.passed,
      ok: evalRes.passed || !evalRes.friendlyError,
      stdout: evalRes.actualStdout,
      stderr: evalRes.friendlyError?.rawTraceback || '',
      timedOut: Boolean(evalRes.timedOut),
      passedTests: evalRes.passedTests,
      totalTests: evalRes.totalTests,
      expectedStdout: evalRes.expectedStdout,
      friendlyError: evalRes.friendlyError,
    };
  }
}

export const pythonRunner = new PythonCodeRunner();
