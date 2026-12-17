/// <reference lib="webworker" />

export interface WorkerRunPayload {
  requestId: string;
  code: string;
  stdinLines?: string[];
  interactive?: boolean;
  assertion?: string;
}

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (key: string, value: unknown) => void;
    get: (key: string) => unknown;
  };
}

let pyodideInstance: PyodideInstance | null = null;
let loadingPromise: Promise<PyodideInstance> | null = null;

const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/pyodide.mjs';
const PYODIDE_LOAD_TIMEOUT_MS = 25_000;

async function ensurePyodide(): Promise<PyodideInstance> {
  if (pyodideInstance) return pyodideInstance;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    try {
      self.postMessage({ type: 'load_progress', percent: 15, stage: 'جاري تحميل محرك بايثون...' });
      const loadTask = (async () => {
        const mod = (await import(/* @vite-ignore */ PYODIDE_CDN)) as {
          loadPyodide: (opts: { indexURL: string }) => Promise<PyodideInstance>;
        };
        self.postMessage({ type: 'load_progress', percent: 55, stage: 'جاري تجهيز بيئة التشغيل...' });
        const py = await mod.loadPyodide({
          indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/',
        });
        return py;
      })();

      const timeoutTask = new Promise<never>((_resolve, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error('Pyodide load timed out after 25s'));
        }, PYODIDE_LOAD_TIMEOUT_MS);
      });

      const py = await Promise.race([loadTask, timeoutTask]);
      self.postMessage({ type: 'load_progress', percent: 95, stage: 'جاهز للتشغيل!' });
      pyodideInstance = py;
      self.postMessage({ type: 'load_ready' });
      return py;
    } catch (err) {
      loadingPromise = null;
      throw err;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  })();

  return loadingPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as { type: string } & Partial<WorkerRunPayload>;

  if (msg.type === 'preload') {
    try {
      await ensurePyodide();
    } catch (err) {
      self.postMessage({
        type: 'load_error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === 'run') {
    const requestId = msg.requestId ?? '';
    const code = msg.code ?? '';
    const stdinLines = Array.isArray(msg.stdinLines) ? msg.stdinLines : [];
    const interactive = Boolean(msg.interactive);
    const assertion = typeof msg.assertion === 'string' ? msg.assertion : '';

    try {
      const py = await ensurePyodide();
      py.globals.set('__hc_user_code__', code);
      py.globals.set('__hc_stdin_lines__', stdinLines);
      py.globals.set('__hc_interactive__', interactive);
      py.globals.set('__hc_assertion__', assertion);

      const runnerScript = `
import sys, io, builtins, traceback

class _HCNeedInput(Exception):
    def __init__(self, prompt_text):
        self.prompt_text = prompt_text

_hc_out = io.StringIO()
_hc_err = io.StringIO()
_hc_old_stdout = sys.stdout
_hc_old_stderr = sys.stderr
_hc_old_input = builtins.input

_hc_inputs = list(__hc_stdin_lines__)
_hc_input_idx = 0
_hc_need_input_prompt = None

def _hc_custom_input(prompt=""):
    global _hc_input_idx
    if prompt:
        _hc_out.write(str(prompt))
    if _hc_input_idx < len(_hc_inputs):
        val = str(_hc_inputs[_hc_input_idx])
        _hc_input_idx += 1
        if __hc_interactive__:
            _hc_out.write(val + "\\n")
        return val
    if __hc_interactive__:
        raise _HCNeedInput(str(prompt))
    raise EOFError("EOF when reading a line")

sys.stdout = _hc_out
sys.stderr = _hc_err
builtins.input = _hc_custom_input

_hc_ns = {"__name__": "__main__"}
_hc_tb = ""
_hc_status = "ok"

try:
    exec(__hc_user_code__, _hc_ns)
    if __hc_assertion__:
        exec(__hc_assertion__, _hc_ns)
except _HCNeedInput as ni:
    _hc_status = "need_input"
    _hc_need_input_prompt = ni.prompt_text
except Exception:
    _hc_status = "error"
    _hc_tb = traceback.format_exc()
finally:
    sys.stdout = _hc_old_stdout
    sys.stderr = _hc_old_stderr
    builtins.input = _hc_old_input

(_hc_status, _hc_out.getvalue(), _hc_err.getvalue(), _hc_tb, _hc_need_input_prompt)
`;

      const resProxy = (await py.runPythonAsync(runnerScript)) as {
        toJs: () => [string, string, string, string, string | null];
        destroy?: () => void;
      };
      const result = resProxy.toJs();
      resProxy.destroy?.();

      const [status, stdout, stderr, traceback, needInputPrompt] = result;

      if (status === 'need_input') {
        self.postMessage({
          type: 'need_input',
          requestId,
          stdout: stdout ?? '',
          prompt: needInputPrompt ?? '',
        });
      } else {
        self.postMessage({
          type: 'run_result',
          requestId,
          ok: status === 'ok',
          stdout: stdout ?? '',
          stderr: stderr ?? '',
          traceback: traceback ?? '',
        });
      }
    } catch (err) {
      self.postMessage({
        type: 'run_result',
        requestId,
        ok: false,
        stdout: '',
        stderr: '',
        traceback: err instanceof Error ? err.message : String(err),
      });
    }
  }
};
