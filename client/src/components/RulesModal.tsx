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
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-sm p-4"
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
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-coral to-peach text-white shadow-coral flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-black text-ink">{t.rulesTitle}</h2>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-orange-200 hover:bg-orange-50 flex items-center justify-center text-muted"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-muted font-semibold mb-4 leading-relaxed">
          {t.heroDesc}
        </p>

        <ul className="space-y-2.5">
          {rules.map((rule, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 p-3.5 rounded-2xl bg-orange-50/70 border border-orange-200/70 text-sm font-semibold leading-relaxed text-ink"
            >
              <span className="shrink-0 w-6 h-6 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white flex items-center justify-center text-xs font-black mt-0.5">
                {idx + 1}
              </span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs font-bold">
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>TAYLOR / LAFFY / مكتبة</span>
          </div>
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900">
            <XCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>TAYLORSWIFT / BOOKEND</span>
          </div>
        </div>
      </div>
    </div>
  );
}
