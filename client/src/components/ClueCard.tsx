import { motion } from 'framer-motion';
import { AlertTriangle, Ban, Flame, Check } from 'lucide-react';
import { FlagReason, Locale, Player, ProjectedClue } from '@bashword/shared';
import { getT } from '../i18n';

interface ClueCardProps {
  clue: ProjectedClue;
  author?: Player;
  locale: Locale;
  canReview?: boolean;
  youId: string;
  showAuthor?: boolean;
  onToggleFlag?: (clueId: string, reason: FlagReason) => void;
}

const BASH_GROUP_COLORS = [
  'bg-rose-50/95 border-rose-300 text-rose-950',
  'bg-orange-50/95 border-orange-300 text-orange-950',
  'bg-pink-50/95 border-pink-300 text-pink-950',
  'bg-amber-50/95 border-amber-300 text-amber-950',
];

function getGroupIndex(groupId?: string): number {
  if (!groupId) return 0;
  const num = Number(groupId.replace('bash-', ''));
  return Number.isFinite(num) && num > 0 ? (num - 1) % BASH_GROUP_COLORS.length : 0;
}

export function ClueCard({
  clue,
  author,
  locale,
  canReview = false,
  youId,
  showAuthor = true,
  onToggleFlag,
}: ClueCardProps) {
  const t = getT(locale);
  const isBashed = clue.status === 'AUTO_BASHED' || clue.status === 'MANUAL_BASHED';
  const isInvalid = clue.status === 'INVALID_RULE';
  const isEliminated = isBashed || isInvalid;
  const myVote = clue.flagVotes[youId];
  const voteCount = Object.keys(clue.flagVotes).length;

  const groupStyle = isBashed
    ? BASH_GROUP_COLORS[getGroupIndex(clue.bashGroupId)]
    : isInvalid
    ? 'bg-stone-100 border-stone-300 text-stone-600'
    : 'bg-white border-emerald-200 text-ink';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={
        isBashed
          ? { opacity: 0.94, scale: 1, x: [0, -5, 5, -3, 3, 0] }
          : { opacity: 1, scale: 1, x: 0 }
      }
      transition={{ duration: 0.35 }}
      className={`relative rounded-2xl border p-4 shadow-card-sm flex flex-col justify-between gap-2.5 ${groupStyle}`}
    >
      {/* Top Row: Author & Status Badge */}
      <div className="flex items-center justify-between gap-2">
        {showAuthor && author ? (
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 shadow-sm"
              style={{ backgroundColor: author.avatarColor }}
            >
              {author.avatarEmoji}
            </span>
            <span className="text-xs font-extrabold truncate text-muted">{author.name}</span>
          </div>
        ) : (
          <span className="text-xs font-bold text-muted/60">#{clue.slotIndex + 1}</span>
        )}

        <span
          className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full shrink-0 ${
            clue.status === 'VALID'
              ? 'bg-emerald-100 text-emerald-800'
              : isBashed
              ? 'bg-rose-500 text-white'
              : 'bg-stone-600 text-white'
          }`}
        >
          {clue.status === 'VALID'
            ? t.statusValid
            : clue.status === 'AUTO_BASHED'
            ? `${t.statusAutoBashed}${clue.bashGroupId ? ` #${clue.bashGroupId.replace('bash-', '')}` : ''}`
            : clue.status === 'MANUAL_BASHED'
            ? t.statusManualBashed
            : t.statusInvalid}
        </span>
      </div>

      {/* Main Clue Text */}
      <div className="py-2 text-center">
        <span
          className={`text-2xl sm:text-3xl font-black tracking-tight break-words ${
            isEliminated ? 'line-through decoration-4 decoration-rose-400 opacity-70' : ''
          }`}
        >
          {clue.rawText}
        </span>
      </div>

      {/* Soft Warnings */}
      {clue.warnings.length > 0 && clue.status === 'VALID' && (
        <div className="flex flex-wrap gap-1 justify-center">
          {clue.warnings.map((w) => (
            <span
              key={w}
              className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded-full px-2.5 py-0.5"
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              {w === 'SIMILAR'
                ? t.warnSimilar
                : w === 'CROSS_SCRIPT'
                ? t.warnCrossScript
                : t.warnLongWord}
            </span>
          ))}
        </div>
      )}

      {/* Review Actions (Clue-givers during BASH_REVIEW) */}
      {canReview && clue.status !== 'AUTO_BASHED' && onToggleFlag && (
        <div className="pt-2 border-t border-orange-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFlag(clue.id, 'BASH')}
              className={`text-xs font-extrabold px-2.5 py-1 rounded-xl border inline-flex items-center gap-1 transition-colors ${
                myVote === 'BASH'
                  ? 'bg-rose-500 text-white border-rose-500'
                  : 'bg-white text-ink border-orange-200 hover:bg-rose-50'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              {t.flagBash}
            </button>
            <button
              type="button"
              onClick={() => onToggleFlag(clue.id, 'OTHER')}
              className={`text-xs font-extrabold px-2.5 py-1 rounded-xl border inline-flex items-center gap-1 transition-colors ${
                myVote && myVote !== 'BASH'
                  ? 'bg-ink text-white border-ink'
                  : 'bg-white text-ink border-orange-200 hover:bg-orange-50'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              {t.flagInvalid}
            </button>
          </div>
          {voteCount > 0 && (
            <span className="text-[11px] font-black text-rose-600 inline-flex items-center gap-0.5">
              <Check className="w-3 h-3" /> {voteCount}
            </span>
          )}
        </div>
      )}
    </motion.div>
  );
}
