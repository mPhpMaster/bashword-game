import { motion } from 'framer-motion';
import { AlertTriangle, Ban, Flame, Check } from 'lucide-react';
import { FlagReason, Locale, Player, ProjectedClue } from '@bashword/shared';
import { getT } from '../i18n';
import { PlayerAvatar } from './PlayerAvatar';
import { SearchWordButton } from './SearchWordButton';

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
  'bg-bash text-white border-ink',
  'bg-orange-400 text-ink border-ink',
  'bg-pink-400 text-ink border-ink',
  'bg-rose-400 text-white border-ink',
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

  // Signature Quiz-Pop yellow pill cards for surviving clues!
  const groupStyle = isBashed
    ? BASH_GROUP_COLORS[getGroupIndex(clue.bashGroupId)]
    : isInvalid
    ? 'bg-stone-200 border-ink text-stone-700'
    : 'bg-quizyellow border-ink text-ink';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={
        isBashed
          ? { opacity: 0.95, scale: 1, x: [0, -5, 5, -3, 3, 0] }
          : { opacity: 1, scale: 1, x: 0 }
      }
      transition={{ duration: 0.35 }}
      className={`relative rounded-2xl border-2 p-4 shadow-card-sm flex flex-col justify-between gap-2.5 ${groupStyle}`}
    >
      {/* Top Row: Author & Status Badge */}
      <div className="flex items-center justify-between gap-2">
        {showAuthor && author ? (
          <div className="flex items-center gap-2 min-w-0">
            <PlayerAvatar player={author} size="sm" />
            <span className="text-xs font-extrabold truncate">{author.name}</span>
          </div>
        ) : (
          <span className="w-7 h-7 rounded-full bg-white border-2 border-ink text-xs font-black flex items-center justify-center text-ink">
            {String.fromCharCode(65 + (clue.slotIndex % 26))}
          </span>
        )}

        <span
          className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border-2 border-ink shrink-0 ${
            clue.status === 'VALID'
              ? 'bg-mint text-ink'
              : isBashed
              ? 'bg-white text-bash'
              : 'bg-ink text-white'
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

      {/* Main Clue Text + Google Search icon */}
      <div className="py-2 flex items-center justify-center gap-2">
        <span
          className={`text-2xl sm:text-3xl font-black tracking-tight break-words ${
            isEliminated ? 'line-through decoration-4 decoration-ink opacity-85' : ''
          }`}
        >
          {clue.rawText}
        </span>
        {clue.rawText && (
          <SearchWordButton
            word={clue.rawText}
            locale={locale}
            size="sm"
            tone="on-yellow"
          />
        )}
      </div>

      {/* Soft Warnings */}
      {clue.warnings.length > 0 && clue.status === 'VALID' && (
        <div className="flex flex-wrap gap-1 justify-center">
          {clue.warnings.map((w) => (
            <span
              key={w}
              className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-white text-ink border-2 border-ink rounded-full px-2.5 py-0.5"
            >
              <AlertTriangle className="w-3 h-3 shrink-0 text-bash" />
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
        <div className="pt-2 border-t-2 border-ink/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFlag(clue.id, 'BASH')}
              className={`text-xs font-extrabold px-2.5 py-1 rounded-xl border-2 border-ink inline-flex items-center gap-1 transition-colors ${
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
              className={`text-xs font-extrabold px-2.5 py-1 rounded-xl border-2 border-ink inline-flex items-center gap-1 transition-colors ${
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
            <span className="text-[11px] font-black bg-white text-bash border border-ink rounded-full px-2 py-0.5 inline-flex items-center gap-0.5">
              <Check className="w-3 h-3" /> {voteCount}
            </span>
          )}
        </div>
      )}
    </motion.div>
  );
}
