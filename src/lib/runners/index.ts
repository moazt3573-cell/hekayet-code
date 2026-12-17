import { LanguageId } from '../../types/user';
import { htmlCssRunner } from './htmlCssRunner';
import { jsRunner } from './jsRunner';
import { pythonRunner } from './pythonRunner';
import { cppRunner, csharpRunner, javaRunner } from './remoteRunner';
import { sqlRunner } from './sqlRunner';
import { CodeRunner } from './types';

export function getRunnerForLanguage(langId: LanguageId): CodeRunner {
  switch (langId) {
    case 'javascript':
      return jsRunner;
    case 'htmlcss':
      return htmlCssRunner;
    case 'sql':
      return sqlRunner;
    case 'cpp':
      return cppRunner;
    case 'java':
      return javaRunner;
    case 'csharp':
      return csharpRunner;
    case 'python':
    default:
      return pythonRunner;
  }
}

export type { CodeRunner, RunnerResult, RunnerRunOptions, SqlTableOutput } from './types';
