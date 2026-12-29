import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, SmilePlus, X } from 'lucide-react';
import { REACTION_EMOJIS, ReactionEvent } from '@bashword/shared';

const QUICK_EMOJIS = REACTION_EMOJIS.slice(0, 6);
const EXTRA_EMOJIS = REACTION_EMOJIS.slice(6);

interface ReactionBarProps {
  reactions: ReactionEvent[];
  onSend: (emoji: string) => void;
}

export function ReactionBar({ reactions, onSend }: ReactionBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handlePick = (emoji: string) => {
    onSend(emoji);
  };

  return (
    <>
      {/* Floating reactions stream — pinned to the right edge so center gameplay stays clear */}
      <div
        dir="ltr"
        className="pointer-events-none fixed bottom-20 right-4 lg:right-20 z-40 w-56 h-56 overflow-visible"
      >
        <AnimatePresence>
          {reactions.map((r, idx) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 36, scale: 0.72, x: -((idx % 3) * 14) }}
              animate={{ opacity: 1, y: -110, scale: 1.08 }}
              exit={{ opacity: 0, y: -170, scale: 0.82 }}
              transition={{ duration: 2.0, ease: 'easeOut' }}
              className="absolute bottom-0 right-0 flex items-center gap-1.5 bg-white border-2 border-ink rounded-full px-3 py-1 shadow-card-sm whitespace-nowrap"
            >
              <span className="text-xl leading-none">{r.emoji}</span>
              <span className="text-xs font-extrabold text-ink max-w-[110px] truncate">
                {r.playerName}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Desktop / Discord landscape: Vertical Quiz-Pop Reaction Dock on the RIGHT side */}
      <div
        dir="ltr"
        className="hidden md:flex fixed right-3 top-1/2 -translate-y-1/2 z-30 items-center gap-2"
      >
        {/* Expandable extra emojis panel (slides out to the left of the rail) */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, x: 12, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 12, scale: 0.94 }}
              transition={{ duration: 0.15 }}
              className="bg-white border-2 border-ink rounded-2xl p-2 shadow-card grid grid-cols-2 gap-1.5"
            >
              {EXTRA_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handlePick(emoji)}
                  className="w-10 h-10 rounded-xl bg-quizyellow border-2 border-ink shadow-card-sm hover:-translate-y-0.5 hover:bg-quizyellowhover active:translate-y-0.5 active:shadow-none transition-all text-lg flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Always-visible slim vertical quick-reaction rail */}
        <div className="bg-white/95 border-2 border-ink rounded-2xl p-1.5 shadow-card flex flex-col items-center gap-1.5">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handlePick(emoji)}
              className="w-10 h-10 rounded-xl bg-quizyellow border-2 border-ink shadow-card-sm hover:-translate-y-0.5 hover:bg-quizyellowhover active:translate-y-0.5 active:shadow-none transition-all text-lg flex items-center justify-center"
            >
              {emoji}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Hide extra emojis' : 'More emojis'}
            aria-label={expanded ? 'Hide extra emojis' : 'More emojis'}
            className={`w-10 h-8 rounded-xl border-2 border-ink transition-all flex items-center justify-center font-black ${
              expanded
                ? 'bg-quizpurple text-white'
                : 'bg-[#F5F3FA] text-ink hover:bg-quizpurple/15'
            }`}
          >
            {expanded ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile / narrow screens: Compact floating button on bottom-RIGHT that toggles all 12 emojis */}
      <div dir="ltr" className="md:hidden fixed right-3 bottom-4 z-30 flex flex-col items-end gap-2">
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.92 }}
              transition={{ duration: 0.15 }}
              className="bg-white border-2 border-ink rounded-2xl p-2 shadow-card grid grid-cols-4 gap-1.5"
            >
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handlePick(emoji)}
                  className="w-10 h-10 rounded-xl bg-quizyellow border-2 border-ink shadow-card-sm active:translate-y-0.5 active:shadow-none transition-all text-lg flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle reactions"
          className={`w-12 h-12 rounded-2xl border-2 border-ink shadow-card flex items-center justify-center transition-all ${
            mobileOpen ? 'bg-quizpurple text-white' : 'bg-quizyellow text-ink'
          }`}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <SmilePlus className="w-6 h-6" />}
        </button>
      </div>
    </>
  );
}
