import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  buildQuizTemplateTsv,
  downloadQuizTemplateCsv,
  fetchQuizQuestionsFromGoogleSheet,
  loadSavedGoogleSheetConfig,
  saveGoogleSheetConfig,
} from '../game/googleSheetsQuiz';
import {
  cloneDefaultQuizQuestions,
  QUIZ_TOTAL_COUNT,
  QuizQuestion,
  QuizQuestionType,
  sanitizeQuizQuestions,
} from '../game/quizData';

interface QuizEditorModalProps {
  open: boolean;
  questions: QuizQuestion[];
  onSave: (next: QuizQuestion[]) => void;
  onClose: () => void;
}

export const QuizEditorModal: React.FC<QuizEditorModalProps> = ({
  open,
  questions,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<QuizQuestion[]>(() => sanitizeQuizQuestions(questions));
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(true);
  const [sheetUrl, setSheetUrl] = useState('');
  const [sheetName, setSheetName] = useState('');
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
    warnings?: string[];
  } | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraft(sanitizeQuizQuestions(questions));
      setSelectedIdx(0);
      setSheetStatus(null);
      setCopiedTemplate(false);
      const saved = loadSavedGoogleSheetConfig();
      setSheetUrl(saved.url);
      setSheetName(saved.sheetName);
    }
    wasOpenRef.current = open;
  }, [open, questions]);

  if (!open) return null;

  const active = draft[selectedIdx] || draft[0];

  const updateActive = (patch: Partial<QuizQuestion>) => {
    setDraft((prev) =>
      prev.map((q, idx) => (idx === selectedIdx ? { ...q, ...patch } : q))
    );
  };

  const handleTypeChange = (type: QuizQuestionType) => {
    soundEngine.playClick();
    updateActive({ type });
  };

  const handleOptionChange = (optIdx: number, val: string) => {
    const nextOptions = [...active.options];
    while (nextOptions.length < 4) nextOptions.push('');
    nextOptions[optIdx] = val;
    updateActive({ options: nextOptions });
  };

  const handleResetDefaults = () => {
    soundEngine.playClick();
    setDraft(cloneDefaultQuizQuestions());
    setSheetStatus(null);
  };

  const handleSyncFromGoogleSheet = async () => {
    soundEngine.playClick();
    const trimmedUrl = sheetUrl.trim();
    if (!trimmedUrl) {
      setSheetStatus({
        kind: 'error',
        message: '구글 시트 공유 링크를 먼저 붙여넣어 주세요.',
      });
      return;
    }

    setSheetLoading(true);
    setSheetStatus(null);
    try {
      const result = await fetchQuizQuestionsFromGoogleSheet(trimmedUrl, sheetName);
      setDraft(result.questions);
      setSelectedIdx(0);
      saveGoogleSheetConfig({
        url: trimmedUrl,
        sheetName: sheetName.trim(),
        lastSyncedAt: new Date().toISOString(),
      });
      setSheetStatus({
        kind: 'success',
        message: `구글 시트에서 ${result.parsedCount}문제를 불러왔습니다! 아래 [10문제 저장]을 눌러 적용하세요.`,
        warnings: result.warnings,
      });
    } catch (err) {
      setSheetStatus({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : '구글 시트를 불러오지 못했습니다. 공유 설정을 확인해 주세요.',
      });
    } finally {
      setSheetLoading(false);
    }
  };

  const handleCopySheetTemplate = async () => {
    soundEngine.playClick();
    const tsv = buildQuizTemplateTsv(draft);
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedTemplate(true);
      setSheetStatus({
        kind: 'success',
        message: '양식을 복사했습니다! 새 구글 시트 A1 칸에서 Ctrl+V로 붙여넣어 편집하세요.',
      });
      window.setTimeout(() => setCopiedTemplate(false), 2500);
    } catch {
      downloadQuizTemplateCsv(draft);
      setSheetStatus({
        kind: 'success',
        message: 'CSV 양식 파일을 다운로드했습니다. 구글 시트에서 [파일 → 가져오기]로 열어주세요.',
      });
    }
  };

  const handleDownloadCsvTemplate = () => {
    soundEngine.playClick();
    downloadQuizTemplateCsv(draft);
  };

  const handleSave = () => {
    soundEngine.playClick();
    onSave(sanitizeQuizQuestions(draft));
    onClose();
  };

  const mcCount = draft.filter((q) => q.type === 'multiple_choice').length;
  const saCount = QUIZ_TOTAL_COUNT - mcCount;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="hud-panel-strong flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-900/90 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-black text-white">
                퀴즈 릴레이 10문제 편집
              </h2>
              <p className="text-[11px] font-semibold text-slate-400">
                객관식 {mcCount}문제 · 단답형 {saCount}문제 (구글 시트 연동 또는 직접 수정 가능)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSheetOpen((v) => !v);
              }}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                sheetOpen
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/15 bg-slate-800/80 text-slate-200 hover:border-emerald-400/40'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
              <span>구글 시트 연동</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="닫기"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-slate-800/80 text-slate-300 transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Google Sheets Sync Panel */}
        {sheetOpen && (
          <div className="border-b border-emerald-500/25 bg-emerald-950/30 px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                <span className="text-xs font-black text-emerald-200">
                  구글 시트에서 문제 자동 불러오기
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopySheetTemplate}
                  className="flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-slate-900/90 px-2.5 py-1 text-[11px] font-bold text-emerald-200 transition-colors hover:bg-emerald-500/20"
                >
                  {copiedTemplate ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <ClipboardCopy className="h-3 w-3 text-emerald-400" />
                  )}
                  <span>{copiedTemplate ? '복사됨!' : '시트 양식 복사 (Ctrl+V)'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition-colors hover:bg-slate-800"
                >
                  <Download className="h-3 w-3 text-sky-400" />
                  <span>CSV 양식 받기</span>
                </button>
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/... 링크 붙여넣기"
                className="min-w-0 flex-1 rounded-xl border border-emerald-400/30 bg-slate-950 px-3 py-2 text-xs font-bold text-white placeholder-slate-500 outline-none focus:border-emerald-400"
              />
              <input
                type="text"
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                placeholder="시트 탭 이름 (선택)"
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-white placeholder-slate-500 outline-none focus:border-emerald-400 sm:w-36"
              />
              <button
                type="button"
                disabled={sheetLoading}
                onClick={handleSyncFromGoogleSheet}
                className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 transition-colors hover:bg-emerald-300 disabled:opacity-60"
              >
                {sheetLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>{sheetLoading ? '불러오는 중...' : '시트에서 불러오기'}</span>
              </button>
            </div>

            <p className="mt-2 text-[11px] font-medium text-slate-300">
              사용법: 구글 시트에{' '}
              <span className="font-bold text-emerald-300">
                번호 | 유형(객관식/단답형) | 문제 | 보기1~4 | 정답
              </span>{' '}
              작성 → 우측 상단 <span className="font-bold text-white">[공유] → 링크가 있는 모든 사용자(뷰어)</span> 설정 후 링크 붙여넣기
            </p>

            {sheetStatus && (
              <div
                className={`mt-2 flex flex-col gap-1 rounded-xl border px-3 py-2 text-xs font-bold ${
                  sheetStatus.kind === 'success'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {sheetStatus.kind === 'success' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                  )}
                  <span>{sheetStatus.message}</span>
                </div>
                {sheetStatus.warnings && sheetStatus.warnings.length > 0 && (
                  <p className="pl-5 text-[11px] font-semibold text-amber-200">
                    참고: {sheetStatus.warnings.join(' · ')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Question Number Strip */}
        <div className="border-b border-white/10 bg-slate-950/60 px-5 py-3">
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
            {draft.map((q, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedIdx(idx);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border py-1.5 transition-colors ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-slate-900/80 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <span className="font-mono-num text-xs font-black">{idx + 1}번</span>
                  <span
                    className={`text-[10px] font-bold ${
                      q.type === 'multiple_choice' ? 'text-sky-300' : 'text-emerald-300'
                    }`}
                  >
                    {q.type === 'multiple_choice' ? '객관식' : '단답형'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Editor Body */}
        <div className="custom-scroll flex-1 overflow-y-auto p-5">
          <div className="flex flex-col gap-4">
            {/* Question Header + Type Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-sm font-black text-amber-300">
                {selectedIdx + 1}번 구간 문제 설정
              </span>
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => handleTypeChange('multiple_choice')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                    active.type === 'multiple_choice'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  객관식 (4지선다)
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange('short_answer')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                    active.type === 'short_answer'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  단답형 (직접 입력)
                </button>
              </div>
            </div>

            {/* Prompt Input */}
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-300">문제 내용</span>
              <textarea
                rows={2}
                value={active.prompt}
                onChange={(e) => updateActive({ prompt: e.target.value })}
                maxLength={160}
                placeholder="학생에게 출제할 퀴즈 문제를 입력하세요"
                className="w-full resize-none rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-sm font-bold text-white placeholder-slate-500 outline-none focus:border-amber-400"
              />
            </label>

            {/* Answer Editor */}
            {active.type === 'multiple_choice' ? (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-slate-300">
                  보기 4개 입력 (왼쪽 번호를 눌러 정답을 선택하세요)
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((optIdx) => {
                    const isCorrect = active.correctIndex === optIdx;
                    return (
                      <div
                        key={`edit_opt_${optIdx}`}
                        className={`flex items-center gap-2 rounded-xl border p-2 transition-colors ${
                          isCorrect
                            ? 'border-emerald-400 bg-emerald-500/10'
                            : 'border-white/10 bg-slate-950/90'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            updateActive({ correctIndex: optIdx });
                          }}
                          title="정답으로 지정"
                          className={`font-mono-num flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black transition-colors ${
                            isCorrect
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {isCorrect ? <Check className="h-4 w-4" /> : optIdx + 1}
                        </button>
                        <input
                          type="text"
                          value={active.options[optIdx] ?? ''}
                          onChange={(e) => handleOptionChange(optIdx, e.target.value)}
                          maxLength={60}
                          placeholder={`보기 ${optIdx + 1}`}
                          className="min-w-0 flex-1 bg-transparent text-xs font-bold text-white placeholder-slate-500 outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-slate-300">단답형 정답</span>
                <input
                  type="text"
                  value={active.correctAnswer}
                  onChange={(e) => updateActive({ correctAnswer: e.target.value })}
                  maxLength={80}
                  placeholder="예: 세종대왕, 세종"
                  className="w-full rounded-xl border border-emerald-400/50 bg-slate-950 px-3.5 py-2.5 text-sm font-bold text-white placeholder-slate-500 outline-none focus:border-emerald-400"
                />
                <span className="text-[11px] text-slate-400">
                  쉼표(,)로 구분하면 여러 표현을 모두 정답으로 인정합니다. (띄어쓰기·대소문자 무시)
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900/90 px-5 py-3.5">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800/80 px-3.5 py-2 text-xs font-bold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            기본 10문제 복원
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="rounded-xl border border-white/15 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-300 transition-colors hover:text-white"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2 text-xs font-black text-slate-950 shadow-md transition-colors hover:bg-amber-300"
            >
              <Save className="h-3.5 w-3.5" />
              10문제 저장
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
