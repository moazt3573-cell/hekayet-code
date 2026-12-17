import { CodeTestCase, DomAssertion } from '../../types/curriculum';
import { CodeRunner, RunnerResult, RunnerRunOptions } from './types';

function buildSandboxedTestDoc(
  userCode: string,
  runId: string,
  assertions: DomAssertion[],
  isEn: boolean,
): string {
  const safeAssertions = JSON.stringify(assertions);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
</style>
</head>
<body>
${userCode}
<script>
(function() {
  var runId = ${JSON.stringify(runId)};
  var assertions = ${safeAssertions};
  var isEn = ${isEn ? 'true' : 'false'};
  var passed = 0;
  var failedMessage = '';
  try {
    for (var i = 0; i < assertions.length; i++) {
      var a = assertions[i];
      var nodes = document.querySelectorAll(a.selector);
      if (a.exists === true && nodes.length === 0) {
        failedMessage = a.description || ((isEn ? 'Element not found: ' : 'لم يتم العثور على العنصر: ') + a.selector);
        break;
      }
      if (a.exists === false && nodes.length > 0) {
        failedMessage = a.description || ((isEn ? 'Element must not exist: ' : 'العنصر يجب ألا يكون موجوداً: ') + a.selector);
        break;
      }
      if (typeof a.count === 'number' && nodes.length !== a.count) {
        failedMessage = a.description || (isEn ? ('Expected ' + a.count + ' elements for ' + a.selector) : ('عدد العناصر المتوقع لـ ' + a.selector + ' هو ' + a.count));
        break;
      }
      if (typeof a.textIncludes === 'string') {
        var firstText = nodes[0] ? (nodes[0].textContent || '') : '';
        if (firstText.indexOf(a.textIncludes) === -1) {
          failedMessage = a.description || (isEn ? ('Text inside ' + a.selector + ' must include: ' + a.textIncludes) : ('النص داخل ' + a.selector + ' يجب أن يحتوي على: ' + a.textIncludes));
          break;
        }
      }
      if (a.styleProp && a.styleEquals) {
        var target = nodes[0];
        if (!target) {
          failedMessage = a.description || ((isEn ? 'Element not found for style check: ' : 'العنصر غير موجود لفحص التنسيق: ') + a.selector);
          break;
        }
        var computed = window.getComputedStyle(target).getPropertyValue(a.styleProp).trim().toLowerCase();
        var expectedVal = String(a.styleEquals).trim().toLowerCase();
        var normColor = function(v) {
          var m6 = /^#([0-9a-f]{6})$/i.exec(v);
          if (m6) {
            var n = parseInt(m6[1], 16);
            return 'rgb(' + ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ')';
          }
          var m3 = /^#([0-9a-f]{3})$/i.exec(v);
          if (m3) {
            var r = parseInt(m3[1][0] + m3[1][0], 16);
            var g = parseInt(m3[1][1] + m3[1][1], 16);
            var b = parseInt(m3[1][2] + m3[1][2], 16);
            return 'rgb(' + r + ', ' + g + ', ' + b + ')';
          }
          return v;
        };
        var normalizedExpected = normColor(expectedVal);
        if (
          computed !== expectedVal &&
          computed !== normalizedExpected &&
          computed.indexOf(expectedVal) === -1 &&
          computed.indexOf(normalizedExpected) === -1
        ) {
          failedMessage = a.description || (isEn ? ('Style ' + a.styleProp + ' on ' + a.selector + ' does not match expected (' + expectedVal + ')') : ('تنسيق ' + a.styleProp + ' للعنصر ' + a.selector + ' لا يطابق المطلوب (' + expectedVal + ')'));
          break;
        }
      }
      passed++;
    }
  } catch (e) {
    failedMessage = e && e.message ? e.message : String(e);
  }
  parent.postMessage({ type: 'HC_HTML_TEST_RESULT', runId: runId, passed: passed, total: assertions.length, failedMessage: failedMessage }, '*');
})();
</script>
</body>
</html>`;
}

class HtmlCssSandboxRunner implements CodeRunner {
  run(
    code: string,
    tests: CodeTestCase[],
    _stdin?: string,
    timeoutMs = 3000,
    _options?: RunnerRunOptions,
  ): Promise<RunnerResult> {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const allAssertions: DomAssertion[] = [];
    for (const t of tests || []) {
      if (Array.isArray(t.domAssertions)) {
        allAssertions.push(...t.domAssertions);
      }
    }

    if (allAssertions.length === 0) {
      return Promise.resolve({
        passed: true,
        ok: true,
        stdout: isEn ? 'Live preview updated.' : 'تم تحديث المعاينة الحية بنجاح.',
        stderr: '',
        timedOut: false,
        passedTests: 1,
        totalTests: 0,
        renderedHtml: code,
      });
    }

    const runId = `hc_html_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    return new Promise<RunnerResult>((resolve) => {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.style.position = 'fixed';
      iframe.style.left = '-9999px';
      iframe.style.width = '1024px';
      iframe.style.height = '768px';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';

      let settled = false;

      const cleanup = () => {
        window.removeEventListener('message', onMsg);
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({
          passed: false,
          ok: false,
          stdout: '',
          stderr: isEn
            ? 'HTML/CSS inspection timed out.'
            : 'انتهت مهلة فحص صفحة HTML/CSS.',
          timedOut: true,
          passedTests: 0,
          totalTests: allAssertions.length,
          renderedHtml: code,
        });
      }, timeoutMs);

      const onMsg = (ev: MessageEvent) => {
        const data = ev.data;
        if (!data || data.type !== 'HC_HTML_TEST_RESULT' || data.runId !== runId || settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        cleanup();

        const passedAll = data.passed === data.total;
        resolve({
          passed: passedAll,
          ok: passedAll,
          stdout: passedAll
            ? isEn
              ? `Passed all DOM & CSS checks (${data.passed}/${data.total}).`
              : `اجتاز جميع فحوصات DOM و CSS (${data.passed}/${data.total}).`
            : '',
          stderr: data.failedMessage || '',
          timedOut: false,
          passedTests: data.passed,
          totalTests: data.total,
          failedDescription: data.failedMessage || undefined,
          renderedHtml: code,
        });
      };

      window.addEventListener('message', onMsg);
      document.body.appendChild(iframe);
      iframe.srcdoc = buildSandboxedTestDoc(code, runId, allAssertions, isEn);
    });
  }
}

export const htmlCssRunner = new HtmlCssSandboxRunner();
