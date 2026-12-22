import {
  DEFAULT_QUIZ_QUESTIONS,
  QUIZ_TOTAL_COUNT,
  QuizQuestion,
  QuizQuestionType,
  sanitizeQuizQuestions,
} from './quizData';

const SHEET_CONFIG_STORAGE_KEY = 'tumble_royale_quiz_sheet_config_v1';

export interface SavedGoogleSheetConfig {
  url: string;
  sheetName: string;
  lastSyncedAt?: string;
}

export interface GoogleSheetSyncResult {
  questions: QuizQuestion[];
  parsedCount: number;
  warnings: string[];
}

export interface ParsedSheetTarget {
  fetchUrls: string[];
  spreadsheetId?: string;
}

export function loadSavedGoogleSheetConfig(): SavedGoogleSheetConfig {
  try {
    const raw = window.localStorage.getItem(SHEET_CONFIG_STORAGE_KEY);
    if (!raw) return { url: '', sheetName: '' };
    const parsed = JSON.parse(raw) as Partial<SavedGoogleSheetConfig>;
    return {
      url: typeof parsed.url === 'string' ? parsed.url : '',
      sheetName: typeof parsed.sheetName === 'string' ? parsed.sheetName : '',
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return { url: '', sheetName: '' };
  }
}

export function saveGoogleSheetConfig(config: SavedGoogleSheetConfig): void {
  try {
    window.localStorage.setItem(SHEET_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors in restricted iframe environments
  }
}

export function resolveGoogleSheetFetchUrls(
  rawInput: string,
  sheetName?: string
): ParsedSheetTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const cleanSheetName = sheetName?.trim() || '';

  // Case 1: Published-to-web URL (docs.google.com/spreadsheets/d/e/2PACX-.../pub...)
  if (/^https:\/\/docs\.google\.com\/spreadsheets\/d\/e\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      parsed.pathname = parsed.pathname.replace(/\/pubhtml$/i, '/pub');
      parsed.searchParams.set('output', 'csv');
      return { fetchUrls: [parsed.toString()] };
    } catch {
      return null;
    }
  }

  // Case 2: Standard Google Sheets URL (/spreadsheets/d/{ID}/...)
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,})/);
  const rawIdOnly = /^[a-zA-Z0-9_-]{20,}$/.test(trimmed) ? trimmed : null;
  const spreadsheetId = idMatch?.[1] ?? rawIdOnly;
  if (!spreadsheetId) return null;

  let gid: string | undefined;
  const gidMatch = trimmed.match(/[?&#]gid=(\d+)/i);
  if (gidMatch?.[1]) {
    gid = gidMatch[1];
  }

  const urls: string[] = [];
  if (cleanSheetName) {
    urls.push(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
        cleanSheetName
      )}`
    );
  } else if (gid) {
    urls.push(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(
        gid
      )}`
    );
    urls.push(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${encodeURIComponent(
        gid
      )}`
    );
  } else {
    urls.push(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv`
    );
    urls.push(
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv`
    );
  }

  return { fetchUrls: urls, spreadsheetId };
}

/** RFC-4180 CSV parser supporting quoted fields, escaped quotes, and multiline cells */
export function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.length > 0));
}

interface ColumnMap {
  typeCol: number;
  promptCol: number;
  optCols: [number, number, number, number];
  answerCol: number;
  hasHeader: boolean;
}

function detectColumns(firstRow: string[]): ColumnMap {
  const norm = firstRow.map((h) => h.replace(/\s+/g, '').toLowerCase());
  const findCol = (keywords: string[]) =>
    norm.findIndex((h) => keywords.some((k) => h === k || h.includes(k)));

  const promptIdx = findCol(['문제', '질문', '문항', 'question', 'prompt']);
  const answerIdx = findCol(['정답', '답안', '답', 'answer']);

  if (promptIdx >= 0 && answerIdx >= 0) {
    const typeIdx = findCol(['유형', '형식', '구분', '타입', 'type']);
    const opt1 = findCol(['보기1', '선택지1', '선지1', '1번', 'option1', 'choice1']);
    const opt2 = findCol(['보기2', '선택지2', '선지2', '2번', 'option2', 'choice2']);
    const opt3 = findCol(['보기3', '선택지3', '선지3', '3번', 'option3', 'choice3']);
    const opt4 = findCol(['보기4', '선택지4', '선지4', '4번', 'option4', 'choice4']);

    const fallbackOptBase = promptIdx + 1;
    return {
      typeCol: typeIdx,
      promptCol: promptIdx,
      optCols: [
        opt1 >= 0 ? opt1 : fallbackOptBase,
        opt2 >= 0 ? opt2 : fallbackOptBase + 1,
        opt3 >= 0 ? opt3 : fallbackOptBase + 2,
        opt4 >= 0 ? opt4 : fallbackOptBase + 3,
      ],
      answerCol: answerIdx,
      hasHeader: true,
    };
  }

  // Positional fallback when no header row is present:
  // 8+ cols: [번호, 유형, 문제, 보기1, 보기2, 보기3, 보기4, 정답]
  if (firstRow.length >= 8) {
    return {
      typeCol: 1,
      promptCol: 2,
      optCols: [3, 4, 5, 6],
      answerCol: 7,
      hasHeader: false,
    };
  }
  // 7 cols: [유형, 문제, 보기1, 보기2, 보기3, 보기4, 정답]
  if (firstRow.length === 7) {
    return {
      typeCol: 0,
      promptCol: 1,
      optCols: [2, 3, 4, 5],
      answerCol: 6,
      hasHeader: false,
    };
  }
  // 6 cols: [문제, 보기1, 보기2, 보기3, 보기4, 정답]
  return {
    typeCol: -1,
    promptCol: 0,
    optCols: [1, 2, 3, 4],
    answerCol: 5,
    hasHeader: false,
  };
}

function parseMultipleChoiceAnswerIndex(rawAnswer: string, options: string[]): number {
  const trimmed = rawAnswer.trim();
  if (!trimmed) return 0;

  const circledMap: Record<string, number> = {
    '①': 0,
    '②': 1,
    '③': 2,
    '④': 3,
  };
  if (trimmed in circledMap) return circledMap[trimmed];

  const numMatch = trimmed.match(/^([1-4])\s*번?$/);
  if (numMatch) {
    return Number(numMatch[1]) - 1;
  }

  const normalizedAns = trimmed.replace(/\s+/g, '').toLowerCase();
  const exactOptionIdx = options.findIndex(
    (opt) => opt.replace(/\s+/g, '').toLowerCase() === normalizedAns
  );
  if (exactOptionIdx >= 0) return exactOptionIdx;

  return 0;
}

export function parseQuizQuestionsFromRows(rows: string[][]): GoogleSheetSyncResult {
  if (rows.length === 0) {
    throw new Error('시트에 입력된 문제가 없습니다. 양식에 맞춰 문제를 작성해 주세요.');
  }

  const colMap = detectColumns(rows[0]);
  const dataRows = colMap.hasHeader ? rows.slice(1) : rows;
  const warnings: string[] = [];
  const parsedQuestions: QuizQuestion[] = [];

  for (let i = 0; i < dataRows.length && parsedQuestions.length < QUIZ_TOTAL_COUNT; i++) {
    const r = dataRows[i];
    const prompt = (r[colMap.promptCol] ?? '').trim();
    if (!prompt) continue;

    const rawType = colMap.typeCol >= 0 ? (r[colMap.typeCol] ?? '').trim().toLowerCase() : '';
    const options = colMap.optCols.map((idx) => (idx >= 0 ? (r[idx] ?? '').trim() : ''));
    const rawAnswer = (r[colMap.answerCol] ?? '').trim();

    const filledOptions = options.filter((o) => o.length > 0);
    const explicitlyShort =
      rawType.includes('단답') ||
      rawType.includes('주관') ||
      rawType.includes('서술') ||
      rawType.includes('short');
    const explicitlyMc =
      rawType.includes('객관') ||
      rawType.includes('선택') ||
      rawType.includes('multiple') ||
      rawType === 'mc';

    const type: QuizQuestionType =
      explicitlyShort || (!explicitlyMc && filledOptions.length < 2)
        ? 'short_answer'
        : 'multiple_choice';

    const qNum = parsedQuestions.length + 1;
    if (type === 'multiple_choice') {
      const normalizedOpts = options.map((opt, idx) => opt || `보기 ${idx + 1}`);
      const correctIndex = parseMultipleChoiceAnswerIndex(rawAnswer, normalizedOpts);
      if (!rawAnswer) {
        warnings.push(`${qNum}번 문제의 정답이 비어 있어 1번으로 설정되었습니다.`);
      }
      parsedQuestions.push({
        id: qNum,
        type: 'multiple_choice',
        prompt: prompt.slice(0, 160),
        options: normalizedOpts.map((o) => o.slice(0, 60)),
        correctIndex,
        correctAnswer: normalizedOpts[correctIndex] ?? '',
      });
    } else {
      const ans = rawAnswer || DEFAULT_QUIZ_QUESTIONS[qNum - 1]?.correctAnswer || '정답';
      if (!rawAnswer) {
        warnings.push(`${qNum}번 단답형 정답이 비어 있어 기본값으로 채워졌습니다.`);
      }
      parsedQuestions.push({
        id: qNum,
        type: 'short_answer',
        prompt: prompt.slice(0, 160),
        options: ['보기 1', '보기 2', '보기 3', '보기 4'],
        correctIndex: 0,
        correctAnswer: ans.slice(0, 80),
      });
    }
  }

  if (parsedQuestions.length === 0) {
    throw new Error(
      '문제를 인식하지 못했습니다. [번호 | 유형 | 문제 | 보기1 | 보기2 | 보기3 | 보기4 | 정답] 양식을 확인해 주세요.'
    );
  }

  if (parsedQuestions.length < QUIZ_TOTAL_COUNT) {
    warnings.push(
      `시트에 ${parsedQuestions.length}문제만 있어 나머지 ${
        QUIZ_TOTAL_COUNT - parsedQuestions.length
      }문제는 기본 문제로 자동 채워졌습니다.`
    );
  }

  return {
    questions: sanitizeQuizQuestions(parsedQuestions),
    parsedCount: parsedQuestions.length,
    warnings,
  };
}

export async function fetchQuizQuestionsFromGoogleSheet(
  urlOrId: string,
  sheetName?: string
): Promise<GoogleSheetSyncResult> {
  const target = resolveGoogleSheetFetchUrls(urlOrId, sheetName);
  if (!target) {
    throw new Error('올바른 구글 시트 링크(URL)를 입력해 주세요.');
  }

  let lastError: Error | null = null;

  for (const fetchUrl of target.fetchUrls) {
    try {
      const res = await fetch(fetchUrl, {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store',
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          throw new Error(
            '구글 시트가 비공개 상태입니다. 시트 우측 상단 [공유] → "링크가 있는 모든 사용자 (뷰어)"로 설정해 주세요.'
          );
        }
        throw new Error(`시트를 불러오지 못했습니다. (HTTP ${res.status})`);
      }

      const text = await res.text();
      const lowerHead = text.slice(0, 300).toLowerCase();
      if (lowerHead.includes('<!doctype html') || lowerHead.includes('<html')) {
        throw new Error(
          '구글 시트 접근 권한이 없습니다. 시트 우측 상단 [공유] → "링크가 있는 모든 사용자 (뷰어)"로 변경 후 다시 시도해 주세요.'
        );
      }

      const rows = parseCsvRows(text);
      return parseQuizQuestionsFromRows(rows);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('구글 시트 연결 중 오류가 발생했습니다.');
    }
  }

  throw (
    lastError ??
    new Error(
      '구글 시트를 불러오지 못했습니다. 공유 설정이 "링크가 있는 모든 사용자 (뷰어)"인지 확인해 주세요.'
    )
  );
}

const TEMPLATE_HEADERS = ['번호', '유형', '문제', '보기1', '보기2', '보기3', '보기4', '정답'];

function formatQuestionRow(q: QuizQuestion, idx: number): string[] {
  if (q.type === 'multiple_choice') {
    return [
      String(idx + 1),
      '객관식',
      q.prompt,
      q.options[0] ?? '',
      q.options[1] ?? '',
      q.options[2] ?? '',
      q.options[3] ?? '',
      String(q.correctIndex + 1),
    ];
  }
  return [String(idx + 1), '단답형', q.prompt, '', '', '', '', q.correctAnswer];
}

/** Tab-separated format so teachers can paste directly into Google Sheets cell A1 */
export function buildQuizTemplateTsv(questions: QuizQuestion[]): string {
  const safe = sanitizeQuizQuestions(questions);
  const sanitizeCell = (v: string) => v.replace(/[\t\r\n]+/g, ' ').trim();
  const lines = [
    TEMPLATE_HEADERS.join('\t'),
    ...safe.map((q, i) => formatQuestionRow(q, i).map(sanitizeCell).join('\t')),
  ];
  return lines.join('\n');
}

/** UTF-8 BOM CSV download for direct import into Google Sheets or Excel */
export function downloadQuizTemplateCsv(questions: QuizQuestion[]): void {
  const safe = sanitizeQuizQuestions(questions);
  const escapeCsv = (v: string) => {
    const clean = v.replace(/\r?\n/g, ' ');
    return /[",]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
  };
  const lines = [
    TEMPLATE_HEADERS.map(escapeCsv).join(','),
    ...safe.map((q, i) => formatQuestionRow(q, i).map(escapeCsv).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '텀블로얄_퀴즈릴레이_구글시트_양식.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
