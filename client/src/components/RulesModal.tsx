import { X, CheckCircle2, XCircle } from 'lucide-react';
import { Locale } from '@bashword/shared';
import { getT } from '../i18n';

interface RulesModalProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
}

export function RulesModal({ open, locale, onClose }: RulesModalProps) {
  if (!open) return null;
  const t = getT(locale);
  const rules = [t.rule1, t.rule2, t.rule3, t.rule4, t.rule5, t.rule6];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.rulesTitle}
        className="bw-card w-full max-w-lg p-6 pt-9 mt-5 relative max-h-[86vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Signature Floating Yellow Circle Badge */}
        <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">?</div>

        <button
          onClick={onClose}
          className="absolute top-3.5 end-3.5 w-9 h-9 rounded-xl bg-white border-2 border-ink hover:bg-[#F5F3FA] flex items-center justify-center text-ink"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-black text-center mb-3">{t.rulesTitle}</h2>

        <div className="p-3.5 rounded-2xl bg-quizpurple text-white border-2 border-ink text-sm font-semibold mb-4 leading-relaxed text-center">
          {t.heroDesc}
        </div>

        <ul className="space-y-2.5">
          {rules.map((rule, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 p-3 rounded-2xl bg-quizyellow/35 border-2 border-ink text-sm font-bold leading-relaxed text-ink"
            >
              <span className="shrink-0 w-6 h-6 rounded-full bg-quizyellow border-2 border-ink text-ink flex items-center justify-center text-xs font-black mt-0.5">
                {idx + 1}
              </span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs font-extrabold">
          <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-mint border-2 border-ink text-ink">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>TAYLOR / LAFFY / مكتبة</span>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-bash border-2 border-ink text-white">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>TAYLORSWIFT / BOOKEND</span>
          </div>
        </div>
      </div>
    </div>
  );
}
