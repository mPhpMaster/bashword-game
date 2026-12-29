import { useEffect, useState } from 'react';

interface ReconnectCountdownProps {
  deadline: number | null | undefined;
  serverNow: number;
  suffix?: string;
}

export function ReconnectCountdown({
  deadline,
  serverNow,
  suffix = 's',
}: ReconnectCountdownProps) {
  const [remainingSec, setRemainingSec] = useState<number>(() => {
    if (!deadline) return 0;
    return Math.max(0, Math.ceil((deadline - serverNow) / 1000));
  });

  useEffect(() => {
    if (!deadline) {
      setRemainingSec(0);
      return;
    }
    const clockSkew = serverNow - Date.now();
    const tick = () => {
      const now = Date.now() + clockSkew;
      setRemainingSec(Math.max(0, Math.ceil((deadline - now) / 1000)));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [deadline, serverNow]);

  if (!deadline) return null;

  return (
    <span className="font-display font-black tabular-nums" dir="ltr">
      {remainingSec}
      {suffix}
    </span>
  );
}
