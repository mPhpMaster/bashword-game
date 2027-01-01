import { DiscordSDK } from '@discord/embedded-app-sdk';

export interface DiscordParticipant {
  id: string;
  username: string;
  globalName: string;
  avatarUrl?: string;
}

export interface DiscordSession {
  sdk: DiscordSDK;
  instanceId: string;
  channelId: string | null;
  guildId: string | null;
  user: DiscordParticipant;
  participants: DiscordParticipant[];
}

let activeDiscordSdk: DiscordSDK | null = null;

export async function openExternalUrl(url: string): Promise<'opened' | 'blocked'> {
  if (activeDiscordSdk) {
    try {
      const res = await activeDiscordSdk.commands.openExternalLink({ url });
      if (res && res.opened === false) {
        return 'blocked';
      }
      return 'opened';
    } catch {
      return 'blocked';
    }
  }
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  return win ? 'opened' : 'blocked';
}

export function isRunningInDiscord(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.has('frame_id') ||
    params.has('instance_id') ||
    window.location.hostname.endsWith('.discordsays.com')
  );
}

export function getApiBasePrefix(): string {
  return isRunningInDiscord() ? '/.proxy' : '';
}

function buildDiscordAvatarUrl(userId: string, avatarHash?: string | null): string | undefined {
  if (!avatarHash) return undefined;
  return `https://cdn.discordapp.com/avatars/${userId}/${avatarHash}.png?size=128`;
}

function mapParticipant(u: {
  id: string;
  username: string;
  global_name?: string | null;
  nickname?: string | null;
  avatar?: string | null;
}): DiscordParticipant {
  return {
    id: u.id,
    username: u.username,
    globalName: u.nickname || u.global_name || u.username,
    avatarUrl: buildDiscordAvatarUrl(u.id, u.avatar),
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, errorCode: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(errorCode)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function resolveDiscordClientId(): Promise<string> {
  // 1. Inside Discord Activity iframe, hostname is literally "<CLIENT_ID>.discordsays.com"!
  const hostMatch = window.location.hostname.match(/^(\d{17,20})\.discordsays\.com$/);
  if (hostMatch?.[1]) return hostMatch[1];

  // 2. Optional build-time Vite env
  const buildTimeId = (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_DISCORD_CLIENT_ID;
  if (buildTimeId && /^\d{17,20}$/.test(buildTimeId.trim())) return buildTimeId.trim();

  // 3. Fallback to backend public config
  const prefix = getApiBasePrefix();
  const res = await fetch(`${prefix}/api/discord/config`);
  if (!res.ok) {
    throw new Error('FAILED_TO_LOAD_DISCORD_CONFIG');
  }
  const data = (await res.json()) as { clientId?: string; configured?: boolean; error?: string };
  if (data.error) {
    throw new Error(data.error);
  }
  if (!data.clientId || !/^\d{17,20}$/.test(data.clientId)) {
    throw new Error('DISCORD_CLIENT_ID_MISSING_OR_INVALID');
  }
  return data.clientId;
}

export async function initDiscordActivity(
  onParticipantsChanged?: (participants: DiscordParticipant[]) => void
): Promise<DiscordSession> {
  const clientId = await resolveDiscordClientId();
  const discordSdk = new DiscordSDK(clientId);
  activeDiscordSdk = discordSdk;

  await withTimeout(discordSdk.ready(), 12000, 'DISCORD_SDK_READY_TIMEOUT');

  // 1. Request OAuth2 authorization code from Discord client
  const { code } = await withTimeout(
    discordSdk.commands.authorize({
      client_id: clientId,
      response_type: 'code',
      state: '',
      prompt: 'none',
      scope: ['identify'],
    }),
    20000,
    'DISCORD_AUTHORIZE_TIMEOUT'
  );

  // 2. Exchange authorization code for access token via Bashword backend
  const prefix = getApiBasePrefix();
  const tokenRes = await fetch(`${prefix}/api/discord/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });

  if (!tokenRes.ok) {
    const errBody = await tokenRes.text().catch(() => '');
    throw new Error(`DISCORD_TOKEN_EXCHANGE_FAILED: ${errBody}`);
  }

  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) {
    throw new Error('DISCORD_ACCESS_TOKEN_MISSING');
  }

  // 3. Authenticate embedded SDK session
  const auth = await discordSdk.commands.authenticate({ access_token });
  if (!auth?.user) {
    throw new Error('DISCORD_AUTHENTICATE_FAILED');
  }

  const currentUser = mapParticipant(auth.user);

  // 4. Read all participants currently connected in this Discord Activity room
  let participants: DiscordParticipant[] = [currentUser];
  try {
    const res = await discordSdk.commands.getInstanceConnectedParticipants();
    if (res?.participants && res.participants.length > 0) {
      participants = res.participants.map(mapParticipant);
    }
  } catch {
    // Non-fatal fallback: still have currentUser
  }

  // 5. Subscribe to live joins/leaves in the Discord Activity instance
  if (onParticipantsChanged) {
    try {
      await discordSdk.subscribe('ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE', (event) => {
        if (event?.participants) {
          onParticipantsChanged(event.participants.map(mapParticipant));
        }
      });
    } catch {
      // ignore if subscription unavailable
    }
  }

  return {
    sdk: discordSdk,
    instanceId: discordSdk.instanceId,
    channelId: discordSdk.channelId,
    guildId: discordSdk.guildId,
    user: currentUser,
    participants,
  };
}
