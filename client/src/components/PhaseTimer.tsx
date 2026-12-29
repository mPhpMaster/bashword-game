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
    <div className="w-full">
      <div className="flex items-center justify-between text-xs font-extrabold mb-1.5">
        <span className={`inline-flex items-center gap-1 ${urgent ? 'text-rose-600 animate-pulse' : 'text-muted'}`}>
          <Clock className="w-3.5 h-3.5" />
          {secondsLeft}s
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-orange-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            urgent
              ? 'bg-gradient-to-r from-rose-500 to-red-500'
              : pct < 45
              ? 'bg-gradient-to-r from-coral to-peach'
              : 'bg-gradient-to-r from-emerald-500 to-teal-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
