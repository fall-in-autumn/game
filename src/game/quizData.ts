export type QuizQuestionType = 'multiple_choice' | 'short_answer';

export interface QuizQuestion {
  id: number;
  type: QuizQuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctAnswer: string;
}

export const QUIZ_TOTAL_COUNT = 10;

export const DEFAULT_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 1,
    type: 'multiple_choice',
    prompt: '대한민국의 수도는 어디일까요?',
    options: ['부산', '서울', '대구', '인천'],
    correctIndex: 1,
    correctAnswer: '서울',
  },
  {
    id: 2,
    type: 'short_answer',
    prompt: '한글을 창제하신 조선 시대의 왕은 누구일까요?',
    options: ['태조', '세종대왕', '정조', '태종'],
    correctIndex: 1,
    correctAnswer: '세종대왕, 세종',
  },
  {
    id: 3,
    type: 'multiple_choice',
    prompt: '태양계에서 크기가 가장 큰 행성은 무엇일까요?',
    options: ['지구', '화성', '목성', '토성'],
    correctIndex: 2,
    correctAnswer: '목성',
  },
  {
    id: 4,
    type: 'short_answer',
    prompt: '물의 화학 기호는 무엇일까요? (영문과 숫자로 입력)',
    options: ['CO2', 'H2O', 'O2', 'NaCl'],
    correctIndex: 1,
    correctAnswer: 'H2O, h2o',
  },
  {
    id: 5,
    type: 'multiple_choice',
    prompt: '삼각형의 세 내각의 크기를 모두 더하면 몇 도일까요?',
    options: ['90도', '180도', '270도', '360도'],
    correctIndex: 1,
    correctAnswer: '180도',
  },
  {
    id: 6,
    type: 'short_answer',
    prompt: '1년 중 낮의 길이가 가장 긴 24절기는 무엇일까요?',
    options: ['춘분', '하지', '추분', '동지'],
    correctIndex: 1,
    correctAnswer: '하지',
  },
  {
    id: 7,
    type: 'multiple_choice',
    prompt: '한반도에서 가장 높은 산은 어디일까요?',
    options: ['한라산', '지리산', '설악산', '백두산'],
    correctIndex: 3,
    correctAnswer: '백두산',
  },
  {
    id: 8,
    type: 'short_answer',
    prompt: '12 × 12 의 계산 결과는 얼마일까요?',
    options: ['124', '132', '144', '156'],
    correctIndex: 2,
    correctAnswer: '144',
  },
  {
    id: 9,
    type: 'multiple_choice',
    prompt: '식물이 빛에너지를 이용해 스스로 양분을 만드는 작용은 무엇일까요?',
    options: ['호흡', '광합성', '증산작용', '발효'],
    correctIndex: 1,
    correctAnswer: '광합성',
  },
  {
    id: 10,
    type: 'short_answer',
    prompt: '대한민국의 나라꽃(국화)은 무엇일까요?',
    options: ['개나리', '진달래', '무궁화', '벚꽃'],
    correctIndex: 2,
    correctAnswer: '무궁화',
  },
];

export function cloneDefaultQuizQuestions(): QuizQuestion[] {
  return DEFAULT_QUIZ_QUESTIONS.map((q) => ({
    ...q,
    options: [...q.options],
  }));
}

export function normalizeShortAnswer(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[.,!?'"`~\-·•()\[\]]/g, '');
}

export function checkQuizAnswer(
  question: QuizQuestion,
  payload: { optionIndex?: number; textAnswer?: string; text?: string }
): boolean {
  if (question.type === 'multiple_choice') {
    return (
      typeof payload.optionIndex === 'number' &&
      payload.optionIndex === question.correctIndex
    );
  }
  const rawInput =
    typeof payload.textAnswer === 'string'
      ? payload.textAnswer
      : typeof payload.text === 'string'
        ? payload.text
        : '';
  const userNorm = normalizeShortAnswer(rawInput);
  if (!userNorm) return false;
  const accepted = question.correctAnswer
    .split(/[,/;]+/)
    .map((part) => normalizeShortAnswer(part))
    .filter((part) => part.length > 0);
  if (accepted.length === 0) return false;
  return accepted.includes(userNorm);
}

export function sanitizeQuizQuestions(raw: unknown): QuizQuestion[] {
  const defaults = cloneDefaultQuizQuestions();
  if (!Array.isArray(raw) || raw.length === 0) {
    return defaults;
  }

  const out: QuizQuestion[] = [];
  for (let i = 0; i < QUIZ_TOTAL_COUNT; i++) {
    const fallback = defaults[i];
    const item = raw[i] as Partial<QuizQuestion> | undefined;
    if (!item || typeof item !== 'object') {
      out.push(fallback);
      continue;
    }
    const type: QuizQuestionType =
      item.type === 'short_answer' ? 'short_answer' : 'multiple_choice';
    const prompt =
      typeof item.prompt === 'string' && item.prompt.trim().length > 0
        ? item.prompt.trim().slice(0, 140)
        : fallback.prompt;

    const rawOpts = Array.isArray(item.options) ? item.options : fallback.options;
    const options: string[] = [];
    for (let o = 0; o < 4; o++) {
      const candidate = typeof rawOpts[o] === 'string' ? rawOpts[o].trim().slice(0, 60) : '';
      options.push(candidate || fallback.options[o] || `보기 ${o + 1}`);
    }

    const rawIdx = Math.trunc(Number(item.correctIndex));
    const correctIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3 ? rawIdx : fallback.correctIndex;
    const correctAnswer =
      typeof item.correctAnswer === 'string' && item.correctAnswer.trim().length > 0
        ? item.correctAnswer.trim().slice(0, 80)
        : fallback.correctAnswer;

    out.push({
      id: i + 1,
      type,
      prompt,
      options,
      correctIndex,
      correctAnswer,
    });
  }
  return out;
}
