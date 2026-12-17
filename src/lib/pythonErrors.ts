export interface FriendlyPythonError {
  errorType: string;
  titleAr: string;
  explanationAr: string;
  titleEn?: string;
  explanationEn?: string;
  lineNumber: number | null;
  rawTraceback: string;
}

export function translatePythonError(traceback: string): FriendlyPythonError {
  const lines = traceback.trim().split('\n');
  const lastLine = lines[lines.length - 1] ?? '';

  // Find line number from <string> frame if present
  let lineNumber: number | null = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const match = lines[i].match(/File "<string>", line (\d+)/);
    if (match) {
      lineNumber = Number(match[1]);
      break;
    }
  }

  const lineNoteAr = lineNumber ? ` في السطر ${lineNumber}` : '';
  const lineNoteEn = lineNumber ? ` on line ${lineNumber}` : '';

  if (lastLine.startsWith('SyntaxError')) {
    return {
      errorType: 'SyntaxError',
      titleAr: `خطأ في كتابة الكود (SyntaxError)${lineNoteAr}`,
      explanationAr:
        'في غلطة في قواعد الكتابة: تأكد إن كل قوس اتفتح اتقفل، وإن علامات التنصيص متطابقة، وإن في نقطتين : في آخر سطور if أو else.',
      titleEn: `Syntax Error${lineNoteEn}`,
      explanationEn:
        'There is a grammar mistake in your code: check that every opened parenthesis/quote is closed, and that colons (:) appear at the end of if/else/for/def lines.',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  if (lastLine.startsWith('IndentationError')) {
    return {
      errorType: 'IndentationError',
      titleAr: `خطأ في المسافات البادئة (IndentationError)${lineNoteAr}`,
      explanationAr:
        'بايثون بتعتمد على المسافات! أي سطر جوه if أو else لازم يتزاح 4 مسافات لليمين، والسطور اللي في نفس المستوى لازم تبدأ من نفس العمود.',
      titleEn: `Indentation Error${lineNoteEn}`,
      explanationEn:
        'Python relies on indentation! Lines inside blocks like if, else, for, or def must be indented consistently (usually 4 spaces).',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  if (lastLine.startsWith('NameError')) {
    const nameMatch = lastLine.match(/name '([^']+)' is not defined/);
    const missingName = nameMatch ? nameMatch[1] : '';
    return {
      errorType: 'NameError',
      titleAr: `اسم غير معروف (NameError)${lineNoteAr}`,
      explanationAr: missingName
        ? `بايثون مش عارف الكلمة "${missingName}". لو ده نص عادي حطه بين علامات تنصيص ""، ولو اسم متغير أو دالة زي print اتأكد من الحروف الصغيرة والتهجئة.`
        : 'بايثون مش عارف أحد الأسماء المستخدمة. تأكد إن النص محطوط بين علامات تنصيص أو إن المتغير متعرف قبل استخدامه.',
      titleEn: `Unknown Name (NameError)${lineNoteEn}`,
      explanationEn: missingName
        ? `Python does not recognize "${missingName}". If it is plain text, wrap it in quotes "". If it is a variable or function like print, check spelling and capitalization.`
        : 'Python cannot find one of the names used. Make sure text is wrapped in quotes or the variable is defined before use.',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  if (lastLine.startsWith('TypeError')) {
    return {
      errorType: 'TypeError',
      titleAr: `عدم توافق الأنواع (TypeError)${lineNoteAr}`,
      explanationAr:
        'حاولت تخلط نوعين مختلفين (مثلاً جمع نص str مع رقم int، أو استدعاء دالة بطريقة غير مناسبة). استخدم int() أو float() أو str() للتحويل أو f-strings!',
      titleEn: `Type Mismatch (TypeError)${lineNoteEn}`,
      explanationEn:
        'You combined incompatible types (like adding a string and an integer, or calling a function incorrectly). Use int(), float(), str(), or f-strings!',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  if (lastLine.startsWith('ValueError')) {
    return {
      errorType: 'ValueError',
      titleAr: `قيمة غير صالحة (ValueError)${lineNoteAr}`,
      explanationAr:
        'القيمة اللي اتحولت مش مناسبة للنوع ده (مثلاً محاولة تحويل كلام حروف زي "abc" لرقم بـ int()). تأكد من المدخلات.',
      titleEn: `Invalid Value (ValueError)${lineNoteEn}`,
      explanationEn:
        'The value provided cannot be converted or used this way (for example, passing letters like "abc" into int()). Check your input values.',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  if (lastLine.startsWith('ZeroDivisionError')) {
    return {
      errorType: 'ZeroDivisionError',
      titleAr: `القسمة على صفر غير مسموحة${lineNoteAr}`,
      explanationAr: 'حاولت تقسم على 0 وده مستحيل رياضياً. راجع قيمة المقام قبل القسمة.',
      titleEn: `Division by Zero${lineNoteEn}`,
      explanationEn: 'You attempted to divide by 0, which is undefined. Check the denominator before dividing.',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  if (lastLine.startsWith('EOFError')) {
    return {
      errorType: 'EOFError',
      titleAr: `نقص في المدخلات (EOFError)${lineNoteAr}`,
      explanationAr:
        'البرنامج طلب إدخالاً عبر input() أكثر من عدد السطور المتوفرة في المدخلات.',
      titleEn: `Missing Input (EOFError)${lineNoteEn}`,
      explanationEn: 'Your program called input() more times than there are lines in the provided input.',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  if (lastLine.startsWith('AssertionError')) {
    return {
      errorType: 'AssertionError',
      titleAr: 'النتيجة مش مطابقة للمطلوب في الاختبار',
      explanationAr: 'الكود اشتغل من غير أخطاء نحوية، لكن القيمة أو المخرجات مش مطابقة لشرط الاختبار.',
      titleEn: 'Test Assertion Failed',
      explanationEn: 'Your code ran without syntax errors, but the output or value did not match the expected test.',
      lineNumber,
      rawTraceback: traceback,
    };
  }

  return {
    errorType: lastLine.split(':')[0] || 'Error',
    titleAr: `حدث خطأ أثناء التشغيل${lineNoteAr}`,
    explanationAr: 'راجع التفاصيل في التقرير أسفله لمعرفة السطر والسبب الدقيق.',
    titleEn: `Runtime Error${lineNoteEn}`,
    explanationEn: 'Check the technical details below to see the exact line and reason.',
    lineNumber,
    rawTraceback: traceback,
  };
}
