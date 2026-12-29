import { useState } from 'react';
import { Player } from '@bashword/shared';

interface PlayerAvatarProps {
  player: Pick<Player, 'name' | 'avatarColor' | 'avatarEmoji' | 'avatarUrl'>;
  size?: 'sm' | 'md';
}

export function PlayerAvatar({ player, size = 'md' }: PlayerAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const dims =
    size === 'sm'
      ? 'w-7 h-7 rounded-full text-xs'
      : 'w-10 h-10 rounded-xl text-xl';

  if (player.avatarUrl && !imgFailed) {
    return (
      <img
        src={player.avatarUrl}
        alt={player.name}
        onError={() => setImgFailed(true)}
        className={`${dims} border-2 border-ink object-cover shrink-0 bg-white`}
      />
    );
  }

  return (
    <span
      className={`${dims} border-2 border-ink flex items-center justify-center shrink-0`}
      style={{ backgroundColor: player.avatarColor }}
    >
      {player.avatarEmoji}
    </span>
  );
}
