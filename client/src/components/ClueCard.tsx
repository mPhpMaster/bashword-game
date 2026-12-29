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
  'bg-red-100 border-bash text-red-900',
  'bg-orange-100 border-orange-500 text-orange-950',
  'bg-pink-100 border-pink-600 text-pink-950',
  'bg-amber-100 border-amber-600 text-amber-950',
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
    ? 'bg-stone-200 border-stone-500 text-stone-700'
    : 'bg-white border-ink text-ink';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.85, rotate: isBashed ? -2 : 0 }}
      animate={
        isBashed
          ? { opacity: 0.92, scale: 1, x: [0, -6, 6, -4, 4, 0] }
          : { opacity: 1, scale: 1, x: 0 }
      }
      transition={{ duration: 0.35 }}
      className={`relative rounded-2xl border-2 p-4 shadow-card-sm flex flex-col justify-between gap-2.5 ${groupStyle}`}
    >
      {/* Top Row: Author & Status Badge */}
      <div className="flex items-center justify-between gap-2">
        {showAuthor && author ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-6 h-6 rounded-full border border-ink flex items-center justify-center text-xs shrink-0"
              style={{ backgroundColor: author.avatarColor }}
            >
              {author.avatarEmoji}
            </span>
            <span className="text-xs font-extrabold truncate">{author.name}</span>
          </div>
        ) : (
          <span className="text-xs font-bold text-stone-400">#{clue.slotIndex + 1}</span>
        )}

        <span
          className={`text-[11px] font-black px-2 py-0.5 rounded-full border border-ink shrink-0 ${
            clue.status === 'VALID'
              ? 'bg-emerald-200 text-emerald-950'
              : isBashed
              ? 'bg-bash text-white'
              : 'bg-stone-700 text-white'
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
            isEliminated ? 'line-through decoration-4 decoration-bash/90 opacity-75' : ''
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
              className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-950 border border-amber-500 rounded-lg px-2 py-0.5"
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
        <div className="pt-2 border-t border-ink/15 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFlag(clue.id, 'BASH')}
              className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border-2 border-ink inline-flex items-center gap-1 transition-colors ${
                myVote === 'BASH'
                  ? 'bg-bash text-white'
                  : 'bg-white text-ink hover:bg-red-50'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              {t.flagBash}
            </button>
            <button
              type="button"
              onClick={() => onToggleFlag(clue.id, 'OTHER')}
              className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border-2 border-ink inline-flex items-center gap-1 transition-colors ${
                myVote && myVote !== 'BASH'
                  ? 'bg-ink text-white'
                  : 'bg-white text-ink hover:bg-stone-100'
              }`}
            >
              <Ban className="w-3.5 h-3.5" />
              {t.flagInvalid}
            </button>
          </div>
          {voteCount > 0 && (
            <span className="text-[11px] font-black text-bash inline-flex items-center gap-0.5">
              <Check className="w-3 h-3" /> {voteCount}
            </span>
          )}
        </div>
      )}
    </motion.div>
  );
}
