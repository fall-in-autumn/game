import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Coins, Flame, Lock, Send, Zap } from 'lucide-react';
import { QuizHudState } from '../game/types';

interface QuizGateModalProps {
  quizState: QuizHudState;
  onSubmitAnswer: (payload: { optionIndex?: number; textAnswer?: string; text?: string }) => boolean;
}

export const QuizGateModal: React.FC<QuizGateModalProps> = ({
  quizState,
  onSubmitAnswer,
}) => {
  const question = quizState.promptQuestion;
  const [shortText, setShortText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wrongPulse, setWrongPulse] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);

  useEffect(() => {
    setShortText('');
    setErrorMsg(null);
    setWrongPulse(0);
    isComposingRef.current = false;
    if (question?.type === 'short_answer') {
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    }
  }, [question?.id, quizState.sectionIndex]);

  useEffect(() => {
    if (!question || question.type !== 'multiple_choice') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < question.options.length) {
          e.preventDefault();
          const ok = onSubmitAnswer({ optionIndex: idx });
          if (!ok) {
            setErrorMsg('오답입니다! 정답을 맞혀야 관문을 통과할 수 있어요.');
            setWrongPulse((p) => p + 1);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [question, onSubmitAnswer]);

  if (!question) return null;

  const handleOptionClick = (idx: number) => {
    const ok = onSubmitAnswer({ optionIndex: idx });
    if (!ok) {
      setErrorMsg('오답입니다! 정답을 맞혀야 관문을 통과할 수 있어요.');
      setWrongPulse((p) => p + 1);
    }
  };

  const handleShortSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isComposingRef.current) return;
    const trimmed = shortText.trim();
    if (!trimmed) {
      setErrorMsg('정답을 입력해 주세요.');
      setWrongPulse((p) => p + 1);
      inputRef.current?.focus();
      return;
    }
    const ok = onSubmitAnswer({ textAnswer: trimmed, text: trimmed });
    if (!ok) {
      setErrorMsg('오답입니다! 다시 확인하고 정답을 입력해 주세요.');
      setWrongPulse((p) => p + 1);
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  };

  const isLowTime = quizState.sectionTimeLeftSec <= 8;
  const totalLimit = Math.max(1, quizState.sectionTimeLimitSec || 45);
  const timeRatio = Math.max(0, Math.min(100, Math.round((quizState.sectionTimeLeftSec / totalLimit) * 100)));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        key={`quiz_card_${question.id}_${wrongPulse}`}
        className={`hud-panel-strong w-full max-w-xl overflow-hidden rounded-3xl border shadow-2xl transition-colors ${
          errorMsg ? 'border-rose-400/80' : 'border-amber-400/50'
        }`}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/95 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-black text-amber-300">
              <Lock className="h-3.5 w-3.5" />
              QUIZ {quizState.sectionIndex + 1} / {quizState.totalSections}
            </span>
            <span className="rounded-lg border border-white/10 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-sky-300">
              {question.type === 'multiple_choice' ? '객관식 4지선다' : '단답형'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {quizState.oneShotStreak >= 1 && quizState.wrongAttempts === 0 && (
              <span className="font-mono-num flex items-center gap-1 rounded-lg border border-orange-400/50 bg-orange-500/20 px-2 py-1 text-[11px] font-black text-orange-200">
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                {quizState.oneShotStreak}연속 원샷
              </span>
            )}
            <span className="font-mono-num flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-black text-amber-200">
              <Coins className="h-3.5 w-3.5 text-amber-300" />
              +{quizState.coinRewardPreview}C
            </span>
            <span className="font-mono-num flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-black text-emerald-300">
              <Zap className="h-3.5 w-3.5 text-amber-300" />
              +{100 + quizState.speedBonusPreview}점
            </span>
            <div
              className={`font-mono-num flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-black ${
                isLowTime
                  ? 'bg-rose-500/25 text-rose-300'
                  : 'bg-slate-800/90 text-slate-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{quizState.sectionTimeLeftSec}초</span>
            </div>
          </div>
        </div>

        {/* Per-Question Countdown Progress Bar */}
        <div className="h-1.5 w-full bg-slate-900">
          <div
            className={`h-full transition-all duration-200 ${
              isLowTime ? 'bg-rose-500' : timeRatio < 50 ? 'bg-amber-400' : 'bg-cyan-400'
            }`}
            style={{ width: `${timeRatio}%` }}
          />
        </div>

        {/* Question Body */}
        <div className="p-6">
          <p className="font-display text-xl font-black leading-snug text-white sm:text-2xl">
            {question.prompt}
          </p>
          <p className="mt-1.5 text-xs font-medium text-slate-400">
            {quizState.sectionIndex < quizState.totalSections - 1
              ? `정답 시 +${100 + quizState.speedBonusPreview}점 · 젤리 코인 +${quizState.coinRewardPreview}C! 틀리지 않고 연속으로 맞히면 코인 보너스가 커집니다.`
              : `마지막 10번 문제! 정답 시 +${100 + quizState.speedBonusPreview}점 · 젤리 코인 +${quizState.coinRewardPreview}C 획득 후 결승선으로 질주하세요!`}
          </p>

          {/* Answer Input Area */}
          {question.type === 'multiple_choice' ? (
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {question.options.map((opt, idx) => (
                <button
                  key={`opt_${idx}`}
                  type="button"
                  onClick={() => handleOptionClick(idx)}
                  className="group flex items-center gap-3 rounded-2xl border border-white/15 bg-slate-900/90 px-4 py-3.5 text-left transition-all hover:border-amber-400 hover:bg-amber-500/15 active:scale-[0.98]"
                >
                  <span className="font-mono-num flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-sm font-black text-amber-400 transition-colors group-hover:bg-amber-400 group-hover:text-slate-950">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-bold text-white">{opt}</span>
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleShortSubmit} className="mt-5 flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  value={shortText}
                  onCompositionStart={() => {
                    isComposingRef.current = true;
                  }}
                  onCompositionEnd={() => {
                    isComposingRef.current = false;
                  }}
                  onChange={(e) => {
                    setShortText(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="정답을 직접 입력하고 Enter를 누르세요"
                  maxLength={60}
                  autoComplete="off"
                  className="flex-1 rounded-2xl border border-white/20 bg-slate-950 px-4 py-3.5 text-base font-bold text-white placeholder-slate-500 outline-none transition-colors focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center gap-2 rounded-2xl bg-amber-400 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg transition-all hover:bg-amber-300 active:scale-[0.98]"
                >
                  <Send className="h-4 w-4" />
                  정답 제출
                </button>
              </div>
            </form>
          )}

          {/* Feedback Footer */}
          <div className="mt-4 flex min-h-[28px] items-center justify-between gap-2 text-xs">
            {errorMsg ? (
              <div className="flex items-center gap-1.5 font-bold text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 font-semibold text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  {question.type === 'multiple_choice'
                    ? '숫자 키(1~4)로도 빠르게 선택할 수 있어요.'
                    : '띄어쓰기나 대소문자는 유연하게 채점됩니다.'}
                </span>
              </div>
            )}

            {quizState.wrongAttempts > 0 && (
              <span className="font-mono-num shrink-0 font-bold text-rose-300">
                오답 {quizState.wrongAttempts}회
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
