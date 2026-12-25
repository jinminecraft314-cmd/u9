import type {
  AudioDeviceConfig,
  ChatMessage,
  DiscordRpcConfig,
  FriendEntry,
  Instance,
  MinecraftAccount,
  SkinEntry,
  VcRoom,
} from '../types/launcher';

// Start cleanly logged out with zero instances
export const INITIAL_INSTANCES: Instance[] = [];
export const INITIAL_ACCOUNTS: MinecraftAccount[] = [];
export const INITIAL_FRIENDS: FriendEntry[] = [];
export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [];
export const INITIAL_SKINS: SkinEntry[] = [];

export const FROST_AI_FRIEND_UUID = '00000000-0000-4000-8000-00000000f057';
export const FROST_AI_FRIEND_NAME = 'Frostlauncher';

export const INITIAL_DISCORD_RPC: DiscordRpcConfig = {
  enabled: true,
  clientId: '',
  appName: 'Frostlauncher',
  showInstanceName: true,
  showVersionAndLoader: true,
  showWorldOrServer: true,
  showElapsedTime: true,
  showDownloadButton: false,
  customState: 'ロビーで待機中',
};

export const INITIAL_AUDIO_DEVICES: AudioDeviceConfig = {
  micDeviceId: '',
  speakerDeviceId: '',
  noiseSuppression: true,
  echoCancellation: true,
  autoGainControl: true,
  noiseGateEnabled: true,
  noiseGateThreshold: 14,
  highPassFilter: true,
};

// No pre-made lobby VC rooms per user request
export const INITIAL_VC_ROOMS: VcRoom[] = [];

export const MC_VERSIONS = [
  '26.4.1',
  '26.4',
  '26.3',
  '26.2',
  '26.1.2',
  '26.1.1',
  '26.1',
  '1.21.11',
  '1.21.10',
  '1.21.9',
  '1.21.8',
  '1.21.7',
  '1.21.6',
  '1.21.5',
  '1.21.4',
  '1.21.3',
  '1.21.1',
  '1.21',
  '1.20.6',
  '1.20.4',
  '1.20.1',
  '1.19.4',
  '1.18.2',
  '1.16.5',
  '1.16.1',
  '1.8.9',
];

import frostIconUrl from '../assets/images/frost_icon.png';
import frostHeroBgUrl from '../assets/images/frost_hero_atmosphere_1797755335851.jpg';

export const FROST_LOGO_PATH = frostIconUrl;
export const FROST_HERO_BG_PATH = frostHeroBgUrl;
