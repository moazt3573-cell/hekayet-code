import { CodeTestCase } from '../../types/curriculum';
import { CodeRunner, RunnerResult, RunnerRunOptions } from './types';

interface JsWorkerResponse {
  id: string;
  passed: boolean;
  ok: boolean;
  stdout: string;
  stderr: string;
  passedTests: number;
  totalTests: number;
  expectedStdout?: string;
  failedDescription?: string;
}

class JsWorkerRunner implements CodeRunner {
  private worker: Worker | null = null;
  private reqCounter = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('../../workers/jsRunner.worker.ts', import.meta.url), {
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

  run(
    code: string,
    tests: CodeTestCase[],
    stdin?: string,
    timeoutMs = 5000,
    _options?: RunnerRunOptions,
  ): Promise<RunnerResult> {
    const effectiveTests =
      tests && tests.length > 0
        ? tests
        : stdin !== undefined
        ? [{ stdin }]
        : [];

    const id = `js_${++this.reqCounter}_${Date.now()}`;
    const worker = this.ensureWorker();

    return new Promise<RunnerResult>((resolve) => {
      let settled = false;
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.resetWorker();
        resolve({
          passed: false,
          ok: false,
          stdout: '',
          stderr: isEn
            ? 'Execution timed out (5s) — make sure there is no infinite loop.'
            : 'انتهت مهلة التنفيذ (5 ثوانٍ) — تأكد من عدم وجود حلقة لا نهائية (Infinite Loop).',
          timedOut: true,
          passedTests: 0,
          totalTests: effectiveTests.length,
          friendlyError: {
            errorType: 'TimeoutError',
            titleAr: 'البرنامج استغرق وقتاً طويلاً جداً!',
            explanationAr:
              'توقف تنفيذ JavaScript بعد 5 ثوانٍ لحماية المتصفح. راجع شروط الحلقات التكرارية.',
            titleEn: 'Program took too long!',
            explanationEn:
              'JavaScript execution stopped after 5 seconds to protect the browser. Check your loop conditions.',
            lineNumber: null,
            rawTraceback: 'Execution timed out after 5000ms',
          },
        });
      }, timeoutMs);

      const onMessage = (event: MessageEvent<JsWorkerResponse>) => {
        if (event.data.id !== id || settled) return;
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        const d = event.data;
        resolve({
          passed: d.passed,
          ok: d.ok,
          stdout: d.stdout,
          stderr: d.stderr,
          timedOut: false,
          passedTests: d.passedTests,
          totalTests: d.totalTests,
          expectedStdout: d.expectedStdout,
          failedDescription: d.failedDescription,
          friendlyError: d.stderr
            ? {
                errorType: 'RuntimeError',
                titleAr: 'خطأ في كود JavaScript',
                explanationAr: d.stderr,
                titleEn: 'JavaScript Error',
                explanationEn: d.stderr,
                lineNumber: null,
                rawTraceback: d.stderr,
              }
            : undefined,
        });
      };

      worker.addEventListener('message', onMessage);
      worker.postMessage({ id, code, tests: effectiveTests });
    });
  }
}

export const jsRunner = new JsWorkerRunner();
