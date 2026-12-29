import { X, CheckCircle2, XCircle, Sparkles } from 'lucide-react';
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
        className="bw-card w-full max-w-lg p-6 relative max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-amberpop border-2 border-ink flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-ink" />
            </span>
            <h2 className="text-xl font-black">{t.rulesTitle}</h2>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl border-2 border-ink hover:bg-stone-100 flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-stone-600 font-semibold mb-4 leading-relaxed">
          {t.heroDesc}
        </p>

        <ul className="space-y-3">
          {rules.map((rule, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 p-3 rounded-xl bg-paper border-2 border-ink/80 text-sm font-semibold leading-relaxed"
            >
              <span className="shrink-0 w-6 h-6 rounded-lg bg-cobalt text-white border border-ink flex items-center justify-center text-xs font-black mt-0.5">
                {idx + 1}
              </span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs font-bold">
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border-2 border-mint text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-mint" />
            <span>TAYLOR / LAFFY / مكتبة</span>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-50 border-2 border-bash text-red-900">
            <XCircle className="w-4 h-4 shrink-0 text-bash" />
            <span>TAYLORSWIFT / BOOKEND</span>
          </div>
        </div>
      </div>
    </div>
  );
}
