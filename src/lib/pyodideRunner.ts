import { CodeTestCase } from '../types/curriculum';
import { FriendlyPythonError, translatePythonError } from './pythonErrors';

export interface PyodideLoadStatus {
  ready: boolean;
  loading: boolean;
  percent: number;
  stage: string;
  error: string | null;
}

export interface PythonRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  traceback: string;
  friendlyError?: FriendlyPythonError;
  timedOut?: boolean;
  needsInputPrompt?: string;
}

export interface TestEvaluationResult {
  passed: boolean;
  totalTests: number;
  passedTests: number;
  failedTestIndex: number | null;
  actualStdout: string;
  expectedStdout?: string;
  friendlyError?: FriendlyPythonError;
  timedOut?: boolean;
}

type LoadListener = (status: PyodideLoadStatus) => void;

const EXECUTION_TIMEOUT_MS = 5000;
const LOAD_TIMEOUT_MS = 25_000;

class PyodideRunnerService {
  private worker: Worker | null = null;
  private status: PyodideLoadStatus = {
    ready: false,
    loading: false,
    percent: 0,
    stage: 'محرك بايثون في انتظار التشغيل',
    error: null,
  };
  private listeners = new Set<LoadListener>();
  private queue: Promise<unknown> = Promise.resolve();
  private loadTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private loadFailCallbacks = new Set<(reason: string) => void>();

  subscribe(listener: LoadListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getStatus(): PyodideLoadStatus {
    return this.status;
  }

  private setStatus(patch: Partial<PyodideLoadStatus>) {
    this.status = { ...this.status, ...patch };
    for (const listener of this.listeners) {
      listener(this.status);
    }
  }

  private clearLoadTimeout(): void {
    if (this.loadTimeoutHandle) {
      clearTimeout(this.loadTimeoutHandle);
      this.loadTimeoutHandle = null;
    }
  }

  private armLoadTimeout(): void {
    if (this.status.ready || this.loadTimeoutHandle) return;
    this.loadTimeoutHandle = setTimeout(() => {
      this.loadTimeoutHandle = null;
      if (this.status.ready) return;
      if (this.worker) {
        this.worker.terminate();
        this.worker = null;
      }
      const errMsg = 'انتهت مهلة تحميل محرك بايثون. تحقق من الاتصال ثم اضغط إعادة المحاولة.';
      this.setStatus({
        loading: false,
        ready: false,
        percent: 0,
        stage: 'تعذر تحميل محرك بايثون',
        error: errMsg,
      });
      for (const cb of Array.from(this.loadFailCallbacks)) {
        cb(errMsg);
      }
      this.loadFailCallbacks.clear();
    }, LOAD_TIMEOUT_MS);
  }

  private createWorker(): Worker {
    const w = new Worker(new URL('../workers/pyodide.worker.ts', import.meta.url), {
      type: 'module',
    });
    w.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as {
        type: string;
        percent?: number;
        stage?: string;
        error?: string;
      };
      if (data.type === 'load_progress') {
        this.setStatus({
          loading: true,
          ready: false,
          percent: data.percent ?? 20,
          stage: data.stage ?? 'جاري التحميل...',
          error: null,
        });
      } else if (data.type === 'load_ready') {
        this.clearLoadTimeout();
        this.loadFailCallbacks.clear();
        this.setStatus({
          loading: false,
          ready: true,
          percent: 100,
          stage: 'محرك بايثون جاهز',
          error: null,
        });
      } else if (data.type === 'load_error') {
        this.clearLoadTimeout();
        this.setStatus({
          loading: false,
          ready: false,
          percent: 0,
          stage: 'تعذر تحميل محرك بايثون',
          error: data.error ?? 'خطأ في الشبكة',
        });
      }
    });
    w.addEventListener('error', () => {
      this.clearLoadTimeout();
      const errMsg = 'حدث خطأ أثناء تحميل بيئة بايثون.';
      this.setStatus({
        loading: false,
        ready: false,
        percent: 0,
        stage: 'تعذر تحميل محرك بايثون',
        error: errMsg,
      });
      for (const cb of Array.from(this.loadFailCallbacks)) {
        cb(errMsg);
      }
      this.loadFailCallbacks.clear();
    });
    return w;
  }

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = this.createWorker();
    }
    return this.worker;
  }

  preload(): void {
    if (this.status.ready || this.status.loading) return;
    this.setStatus({
      loading: true,
      percent: 5,
      stage: 'جاري تحضير محرك بايثون...',
      error: null,
    });
    this.armLoadTimeout();
    const w = this.ensureWorker();
    w.postMessage({ type: 'preload' });
  }

  retryLoad(): void {
    this.clearLoadTimeout();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.setStatus({
      ready: false,
      loading: false,
      percent: 0,
      stage: 'جاري إعادة المحاولة...',
      error: null,
    });
    this.preload();
  }

  private resetWorker(): void {
    this.clearLoadTimeout();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.setStatus({
      ready: false,
      loading: true,
      percent: 10,
      stage: 'جاري إعادة تشغيل محرك بايثون بعد المهلة...',
      error: null,
    });
    this.armLoadTimeout();
    const w = this.ensureWorker();
    w.postMessage({ type: 'preload' });
  }

  runCode(
    code: string,
    options: { stdinLines?: string[]; interactive?: boolean; assertion?: string } = {},
  ): Promise<PythonRunResult> {
    const task = this.queue.then(() => this.executeInWorker(code, options));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private executeInWorker(
    code: string,
    options: { stdinLines?: string[]; interactive?: boolean; assertion?: string },
  ): Promise<PythonRunResult> {
    return new Promise((resolve) => {
      if (!this.status.ready && !this.status.loading) {
        this.setStatus({
          loading: true,
          percent: 5,
          stage: 'جاري تحضير محرك بايثون...',
          error: null,
        });
      }
      const w = this.ensureWorker();
      const requestId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
      let finished = false;

      const finishWithLoadError = (errMsg: string) => {
        if (finished) return;
        finished = true;
        if (timeoutHandle) clearTimeout(timeoutHandle);
        w.removeEventListener('message', onMessage);
        this.loadFailCallbacks.delete(finishWithLoadError);
        resolve({
          ok: false,
          stdout: '',
          stderr: '',
          traceback: errMsg,
          timedOut: true,
          friendlyError: {
            errorType: 'LoadError',
            titleAr: 'تعذر تحميل محرك بايثون',
            titleEn: 'Failed to load Python runtime',
            explanationAr: 'استغرق تحميل محرك بايثون وقتاً أطول من المتوقع. تحقق من الإنترنت ثم اضغط "إعادة المحاولة".',
            explanationEn: 'Loading Python took too long. Check your connection and click Retry.',
            lineNumber: null,
            rawTraceback: errMsg,
          },
        });
      };

      const startTimeout = () => {
        if (timeoutHandle) return;
        timeoutHandle = setTimeout(() => {
          if (finished) return;
          finished = true;
          this.loadFailCallbacks.delete(finishWithLoadError);
          w.removeEventListener('message', onMessage);
          this.resetWorker();
          resolve({
            ok: false,
            stdout: '',
            stderr: '',
            traceback: 'TimeoutError: Execution exceeded 5 seconds limit.',
            timedOut: true,
            friendlyError: {
              errorType: 'TimeoutError',
              titleAr: 'انتهت مهلة التشغيل (5 ثوانٍ)',
              titleEn: 'Execution timed out (5 seconds)',
              explanationAr:
                'الكود أخد وقت أطول من 5 ثوانٍ (غالباً في حلقة تكرار لا نهائية). أوقفنا المحرك وأعدنا تشغيله لحمايتك!',
              explanationEn:
                'Your code ran longer than 5 seconds (likely an infinite loop). We stopped and restarted the runtime safely.',
              lineNumber: null,
              rawTraceback: 'TimeoutError: Execution exceeded 5 seconds limit.',
            },
          });
        }, EXECUTION_TIMEOUT_MS);
      };

      if (this.status.ready) {
        startTimeout();
      } else {
        this.loadFailCallbacks.add(finishWithLoadError);
        this.armLoadTimeout();
      }

      const onMessage = (event: MessageEvent) => {
        const data = event.data as {
          type: string;
          requestId?: string;
          ok?: boolean;
          stdout?: string;
          stderr?: string;
          traceback?: string;
          prompt?: string;
          error?: string;
        };

        if (data.type === 'load_ready') {
          this.loadFailCallbacks.delete(finishWithLoadError);
          startTimeout();
          return;
        }

        if (data.type === 'load_error') {
          if (finished) return;
          finished = true;
          if (timeoutHandle) clearTimeout(timeoutHandle);
          this.loadFailCallbacks.delete(finishWithLoadError);
          w.removeEventListener('message', onMessage);
          resolve({
            ok: false,
            stdout: '',
            stderr: '',
            traceback: data.error ?? 'Failed to load Pyodide',
            friendlyError: {
              errorType: 'LoadError',
              titleAr: 'تعذر تحميل محرك بايثون',
              titleEn: 'Failed to load Python runtime',
              explanationAr: 'تحقق من اتصال الإنترنت ثم اضغط إعادة المحاولة.',
              explanationEn: 'Please check your internet connection and click Retry.',
              lineNumber: null,
              rawTraceback: data.error ?? 'Failed to load Pyodide',
            },
          });
          return;
        }

        if (data.requestId !== requestId) return;

        if (data.type === 'need_input') {
          if (finished) return;
          finished = true;
          if (timeoutHandle) clearTimeout(timeoutHandle);
          w.removeEventListener('message', onMessage);
          resolve({
            ok: true,
            stdout: data.stdout ?? '',
            stderr: '',
            traceback: '',
            needsInputPrompt: data.prompt ?? '',
          });
          return;
        }

        if (data.type === 'run_result') {
          if (finished) return;
          finished = true;
          if (timeoutHandle) clearTimeout(timeoutHandle);
          w.removeEventListener('message', onMessage);

          const tb = data.traceback ?? '';
          const ok = Boolean(data.ok);
          resolve({
            ok,
            stdout: data.stdout ?? '',
            stderr: data.stderr ?? '',
            traceback: tb,
            friendlyError: !ok && tb ? translatePythonError(tb) : undefined,
          });
        }
      };

      w.addEventListener('message', onMessage);
      w.postMessage({
        type: 'run',
        requestId,
        code,
        stdinLines: options.stdinLines ?? [],
        interactive: Boolean(options.interactive),
        assertion: options.assertion ?? '',
      });
    });
  }

  async evaluateTests(code: string, tests: CodeTestCase[]): Promise<TestEvaluationResult> {
    let passedTests = 0;
    let lastStdout = '';

    for (let i = 0; i < tests.length; i++) {
      const t = tests[i];
      const stdinLines = t.stdin !== undefined ? t.stdin.replace(/\r\n/g, '\n').split('\n') : [];
      const res = await this.runCode(code, {
        stdinLines,
        interactive: false,
        assertion: t.assertion,
      });

      lastStdout = res.stdout;

      if (res.timedOut) {
        return {
          passed: false,
          totalTests: tests.length,
          passedTests,
          failedTestIndex: i,
          actualStdout: res.stdout,
          expectedStdout: t.expectedStdout,
          friendlyError: res.friendlyError,
          timedOut: true,
        };
      }

      if (!res.ok) {
        return {
          passed: false,
          totalTests: tests.length,
          passedTests,
          failedTestIndex: i,
          actualStdout: res.stdout,
          expectedStdout: t.expectedStdout,
          friendlyError: res.friendlyError,
        };
      }

      if (t.expectedStdout !== undefined) {
        const normActual = res.stdout.replace(/\r\n/g, '\n').trim();
        const normExpected = t.expectedStdout.replace(/\r\n/g, '\n').trim();
        if (normActual !== normExpected) {
          return {
            passed: false,
            totalTests: tests.length,
            passedTests,
            failedTestIndex: i,
            actualStdout: res.stdout,
            expectedStdout: t.expectedStdout,
          };
        }
      }

      passedTests++;
    }

    return {
      passed: true,
      totalTests: tests.length,
      passedTests,
      failedTestIndex: null,
      actualStdout: lastStdout,
    };
  }
}

export const pyodideRunner = new PyodideRunnerService();
