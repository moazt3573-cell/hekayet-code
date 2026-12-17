import { FriendlyPythonError } from '../pythonErrors';
import { CodeTestCase } from '../../types/curriculum';

export interface SqlTableOutput {
  columns: string[];
  rows: Array<Array<string | number | null>>;
}

export interface RunnerResult {
  passed: boolean;
  ok: boolean;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  passedTests: number;
  totalTests: number;
  expectedStdout?: string;
  failedDescription?: string;
  friendlyError?: FriendlyPythonError;
  sqlResult?: SqlTableOutput;
  renderedHtml?: string;
  comingSoon?: boolean;
  needsInputPrompt?: string;
}

export interface RunnerRunOptions {
  setupSql?: string;
  interactive?: boolean;
  stdinLines?: string[];
}

export interface CodeRunner {
  run(
    code: string,
    tests: CodeTestCase[],
    stdin?: string,
    timeoutMs?: number,
    options?: RunnerRunOptions,
  ): Promise<RunnerResult>;
}
