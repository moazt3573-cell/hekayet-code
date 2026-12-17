import { IcpcProblem } from '../types/academic';

export const ICPC_PROBLEMS: IcpcProblem[] = [
  {
    id: 'icpc_a_lab_pairs',
    code: 'A',
    title: 'أزواج معامل البرمجة',
    titleEn: 'Programming Lab Pairs',
    difficulty: 'easy',
    timeLimitMs: 3000,
    statementAr:
      'في معمل كلية الهندسة التكنولوجية، يدخل N طلاب ولكل طالب رقم تعريفي صحيح. نريد معرفة عدد أزواج الطلاب التي مجموع أرقامها يساوي K بالضبط (i < j).',
    statementEn:
      'In a technology university lab, N students arrive each with an integer badge ID. Count the number of pairs (i < j) whose IDs sum to exactly K.',
    inputFormatAr: 'السطر الأول يحتوي عددين N و K. السطر الثاني يحتوي N أرقام صحيحة مفصولة بمسافة.',
    inputFormatEn: 'First line: two integers N and K. Second line: N space-separated integers.',
    outputFormatAr: 'اطبع عدداً صحيحاً واحداً يمثل عدد الأزواج المطابقة.',
    outputFormatEn: 'Print a single integer: the count of valid pairs.',
    samples: [
      {
        stdin: '5 6\n1 5 7 -1 5',
        expectedStdout: '3',
        noteAr: '(1,5) مرتين و (7,-1) مرة واحدة',
        noteEn: '(1,5) twice and (7,-1) once',
      },
    ],
    hiddenTests: [
      { stdin: '4 10\n5 5 5 5', expectedStdout: '6' },
      { stdin: '4 3\n1 2 3 4', expectedStdout: '1' },
      { stdin: '3 100\n10 20 30', expectedStdout: '0' },
    ],
    starterCode: {
      python:
        'n, k = map(int, input().split())\narr = list(map(int, input().split()))\n# اطبع عدد الأزواج التي مجموعها k\n',
      javascript:
        'const tokens = (typeof input === "function" ? input() : "").trim().split(/\\s+/);\n// اقرأ المدخلات واطبع عدد الأزواج\n',
    },
    tags: ['Hash Map', 'Arrays'],
  },
  {
    id: 'icpc_b_bracket_audit',
    code: 'B',
    title: 'مدقق أقواس المترجم',
    titleEn: 'Compiler Bracket Audit',
    difficulty: 'easy',
    timeLimitMs: 3000,
    statementAr:
      'يقوم كوكو ببناء مترجم بسيط ويحتاج للتأكد من أن سلسلة الأقواس المكونة من () و [] و {} متوازنة تماماً.',
    statementEn:
      'Koko is building a lightweight parser and wants to verify whether a bracket string containing (), [], and {} is completely balanced.',
    inputFormatAr: 'سطر واحد يحتوي سلسلة نصية من الأقواس (بطول حتى 10000).',
    inputFormatEn: 'A single line containing a bracket string (length up to 10000).',
    outputFormatAr: 'اطبع YES إذا كانت متوازنة، أو NO خلاف ذلك.',
    outputFormatEn: 'Print YES if balanced, otherwise NO.',
    samples: [
      { stdin: '{[()]}', expectedStdout: 'YES' },
      { stdin: '([)]', expectedStdout: 'NO' },
    ],
    hiddenTests: [
      { stdin: '((()))[]{}', expectedStdout: 'YES' },
      { stdin: '((]', expectedStdout: 'NO' },
      { stdin: '}', expectedStdout: 'NO' },
    ],
    starterCode: {
      python: 's = input().strip()\n# تحقق باستخدام Stack واطبع YES أو NO\n',
      javascript: '// اقرأ السلسلة واطبع YES أو NO\n',
    },
    tags: ['Stack', 'Strings'],
  },
  {
    id: 'icpc_c_campus_buses',
    code: 'C',
    title: 'توزيع أتوبيسات الجامعة',
    titleEn: 'Campus Shuttle Capacity',
    difficulty: 'medium',
    timeLimitMs: 3500,
    statementAr:
      'لدينا N مجموعات طلابية تقف في الطابور بأحجام معينة، ونريد نقلهم في بالترتيب نفسه خلال K رحلة أتوبيس كحد أقصى. ما هي أقل سعة موحدة للأتوبيس تكفي لنقل الجميع دون تقسيم أي مجموعة؟',
    statementEn:
      'N student groups stand in line with given sizes and must board in order across at most K shuttle trips without splitting any group. Find the minimum shuttle capacity required.',
    inputFormatAr: 'السطر الأول: N و K. السطر الثاني: أحجام المجموعات الـ N.',
    inputFormatEn: 'First line: N and K. Second line: N positive integers representing group sizes.',
    outputFormatAr: 'أقل سعة ممكنة للأتوبيس.',
    outputFormatEn: 'The minimum feasible shuttle capacity.',
    samples: [
      { stdin: '5 3\n4 2 3 5 1', expectedStdout: '6' },
    ],
    hiddenTests: [
      { stdin: '4 2\n10 20 30 40', expectedStdout: '60' },
      { stdin: '3 3\n5 8 2', expectedStdout: '8' },
      { stdin: '6 1\n1 2 3 4 5 6', expectedStdout: '21' },
    ],
    starterCode: {
      python:
        'n, k = map(int, input().split())\ngroups = list(map(int, input().split()))\n# استخدم Binary Search on Answer\n',
      javascript: '// Binary Search on Answer\n',
    },
    tags: ['Binary Search', 'Greedy'],
  },
  {
    id: 'icpc_d_energy_grid',
    code: 'D',
    title: 'محطات الطاقة المتجددة',
    titleEn: 'Solar Grid Prefix Boost',
    difficulty: 'medium',
    timeLimitMs: 3500,
    statementAr:
      'في مشروع تخرج الطاقة الذكية، لدينا N محطات تنتج قيماً يومية (قد تكون سالبة بسبب الصيانة). أوجد أكبر مجموع متواصل من المحطات المتجاورة (Subarray غير فارغ).',
    statementEn:
      'In a smart-grid graduation project, N consecutive stations report net daily power (some negative due to maintenance). Find the maximum sum of any non-empty contiguous subarray.',
    inputFormatAr: 'السطر الأول: N. السطر الثاني: N أرقام صحيحة.',
    inputFormatEn: 'First line: N. Second line: N integers.',
    outputFormatAr: 'أكبر مجموع متواصل ممكن.',
    outputFormatEn: 'The maximum contiguous subarray sum.',
    samples: [
      { stdin: '6\n-2 4 -1 3 -5 2', expectedStdout: '6' },
    ],
    hiddenTests: [
      { stdin: '4\n-5 -2 -9 -3', expectedStdout: '-2' },
      { stdin: '5\n1 2 3 4 5', expectedStdout: '15' },
      { stdin: '7\n2 -1 2 3 4 -5 6', expectedStdout: '11' },
    ],
    starterCode: {
      python: 'n = int(input())\narr = list(map(int, input().split()))\n# Kadane algorithm\n',
      javascript: '// Kadane algorithm\n',
    },
    tags: ['DP', 'Prefix Sum'],
  },
  {
    id: 'icpc_e_network_hops',
    code: 'E',
    title: 'أقصر مسار في شبكة الحرم الجامعي',
    titleEn: 'Campus Network Hops',
    difficulty: 'hard',
    timeLimitMs: 4000,
    statementAr:
      'تربط M كابلات ألياف ضوئية بين N مبانٍ في الجامعة (غير موجهة، تكلفة كل كابل 1). احسب أقل عدد قفزات للوصول من المبنى 1 إلى المبنى N، أو اطبع -1 إذا تعذر الوصول.',
    statementEn:
      'M bidirectional fiber cables connect N campus buildings (each hop has unit cost 1). Find the minimum number of hops from building 1 to building N, or -1 if unreachable.',
    inputFormatAr: 'السطر الأول: N و M. ثم M أسطر كل منها يحتوي u و v.',
    inputFormatEn: 'First line: N and M. Next M lines: two integers u and v.',
    outputFormatAr: 'أقل عدد قفزات أو -1.',
    outputFormatEn: 'Minimum hops or -1.',
    samples: [
      { stdin: '4 4\n1 2\n2 3\n3 4\n1 3', expectedStdout: '2' },
    ],
    hiddenTests: [
      { stdin: '4 2\n1 2\n3 4', expectedStdout: '-1' },
      { stdin: '5 5\n1 2\n2 4\n1 3\n3 5\n4 5', expectedStdout: '2' },
      { stdin: '1 0', expectedStdout: '0' },
    ],
    starterCode: {
      python:
        'from collections import deque\nn, m = map(int, input().split())\nadj = [[] for _ in range(n + 1)]\nfor _ in range(m):\n    u, v = map(int, input().split())\n    adj[u].append(v)\n    adj[v].append(u)\n# استخدم BFS من 1 إلى n\n',
      javascript: '// استخدم BFS لحساب أقصر مسار من 1 إلى n\n',
    },
    tags: ['Graphs', 'BFS'],
  },
];

export const UPCOMING_ICPC_STYLE_EVENTS = [
  {
    id: 'evt_oct_tech',
    titleAr: 'تصفيات تدريب الخريف — جامعة 6 أكتوبر التكنولوجية (على نمط ICPC)',
    titleEn: 'Autumn Practice Qualifier — October Tech University (ICPC-Style)',
    date: '2026-12-22 18:00',
    durationMin: 180,
    locationAr: 'أونلاين على المنصة · فرق من 1 إلى 3 طلاب',
    locationEn: 'Online on Platform · Teams of 1–3 students',
  },
  {
    id: 'evt_cairo_warmup',
    titleAr: 'تحدي الخوارزميات الشتوي — الجامعات التكنولوجية المصرية (على نمط ICPC)',
    titleEn: 'Winter Algorithms Cup — Egypt Technological Universities (ICPC-Style)',
    date: '2027-01-10 17:00',
    durationMin: 300,
    locationAr: 'أونلاين · 5 مسائل خوارزميات متدرجة',
    locationEn: 'Online · 5 progressive algorithmic problems',
  },
];
