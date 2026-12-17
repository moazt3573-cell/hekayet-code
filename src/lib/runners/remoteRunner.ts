import { isLanguageActive, SIRAJ_LOCKED_EXECUTION_MSG } from '../curriculumLoader';
import { CodeTestCase } from '../../types/curriculum';
import { CodeRunner, RunnerResult, RunnerRunOptions } from './types';

export class RemoteLanguageRunner implements CodeRunner {
  constructor(private readonly language: 'cpp' | 'java' | 'csharp') {}

  async run(
    code: string,
    tests: CodeTestCase[],
    stdin = '',
    _timeoutMs = 5000,
    _options?: RunnerRunOptions,
  ): Promise<RunnerResult> {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const lockedMsg = isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar;

    // Never call Judge0 or /api/remote-run while language status is coming_soon or Judge0 disabled
    if (!isLanguageActive(this.language)) {
      return {
        passed: false,
        ok: false,
        stdout: '',
        stderr: lockedMsg,
        timedOut: false,
        passedTests: 0,
        totalTests: tests.length,
        comingSoon: true,
      };
    }

    try {
      const res = await fetch('/api/remote-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: this.language, code, stdin, tests }),
      });

      const data = (await res.json()) as {
        available?: boolean;
        ok?: boolean;
        passed?: boolean;
        stdout?: string;
        stderr?: string;
        message?: string;
      };

      if (!res.ok || data.available === false) {
        return {
          passed: false,
          ok: false,
          stdout: '',
          stderr: data.message || lockedMsg,
          timedOut: false,
          passedTests: 0,
          totalTests: tests.length,
          comingSoon: true,
        };
      }

      return {
        passed: Boolean(data.passed),
        ok: Boolean(data.ok),
        stdout: data.stdout || '',
        stderr: data.stderr || '',
        timedOut: false,
        passedTests: data.passed ? tests.length : 0,
        totalTests: tests.length,
      };
    } catch {
      return {
        passed: false,
        ok: false,
        stdout: '',
        stderr: lockedMsg,
        timedOut: false,
        passedTests: 0,
        totalTests: tests.length,
        comingSoon: true,
      };
    }
  }
}

export const cppRunner = new RemoteLanguageRunner('cpp');
export const javaRunner = new RemoteLanguageRunner('java');
export const csharpRunner = new RemoteLanguageRunner('csharp');
