import {
  IcpcLang,
  IcpcPlacementQuestion,
  IcpcTrdSnippet,
} from '../../types/icpcAcademy';

export interface IcpcLanguageGuide {
  id: IcpcLang;
  nameAr: string;
  nameEn: string;
  recommended: boolean;
  badgeAr: string;
  badgeEn: string;
  speedNoteAr: string;
  speedNoteEn: string;
  fastIoNotesAr: string[];
  fastIoNotesEn: string[];
  templateCode: string;
}

export const ICPC_LANGUAGE_GUIDES: Record<IcpcLang, IcpcLanguageGuide> = {
  cpp: {
    id: 'cpp',
    nameAr: 'C++ (GCC 17/20)',
    nameEn: 'C++ (GCC 17/20)',
    recommended: true,
    badgeAr: 'موصى به للمسابقات',
    badgeEn: 'Recommended for ICPC',
    speedNoteAr:
      'اللغة الأساسية لأكثر من 85% من فرق ICPC وECPC — أسرع تنفيذ (~10^8 عملية/ثانية) ومكتبة STL جاهزة للخوارزميات.',
    speedNoteEn:
      'Standard language for >85% of ICPC/ECPC teams — fastest execution (~10^8 ops/sec) with STL containers.',
    fastIoNotesAr: [
      'أضف ios::sync_with_stdio(false); cin.tie(nullptr); في بداية main().',
      'استخدم "\\n" دائماً بدل endl لأن endl يفرغ المخزن كل سطر.',
      'استخدم long long لأي مجموع أو ضرب قد يتجاوز 2 × 10^9.',
    ],
    fastIoNotesEn: [
      'Put ios::sync_with_stdio(false); cin.tie(nullptr); at the top of main().',
      'Always print "\\n" instead of endl to avoid per-line buffer flushes.',
      'Use long long for sums or products that may exceed 2e9.',
    ],
    templateCode: `#include <bits/stdc++.h>
using namespace std;

using ll = long long;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // Solve here
    return 0;
}
`,
  },
  java: {
    id: 'java',
    nameAr: 'Java (OpenJDK 17+)',
    nameEn: 'Java (OpenJDK 17+)',
    recommended: false,
    badgeAr: 'مدعوم رسمياً في ICPC',
    badgeEn: 'Official ICPC Language',
    speedNoteAr:
      'خيار قوي وموثوق في ICPC مع BigInteger جاهزة. تجنّب Scanner مع المدخلات الكبيرة واستخدم BufferedReader + StringTokenizer.',
    speedNoteEn:
      'Officially supported in ICPC with built-in BigInteger. Avoid Scanner on large inputs; use BufferedReader + StringTokenizer.',
    fastIoNotesAr: [
      'Scanner بطيء جداً على 10^5 مدخل — استبدله بـ BufferedReader + StringTokenizer.',
      'استخدم StringBuilder لتجميع المخرجات ثم اطبعه مرة واحدة بـ System.out.print.',
      'في الخوارزميات العودية العميقة (DFS) انتبه لعمق الـ Stack في Java.',
    ],
    fastIoNotesEn: [
      'Scanner TLEs on 10^5 tokens — always use BufferedReader + StringTokenizer.',
      'Batch output into a StringBuilder before calling System.out.print.',
      'Watch recursion depth limits on deep DFS trees in Java.',
    ],
    templateCode: `import java.io.*;
import java.util.*;

public class Main {
    static class FastScanner {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        StringTokenizer st;
        String next() throws IOException {
            while (st == null || !st.hasMoreTokens()) {
                String line = br.readLine();
                if (line == null) return null;
                st = new StringTokenizer(line);
            }
            return st.nextToken();
        }
        long nextLong() throws IOException { return Long.parseLong(next()); }
        int nextInt() throws IOException { return Integer.parseInt(next()); }
    }

    public static void main(String[] args) throws Exception {
        FastScanner fs = new FastScanner();
        StringBuilder out = new StringBuilder();
        // Solve here
        System.out.print(out.toString());
    }
}
`,
  },
  python: {
    id: 'python',
    nameAr: 'Python 3 / PyPy',
    nameEn: 'Python 3 / PyPy',
    recommended: false,
    badgeAr: 'تدرّب محلياً · أبطأ في التوقيت',
    badgeEn: 'Local Practice · Slower Runtime',
    speedNoteAr:
      'تنويه صريح: Python أبطأ بنحو 5 إلى 15 مرة من C++، وبعض مسائل المسابقات الحقيقية بحد زمني ضيق تتطلب سرعة C++ أو Java.',
    speedNoteEn:
      'Honest note: Python runs 5–15x slower than C++. Some tight-time-limit contest problems require C++ or Java speed.',
    fastIoNotesAr: [
      'اقرأ كل المدخلات دفعة واحدة عبر data = sys.stdin.buffer.read().split().',
      'تجنّب دمج النصوص داخل حلقات — استخدم قائمة ثم "\\n".join(out).',
      'في المسابقات الرسمية والاختبارات الموقوتة يُنصح بالتحويل لـ C++ في المسائل الثقيلة.',
    ],
    fastIoNotesEn: [
      'Read all tokens at once with data = sys.stdin.buffer.read().split().',
      'Collect output strings in a list and print "\\n".join(out) once.',
      'Switch to C++ or Java for heavy loops (10^6+ iterations) in timed contests.',
    ],
    templateCode: `import sys

def solve() -> None:
    data = sys.stdin.buffer.read().split()
    if not data:
        return
    # Parse tokens from data using an iterator or index

if __name__ == "__main__":
    solve()
`,
  },
};

export const ICPC_PLACEMENT_QUESTIONS: IcpcPlacementQuestion[] = [
  {
    id: 'plc_f1',
    category: 'fluency',
    difficulty: 1,
    promptAr: 'في C++، لماذا نضيف `cin.tie(nullptr);` عند قراءة 200,000 سطر من المدخلات؟',
    promptEn: 'In C++, why do we add `cin.tie(nullptr);` when reading 200,000 lines?',
    optionsAr: [
      'لتجنب تفريغ cout تلقائياً قبل كل عملية قراءة cin',
      'لزيادة مساحة الذاكرة إلى 1GB',
      'لتحويل cin إلى قراءة ملفات JSON',
    ],
    optionsEn: [
      'To avoid flushing cout automatically before every cin read',
      'To expand heap memory to 1GB',
      'To parse JSON streams automatically',
    ],
    correctIndex: 0,
    explanationAr: 'فك ارتباط cin و cout يمنع عمليات flush المتكررة ويجعل I/O سريعاً جداً.',
    explanationEn: 'Untying cin from cout eliminates forced buffer flushes on interactive reads.',
  },
  {
    id: 'plc_f2',
    category: 'fluency',
    difficulty: 1,
    promptAr: 'ما ناتج الكود التالي على مدخل `a = 100000, b = 100000`؟',
    promptEn: 'What can happen with the snippet below when `a = 100000, b = 100000` in 32-bit C++?',
    code: `int a = 100000, b = 100000;\nlong long ans = a * b;`,
    optionsAr: [
      'يحدث Integer Overflow أثناء ضرب int * int قبل التخزين في ans',
      'الناتج يكون 10^10 دائماً بدون مشكلة',
      'يرفض المترجم العمل',
    ],
    optionsEn: [
      'Integer overflow happens during int * int before assigning to ans',
      'Always produces 10^10 safely',
      'Compilation fails',
    ],
    correctIndex: 0,
    explanationAr: 'الضرب يحدث أولاً بنوع int ثم يُحفظ في long long؛ يجب كتابة 1LL * a * b.',
    explanationEn: 'Multiplication evaluates in 32-bit int before promotion; write 1LL * a * b.',
  },
  {
    id: 'plc_c1',
    category: 'complexity',
    difficulty: 2,
    promptAr: 'إذا كان N = 10^5 والحد الزمني 1.0 ثانية في C++، أي خوارزمية تمر غالباً؟',
    promptEn: 'If N = 10^5 and Time Limit is 1.0s in C++, which complexity safely passes?',
    optionsAr: ['O(N log N)', 'O(N^2)', 'O(2^N)'],
    optionsEn: ['O(N log N)', 'O(N^2)', 'O(2^N)'],
    correctIndex: 0,
    explanationAr: 'N log N ≈ 1.7×10^6 عملية تحت سقف ~10^8 عملية في الثانية.',
    explanationEn: 'N log N is ~1.7e6 operations, well within the ~10^8 ops/sec budget.',
  },
  {
    id: 'plc_c2',
    category: 'complexity',
    difficulty: 2,
    promptAr: 'ما هو التعقيد الزمني لخوارزمية البحث الثنائي على الإجابة (Binary Search on Answer) لنطاق [1, 10^9] مع دالة تحقق O(N)؟',
    promptEn: 'What is the time complexity of Binary Search on Answer over [1, 10^9] with an O(N) check?',
    optionsAr: ['O(N log(10^9)) ≈ 30·N', 'O(N · 10^9)', 'O(log N)'],
    optionsEn: ['O(N log(10^9)) ≈ 30·N', 'O(N · 10^9)', 'O(log N)'],
    correctIndex: 0,
    explanationAr: 'عدد خطوات البحث الثنائي log2(10^9) ≈ 30 خطوة، كل خطوة تكلفتها O(N).',
    explanationEn: 'Binary search takes ~30 iterations, each calling the O(N) check predicate.',
  },
  {
    id: 'plc_c3',
    category: 'complexity',
    difficulty: 3,
    promptAr: 'لديك N <= 500 رأس في رسم بياني موجه بأوزان سالبة (بدون دورات سالبة) وتريد أقصر مسار بين كل زوج (u, v). ما الأنسب؟',
    promptEn: 'With N <= 500 vertices, negative edge weights (no negative cycles), and all-pairs shortest path queries, which algorithm fits best?',
    optionsAr: ['Floyd-Warshall O(N^3)', 'BFS O(N+M)', 'DSU'],
    optionsEn: ['Floyd-Warshall O(N^3)', 'BFS O(N+M)', 'DSU'],
    correctIndex: 0,
    explanationAr: '500^3 = 1.25×10^8 عملية بسيطة، وFloyd-Warshall يعالج الأوزان السالبة لكل الأزواج.',
    explanationEn: '500^3 ≈ 1.25e8 simple ops, and Floyd-Warshall handles negative edges for all pairs.',
  },
  {
    id: 'plc_ds1',
    category: 'ds',
    difficulty: 2,
    promptAr: 'ما بنية البيانات المثلى للإجابة عن Q استعلام (هل الرأسان u و v في نفس المكون؟) مع دمج مكونات بالتدريج؟',
    promptEn: 'Which data structure maintains dynamic connected components under edge additions + same-component queries in near-O(1)?',
    optionsAr: ['Disjoint Set Union (DSU) مع Path Compression', 'Stack', 'Queue'],
    optionsEn: ['Disjoint Set Union (DSU) with Path Compression', 'Stack', 'Queue'],
    correctIndex: 0,
    explanationAr: 'DSU يدعم union و find في تعقيد شبه ثابت O(α(N)).',
    explanationEn: 'DSU supports union/find in amortized inverse-Ackermann O(α(N)) time.',
  },
  {
    id: 'plc_ds2',
    category: 'ds',
    difficulty: 3,
    promptAr: 'في شجرة ذات أوزان موجبة، إذا أردنا حساب أقصر مسار من المصدر 1 في رسم بياني موزون غير سالب:',
    promptEn: 'To compute single-source shortest paths on a sparse graph with non-negative weights (N, M <= 2×10^5):',
    optionsAr: ['Dijkstra باستخدام Min-Priority Queue في O(M log N)', 'DFS عادي', 'Bellman-Ford O(NM)'],
    optionsEn: ['Dijkstra with a Min-Heap in O(M log N)', 'Plain DFS', 'Bellman-Ford O(NM)'],
    correctIndex: 0,
    explanationAr: 'Dijkstra مع Priority Queue يحل الشبكات الكبيرة للأوزان غير السالبة في O(M log N).',
    explanationEn: 'Heap-based Dijkstra runs in O(M log N) when all edge weights are non-negative.',
  },
  {
    id: 'plc_ds3',
    category: 'ds',
    difficulty: 4,
    promptAr: 'في مسابقة ICPC ذات عقوبة 20 دقيقة: فريق حل 3 مسائل في الدقائق 20 و 45 و 90، وكان لديه محاولتان خاطئتان على المسألة الثانية و3 محاولات خاطئة على مسألة رابعة لم يحلها. كم مجموع الـ Penalty؟',
    promptEn: 'In ICPC 20-min penalty rules: a team solved 3 problems at minutes 20, 45, 90, with 2 prior WAs on problem 2, and 3 WAs on an unsolved problem 4. Total penalty?',
    optionsAr: ['195', '255', '155'],
    optionsEn: ['195', '255', '155'],
    correctIndex: 0,
    explanationAr: '(20 + 45 + 90) + 2×20 = 155 + 40 = 195. المسألة غير المحلولة لا تضيف أي عقوبة!',
    explanationEn: '(20 + 45 + 90) + 2×20 = 195. Unsolved problems add 0 penalty minutes!',
  },
  {
    id: 'plc_io1',
    category: 'io_problem',
    difficulty: 2,
    promptAr: 'تحدي I/O (1): اقرأ عدداً N يليه N أرقام صحيحة، واطبع أكبر مجموع لزوج من عنصرين مختلفين، أو اطبع مجموع العنصرين مباشرة (أكبر رقمين في المصفوفة).',
    promptEn: 'I/O Problem (1): Read integer N followed by N integers (2 <= N <= 10^5), and print the sum of the two largest elements.',
    ioProblem: {
      samples: [
        { stdin: '5\n3 9 1 7 4', expectedStdout: '16' },
        { stdin: '2\n-5 10', expectedStdout: '5' },
      ],
      starterPython: `import sys\ndata = list(map(int, sys.stdin.buffer.read().split()))\nn = data[0]\narr = data[1:1+n]\n# اطبع مجموع أكبر عنصرين\n`,
      expectedOutputs: ['16', '5'],
    },
    explanationAr: 'يكفي تتبع أكبر رقمين max1, max2 في مرور واحد O(N) بدون حتى فرز المصفوفة.',
    explanationEn: 'Track top two values max1, max2 in a single O(N) pass.',
  },
  {
    id: 'plc_io2',
    category: 'io_problem',
    difficulty: 3,
    promptAr: 'تحدي I/O (2): اقرأ N و Q، ثم N أرقام، ثم Q استعلامات (L, R بترقيم يبدأ من 1). اطبع مجموع المقطع من L إلى R لكل استعلام.',
    promptEn: 'I/O Problem (2): Read N, Q, then N integers, then Q pairs (1-indexed L, R). Output the sum of elements in [L, R] for each query.',
    ioProblem: {
      samples: [
        { stdin: '5 2\n2 4 6 8 10\n1 3\n2 5', expectedStdout: '12\n28' },
      ],
      starterPython: `import sys\ndata = list(map(int, sys.stdin.buffer.read().split()))\nn, q = data[0], data[1]\narr = data[2:2+n]\n# استخدم Prefix Sum للإجابة عن الاستعلامات\n`,
      expectedOutputs: ['12\n28'],
    },
    explanationAr: 'ابنِ مصفوفة pref[i] = pref[i-1] + arr[i-1] ثم أجب عن كل استعلام بـ pref[R] - pref[L-1].',
    explanationEn: 'Precompute prefix sums pref[] so each [L, R] query answers in O(1) via pref[R] - pref[L-1].',
  },
];

export const DEFAULT_TRD_SNIPPETS: IcpcTrdSnippet[] = [
  {
    id: 'trd_fast_io',
    category: 'Template & I/O',
    title: 'Fast I/O C++17 Base',
    language: 'cpp',
    complexity: 'O(1) setup',
    notes: 'Include at top of every contest file; avoid endl.',
    code: `#include <bits/stdc++.h>
using namespace std;
using ll = long long;
int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    return 0;
}`,
  },
  {
    id: 'trd_mod_pow',
    category: 'Number Theory',
    title: 'Binary Exponentiation & Mod Inverse',
    language: 'cpp',
    complexity: 'O(log exp)',
    notes: 'Requires prime MOD (e.g. 1e9+7) for modInv.',
    code: `const long long MOD = 1000000007LL;
long long modPow(long long base, long long exp, long long mod = MOD) {
    long long res = 1 % mod;
    base %= mod;
    while (exp > 0) {
        if (exp & 1) res = (__int128)res * base % mod;
        base = (__int128)base * base % mod;
        exp >>= 1;
    }
    return res;
}
long long modInv(long long a) { return modPow(a, MOD - 2); }`,
  },
  {
    id: 'trd_dsu',
    category: 'Graphs & Trees',
    title: 'Disjoint Set Union (Path Compression + Size)',
    language: 'cpp',
    complexity: 'O(alpha(N)) per op',
    notes: 'Supports component count and Kruskal MST.',
    code: `struct DSU {
    vector<int> p, sz;
    int comps;
    DSU(int n) : p(n + 1), sz(n + 1, 1), comps(n) {
        iota(p.begin(), p.end(), 0);
    }
    int find(int x) { return p[x] == x ? x : p[x] = find(p[x]); }
    bool unite(int a, int b) {
        a = find(a); b = find(b);
        if (a == b) return false;
        if (sz[a] < sz[b]) swap(a, b);
        p[b] = a; sz[a] += sz[b]; comps--;
        return true;
    }
};`,
  },
  {
    id: 'trd_dijkstra',
    category: 'Graphs & Trees',
    title: 'Dijkstra Shortest Path (Non-Negative)',
    language: 'cpp',
    complexity: 'O(M log N)',
    notes: 'Use 64-bit INF = 4e18 to prevent overflow.',
    code: `vector<long long> dijkstra(int src, const vector<vector<pair<int, long long>>>& adj) {
    const long long INF = 4e18;
    vector<long long> dist(adj.size(), INF);
    priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<>> pq;
    dist[src] = 0; pq.push({0, src});
    while (!pq.empty()) {
        auto [d, u] = pq.top(); pq.pop();
        if (d != dist[u]) continue;
        for (auto [v, w] : adj[u]) {
            if (dist[u] + w < dist[v]) {
                dist[v] = dist[u] + w;
                pq.push({dist[v], v});
            }
        }
    }
    return dist;
}`,
  },
  {
    id: 'trd_fenwick',
    category: 'Data Structures',
    title: 'Fenwick Tree (BIT 1-indexed)',
    language: 'cpp',
    complexity: 'O(log N) update/query',
    notes: 'Supports prefix sum and binary lifting.',
    code: `struct Fenwick {
    int n; vector<long long> bit;
    Fenwick(int n) : n(n), bit(n + 1, 0) {}
    void add(int idx, long long val) {
        for (; idx <= n; idx += idx & -idx) bit[idx] += val;
    }
    long long sum(int idx) {
        long long res = 0;
        for (; idx > 0; idx -= idx & -idx) res += bit[idx];
        return res;
    }
    long long rangeSum(int l, int r) { return sum(r) - sum(l - 1); }
};`,
  },
  {
    id: 'trd_kmp',
    category: 'Strings',
    title: 'KMP Prefix Function (pi array)',
    language: 'cpp',
    complexity: 'O(N + M)',
    notes: 'Build pi on pattern + "#" + text to count occurrences.',
    code: `vector<int> prefixFunction(const string& s) {
    int n = (int)s.size();
    vector<int> pi(n, 0);
    for (int i = 1; i < n; i++) {
        int j = pi[i - 1];
        while (j > 0 && s[i] != s[j]) j = pi[j - 1];
        if (s[i] == s[j]) j++;
        pi[i] = j;
    }
    return pi;
}`,
  },
  {
    id: 'trd_stress',
    category: 'Debugging & Stress Testing',
    title: 'Bash Stress Test Loop',
    language: 'python',
    complexity: 'Infinite until diff',
    notes: 'Compares fast solution against naive brute force on random small inputs.',
    code: `#!/usr/bin/env bash
for ((i=1; ; i++)); do
    python3 gen.py $i > in.txt
    ./fast < in.txt > out_fast.txt
    ./brute < in.txt > out_brute.txt
    diff -w out_fast.txt out_brute.txt || { echo "Counterexample on test $i"; break; }
done`,
  },
];
