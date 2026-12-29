import { AnimatePresence, motion } from 'framer-motion';
import { ReactionEvent } from '@bashword/shared';

const EMOJIS = ['💥', '😂', '😱', '👏', '🔥', '🤔'];

interface ReactionBarProps {
  reactions: ReactionEvent[];
  onSend: (emoji: string) => void;
}

export function ReactionBar({ reactions, onSend }: ReactionBarProps) {
  return (
    <>
      {/* Floating reactions */}
      <div className="pointer-events-none fixed bottom-20 inset-x-0 z-40 flex justify-center overflow-hidden h-48">
        <AnimatePresence>
          {reactions.map((r, idx) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 40, scale: 0.7, x: ((idx % 5) - 2) * 36 }}
              animate={{ opacity: 1, y: -90, scale: 1.1 }}
              exit={{ opacity: 0, y: -150, scale: 0.8 }}
              transition={{ duration: 1.9, ease: 'easeOut' }}
              className="absolute bottom-0 flex items-center gap-1.5 bg-white border-2 border-ink rounded-full px-3 py-1 shadow-card-sm"
            >
              <span className="text-xl">{r.emoji}</span>
              <span className="text-xs font-extrabold text-ink">{r.playerName}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Compact reaction trigger bar */}
      <div className="flex items-center justify-center gap-2 flex-wrap">
        {EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSend(emoji)}
            className="w-11 h-11 rounded-2xl bg-quizyellow border-2 border-ink shadow-card-sm hover:-translate-y-0.5 hover:bg-quizyellowhover active:translate-y-0.5 active:shadow-none transition-all text-lg flex items-center justify-center"
          >
            {emoji}
          </button>
        ))}
      </div>
    </>
  );
}
