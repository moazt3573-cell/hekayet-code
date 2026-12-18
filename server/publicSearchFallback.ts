import type {
  SearchLang,
  WebSearchResult,
  YouTubeSearchResult,
} from './serpApiService.js';

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const ARABIC_TO_TECH_TERMS: Array<[RegExp, string]> = [
  [/البرمجة الديناميكية/g, 'dynamic programming'],
  [/البحث الثنائي/g, 'binary search'],
  [/قواعد البيانات/g, 'sql database'],
  [/تعقيد الوقت/g, 'time complexity big o'],
  [/المتغيرات/g, 'variables'],
  [/الحلقات|التكرار/g, 'loops'],
  [/الدوال|دالة/g, 'functions'],
  [/المصفوفات|مصفوفة/g, 'arrays'],
  [/القواميس|قواميس/g, 'dictionaries'],
  [/القوائم|قائمة/g, 'lists'],
  [/الجراف|الرسوم البيانية/g, 'graph bfs dfs'],
  [/الأشجار|شجرة/g, 'tree data structure'],
  [/بايثون/g, 'python'],
  [/جافاسكريبت|جافا سكريبت/g, 'javascript'],
  [/جافا/g, 'java'],
  [/سي بلس بلس|سي\+\+/g, 'c++'],
  [/خوارزمية|خوارزميات/g, 'algorithm'],
  [/استعلامات/g, 'sql query'],
  [/فرز|ترتيب/g, 'sorting algorithm'],
  [/مسابقات|تنافسية/g, 'competitive programming'],
];

const ARABIC_STOPWORDS = new Set([
  'شرح',
  'مقدمة',
  'أمثلة',
  'امثلة',
  'في',
  'من',
  'على',
  'عن',
  'إلى',
  'الى',
  'كيف',
  'ما',
  'هي',
  'هو',
  'متى',
  'نستخدم',
  'الفرق',
  'بين',
  'بالعربي',
  'بالعربية',
  'للمبتدئين',
  'خطوة',
  'بخطوة',
  'أنواعها',
  'انواعها',
  'كورس',
  'دروس',
  'درس',
  'نحسب',
  'مشكلة',
  'استخدام',
  'كل',
  'نوع',
]);

export function stripHtmlAndDecode(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSearchKeywordVariants(query: string): {
  arabicKeywords: string;
  pureArabicKeywords: string;
  englishKeywords: string;
} {
  const arabicWords = query
    .replace(/[؟?!.,،:;()[\]{}]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !ARABIC_STOPWORDS.has(w));

  const pureArabicWords = arabicWords.filter((w) => /[\u0600-\u06FF]/.test(w));
  const arabicKeywords = arabicWords.join(' ').trim() || query.trim();
  const pureArabicKeywords = pureArabicWords.join(' ').trim() || arabicKeywords;

  const asciiTokens = query.match(/[A-Za-z0-9_+#.-]+/g) ?? [];
  let translated = query;
  for (const [pattern, replacement] of ARABIC_TO_TECH_TERMS) {
    translated = translated.replace(pattern, ` ${replacement} `);
  }
  const translatedAscii = translated.match(/[A-Za-z0-9_+#.-]+/g) ?? [];

  const merged = Array.from(
    new Set([...translatedAscii, ...asciiTokens].map((t) => t.trim()).filter(Boolean)),
  );
  const englishKeywords = merged.join(' ').trim() || query.trim();

  return { arabicKeywords, pureArabicKeywords, englishKeywords };
}

async function fetchJsonWithTimeout<T>(url: string, headers?: Record<string, string>, timeoutMs = 7000): Promise<T | null> {
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'HekayetCode-Learning/1.0',
        ...headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

async function searchWikipedia(
  wikiLang: 'ar' | 'en',
  searchQuery: string,
  resultLang: SearchLang,
  maxItems = 4,
): Promise<WebSearchResult[]> {
  if (!searchQuery.trim()) return [];
  const url = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&list=search&format=json&utf8=1&srlimit=${maxItems}&srsearch=${encodeURIComponent(
    searchQuery,
  )}`;
  const data = await fetchJsonWithTimeout<{
    query?: { search?: Array<{ pageid?: number; title?: string; snippet?: string }> };
  }>(url);
  const items = data?.query?.search ?? [];
  const out: WebSearchResult[] = [];
  for (const item of items) {
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) continue;
    const articleUrl = sanitizeHttpUrl(
      `https://${wikiLang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    );
    if (!articleUrl) continue;
    out.push({
      id: `wp-${wikiLang}-${item.pageid ?? out.length + 1}`,
      title,
      url: articleUrl,
      displayUrl: `${wikiLang}.wikipedia.org`,
      source: wikiLang === 'ar' ? 'ويكيبيديا العربية' : 'Wikipedia',
      snippet: stripHtmlAndDecode(String(item.snippet || '')),
      position: out.length + 1,
      lang: resultLang,
    });
  }
  return out;
}

async function searchStackOverflow(
  searchQuery: string,
  resultLang: SearchLang,
  maxItems = 4,
): Promise<WebSearchResult[]> {
  if (!searchQuery.trim()) return [];
  const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&pagesize=${maxItems}&q=${encodeURIComponent(
    searchQuery,
  )}`;
  const data = await fetchJsonWithTimeout<{
    items?: Array<{
      question_id?: number;
      title?: string;
      link?: string;
      tags?: string[];
      score?: number;
      answer_count?: number;
    }>;
  }>(url);
  const items = data?.items ?? [];
  const out: WebSearchResult[] = [];
  for (const item of items) {
    const link = sanitizeHttpUrl(item.link);
    const title = stripHtmlAndDecode(String(item.title || ''));
    if (!link || !title) continue;
    const tags = Array.isArray(item.tags) ? item.tags.slice(0, 4).join(', ') : '';
    const statsParts: string[] = [];
    if (typeof item.score === 'number') statsParts.push(`Score: ${item.score}`);
    if (typeof item.answer_count === 'number') statsParts.push(`${item.answer_count} answers`);
    if (tags) statsParts.push(`Tags: ${tags}`);

    out.push({
      id: `so-${item.question_id ?? out.length + 1}`,
      title,
      url: link,
      displayUrl: 'stackoverflow.com',
      source: 'Stack Overflow',
      snippet: statsParts.join(' · ') || 'Developer Q&A discussion on Stack Overflow.',
      position: out.length + 1,
      lang: resultLang,
    });
  }
  return out;
}

async function searchMdnDocs(
  searchQuery: string,
  resultLang: SearchLang,
  maxItems = 3,
): Promise<WebSearchResult[]> {
  if (!searchQuery.trim()) return [];
  const url = `https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(
    searchQuery,
  )}&size=${maxItems}`;
  const data = await fetchJsonWithTimeout<{
    documents?: Array<{
      mdn_url?: string;
      title?: string;
      summary?: string;
    }>;
  }>(url);
  const docs = data?.documents ?? [];
  const out: WebSearchResult[] = [];
  for (const doc of docs) {
    const title = stripHtmlAndDecode(String(doc.title || ''));
    const path = typeof doc.mdn_url === 'string' ? doc.mdn_url : '';
    const fullUrl = sanitizeHttpUrl(`https://developer.mozilla.org${path}`);
    if (!title || !fullUrl) continue;
    out.push({
      id: `mdn-${out.length + 1}-${Buffer.from(fullUrl).toString('base64url').slice(0, 8)}`,
      title,
      url: fullUrl,
      displayUrl: 'developer.mozilla.org',
      source: 'MDN Web Docs',
      snippet: stripHtmlAndDecode(String(doc.summary || '')),
      position: out.length + 1,
      lang: resultLang,
    });
  }
  return out;
}

async function searchGitHubRepos(
  searchQuery: string,
  resultLang: SearchLang,
  maxItems = 3,
): Promise<WebSearchResult[]> {
  if (!searchQuery.trim()) return [];
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(
    searchQuery,
  )}&sort=stars&per_page=${maxItems}`;
  const data = await fetchJsonWithTimeout<{
    items?: Array<{
      id?: number;
      full_name?: string;
      html_url?: string;
      description?: string | null;
      stargazers_count?: number;
      language?: string | null;
    }>;
  }>(url, { Accept: 'application/vnd.github+json' });
  const items = data?.items ?? [];
  const out: WebSearchResult[] = [];
  for (const repo of items) {
    const fullUrl = sanitizeHttpUrl(repo.html_url);
    const title = typeof repo.full_name === 'string' ? repo.full_name.trim() : '';
    if (!fullUrl || !title) continue;
    const meta: string[] = [];
    if (repo.language) meta.push(repo.language);
    if (typeof repo.stargazers_count === 'number') {
      meta.push(`★ ${repo.stargazers_count.toLocaleString('en-US')}`);
    }
    const desc = repo.description ? stripHtmlAndDecode(repo.description) : '';
    out.push({
      id: `gh-${repo.id ?? out.length + 1}`,
      title,
      url: fullUrl,
      displayUrl: 'github.com',
      source: 'GitHub',
      snippet: [desc, meta.join(' · ')].filter(Boolean).join(' — '),
      position: out.length + 1,
      lang: resultLang,
    });
  }
  return out;
}

export async function searchPublicWeb(
  query: string,
  lang: SearchLang,
  limit = 6,
): Promise<WebSearchResult[]> {
  const { pureArabicKeywords, englishKeywords } = buildSearchKeywordVariants(query);
  const hasArabic = /[\u0600-\u06FF]/.test(query);
  const includeArabicWiki = lang === 'ar' || lang === 'both' || hasArabic;

  const [arWiki, soResults, enWiki, mdnResults, ghResults] = await Promise.all([
    includeArabicWiki ? searchWikipedia('ar', pureArabicKeywords, lang, 3) : Promise.resolve([]),
    searchStackOverflow(englishKeywords, lang, 4),
    searchWikipedia('en', englishKeywords, lang, 3),
    searchMdnDocs(englishKeywords, lang, 3),
    searchGitHubRepos(englishKeywords, lang, 3),
  ]);

  const buckets =
    lang === 'ar'
      ? [mdnResults, soResults, arWiki, enWiki, ghResults]
      : [mdnResults, soResults, enWiki, ghResults, arWiki];

  const merged: WebSearchResult[] = [];
  const seenUrls = new Set<string>();
  const maxLen = Math.max(1, limit);

  let round = 0;
  while (merged.length < maxLen && round < 5) {
    let addedInRound = false;
    for (const bucket of buckets) {
      const item = bucket[round];
      if (!item) continue;
      addedInRound = true;
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      merged.push({ ...item, position: merged.length + 1 });
      if (merged.length >= maxLen) break;
    }
    if (!addedInRound) break;
    round += 1;
  }

  return merged;
}

function extractRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string'
        ? String((r as Record<string, unknown>).text)
        : ''))
      .join('')
      .trim();
  }
  return '';
}

function collectVideoRenderers(node: unknown, out: Array<Record<string, unknown>>, depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 24 || out.length >= 25) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectVideoRenderers(item, out, depth + 1);
      if (out.length >= 25) return;
    }
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    out.push(obj.videoRenderer as Record<string, unknown>);
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, out, depth + 1);
      if (out.length >= 25) return;
    }
  }
}

function extractYtInitialDataJson(html: string): unknown | null {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = '];
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx < 0) continue;
    const jsonStart = html.indexOf('{', idx + marker.length);
    if (jsonStart < 0) continue;
    const endMarker = html.indexOf(';</script>', jsonStart);
    if (endMarker > jsonStart) {
      try {
        return JSON.parse(html.slice(jsonStart, endMarker));
      } catch {
        // try balanced brace scan fallback below
      }
    }
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = jsonStart; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(jsonStart, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

async function fetchYouTubeVideosOnce(
  searchQuery: string,
  lang: SearchLang,
  limit: number,
): Promise<YouTubeSearchResult[]> {
  const hl = lang === 'ar' ? 'ar' : 'en';
  const gl = lang === 'ar' ? 'EG' : 'US';
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    searchQuery,
  )}&hl=${hl}&gl=${gl}`;

  let html = '';
  try {
    const resp = await fetch(searchUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': lang === 'ar' ? 'ar,en-US;q=0.9' : 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!resp.ok) return [];
    html = await resp.text();
  } catch {
    return [];
  }

  const parsed = extractYtInitialDataJson(html);
  if (!parsed) return [];

  const renderers: Array<Record<string, unknown>> = [];
  collectVideoRenderers(parsed, renderers);

  const results: YouTubeSearchResult[] = [];
  const seenUrls = new Set<string>();

  for (const vr of renderers) {
    if (results.length >= limit) break;
    const videoId = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
    const title = extractRunsText(vr.title);
    if (!videoId || !title) continue;

    const videoUrl = sanitizeHttpUrl(`https://www.youtube.com/watch?v=${videoId}`);
    if (!videoUrl || seenUrls.has(videoUrl)) continue;
    seenUrls.add(videoUrl);

    const channelName =
      extractRunsText(vr.ownerText) || extractRunsText(vr.longBylineText) || 'YouTube';
    const duration = extractRunsText(vr.lengthText);
    const views =
      extractRunsText(vr.shortViewCountText) || extractRunsText(vr.viewCountText);
    const publishedDate = extractRunsText(vr.publishedTimeText);

    let description = '';
    if (Array.isArray(vr.detailedMetadataSnippets)) {
      const firstSnippet = vr.detailedMetadataSnippets[0] as Record<string, unknown> | undefined;
      if (firstSnippet?.snippetText) {
        description = extractRunsText(firstSnippet.snippetText);
      }
    }

    let thumbnailUrl: string | null = null;
    const thumbObj = vr.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined;
    const thumbs = Array.isArray(thumbObj?.thumbnails) ? thumbObj.thumbnails : [];
    for (let idx = thumbs.length - 1; idx >= 0; idx--) {
      const candidate = sanitizeHttpUrl(thumbs[idx]?.url);
      if (candidate) {
        thumbnailUrl = candidate;
        break;
      }
    }
    if (!thumbnailUrl) {
      thumbnailUrl = sanitizeHttpUrl(`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`);
    }

    results.push({
      id: `yt-${results.length + 1}-${videoId}`,
      title,
      url: videoUrl,
      channelName,
      duration,
      views,
      publishedDate,
      thumbnailUrl,
      description,
      lang,
    });
  }

  return results;
}

export async function searchPublicYouTube(
  query: string,
  lang: SearchLang,
  limit = 6,
): Promise<YouTubeSearchResult[]> {
  const primary = await fetchYouTubeVideosOnce(query, lang, limit);
  if (primary.length > 0) return primary;

  const { englishKeywords } = buildSearchKeywordVariants(query);
  if (englishKeywords && englishKeywords.toLowerCase() !== query.trim().toLowerCase()) {
    return fetchYouTubeVideosOnce(englishKeywords, lang, limit);
  }
  return primary;
}
