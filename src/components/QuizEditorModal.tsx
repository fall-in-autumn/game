import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpenCheck, Check, RotateCcw, Save, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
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
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraft(sanitizeQuizQuestions(questions));
      setSelectedIdx(0);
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
      <div className="hud-panel-strong flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 shadow-2xl">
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
                객관식 {mcCount}문제 · 단답형 {saCount}문제 (저장 시 교실 참가자 모두에게 자동 반영)
              </p>
            </div>
          </div>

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
