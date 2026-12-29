import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { sound } from '../lib/sound';

interface PhaseTimerProps {
  phaseEndsAt: number | null;
  serverNow: number;
  totalSeconds: number;
}

export function PhaseTimer({ phaseEndsAt, serverNow, totalSeconds }: PhaseTimerProps) {
  const offsetRef = useRef(serverNow - Date.now());
  const lastTickRef = useRef<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (!phaseEndsAt) return 0;
    return Math.max(0, Math.ceil((phaseEndsAt - serverNow) / 1000));
  });

  useEffect(() => {
    offsetRef.current = serverNow - Date.now();
  }, [serverNow]);

  useEffect(() => {
    lastTickRef.current = null;
    if (!phaseEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const approxServerNow = Date.now() + offsetRef.current;
      const left = Math.max(0, Math.ceil((phaseEndsAt - approxServerNow) / 1000));
      setSecondsLeft(left);
      if (left > 0 && left <= 5 && lastTickRef.current !== left) {
        lastTickRef.current = left;
        sound.playTick();
      }
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [phaseEndsAt]);

  if (!phaseEndsAt || totalSeconds <= 0) return null;

  const pct = Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100));
  const urgent = secondsLeft <= 8;

  return (
    <div className="w-full flex items-center gap-3">
      <div className="h-3 flex-1 rounded-full bg-[#EAE5F7] border-2 border-ink overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            urgent ? 'bg-bash' : pct < 45 ? 'bg-quizyellow' : 'bg-mint'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div
        className={`w-10 h-10 shrink-0 rounded-full border-2 flex items-center justify-center font-display font-black text-sm shadow-card-sm ${
          urgent
            ? 'bg-bash text-white border-ink animate-pulse'
            : 'bg-white text-ink border-ink ring-2 ring-bash/60'
        }`}
      >
        <span className="sr-only">
          <Clock className="w-3 h-3" />
        </span>
        {secondsLeft}
      </div>
    </div>
  );
}
