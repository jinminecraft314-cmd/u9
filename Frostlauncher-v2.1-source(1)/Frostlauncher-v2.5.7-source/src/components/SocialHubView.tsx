import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  CopyPlus,
  Download,
  Film,
  HeadphoneOff,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Music,
  Phone,
  PhoneOff,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Share2,
  Smile,
  SmilePlus,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { getFrostDesktop } from '../services/desktopBridge';
import {
  SOUNDBOARD_PRESETS,
  type SoundboardPreset,
} from '../services/sounds';
import type {
  AudioDeviceConfig,
  BlockedUser,
  ChatMessage,
  FriendEntry,
  FriendRequest,
  GroupEntry,
  Instance,
  LanguageCode,
  MinecraftAccount,
  OnlinePeer,
  RecommendedConfigPatch,
  ShareCard,
  SoundboardEntry,
  StickerEntry,
  VcParticipant,
} from '../types/launcher';
import { FROST_AI_FRIEND_NAME, FROST_AI_FRIEND_UUID } from '../data/initialInstances';
import { t } from '../data/i18n';
import { McAvatar } from './McAvatar';
import { SkinHeadThumb } from './SkinsView';
import type { SkinEntry } from '../types/launcher';

interface SocialHubViewProps {
  activeAccount: MinecraftAccount | null;
  activeSkin?: SkinEntry | null;
  friends: FriendEntry[];
  groups: GroupEntry[];
  blockedUsers: BlockedUser[];
  friendRequests: FriendRequest[];
  onlinePeers: OnlinePeer[];
  messages: ChatMessage[];
  stickers: StickerEntry[];
  instances: Instance[];
  selectedChannelId: string;
  activeVcRoomId: string | null;
  activeVcLabel: string;
  vcMuted: boolean;
  vcDeafened: boolean;
  vcParticipants: VcParticipant[];
  audioDevices: AudioDeviceConfig;
  language: LanguageCode;
  onSelectChannel: (channelId: string) => void;
  onSendFriendRequest: (mcid: string) => void;
  onRespondRequest: (requestId: string, accept: boolean) => void;
  onRemoveFriend: (friend: FriendEntry) => void;
  onBlockUser: (target: { uuid: string; name: string }) => void;
  onUnblockUser: (uuid: string) => void;
  onToggleReaction: (channelId: string, messageId: string, emoji: string) => void;
  onCreateGroup: (name: string, memberUuids: string[]) => void;
  onAddGroupMember: (groupId: string, friend: FriendEntry) => void;
  onLeaveGroup: (groupId: string) => void;
  onStartGroupCall: (group: GroupEntry) => void;
  onSendMessage: (
    channelId: string,
    content: string,
    options?: {
      sticker?: StickerEntry;
      imageDataUrl?: string;
      imageName?: string;
      videoDataUrl?: string;
      videoSendB64?: string;
      videoName?: string;
      videoMimeType?: string;
      videoSizeBytes?: number;
      shareCard?: ShareCard;
    }
  ) => Promise<void> | void;
  onAddSticker: (sticker: StickerEntry) => void;
  onDeleteSticker: (id: string) => void;
  onApplyAiConfig: (patch: RecommendedConfigPatch) => void;
  onImportSharedCard: (card: ShareCard) => void;
  onStartDirectCall: (friend: FriendEntry) => void;
  onLeaveVc: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onChangeMicDevice: (deviceId: string) => void;
  onChangeSpeakerDevice: (deviceId: string) => void;
  vcPeerVolumes: Record<string, number>;
  soundboard: SoundboardEntry[];
  onChangePeerVolume: (uuidOrPeerId: string, volume: number) => void;
  onAddSoundboard: (entry: SoundboardEntry) => void;
  onDeleteSoundboard: (id: string) => void;
  onPlaySoundboard: (entry: SoundboardEntry) => void;
  onPlaySoundboardPreset?: (preset: SoundboardPreset) => void;
  onClearChannelHistory?: (channelId: string) => void;
  onClearAllDmHistory?: () => void;
  onRefreshOnlinePeers?: () => void;
  onOpenLogin: () => void;
  onNotify: (msg: string) => void;
  onTestDmRelay?: () => void;
  onCreateVcOffer?: () => Promise<string | null>;
  onAcceptVcOffer?: (code: string) => Promise<string | null>;
  onAcceptVcAnswer?: (code: string) => Promise<boolean>;
  vcLocalScreenStream?: MediaStream | null;
  vcRemoteScreens?: Array<{ peerId: string; name: string; stream: MediaStream }>;
  onStartScreenShare?: (opts: { width: number; height: number; fps: number; audio: boolean }) => Promise<boolean>;
  onStopScreenShare?: () => void;
  onOpenNewWindow?: () => void;
  profileId?: string;
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '😮', '🎉', '👏', '💀'];

const RECENT_EMOJIS_KEY = 'frost-recent-emojis-v1';

const EMOJI_CATEGORIES: Array<{ id: string; label: string; icon: string; emojis: string[] }> = [
  {
    id: 'popular',
    label: 'よく使う',
    icon: '⭐',
    emojis: [
      '😀', '😂', '🤣', '🥹', '😍', '🥰', '😎', '🤩', '🤔', '😭', '😡', '🤯', '🥳', '😴', '🙏', '💯',
      '👍', '👎', '❤️', '🔥', '🎉', '✨', '👏', '🤝', '🫡', '🫶', '💪', '👀', '💀', '🚀', '⭐', '❓',
    ],
  },
  {
    id: 'faces',
    label: '表情',
    icon: '😀',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '🫠', '😉', '😊', '😇', '🥰', '😍',
      '🤩', '😘', '😗', '😚', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🫢', '🫣', '🤫', '🤔',
      '🫡', '🤐', '🤨', '😐', '😑', '😶', '🫥', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤',
      '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '🥸', '😎',
      '🤓', '🧐', '😕', '🫤', '😟', '🙁', '😮', '😯', '😲', '😳', '🥺', '🥹', '😦', '😧', '😨', '😰',
      '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈',
      '👿', '💀', '☠️', '💩', '🤡', '👻', '👽', '👾', '🤖', '😺', '😸', '😹', '😻', '😼', '😽', '🙀',
    ],
  },
  {
    id: 'hands',
    label: 'ハンド',
    icon: '👍',
    emojis: [
      '👍', '👎', '👏', '🙌', '🫶', '👐', '🤲', '🤝', '🙏', '✍️', '💅', '🤳', '💪', '🦾', '✌️', '🤞',
      '🫰', '🤟', '🤘', '🤙', '👌', '🤌', '🤏', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖',
      '👋', '🫡', '👊', '✊', '🤛', '🤜', '🥹', '🫠', '🫂', '🧠', '👀', '👁️', '👂', '👃', '💋', '🩸',
    ],
  },
  {
    id: 'hearts',
    label: 'ハート',
    icon: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '🩵', '💙', '💜', '🖤', '🩶', '🤍', '🤎', '💔', '❤️‍🔥', '❤️‍🩹', '❣️', '💕',
      '💞', '💓', '💗', '💖', '💘', '💝', '💟', '♥️', '💯', '💢', '💥', '💫', '💦', '💨', '💤', '✨',
    ],
  },
  {
    id: 'gaming',
    label: 'ゲーム・マイクラ',
    icon: '⛏️',
    emojis: [
      '🎮', '🕹️', '👾', '⛏️', '🪓', '🗡️', '⚔️', '🛡️', '🏹', '💎', '🪙', '🧱', '🪨', '🪵', '🌲', '🌳',
      '🌋', '🏔️', '❄️', '🧊', '🔥', '💧', '⚡', '🌩️', '🧪', '🧬', '🔮', '🧭', '🗺️', '🧰', '🔑', '🔒',
      '🏆', '🥇', '🥈', '🥉', '🎯', '🎲', '🃏', '♟️', '🎧', '🎤', '🎙️', '🔊', '📢', '🥁', '🎸', '🎹',
      '🐉', '🧟', '💀', '🕷️', '🐺', '🐱', '🐶', '🐷', '🐮', '🐑', '🐔', '🐝', '🐢', '🦊', '🐼', '🐸',
    ],
  },
  {
    id: 'nature',
    label: '自然・動物',
    icon: '🌿',
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵',
      '🐧', '🐦', '🐤', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌', '🐞',
      '🌸', '🌺', '🌻', '🌹', '🌷', '🌼', '🍀', '🌿', '🍁', '🍂', '🍃', '🌵', '🌴', '🌊', '🌈', '⭐',
      '🌟', '🌠', '🌙', '☀️', '⛅', '🌧️', '⛈️', '❄️', '☃️', '🌪️', '☄️', '🔥', '💧', '🫧', '🪐', '🌍',
    ],
  },
  {
    id: 'food',
    label: '食べ物',
    icon: '🍜',
    emojis: [
      '🍎', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🍍', '🥝', '🍅', '🥑', '🌽',
      '🍞', '🥐', '🥖', '🥨', '🧀', '🥚', '🍳', '🥞', '🧇', '🥓', '🍔', '🍟', '🍕', '🌭', '🌮', '🌯',
      '🍣', '🍱', '🍛', '🍜', '🍝', '🍙', '🍚', '🍘', '🥟', '🍤', '🍰', '🎂', '🧁', '🍩', '🍪', '🍫',
      '🍬', '🍭', '🍮', '🍯', '🍦', '🍨', '☕', '🍵', '🧋', '🥤', '🧃', '🥛', '🍺', '🍻', '🥂', '🍷',
    ],
  },
  {
    id: 'symbols',
    label: '記号・乗物',
    icon: '🚀',
    emojis: [
      '🚀', '✈️', '🛸', '🚗', '🏎️', '🏍️', '🚲', '🚄', '🚢', '⛵', '🏠', '🏰', '🗼', '🗽', '🎆', '🎇',
      '🎉', '🎊', '🎈', '🎁', '🎀', '🎏', '🎐', '🎃', '🎄', '🔔', '📣', '💡', '📱', '💻', '🖥️', '⌨️',
      '✅', '❌', '⭕', '❗', '❓', '⚠️', '🚫', '♻️', '💤', '🎵', '🎶', '📌', '📍', '✏️', '📝', '🔗',
    ],
  },
];

function loadRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_EMOJIS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string').slice(0, 16) : [];
  } catch {
    return [];
  }
}

function saveRecentEmoji(emoji: string): string[] {
  const prev = loadRecentEmojis().filter((e) => e !== emoji);
  const next = [emoji, ...prev].slice(0, 16);
  try {
    localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function extractYoutubeId(text: string): string | undefined {
  const m = text.match(
    /(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  return m?.[1];
}

function isAiFriendEntry(f: FriendEntry): boolean {
  return Boolean(
    f.isAi ||
      f.uuid === FROST_AI_FRIEND_UUID ||
      f.mcid.toLowerCase() === 'frostlauncher'
  );
}

export const SocialHubView: React.FC<SocialHubViewProps> = ({
  activeAccount,
  activeSkin,
  friends,
  groups,
  blockedUsers,
  friendRequests,
  onlinePeers,
  messages,
  stickers,
  instances,
  selectedChannelId,
  activeVcRoomId,
  activeVcLabel,
  vcMuted,
  vcDeafened,
  vcParticipants,
  audioDevices,
  language,
  onSelectChannel,
  onSendFriendRequest,
  onRespondRequest,
  onRemoveFriend,
  onBlockUser,
  onUnblockUser,
  onToggleReaction,
  onCreateGroup,
  onAddGroupMember,
  onLeaveGroup,
  onStartGroupCall,
  onSendMessage,
  onAddSticker,
  onDeleteSticker,
  onApplyAiConfig,
  onImportSharedCard,
  onStartDirectCall,
  onLeaveVc,
  onToggleMute,
  onToggleDeafen,
  onChangeMicDevice,
  onChangeSpeakerDevice,
  vcPeerVolumes,
  soundboard,
  onChangePeerVolume,
  onAddSoundboard,
  onDeleteSoundboard,
  onPlaySoundboard,
  onPlaySoundboardPreset,
  onClearChannelHistory,
  onClearAllDmHistory,
  onRefreshOnlinePeers,
  onOpenLogin,
  onNotify,
  onTestDmRelay,
  onCreateVcOffer,
  onAcceptVcOffer,
  onAcceptVcAnswer,
  vcLocalScreenStream,
  vcRemoteScreens = [],
  onStartScreenShare,
  onStopScreenShare,
  onOpenNewWindow,
  profileId,
}) => {
  const [friendInput, setFriendInput] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiCategory, setEmojiCategory] = useState<string>('popular');
  const [emojiSearch, setEmojiSearch] = useState('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showP2pPanel, setShowP2pPanel] = useState(false);
  const [showAudioPanel, setShowAudioPanel] = useState(false);
  const [showSoundboard, setShowSoundboard] = useState(false);
  const [showScreenPanel, setShowScreenPanel] = useState(false);
  const [screenQuality, setScreenQuality] = useState<'480p' | '720p' | '1080p'>('720p');
  const [screenFps, setScreenFps] = useState<15 | 30 | 60>(30);
  const [screenAudio, setScreenAudio] = useState(false);
  const [showScreenSourceModal, setShowScreenSourceModal] = useState(false);
  const [screenSourceTab, setScreenSourceTab] = useState<'screen' | 'window'>('screen');
  const [loadingScreenSources, setLoadingScreenSources] = useState(false);
  const [screenSources, setScreenSources] = useState<
    Array<{ id: string; name: string; kind: 'screen' | 'window'; thumbnailDataUrl: string }>
  >([]);
  const [expandedScreenStream, setExpandedScreenStream] = useState<{ label: string; stream: MediaStream } | null>(null);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupSelectedUuids, setNewGroupSelectedUuids] = useState<string[]>([]);
  const [showInviteMember, setShowInviteMember] = useState(false);
  const [showBlockedList, setShowBlockedList] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'remove_friend' | 'block_friend' | 'leave_group' | 'clear_channel' | 'clear_all_dm' | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [p2pInput, setP2pInput] = useState('');
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [playingYoutubeId, setPlayingYoutubeId] = useState<string | null>(null);
  const [micList, setMicList] = useState<MediaDeviceInfo[]>([]);
  const [speakerList, setSpeakerList] = useState<MediaDeviceInfo[]>([]);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<
    | { kind: 'msg'; x: number; y: number; msg: ChatMessage; ytId?: string }
    | { kind: 'friend'; x: number; y: number; friend: FriendEntry }
    | { kind: 'group'; x: number; y: number; group: GroupEntry }
    | null
  >(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const stickerInputRef = useRef<HTMLInputElement | null>(null);
  const soundInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevChannelRef = useRef<string>('');

  const refreshDevices = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicList(devices.filter((d) => d.kind === 'audioinput'));
      setSpeakerList(devices.filter((d) => d.kind === 'audiooutput'));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void refreshDevices();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const handler = () => void refreshDevices();
    md.addEventListener('devicechange', handler);
    return () => md.removeEventListener('devicechange', handler);
  }, []);

  useEffect(() => {
    if (showAudioPanel) void refreshDevices();
  }, [showAudioPanel]);

  useEffect(() => {
    setConfirmAction(null);
    setShowInviteMember(false);
    setReactionPickerMsgId(null);
  }, [selectedChannelId]);

  const canonicalFor = (peerId?: string) => {
    if (!activeAccount || !peerId) return '';
    const [a, b] = [activeAccount.uuid.toLowerCase(), peerId.toLowerCase()].sort();
    return `dm:${a}__${b}`;
  };

  const activeFriend = useMemo(() => {
    if (!selectedChannelId.startsWith('dm:')) return null;
    const raw = selectedChannelId.slice(3).toLowerCase();
    return (
      friends.find((f) => {
        const fid = f.id.toLowerCase();
        const fuuid = (f.uuid || f.id).toLowerCase();
        const canon = canonicalFor(f.uuid || f.id).slice(3);
        return raw === fid || raw === fuuid || raw === canon;
      }) || null
    );
  }, [friends, selectedChannelId, activeAccount?.uuid]);

  const activeGroup = useMemo(() => {
    if (!selectedChannelId.startsWith('group:')) return null;
    const gid = selectedChannelId.slice(6);
    return groups.find((g) => g.id === gid) || null;
  }, [groups, selectedChannelId]);

  const humanFriends = useMemo(
    () => friends.filter((f) => !isAiFriendEntry(f)),
    [friends]
  );

  const invitableFriendsForGroup = useMemo(() => {
    if (!activeGroup) return [];
    const existing = new Set(activeGroup.members.map((m) => m.uuid.toLowerCase()));
    return humanFriends.filter((f) => !existing.has((f.uuid || f.id).toLowerCase()));
  }, [activeGroup, humanFriends]);

  const channelMessages = useMemo(() => {
    if (!selectedChannelId) return [];
    if (activeGroup) {
      return messages.filter((m) => m.channelId.toLowerCase() === selectedChannelId.toLowerCase());
    }
    if (!activeFriend) return messages.filter((m) => m.channelId === selectedChannelId);
    const fid = `dm:${activeFriend.id}`.toLowerCase();
    const fuuid = `dm:${activeFriend.uuid || activeFriend.id}`.toLowerCase();
    const canon = canonicalFor(activeFriend.uuid || activeFriend.id).toLowerCase();
    return messages.filter((m) => {
      const ch = m.channelId.toLowerCase();
      return ch === selectedChannelId.toLowerCase() || ch === fid || ch === fuuid || ch === canon;
    });
  }, [messages, selectedChannelId, activeFriend, activeGroup, activeAccount?.uuid]);

  const canChat = Boolean(activeFriend || activeGroup);
  const incomingRequests = friendRequests.filter((r) => r.direction === 'incoming');

  const scrollToBottom = (behavior: ScrollBehavior = 'auto') => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
  };

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el || !canChat) return;
    const channelChanged = prevChannelRef.current !== selectedChannelId;
    prevChannelRef.current = selectedChannelId;
    if (channelChanged) {
      requestAnimationFrame(() => scrollToBottom('auto'));
      return;
    }
    if (isNearBottomRef.current) {
      requestAnimationFrame(() => scrollToBottom('auto'));
    } else {
      setShowScrollBottom(true);
    }
  }, [selectedChannelId, channelMessages.length, canChat]);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
    };
  }, [ctxMenu]);

  const openCtxMenu = (
    e: React.MouseEvent,
    payload:
      | { kind: 'msg'; msg: ChatMessage; ytId?: string }
      | { kind: 'friend'; friend: FriendEntry }
      | { kind: 'group'; group: GroupEntry }
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 230);
    const y = Math.min(e.clientY, window.innerHeight - 260);
    setCtxMenu({ ...payload, x: Math.max(8, x), y: Math.max(8, y) });
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !canChat || sending) return;
    setSending(true);
    setDraft('');
    setShowEmojiPicker(false);
    try {
      await onSendMessage(selectedChannelId, text);
    } finally {
      setSending(false);
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canChat) return;
    if (file.size > 4 * 1024 * 1024) {
      onNotify('画像は4MB以下にしてください');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void onSendMessage(selectedChannelId, '', {
          imageDataUrl: reader.result,
          imageName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVideoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canChat) return;
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'video/x-matroska'];
    const extOk = /\.(mp4|webm|mov|ogv|ogg|mkv)$/i.test(file.name);
    if (!allowed.includes(file.type) && !extOk) {
      onNotify('MP4 / WebM / MOV / OGG / MKV 形式の動画のみ対応しています');
      return;
    }
    const maxBytes = 2 * 1024 * 1024 * 1024; // 2 GB
    if (file.size > maxBytes) {
      onNotify('動画は2GB以下にしてください');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const relayLimit = 10 * 1024 * 1024; // encrypted ntfy relay ceiling

    if (file.size <= relayLimit) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = dataUrl.indexOf(',');
        const rawB64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : undefined;
        void onSendMessage(selectedChannelId, '', {
          videoDataUrl: objectUrl,
          videoSendB64: rawB64,
          videoName: file.name,
          videoMimeType: file.type || 'video/mp4',
          videoSizeBytes: file.size,
        });
      };
      reader.readAsDataURL(file);
    } else {
      onNotify('大容量動画を追加しました（2GBまでローカル再生・保存対応。相手への直接送信は10MBまで）');
      void onSendMessage(selectedChannelId, '', {
        videoDataUrl: objectUrl,
        videoName: file.name,
        videoMimeType: file.type || 'video/mp4',
        videoSizeBytes: file.size,
      });
    }
  };

  const handleStickerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (stickers.length >= 10) {
      onNotify('スタンプは1ユーザーあたり最大10個までです');
      return;
    }
    if (!['image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      onNotify('PNG / GIF / WebP 形式のみ登録できます');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify('スタンプ画像は2MB以下にしてください');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onAddSticker({
          id: `stk-${Date.now()}`,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 16) || 'スタンプ',
          dataUrl: reader.result,
          mimeType: file.type as StickerEntry['mimeType'],
          createdAt: new Date().toISOString(),
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) {
      onNotify('グループ名を入力してください');
      return;
    }
    onCreateGroup(trimmed, newGroupSelectedUuids);
    setNewGroupName('');
    setNewGroupSelectedUuids([]);
    setShowCreateGroup(false);
  };

  const toggleGroupMemberPick = (uuid: string) => {
    setNewGroupSelectedUuids((prev) =>
      prev.includes(uuid) ? prev.filter((u) => u !== uuid) : [...prev, uuid]
    );
  };

  if (!activeAccount) {
    return (
      <div className="flex-1 flex items-center justify-center bg-frost-bg p-6">
        <div className="rounded-3xl bg-frost-surface border border-[var(--frost-border)] p-10 text-center max-w-md space-y-4">
          <h2 className="text-xl font-bold text-white">フレンド・グループ・VC・AI相談</h2>
          <p className="text-xs text-[#9AA4B4] leading-relaxed">
            Microsoftアカウントでログインすると、E2EE暗号化DM・フレンドグループ・Discord風ボイスチャット・リアクション・オリジナルスタンプ・自動承認AI「Frostlauncher」が利用できます。
          </p>
          <div className="flex flex-col gap-2">
            <button
              onClick={onOpenLogin}
              className="h-10 px-6 rounded-xl frost-primary-btn text-xs font-bold"
            >
              Microsoftでログイン
            </button>
            {onOpenNewWindow && (
              <button
                onClick={onOpenNewWindow}
                className="h-9 px-4 rounded-xl bg-frost-input hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-[#C5CEDD] inline-flex items-center justify-center gap-1.5"
              >
                <CopyPlus className="w-3.5 h-3.5 text-frost-ice" />
                <span>別アカウント用ウィンドウを開く</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 min-h-0 flex bg-frost-bg overflow-hidden">
      {/* Left Sidebar: Friends, Groups, Blocked & Docked Discord-Style Voice Bar */}
      <aside className="w-72 sm:w-80 shrink-0 border-r border-[var(--frost-border)] bg-frost-rail flex flex-col min-h-0">
        <div className="p-3.5 border-b border-[var(--frost-border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">{t(language, 'friendsTitle')}</h2>
            <button
              onClick={() => onSendFriendRequest(FROST_AI_FRIEND_NAME)}
              className="px-2.5 py-1 rounded-lg bg-[var(--frost-blue-soft)] border border-frost-ice/35 text-[11px] font-semibold text-frost-ice-light inline-flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>{t(language, 'addAiBtn')}</span>
            </button>
          </div>

          {/* Local-first Shareable Friend Code */}
          <div className="rounded-lg bg-frost-bg border border-[var(--frost-border)] px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] text-[#8E99AD]">{t(language, 'friendCodeTitle')}</div>
              <div className="text-[11px] font-mono text-white truncate">
                FROST-{activeAccount.username.toUpperCase().slice(0, 8)}-{activeAccount.uuid.slice(0, 4).toUpperCase()}
              </div>
            </div>
            <button
              onClick={() => {
                const code = `FROST-${activeAccount.username.toUpperCase().slice(0, 8)}-${activeAccount.uuid.slice(0, 4).toUpperCase()}`;
                void navigator.clipboard.writeText(code);
                onNotify(`${t(language, 'copyCode')}: ${code}`);
              }}
              className="p-1.5 rounded bg-frost-surface hover:bg-frost-surface-hover text-frost-ice shrink-0"
              title={t(language, 'copyCode')}
            >
              <Copy className="w-3 h-3" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!friendInput.trim()) return;
              onSendFriendRequest(friendInput.trim());
              setFriendInput('');
            }}
            className="flex items-center gap-1.5"
          >
            <input
              value={friendInput}
              onChange={(e) => setFriendInput(e.target.value)}
              placeholder={t(language, 'addFriendPlaceholder')}
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white focus:border-frost-ice focus:outline-none"
            />
            <button
              type="submit"
              className="h-8 px-2.5 rounded-lg frost-primary-btn text-xs font-semibold shrink-0"
              title={t(language, 'friendsTitle')}
            >
              <UserPlus className="w-3.5 h-3.5" />
            </button>
          </form>
          <p className="text-[10px] text-[#6B7485] leading-snug">
            {t(language, 'serverLessHint')}
            {profileId && profileId !== '1' ? ` (Profile #${profileId})` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {onTestDmRelay && (
              <button
                type="button"
                onClick={onTestDmRelay}
                className="flex-1 h-7 px-2 rounded-lg bg-frost-bg hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[10px] font-semibold text-frost-ice-light inline-flex items-center justify-center gap-1"
                title="リレー経由で自分宛にテスト送信して疎通確認します"
              >
                <Radio className="w-3 h-3" />
                <span>疎通テスト</span>
              </button>
            )}
            {onRefreshOnlinePeers && (
              <button
                type="button"
                onClick={onRefreshOnlinePeers}
                className="h-7 px-2 rounded-lg bg-frost-bg hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[10px] font-semibold text-emerald-200 inline-flex items-center justify-center gap-1"
                title="オンライン状況とリレー接続を再同期します"
              >
                <RefreshCw className="w-3 h-3" />
                <span>更新</span>
              </button>
            )}
            {onClearAllDmHistory && (
              confirmAction === 'clear_all_dm' ? (
                <div className="w-full flex items-center justify-between gap-1 bg-frost-bg border border-red-400/40 rounded-lg px-2 h-7">
                  <span className="text-[10px] text-red-200 font-semibold">全DM履歴を削除?</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllDmHistory();
                        setConfirmAction(null);
                      }}
                      className="px-1.5 h-5 rounded bg-red-600/80 hover:bg-red-500 text-[10px] font-bold text-white"
                    >
                      はい
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-1.5 h-5 rounded bg-white/10 text-[10px] text-[#C5CEDD]"
                    >
                      戻す
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAction('clear_all_dm')}
                  className="h-7 px-2 rounded-lg bg-frost-bg hover:bg-red-500/20 border border-[var(--frost-border)] text-[10px] font-semibold text-[#C5CEDD] hover:text-red-200 inline-flex items-center justify-center gap-1"
                  title="DM・グループの全履歴をクリアします"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>履歴全消去</span>
                </button>
              )
            )}
            {onOpenNewWindow && (
              <button
                type="button"
                onClick={onOpenNewWindow}
                className="flex-1 h-7 px-2 rounded-lg bg-frost-bg hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[10px] font-semibold text-[#C5CEDD] hover:text-white inline-flex items-center justify-center gap-1"
                title="別アカウントで検証する新しいランチャーウィンドウを開きます"
              >
                <CopyPlus className="w-3 h-3" />
                <span>別ウィンドウ</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
          {/* Incoming Requests */}
          {incomingRequests.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1.5 text-[11px] font-semibold text-frost-ice">
                届いた申請 ({incomingRequests.length})
              </div>
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-2.5 rounded-xl bg-frost-surface border border-frost-ice/30 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <McAvatar mcid={req.mcid} size="xs" />
                    <span className="text-xs font-semibold text-white truncate">
                      {req.mcid}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onRespondRequest(req.id, true)}
                      className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35"
                      title="承認"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onRespondRequest(req.id, false)}
                      className="p-1.5 rounded-lg bg-red-500/20 text-red-300 hover:bg-red-500/35"
                      title="拒否"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    {req.uuid && (
                      <button
                        onClick={() => onBlockUser({ uuid: req.uuid, name: req.mcid })}
                        className="p-1.5 rounded-lg bg-white/5 text-[#9AA4B4] hover:bg-red-500/25 hover:text-red-300"
                        title="ブロック"
                      >
                        <Ban className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Friend Groups Section */}
          <div className="space-y-1.5">
            <div className="px-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#9AA4B4] inline-flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>グループ ({groups.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setShowCreateGroup((v) => !v)}
                className="px-1.5 py-0.5 rounded bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[10px] font-semibold text-frost-ice-light inline-flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" />
                <span>新規</span>
              </button>
            </div>

            {showCreateGroup && (
              <form
                onSubmit={handleSubmitCreateGroup}
                className="p-2.5 rounded-xl bg-frost-surface border border-frost-ice/35 space-y-2"
              >
                <input
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="グループ名（例: サバイバル班）"
                  maxLength={32}
                  className="w-full h-8 px-2.5 rounded-lg bg-frost-input border border-[var(--frost-border)] text-xs text-white focus:border-frost-ice focus:outline-none"
                />
                {humanFriends.length > 0 ? (
                  <div className="space-y-1 max-h-32 overflow-y-auto pr-0.5">
                    <div className="text-[10px] text-[#8E99AD]">メンバーを選択</div>
                    {humanFriends.map((f) => {
                      const fUuid = f.uuid || f.id;
                      const checked = newGroupSelectedUuids.includes(fUuid);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => toggleGroupMemberPick(fUuid)}
                          className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-left text-xs border transition-colors ${
                            checked
                              ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-white'
                              : 'bg-frost-bg border-transparent text-[#C5CEDD] hover:bg-frost-surface-hover'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <McAvatar mcid={f.mcid} size="xs" />
                            <span className="truncate">{f.mcid}</span>
                          </div>
                          {checked && <Check className="w-3.5 h-3.5 text-frost-ice shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[10px] text-[#8E99AD]">
                    フレンドなしでも作成して後から招待できます。
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateGroup(false);
                      setNewGroupName('');
                      setNewGroupSelectedUuids([]);
                    }}
                    className="flex-1 h-7 rounded-lg bg-frost-bg border border-[var(--frost-border)] text-[11px] text-[#C5CEDD]"
                  >
                    キャンセル
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-7 rounded-lg frost-primary-btn text-[11px] font-bold"
                  >
                    作成
                  </button>
                </div>
              </form>
            )}

            {groups.length > 0 && (
              <div className="space-y-1">
                {groups.map((g) => {
                  const chId = `group:${g.id}`;
                  const isSelected = activeGroup?.id === g.id;
                  const inThisCall = activeVcRoomId === chId;
                  return (
                    <button
                      key={g.id}
                      onClick={() => onSelectChannel(chId)}
                      onContextMenu={(e) => openCtxMenu(e, { kind: 'group', group: g })}
                      className={`w-full p-2.5 rounded-xl flex items-center gap-2.5 text-left transition-colors border ${
                        isSelected
                          ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45'
                          : 'bg-transparent hover:bg-frost-surface border-transparent'
                      }`}
                    >
                      <div className="relative w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500/30 to-indigo-500/30 border border-frost-ice/30 flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4 text-frost-ice-light" />
                        {inThisCall && (
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-frost-rail absolute -bottom-0.5 -right-0.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">{g.name}</div>
                        <div className="text-[10px] text-[#9AA4B4] truncate">
                          {g.members.length}人{inThisCall ? ' · 通話中' : ''}
                        </div>
                      </div>
                      {(g.unreadCount || 0) > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-frost-blue text-[10px] font-bold text-white flex items-center justify-center frost-keep-white">
                          {g.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Approved Friends */}
          <div className="space-y-1">
            <div className="px-1.5 text-[11px] font-semibold text-[#9AA4B4]">
              フレンド一覧 ({friends.length})
            </div>
            {friends.length === 0 ? (
              <div className="p-4 rounded-xl bg-frost-surface/60 border border-dashed border-[var(--frost-border)] text-[11px] text-[#9AA4B4] text-center leading-relaxed">
                「Frostlauncher」に申請すると自動承認され、RAMやエラー相談ができるAIフレンドになります。
              </div>
            ) : (
              friends.map((f) => {
                const dmId = canonicalFor(f.uuid || f.id) || `dm:${f.id}`;
                const isSelected = activeFriend?.id === f.id;
                const isAi = isAiFriendEntry(f);
                return (
                  <button
                    key={f.id}
                    onClick={() => onSelectChannel(dmId)}
                    onContextMenu={(e) => openCtxMenu(e, { kind: 'friend', friend: f })}
                    className={`w-full p-2.5 rounded-xl flex items-center gap-2.5 text-left transition-colors border ${
                      isSelected
                        ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45'
                        : 'bg-transparent hover:bg-frost-surface border-transparent'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <McAvatar mcid={f.mcid} size="sm" />
                      <span
                        className={`w-2.5 h-2.5 rounded-full border-2 border-frost-rail absolute -bottom-0.5 -right-0.5 ${
                          isAi || f.status === 'online'
                            ? 'bg-emerald-400'
                            : f.status === 'playing'
                            ? 'bg-sky-400'
                            : 'bg-slate-500'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-xs font-bold truncate"
                          style={
                            f.gradient
                              ? {
                                  backgroundImage: `linear-gradient(90deg, ${f.gradient[0]}, ${f.gradient[1]})`,
                                  WebkitBackgroundClip: 'text',
                                  WebkitTextFillColor: 'transparent',
                                }
                              : { color: '#FFFFFF' }
                          }
                        >
                          {f.mcid}
                        </span>
                        {isAi && (
                          <span className="text-[10px] font-semibold text-frost-ice shrink-0">
                            AI
                          </span>
                        )}
                        {f.keyMismatch && (
                          <span
                            className="text-[10px] font-semibold text-amber-300 shrink-0 inline-flex items-center gap-0.5"
                            title="公開鍵が以前と異なります（なりすまし注意）"
                          >
                            <AlertTriangle className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#9AA4B4] truncate">
                        {isAi
                          ? 'RAM・JVM・エラー相談'
                          : f.serverName
                          ? `プレイ中: ${f.serverName}`
                          : f.instanceName
                          ? `起動中: ${f.instanceName}`
                          : f.status === 'online'
                          ? 'オンライン'
                          : 'オフライン'}
                      </div>
                    </div>
                    {(f.unreadCount || 0) > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-frost-blue text-[10px] font-bold text-white flex items-center justify-center frost-keep-white">
                        {f.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Online Peers on Relay */}
          {onlinePeers.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-[var(--frost-border)]">
              <div className="px-1.5 text-[11px] font-semibold text-[#9AA4B4]">
                オンライン ({onlinePeers.length})
              </div>
              {onlinePeers
                .filter((p) => p.uuid.toLowerCase() !== activeAccount.uuid.toLowerCase())
                .filter((p) => !blockedUsers.some((b) => b.uuid.toLowerCase() === p.uuid.toLowerCase()))
                .slice(0, 8)
                .map((p) => (
                  <div
                    key={p.uuid}
                    className="px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <McAvatar mcid={p.name} size="xs" />
                      <div className="min-w-0">
                        <div className="text-white font-medium truncate">{p.name}</div>
                        {p.server && (
                          <div className="text-[10px] text-frost-ice truncate">
                            {p.server}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => onSendFriendRequest(p.name)}
                      className="p-1 rounded hover:bg-white/10 text-[#9AA4B4] hover:text-white shrink-0"
                      title="フレンド申請"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
            </div>
          )}

          {/* Blocked Users Collapsible List */}
          {blockedUsers.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-[var(--frost-border)]">
              <button
                type="button"
                onClick={() => setShowBlockedList((v) => !v)}
                className="w-full px-1.5 py-1 flex items-center justify-between text-[11px] font-semibold text-[#8E99AD] hover:text-white"
              >
                <span className="inline-flex items-center gap-1">
                  <Ban className="w-3 h-3 text-red-400/80" />
                  <span>ブロック済み ({blockedUsers.length})</span>
                </span>
                {showBlockedList ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
              {showBlockedList && (
                <div className="space-y-1">
                  {blockedUsers.map((b) => (
                    <div
                      key={b.uuid}
                      className="px-2 py-1.5 rounded-lg bg-frost-surface/60 border border-[var(--frost-border)] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <McAvatar mcid={b.name} size="xs" />
                        <span className="text-xs text-[#C5CEDD] truncate">{b.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUnblockUser(b.uuid)}
                        className="px-2 py-0.5 rounded bg-frost-bg hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[10px] font-semibold text-frost-ice-light shrink-0"
                      >
                        解除
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Docked Discord-Style Active Voice Panel */}
        {activeVcRoomId && (
          <div className="p-3 border-t border-emerald-500/30 bg-[#0d1f19] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="truncate">音声通話中</span>
                </div>
                <div className="text-xs font-semibold text-white truncate">
                  {activeVcLabel || 'ボイスチャンネル'} · {vcParticipants.length}人
                </div>
              </div>
              <button
                onClick={onLeaveVc}
                className="w-8 h-8 rounded-lg bg-red-600/90 hover:bg-red-500 text-white flex items-center justify-center shrink-0 frost-keep-white"
                title="通話から切断"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </div>

            {/* Live Participants with Green Speaking Glow Ring + Per-User 0-200% Volume Sliders */}
            {vcParticipants.length <= 1 && (
              <div className="px-2 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/20 text-[10px] text-amber-200 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse shrink-0" />
                <span>相手の応答待ち…</span>
              </div>
            )}
            {vcParticipants.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                {vcParticipants.map((p) => {
                  const isTalking = p.speaking && !p.muted && !p.deafened;
                  const volKey = (p.uuid || p.peerId).toLowerCase();
                  const vol = typeof vcPeerVolumes[volKey] === 'number' ? vcPeerVolumes[volKey] : 1;
                  const pct = Math.round(vol * 100);
                  const connBadge = !p.isSelf
                    ? p.connectionState === 'connected'
                      ? { text: '通話中', cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30' }
                      : p.connectionState === 'failed'
                        ? { text: '接続失敗 (NAT/FW)', cls: 'text-red-300 bg-red-500/15 border-red-400/30' }
                        : p.connectionState === 'disconnected'
                          ? { text: '切断', cls: 'text-[#9AA4B4] bg-white/5 border-white/10' }
                          : { text: '接続中…', cls: 'text-amber-300 bg-amber-500/15 border-amber-400/30' }
                    : null;
                  return (
                    <div
                      key={p.peerId}
                      className={`px-2 py-1.5 rounded-lg bg-black/30 border transition-all space-y-1 ${
                        isTalking
                          ? 'border-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.45)]'
                          : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div
                            className={`rounded-md p-[1px] shrink-0 transition-all ${
                              isTalking ? 'ring-2 ring-emerald-400' : ''
                            }`}
                          >
                            <McAvatar mcid={p.name} size="xs" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-white truncate">
                              {p.name}
                              {p.isSelf ? ' (自分)' : ''}
                            </div>
                            {connBadge && (
                              <span
                                className={`inline-block mt-0.5 px-1.5 py-[1px] rounded border text-[9px] leading-tight ${connBadge.cls}`}
                              >
                                {connBadge.text}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {p.deafened ? (
                            <HeadphoneOff className="w-3 h-3 text-red-300" />
                          ) : p.muted ? (
                            <MicOff className="w-3 h-3 text-red-300" />
                          ) : null}
                          {!p.isSelf && (
                            <span className="text-[10px] font-mono text-[#9AA4B4] w-9 text-right">
                              {pct}%
                            </span>
                          )}
                        </div>
                      </div>
                      {!p.isSelf && (
                        <div className="flex items-center gap-1.5">
                          <Volume2 className="w-3 h-3 text-[#8E99AD] shrink-0" />
                          <input
                            type="range"
                            min={0}
                            max={200}
                            step={5}
                            value={pct}
                            onChange={(e) =>
                              onChangePeerVolume(p.uuid || p.peerId, Number(e.target.value) / 100)
                            }
                            aria-label={`${p.name} の音量`}
                            className="flex-1 h-1 accent-[#38BDF8] cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Hidden Soundboard File Input */}
            <input
              ref={soundInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (soundboard.length >= 10) {
                  onNotify('サウンドボードは1人10個までです');
                  return;
                }
                if (file.size > 1.2 * 1024 * 1024) {
                  onNotify('音声ファイルは1.2MB以下にしてください（約10秒以内）');
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    onAddSoundboard({
                      id: `sb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      name: file.name.replace(/\.[^.]+$/, '').slice(0, 14) || 'サウンド',
                      dataUrl: reader.result,
                      mimeType: file.type || 'audio/mpeg',
                      createdAt: new Date().toISOString(),
                    });
                  }
                };
                reader.readAsDataURL(file);
              }}
            />

            {/* Discord-style Audio Controls Row */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleMute}
                className={`flex-1 h-8 rounded-lg flex items-center justify-center gap-1 text-[10px] font-semibold border transition-colors ${
                  vcMuted
                    ? 'bg-red-500/20 border-red-400/40 text-red-200'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-white/10 text-white'
                }`}
                title={vcMuted ? 'マイクミュート解除' : 'マイクミュート'}
              >
                {vcMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{vcMuted ? 'OFF' : 'マイク'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleDeafen}
                className={`flex-1 h-8 rounded-lg flex items-center justify-center gap-1 text-[10px] font-semibold border transition-colors ${
                  vcDeafened
                    ? 'bg-red-500/20 border-red-400/40 text-red-200'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-white/10 text-white'
                }`}
                title={vcDeafened ? 'スピーカーミュート解除' : 'スピーカーミュート'}
              >
                {vcDeafened ? (
                  <HeadphoneOff className="w-3.5 h-3.5" />
                ) : (
                  <Headphones className="w-3.5 h-3.5" />
                )}
                <span>{vcDeafened ? '消音' : '音声'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowScreenPanel((v) => !v);
                  setShowSoundboard(false);
                  setShowAudioPanel(false);
                  setShowP2pPanel(false);
                }}
                className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${
                  vcLocalScreenStream
                    ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                    : showScreenPanel
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-white/10 text-[#C5CEDD]'
                }`}
                title="画面共有 (画質・FPS設定)"
              >
                {vcLocalScreenStream ? (
                  <MonitorOff className="w-3.5 h-3.5" />
                ) : (
                  <Monitor className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSoundboard((v) => !v);
                  setShowAudioPanel(false);
                  setShowP2pPanel(false);
                  setShowScreenPanel(false);
                }}
                className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${
                  showSoundboard
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-white/10 text-[#C5CEDD]'
                }`}
                title="サウンドボード (最大10個)"
              >
                <Music className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAudioPanel((v) => !v);
                  setShowSoundboard(false);
                  setShowP2pPanel(false);
                  setShowScreenPanel(false);
                }}
                className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${
                  showAudioPanel
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-white/10 text-[#C5CEDD]'
                }`}
                title="マイク・スピーカー設定"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowP2pPanel((v) => !v);
                  setShowAudioPanel(false);
                  setShowSoundboard(false);
                  setShowScreenPanel(false);
                }}
                className={`px-1.5 h-8 rounded-lg border text-[10px] font-semibold shrink-0 ${
                  showP2pPanel
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-white/10 text-[#C5CEDD]'
                }`}
                title="サーバー不要 P2P 招待コード"
              >
                P2P
              </button>
            </div>

            {/* Screen Share Controls + FPS/Quality Picker */}
            {showScreenPanel && (
              <div className="rounded-lg bg-frost-bg border border-[var(--frost-border)] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-white flex items-center gap-1 whitespace-nowrap">
                    <Monitor className="w-3 h-3 text-frost-ice" />
                    <span>画面共有設定</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowScreenPanel(false)}
                    className="p-0.5 text-[#8E99AD] hover:text-white"
                    title="閉じる"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="space-y-1">
                    <div className="text-[9px] text-[#8E99AD]">画質</div>
                    <div className="flex gap-1">
                      {(['480p', '720p', '1080p'] as const).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setScreenQuality(q)}
                          className={`flex-1 h-6 rounded text-[9px] font-semibold border whitespace-nowrap ${
                            screenQuality === q
                              ? 'bg-[var(--frost-blue-soft)] border-frost-ice/50 text-white'
                              : 'bg-frost-surface border-white/10 text-[#9AA4B4]'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[9px] text-[#8E99AD]">FPS</div>
                    <div className="flex gap-1">
                      {([15, 30, 60] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setScreenFps(f)}
                          className={`flex-1 h-6 rounded text-[9px] font-semibold border whitespace-nowrap ${
                            screenFps === f
                              ? 'bg-[var(--frost-blue-soft)] border-frost-ice/50 text-white'
                              : 'bg-frost-surface border-white/10 text-[#9AA4B4]'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <label className="flex items-center gap-1.5 text-[10px] text-[#C5CEDD] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={screenAudio}
                    onChange={(e) => setScreenAudio(e.target.checked)}
                    className="rounded accent-[#3B82F6]"
                  />
                  <span>システム音声を共有（非対応環境は映像のみ）</span>
                </label>
                {vcLocalScreenStream ? (
                  <button
                    type="button"
                    onClick={() => onStopScreenShare?.()}
                    className="w-full h-7 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-[10px] font-bold text-red-200 flex items-center justify-center gap-1"
                  >
                    <MonitorOff className="w-3 h-3" />
                    <span>共有を停止</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const desk = getFrostDesktop();
                      if (desk?.listScreenSources && desk?.setScreenSource) {
                        setShowScreenSourceModal(true);
                        setLoadingScreenSources(true);
                        try {
                          const res = await desk.listScreenSources();
                          if (res.ok) {
                            setScreenSources(res.sources || []);
                            const hasScreens = res.sources.some((s) => s.kind === 'screen');
                            setScreenSourceTab(hasScreens ? 'screen' : 'window');
                          } else {
                            onNotify(res.error || '共有ソース一覧の取得に失敗しました');
                          }
                        } finally {
                          setLoadingScreenSources(false);
                        }
                        return;
                      }
                      const dims =
                        screenQuality === '1080p'
                          ? { width: 1920, height: 1080 }
                          : screenQuality === '720p'
                          ? { width: 1280, height: 720 }
                          : { width: 854, height: 480 };
                      void onStartScreenShare?.({ ...dims, fps: screenFps, audio: screenAudio }).then((ok) => {
                        if (ok) setShowScreenPanel(false);
                      });
                    }}
                    className="w-full h-7 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-[10px] font-bold text-white flex items-center justify-center gap-1 frost-keep-white"
                  >
                    <Monitor className="w-3 h-3" />
                    <span>画面 / ウィンドウを選んで共有 ({screenQuality} / {screenFps}fps)</span>
                  </button>
                )}
              </div>
            )}

            {/* Active Screen Share Preview Stage */}
            {(vcLocalScreenStream || vcRemoteScreens.length > 0) && (
              <div className="space-y-1.5">
                {vcLocalScreenStream && (
                  <div className="rounded-lg overflow-hidden border border-emerald-400/35 bg-black relative">
                    <video
                      autoPlay
                      muted
                      playsInline
                      ref={(el) => {
                        if (el && el.srcObject !== vcLocalScreenStream) {
                          el.srcObject = vcLocalScreenStream;
                        }
                      }}
                      className="w-full aspect-video object-contain bg-black cursor-pointer"
                      onClick={() => setExpandedScreenStream({ label: '自分の画面共有', stream: vcLocalScreenStream })}
                    />
                    <div className="px-2 py-1 bg-black/75 flex items-center justify-between gap-2 text-[9px] text-emerald-200">
                      <span className="truncate">共有中 ({screenQuality} / {screenFps}fps)</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedScreenStream({ label: '自分の画面共有', stream: vcLocalScreenStream })}
                          className="text-frost-ice hover:text-white font-bold whitespace-nowrap"
                        >
                          拡大
                        </button>
                        <button
                          type="button"
                          onClick={() => onStopScreenShare?.()}
                          className="text-red-300 hover:text-red-200 font-bold whitespace-nowrap"
                        >
                          停止
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {vcRemoteScreens.map((rs) => (
                  <div key={rs.peerId} className="rounded-lg overflow-hidden border border-frost-ice/40 bg-black relative">
                    <video
                      autoPlay
                      playsInline
                      ref={(el) => {
                        if (el && el.srcObject !== rs.stream) {
                          el.srcObject = rs.stream;
                        }
                      }}
                      className="w-full aspect-video object-contain bg-black cursor-pointer"
                      onClick={() => setExpandedScreenStream({ label: `${rs.name} の画面`, stream: rs.stream })}
                    />
                    <div className="px-2 py-1 bg-black/70 flex items-center justify-between text-[9px] text-[#DCE6F7]">
                      <span className="truncate">{rs.name} の画面共有</span>
                      <button
                        type="button"
                        onClick={() => setExpandedScreenStream({ label: `${rs.name} の画面`, stream: rs.stream })}
                        className="text-frost-ice hover:text-white font-semibold whitespace-nowrap"
                      >
                        拡大
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Built-in Synthesized + Custom Soundboard Drawer */}
            {showSoundboard && (
              <div className="rounded-lg bg-frost-bg border border-[var(--frost-border)] p-2 space-y-2 overflow-hidden">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="text-[10px] font-bold text-white flex items-center gap-1 truncate min-w-0">
                    <Music className="w-3 h-3 text-frost-ice shrink-0" />
                    <span className="truncate">効果音 ({SOUNDBOARD_PRESETS.length}種+{soundboard.length}/10)</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={soundboard.length >= 10}
                      onClick={() => soundInputRef.current?.click()}
                      className="px-1.5 py-0.5 rounded bg-[var(--frost-blue-soft)] border border-frost-ice/35 text-[9px] font-semibold text-frost-ice-light whitespace-nowrap disabled:opacity-40"
                    >
                      + 追加
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSoundboard(false)}
                      className="p-0.5 text-[#8E99AD] hover:text-white shrink-0"
                      title="閉じる"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="max-h-[148px] overflow-y-auto pr-1 space-y-2">
                  {onPlaySoundboardPreset && (
                    <div className="grid grid-cols-2 gap-1">
                      {SOUNDBOARD_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onPlaySoundboardPreset(preset)}
                          className={`h-7 px-1.5 rounded-md bg-gradient-to-br ${preset.color} hover:brightness-125 border border-white/10 text-[10px] font-semibold text-white flex items-center justify-center gap-1 min-w-0 transition-transform active:scale-95`}
                          title={`クリックで再生: ${preset.name}`}
                        >
                          <span className="shrink-0 text-[11px]">{preset.emoji}</span>
                          <span className="truncate">{preset.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {soundboard.length > 0 && (
                    <div className="space-y-1 pt-1.5 border-t border-white/10">
                      <div className="text-[9px] font-semibold text-[#8E99AD]">カスタム音声</div>
                      <div className="grid grid-cols-2 gap-1">
                        {soundboard.map((sb) => (
                          <div key={sb.id} className="relative group min-w-0">
                            <button
                              type="button"
                              onClick={() => onPlaySoundboard(sb)}
                              className="w-full h-7 px-1.5 rounded-md bg-frost-surface hover:bg-[var(--frost-blue-soft)] border border-[var(--frost-border)] hover:border-frost-ice/45 text-[10px] font-medium text-white flex items-center gap-1 min-w-0"
                              title={`クリックで再生: ${sb.name}`}
                            >
                              <Volume2 className="w-3 h-3 text-frost-ice shrink-0" />
                              <span className="truncate">{sb.name}</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteSoundboard(sb.id);
                              }}
                              className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-red-600 text-white hidden group-hover:flex items-center justify-center frost-keep-white"
                              title="削除"
                            >
                              <X className="w-2 h-2" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mic / Speaker Selector Popover */}
            {showAudioPanel && (
              <div className="rounded-lg bg-frost-bg border border-[var(--frost-border)] p-2.5 space-y-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-[#9AA4B4] flex items-center gap-1">
                    <Mic className="w-3 h-3 text-frost-ice" />
                    <span>マイク入力</span>
                  </label>
                  <select
                    value={audioDevices.micDeviceId}
                    onChange={(e) => onChangeMicDevice(e.target.value)}
                    className="w-full h-7 px-2 rounded bg-frost-input border border-[var(--frost-border)] text-[11px] text-white focus:border-frost-ice focus:outline-none"
                  >
                    <option value="">既定のマイク</option>
                    {micList.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `マイク ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-[#9AA4B4] flex items-center gap-1">
                    <Volume2 className="w-3 h-3 text-frost-ice" />
                    <span>スピーカー出力</span>
                  </label>
                  <select
                    value={audioDevices.speakerDeviceId}
                    onChange={(e) => onChangeSpeakerDevice(e.target.value)}
                    className="w-full h-7 px-2 rounded bg-frost-input border border-[var(--frost-border)] text-[11px] text-white focus:border-frost-ice focus:outline-none"
                  >
                    <option value="">既定のスピーカー</option>
                    {speakerList.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `スピーカー ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Manual P2P Invite Fallback Panel */}
            {showP2pPanel && (
              <div className="rounded-lg bg-frost-input border border-[var(--frost-border)] p-2 space-y-1.5">
                <div className="text-[10px] text-[#98A4B8]">
                  ntfy.sh 繋がらない場合の直接P2P接続（同じPCなら自動）
                </div>
                <div className="flex gap-1">
                  {onCreateVcOffer && (
                    <button
                      type="button"
                      onClick={() =>
                        void onCreateVcOffer().then((code) => {
                          if (!code) return;
                          void navigator.clipboard?.writeText(code);
                          setP2pInput(code);
                          onNotify('P2P招待コードをコピーしました（相手に送ってください）');
                        })
                      }
                      className="flex-1 h-7 rounded bg-frost-surface hover:bg-frost-surface-hover text-[10px] font-semibold text-white"
                    >
                      招待コード作成
                    </button>
                  )}
                </div>
                <input
                  value={p2pInput}
                  onChange={(e) => setP2pInput(e.target.value)}
                  placeholder="相手の FROSTVC:... コードを貼付"
                  className="w-full h-7 px-2 rounded bg-frost-bg border border-[var(--frost-border)] text-[10px] font-mono text-white"
                />
                <div className="flex gap-1">
                  {onAcceptVcOffer && (
                    <button
                      type="button"
                      onClick={() =>
                        void onAcceptVcOffer(p2pInput).then((ans) => {
                          if (!ans) {
                            onNotify('無効な招待コードです');
                            return;
                          }
                          void navigator.clipboard?.writeText(ans);
                          setP2pInput(ans);
                          onNotify('応答コードをコピーしました（発信者に送り返してください）');
                        })
                      }
                      className="flex-1 h-7 rounded bg-frost-blue/25 hover:bg-frost-blue/40 text-[10px] font-semibold text-frost-ice-light"
                    >
                      参加(応答作成)
                    </button>
                  )}
                  {onAcceptVcAnswer && (
                    <button
                      type="button"
                      onClick={() =>
                        void onAcceptVcAnswer(p2pInput).then((ok) => {
                          if (ok) {
                            setP2pInput('');
                            onNotify('P2P直接通話に接続しました！');
                          } else {
                            onNotify('応答コードの適用に失敗しました');
                          }
                        })
                      }
                      className="flex-1 h-7 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-[10px] font-semibold text-emerald-200"
                    >
                      応答を確定
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Right Main Chat Panel */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col">
        {!canChat ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[var(--frost-blue-soft)] flex items-center justify-center text-frost-ice">
              <Sparkles className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-white">チャット相手またはグループを選択</h3>
            <p className="text-xs text-[#9AA4B4] max-w-sm leading-relaxed">
              左のリストからフレンドやグループを選ぶか、「新規」でグループを作って通話・チャットできます。
            </p>
            <button
              onClick={() => onSendFriendRequest(FROST_AI_FRIEND_NAME)}
              className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Frostlauncher AI と話す</span>
            </button>
          </div>
        ) : (
          <>
            {/* DM or Group Header */}
            <header className="h-14 shrink-0 px-5 border-b border-[var(--frost-border)] bg-frost-rail flex items-center justify-between gap-3 relative">
              {activeFriend ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <McAvatar mcid={activeFriend.mcid} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                        <span>{activeFriend.mcid}</span>
                        {isAiFriendEntry(activeFriend) && (
                          <span className="text-[10px] font-semibold text-frost-ice">
                            AIサポート（自動承諾）
                          </span>
                        )}
                        {activeFriend.keyMismatch && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-semibold text-amber-200 inline-flex items-center gap-1 shrink-0">
                            <AlertTriangle className="w-3 h-3" />
                            <span>⚠ 本人と確認できません</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#9AA4B4] truncate">
                        {activeFriend.serverName
                          ? `サーバーでオンライン: ${activeFriend.serverName}`
                          : isAiFriendEntry(activeFriend)
                          ? 'RAM・JVM引数・クラッシュ診断・インスタンス相談'
                          : activeFriend.status === 'online'
                          ? 'オンライン'
                          : 'オフライン'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onClearChannelHistory && (
                      confirmAction === 'clear_channel' ? (
                        <div className="flex items-center gap-1 bg-frost-bg border border-amber-400/40 rounded-xl px-2 h-9">
                          <span className="text-[11px] text-amber-200 font-semibold">履歴消去?</span>
                          <button
                            type="button"
                            onClick={() => {
                              onClearChannelHistory(selectedChannelId);
                              setConfirmAction(null);
                            }}
                            className="px-2 h-6 rounded bg-amber-500/30 hover:bg-amber-500/45 text-[10px] font-bold text-white"
                          >
                            はい
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            className="px-1.5 h-6 rounded bg-white/10 text-[10px] text-[#C5CEDD]"
                          >
                            戻す
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmAction('clear_channel')}
                          className="w-9 h-9 rounded-xl bg-frost-surface hover:bg-amber-500/20 border border-[var(--frost-border)] text-[#9AA4B4] hover:text-amber-200 flex items-center justify-center"
                          title="このDMの履歴をクリア"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                    {!isAiFriendEntry(activeFriend) && (
                      <button
                        onClick={() => onStartDirectCall(activeFriend)}
                        className="h-9 px-3 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>通話</span>
                      </button>
                    )}

                    {confirmAction === 'remove_friend' ? (
                      <div className="flex items-center gap-1 bg-frost-bg border border-amber-400/40 rounded-xl px-2 h-9">
                        <span className="text-[11px] text-amber-200 font-semibold">削除?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveFriend(activeFriend);
                            setConfirmAction(null);
                          }}
                          className="px-2 h-6 rounded bg-amber-500/30 hover:bg-amber-500/45 text-[10px] font-bold text-white"
                        >
                          はい
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="px-1.5 h-6 rounded bg-white/10 text-[10px] text-[#C5CEDD]"
                        >
                          戻す
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmAction('remove_friend')}
                        className="w-9 h-9 rounded-xl bg-frost-surface hover:bg-amber-500/20 border border-[var(--frost-border)] text-[#9AA4B4] hover:text-amber-200 flex items-center justify-center"
                        title="フレンド削除"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}

                    {!isAiFriendEntry(activeFriend) &&
                      (confirmAction === 'block_friend' ? (
                        <div className="flex items-center gap-1 bg-frost-bg border border-red-400/40 rounded-xl px-2 h-9">
                          <span className="text-[11px] text-red-200 font-semibold">ブロック?</span>
                          <button
                            type="button"
                            onClick={() => {
                              onBlockUser({
                                uuid: activeFriend.uuid || activeFriend.id,
                                name: activeFriend.mcid,
                              });
                              setConfirmAction(null);
                            }}
                            className="px-2 h-6 rounded bg-red-600/80 hover:bg-red-500 text-[10px] font-bold text-white frost-keep-white"
                          >
                            はい
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            className="px-1.5 h-6 rounded bg-white/10 text-[10px] text-[#C5CEDD]"
                          >
                            戻す
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmAction('block_friend')}
                          className="w-9 h-9 rounded-xl bg-frost-surface hover:bg-red-500/20 border border-[var(--frost-border)] text-[#9AA4B4] hover:text-red-300 flex items-center justify-center"
                          title="ブロック"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      ))}
                  </div>
                </>
              ) : activeGroup ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/30 to-indigo-500/30 border border-frost-ice/35 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4 text-frost-ice-light" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {activeGroup.name}
                      </div>
                      <div className="text-[11px] text-[#9AA4B4] truncate">
                        {activeGroup.members.length}人 · {activeGroup.members.map((m) => m.name).join(', ')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowInviteMember((v) => !v)}
                        className="h-9 px-3 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs font-semibold text-white inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5 text-frost-ice" />
                        <span>招待</span>
                      </button>
                      {showInviteMember && (
                        <div className="absolute right-0 top-11 z-30 w-56 rounded-xl bg-frost-surface border border-[var(--frost-border)] shadow-2xl p-2 space-y-1">
                          <div className="px-1.5 py-1 text-[10px] font-semibold text-[#9AA4B4]">
                            フレンドをグループに追加
                          </div>
                          {invitableFriendsForGroup.length === 0 ? (
                            <div className="px-2 py-2 text-[11px] text-[#8E99AD]">
                              招待できるフレンドがいません
                            </div>
                          ) : (
                            invitableFriendsForGroup.map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  onAddGroupMember(activeGroup.id, f);
                                  setShowInviteMember(false);
                                }}
                                className="w-full px-2 py-1.5 rounded-lg hover:bg-frost-surface-hover flex items-center gap-2 text-left text-xs text-white"
                              >
                                <McAvatar mcid={f.mcid} size="xs" />
                                <span className="truncate flex-1">{f.mcid}</span>
                                <Plus className="w-3.5 h-3.5 text-frost-ice shrink-0" />
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartGroupCall(activeGroup)}
                      className="h-9 px-3 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>グループ通話</span>
                    </button>

                    {confirmAction === 'leave_group' ? (
                      <div className="flex items-center gap-1 bg-frost-bg border border-red-400/40 rounded-xl px-2 h-9">
                        <span className="text-[11px] text-red-200 font-semibold">退出?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onLeaveGroup(activeGroup.id);
                            setConfirmAction(null);
                          }}
                          className="px-2 h-6 rounded bg-red-600/80 hover:bg-red-500 text-[10px] font-bold text-white frost-keep-white"
                        >
                          はい
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="px-1.5 h-6 rounded bg-white/10 text-[10px] text-[#C5CEDD]"
                        >
                          戻す
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmAction('leave_group')}
                        className="w-9 h-9 rounded-xl bg-frost-surface hover:bg-red-500/20 border border-[var(--frost-border)] text-[#9AA4B4] hover:text-red-300 flex items-center justify-center"
                        title="グループから退出"
                      >
                        <LogOut className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </>
              ) : null}
            </header>

            {/* Messages Stream */}
            <div className="relative flex-1 min-h-0 flex flex-col">
            <div
              ref={chatScrollRef}
              onScroll={() => {
                const el = chatScrollRef.current;
                if (!el) return;
                const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                const near = dist < 120;
                isNearBottomRef.current = near;
                setShowScrollBottom(!near);
              }}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
            >
              {channelMessages.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#9AA4B4]">
                  まだメッセージはありません。最初のメッセージや絵文字・YouTube URL・スタンプを送ってみましょう！
                </div>
              ) : (
                channelMessages.map((msg) => {
                  const ytId = msg.youtubeId || extractYoutubeId(msg.content);
                  const reactions = msg.reactions || [];
                  return (
                    <div
                      key={msg.id}
                      onContextMenu={(e) => openCtxMenu(e, { kind: 'msg', msg, ytId })}
                      className={`group/msg flex items-start gap-3 ${
                        msg.isSelf ? 'flex-row-reverse' : ''
                      }`}
                    >
                      {msg.isSelf && activeSkin ? (
                        <div className="w-9 h-9 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#0b1019]">
                          <SkinHeadThumb skin={activeSkin} fallbackLabel={msg.senderMcid} />
                        </div>
                      ) : (
                        <McAvatar mcid={msg.senderMcid} size="sm" />
                      )}
                      <div
                        className={`max-w-[75%] space-y-1.5 ${
                          msg.isSelf ? 'items-end flex flex-col' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[11px] text-[#9AA4B4]">
                          <span className="font-semibold text-white">{msg.senderMcid}</span>
                          <span>{msg.timestamp}</span>
                          {msg.encrypted && (
                            <span
                              className="inline-flex items-center text-emerald-300/85"
                              title="X25519 + AES-256-GCM エンドツーエンド暗号化"
                            >
                              <Lock className="w-3 h-3" />
                            </span>
                          )}
                          {msg.keyWarning && (
                            <span className="text-[10px] font-semibold text-amber-300 inline-flex items-center gap-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              <span>⚠ 本人と確認できません</span>
                            </span>
                          )}
                        </div>

                        <div
                          className={`flex items-start gap-1.5 ${
                            msg.isSelf ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <div className="space-y-1.5">
                            {msg.content && (
                              <div
                                className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                                  msg.isSelf
                                    ? 'bg-frost-blue text-white frost-keep-white'
                                    : 'bg-frost-surface border border-[var(--frost-border)] text-white'
                                }`}
                              >
                                {msg.content}
                              </div>
                            )}

                            {/* Sticker Display */}
                            {msg.sticker && (
                              <img
                                src={msg.sticker.dataUrl}
                                alt={msg.sticker.name}
                                className="w-28 h-28 object-contain rounded-xl cursor-zoom-in"
                                onClick={() => setZoomImageUrl(msg.sticker!.dataUrl)}
                              />
                            )}

                            {/* Image Attachment */}
                            {msg.attachment?.kind === 'image' && (
                              <img
                                src={msg.attachment.dataUrl}
                                alt={msg.attachment.name}
                                onClick={() => setZoomImageUrl(msg.attachment!.dataUrl)}
                                className="max-w-xs max-h-64 rounded-2xl border border-[var(--frost-border)] object-cover cursor-zoom-in hover:opacity-95 transition-opacity"
                              />
                            )}

                            {/* Video Attachment */}
                            {msg.attachment?.kind === 'video' && (
                              <div className="w-72 sm:w-80 rounded-2xl overflow-hidden border border-[var(--frost-border)] bg-frost-surface">
                                {msg.attachment.dataUrl ? (
                                  <video
                                    src={msg.attachment.dataUrl}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    className="w-full max-h-64 bg-black"
                                  />
                                ) : (
                                  <div className="px-3 py-6 text-center text-[11px] text-[#8E99AD] bg-black/40 flex flex-col items-center gap-1.5">
                                    <Film className="w-5 h-5 text-frost-ice/70" />
                                    <span>動画データ（再起動後は再送信が必要）</span>
                                  </div>
                                )}
                                <div className="px-3 py-2 text-[11px] text-[#9AA4B4] flex items-center justify-between gap-2">
                                  <span className="truncate font-medium text-white/90 flex items-center gap-1.5">
                                    <Film className="w-3.5 h-3.5 text-frost-ice shrink-0" />
                                    <span className="truncate">{msg.attachment.name}</span>
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                                    <span className="tabular-nums">
                                      {msg.attachment.sizeBytes >= 1024 * 1024 * 1024
                                        ? `${(msg.attachment.sizeBytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
                                        : `${(msg.attachment.sizeBytes / (1024 * 1024)).toFixed(1)} MB`}
                                    </span>
                                    {msg.attachment.dataUrl && (
                                      <a
                                        href={msg.attachment.dataUrl}
                                        download={msg.attachment.name}
                                        className="text-frost-ice hover:text-white inline-flex items-center"
                                        title="動画を保存"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* YouTube-Only Thumbnail + In-Launcher Player */}
                            {ytId && (
                              <div className="w-72 sm:w-80 rounded-2xl overflow-hidden border border-[var(--frost-border)] bg-frost-surface">
                                {playingYoutubeId === ytId ? (
                                  <div className="aspect-video w-full bg-black">
                                    <iframe
                                      src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                                      title="YouTube player"
                                      referrerPolicy="strict-origin-when-cross-origin"
                                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                      allowFullScreen
                                      className="w-full h-full border-0"
                                    />
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setPlayingYoutubeId(ytId)}
                                    className="relative w-full aspect-video block group bg-black"
                                  >
                                    <img
                                      src={`https://img.youtube.com/vi/${ytId}/hqdefault.jpg`}
                                      alt="YouTube thumbnail"
                                      className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                                      <div className="w-12 h-9 rounded-xl bg-red-600 flex items-center justify-center shadow-lg">
                                        <Youtube className="w-5 h-5 text-white frost-keep-white" />
                                      </div>
                                    </div>
                                  </button>
                                )}
                                <div className="px-3 py-2 text-[11px] text-[#9AA4B4] flex items-center justify-between gap-2">
                                  <span className="truncate">YouTube 動画</span>
                                  <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                                    {getFrostDesktop()?.openVideoWindow && (
                                      <button
                                        type="button"
                                        onClick={() => void getFrostDesktop()?.openVideoWindow?.(ytId)}
                                        className="text-emerald-300 hover:text-emerald-200 font-semibold"
                                        title="エラー152-4回避: 専用ミニウィンドウで再生"
                                      >
                                        別窓再生
                                      </button>
                                    )}
                                    <a
                                      href={`https://www.youtube.com/watch?v=${ytId}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[#9AA4B4] hover:text-white transition-colors"
                                      title="ブラウザで開く"
                                    >
                                      外部
                                    </a>
                                    <button
                                      onClick={() =>
                                        setPlayingYoutubeId(playingYoutubeId === ytId ? null : ytId)
                                      }
                                      className="text-frost-ice font-semibold"
                                    >
                                      {playingYoutubeId === ytId ? '閉じる' : '再生'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Shared Instance / MOD / World / Game Invite Card */}
                            {msg.shareCard && (
                              msg.shareCard.kind === 'game_invite' ? (
                                <div className="w-80 rounded-2xl bg-gradient-to-br from-[#1f2937] via-[#172033] to-[#0f172a] border-2 border-emerald-400/60 p-4 space-y-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black">
                                      🎮 ゲーム招待
                                    </span>
                                    {typeof msg.shareCard.payload?.maxPlayers === 'number' && (
                                      <span className="text-[10px] font-bold text-amber-200 bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 rounded">
                                        最大 {msg.shareCard.payload.maxPlayers} 人
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-sm font-black text-white truncate">
                                    {msg.shareCard.title}
                                  </div>
                                  <div className="text-[11px] text-[#C5CEDD] line-clamp-2">
                                    {msg.shareCard.subtitle}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onImportSharedCard(msg.shareCard!)}
                                    className="w-full h-9 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-stone-950 text-xs font-black shadow-md transition-all cursor-pointer"
                                  >
                                    承諾してゲームに参加する
                                  </button>
                                </div>
                              ) : (
                                <div className="w-72 rounded-2xl bg-frost-surface border border-frost-ice/40 p-3.5 space-y-2.5">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-frost-ice">
                                    共有 {msg.shareCard.kind === 'instance' ? 'インスタンス' : msg.shareCard.kind === 'world' ? 'ワールド' : 'MOD'}
                                  </div>
                                  <div className="text-sm font-bold text-white truncate">
                                    {msg.shareCard.title}
                                  </div>
                                  <div className="text-[11px] text-[#9AA4B4] line-clamp-2">
                                    {msg.shareCard.subtitle}
                                  </div>
                                  <button
                                    onClick={() => onImportSharedCard(msg.shareCard!)}
                                    className="w-full h-8 rounded-lg frost-primary-btn text-xs font-semibold"
                                  >
                                    取り込む / 導入する
                                  </button>
                                </div>
                              )
                            )}

                            {/* AI Recommended Config Card */}
                            {msg.recommendedConfig && (
                              <div className="w-80 rounded-2xl bg-frost-surface border border-frost-ice/45 p-3.5 space-y-2">
                                <div className="text-[11px] font-bold text-frost-ice flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>{msg.recommendedConfig.summary}</span>
                                </div>
                                <div className="text-[11px] font-mono text-[#C5CEDD] space-y-0.5">
                                  {msg.recommendedConfig.maxRamMb && (
                                    <div>
                                      RAM: {msg.recommendedConfig.minRamMb || 2048}MB – {msg.recommendedConfig.maxRamMb}MB
                                    </div>
                                  )}
                                  {msg.recommendedConfig.jvmPreset && (
                                    <div>JVM: {msg.recommendedConfig.jvmPreset}</div>
                                  )}
                                  {msg.recommendedConfig.fpsBoostProfile && (
                                    <div>FPS Boost: {msg.recommendedConfig.fpsBoostProfile}</div>
                                  )}
                                </div>
                                <button
                                  onClick={() => onApplyAiConfig(msg.recommendedConfig!)}
                                  className="w-full h-8 rounded-lg frost-primary-btn text-xs font-bold"
                                >
                                  ワンクリックで設定を適用
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Hover Quick Reaction Trigger */}
                          <div className="relative opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 transition-opacity pt-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setReactionPickerMsgId((cur) => (cur === msg.id ? null : msg.id))
                              }
                              className="w-7 h-7 rounded-lg bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[#9AA4B4] hover:text-white flex items-center justify-center"
                              title="リアクションを追加"
                            >
                              <SmilePlus className="w-3.5 h-3.5" />
                            </button>
                            {reactionPickerMsgId === msg.id && (
                              <div
                                className={`absolute top-8 z-30 flex items-center gap-1 p-1.5 rounded-xl bg-frost-surface border border-[var(--frost-border)] shadow-xl ${
                                  msg.isSelf ? 'right-0' : 'left-0'
                                }`}
                              >
                                {QUICK_REACTIONS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => {
                                      onToggleReaction(selectedChannelId, msg.id, emoji);
                                      setReactionPickerMsgId(null);
                                    }}
                                    className="w-7 h-7 rounded-lg hover:bg-frost-surface-hover text-base flex items-center justify-center transition-transform hover:scale-110"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Existing Reaction Pills */}
                        {reactions.length > 0 && (
                          <div className={`flex flex-wrap gap-1 ${msg.isSelf ? 'justify-end' : ''}`}>
                            {reactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={() => onToggleReaction(selectedChannelId, msg.id, r.emoji)}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors ${
                                  r.reactedByMe
                                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/55 text-frost-ice-light'
                                    : 'bg-frost-surface hover:bg-frost-surface-hover border-[var(--frost-border)] text-[#C5CEDD]'
                                }`}
                              >
                                <span>{r.emoji}</span>
                                <span>{r.count}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            {showScrollBottom && (
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                className="absolute bottom-3 right-5 z-20 h-8 px-3 rounded-full bg-frost-surface/95 hover:bg-frost-surface-hover border border-frost-ice/45 text-[11px] font-semibold text-frost-ice-light shadow-lg inline-flex items-center gap-1"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>最新へ</span>
              </button>
            )}
            </div>

            {/* Expanded Emoji Picker Drawer (240+ emojis, category tabs, search & recents) */}
            {showEmojiPicker && (() => {
              const allEmojis = Array.from(new Set(EMOJI_CATEGORIES.flatMap((c) => c.emojis)));
              const q = emojiSearch.trim();
              const activeCat = EMOJI_CATEGORIES.find((c) => c.id === emojiCategory) || EMOJI_CATEGORIES[0];
              const displayed = q
                ? EMOJI_CATEGORIES.filter((c) => c.label.includes(q)).flatMap((c) => c.emojis)
                : emojiCategory === 'recent'
                ? recentEmojis
                : activeCat.emojis;
              const listToShow = q && displayed.length === 0 ? allEmojis : Array.from(new Set(displayed));
              const insertEmoji = (emoji: string) => {
                setDraft((prev) => `${prev}${emoji}`);
                setRecentEmojis(saveRecentEmoji(emoji));
              };
              return (
                <div className="mx-4 mb-2 rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <div className="relative flex-1 max-w-xs">
                        <Search className="w-3.5 h-3.5 text-[#8E99AD] absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          value={emojiSearch}
                          onChange={(e) => setEmojiSearch(e.target.value)}
                          placeholder="カテゴリ検索 (例: ゲーム, 表情, 食べ物)"
                          className="w-full h-7 pl-7 pr-2 rounded-lg bg-frost-input border border-[var(--frost-border)] text-[11px] text-white focus:border-frost-ice focus:outline-none"
                        />
                      </div>
                      <span className="text-[10px] text-[#8E99AD] shrink-0">{allEmojis.length}種</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(false)}
                      className="p-1 text-[#9AA4B4] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto pb-1">
                    {recentEmojis.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmojiSearch('');
                          setEmojiCategory('recent');
                        }}
                        className={`px-2 h-7 rounded-lg text-[11px] font-semibold whitespace-nowrap border shrink-0 ${
                          emojiCategory === 'recent' && !q
                            ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                            : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                        }`}
                      >
                        🕒 履歴
                      </button>
                    )}
                    {EMOJI_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setEmojiSearch('');
                          setEmojiCategory(cat.id);
                        }}
                        className={`px-2 h-7 rounded-lg text-[11px] font-semibold whitespace-nowrap border shrink-0 ${
                          emojiCategory === cat.id && !q
                            ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                            : 'bg-frost-bg border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                        }`}
                      >
                        {cat.icon} {cat.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-10 gap-1 max-h-48 overflow-y-auto pr-1">
                    {listToShow.map((emoji, idx) => (
                      <button
                        key={`${emoji}-${idx}`}
                        type="button"
                        onClick={() => insertEmoji(emoji)}
                        className="h-8 rounded-lg hover:bg-frost-surface-hover text-lg flex items-center justify-center transition-transform hover:scale-125 active:scale-95"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Sticker Drawer (10 custom GIF/PNG stickers per user) */}
            {showStickers && (
              <div className="mx-4 mb-2 rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    マイスタンプ（{stickers.length} / 10）
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => stickerInputRef.current?.click()}
                      disabled={stickers.length >= 10}
                      className="h-7 px-2.5 rounded-lg bg-[var(--frost-blue-soft)] text-frost-ice-light text-[11px] font-semibold disabled:opacity-40"
                    >
                      + GIF/PNG追加
                    </button>
                    <button
                      onClick={() => setShowStickers(false)}
                      className="p-1 text-[#9AA4B4] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {stickers.length === 0 ? (
                  <p className="text-[11px] text-[#9AA4B4] py-3 text-center">
                    お気に入りのGIFやPNG画像を最大10個まで登録してチャットで送信できます。
                  </p>
                ) : (
                  <div className="grid grid-cols-5 gap-2">
                    {stickers.map((stk) => (
                      <div key={stk.id} className="relative group">
                        <button
                          onClick={() => {
                            void onSendMessage(selectedChannelId, '', { sticker: stk });
                            setShowStickers(false);
                          }}
                          className="w-full aspect-square rounded-xl bg-frost-bg border border-[var(--frost-border)] hover:border-frost-ice p-1.5 flex items-center justify-center"
                          title={stk.name}
                        >
                          <img
                            src={stk.dataUrl}
                            alt={stk.name}
                            className="w-full h-full object-contain"
                          />
                        </button>
                        <button
                          onClick={() => onDeleteSticker(stk.id)}
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-600 text-white hidden group-hover:flex items-center justify-center frost-keep-white"
                          title="削除"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Quick Instance Share Drawer */}
            {showShareMenu && (
              <div className="mx-4 mb-2 rounded-2xl bg-frost-surface border border-[var(--frost-border)] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">インスタンスを共有</span>
                  <button onClick={() => setShowShareMenu(false)} className="text-[#9AA4B4] hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {instances.length === 0 ? (
                  <p className="text-[11px] text-[#9AA4B4]">共有できるインスタンスがありません。</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {instances.map((inst) => (
                      <button
                        key={inst.id}
                        onClick={() => {
                          void onSendMessage(selectedChannelId, '', {
                            shareCard: {
                              kind: 'instance',
                              title: inst.name,
                              subtitle: `${inst.loader} ${inst.mcVersion} · MOD ${inst.mods.length}件`,
                              mcVersion: inst.mcVersion,
                              loader: inst.loader,
                              payload: {
                                name: inst.name,
                                mcVersion: inst.mcVersion,
                                loader: inst.loader,
                                loaderVersion: inst.loaderVersion,
                                mods: inst.mods.slice(0, 40),
                              },
                            },
                          });
                          setShowShareMenu(false);
                        }}
                        className="h-8 px-3 rounded-lg bg-frost-bg hover:bg-frost-surface-hover border border-[var(--frost-border)] text-xs text-white"
                      >
                        {inst.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => void handleSend(e)}
              className="p-3 border-t border-[var(--frost-border)] bg-frost-rail flex items-center gap-2"
            >
              <input
                ref={imgInputRef}
                type="file"
                accept="image/*"
                onChange={handleImagePick}
                className="hidden"
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/ogg,video/x-matroska,.mkv"
                onChange={handleVideoPick}
                className="hidden"
              />
              <input
                ref={stickerInputRef}
                type="file"
                accept="image/png,image/gif,image/webp"
                onChange={handleStickerUpload}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="w-9 h-9 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[#9AA4B4] hover:text-white flex items-center justify-center shrink-0"
                title="画像を送信"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="w-9 h-9 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[#9AA4B4] hover:text-white flex items-center justify-center shrink-0"
                title="動画を送信（10MBまで）"
              >
                <Film className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEmojiPicker((v) => !v);
                  setShowStickers(false);
                  setShowShareMenu(false);
                }}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  showEmojiPicker
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                }`}
                title="絵文字"
              >
                <Smile className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowStickers((v) => !v);
                  setShowEmojiPicker(false);
                  setShowShareMenu(false);
                }}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  showStickers
                    ? 'bg-[var(--frost-blue-soft)] border-frost-ice/45 text-frost-ice-light'
                    : 'bg-frost-surface hover:bg-frost-surface-hover border-[var(--frost-border)] text-[#9AA4B4] hover:text-white'
                }`}
                title="カスタムスタンプ"
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShareMenu((v) => !v);
                  setShowEmojiPicker(false);
                  setShowStickers(false);
                }}
                className="w-9 h-9 rounded-xl bg-frost-surface hover:bg-frost-surface-hover border border-[var(--frost-border)] text-[#9AA4B4] hover:text-white flex items-center justify-center shrink-0"
                title="インスタンスを共有"
              >
                <Share2 className="w-4 h-4" />
              </button>

              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  activeFriend && isAiFriendEntry(activeFriend)
                    ? '例: 1.21.4 Fabric 40MOD におすすめのRAMとJVM引数は？'
                    : activeGroup
                    ? `${activeGroup.name} にメッセージを送信...`
                    : 'メッセージ・絵文字・YouTube URL を入力...'
                }
                className="flex-1 min-w-0 h-9 px-3.5 rounded-xl bg-frost-input border border-[var(--frost-border)] focus:border-frost-ice focus:outline-none text-xs text-white"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="h-9 px-4 rounded-xl frost-primary-btn text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>送信</span>
              </button>
            </form>
          </>
        )}
      </main>

      {/* Image Zoom Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-6 cursor-zoom-out"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            onClick={() => setZoomImageUrl(null)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center frost-keep-white"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImageUrl}
            alt="Zoom preview"
            className="max-w-[92vw] max-h-[88vh] object-contain rounded-2xl shadow-2xl"
          />
        </div>
      )}

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed z-50 w-56 rounded-xl bg-[#1a202c] border border-[var(--frost-border-strong)] p-1.5 shadow-2xl space-y-0.5"
        >
          {ctxMenu.kind === 'msg' && (
            <>
              <div className="flex items-center justify-between px-1.5 py-1 border-b border-[var(--frost-border)] mb-1">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onToggleReaction(selectedChannelId, ctxMenu.msg.id, emoji);
                      setCtxMenu(null);
                    }}
                    className="w-7 h-7 rounded-lg hover:bg-white/10 text-base flex items-center justify-center transition-transform hover:scale-110"
                    title={`リアクション: ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              {ctxMenu.msg.content && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(ctxMenu.msg.content);
                    onNotify('メッセージをコピーしました');
                    setCtxMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-white hover:bg-white/10"
                >
                  <Copy className="w-3.5 h-3.5 text-[#9AA4B4]" />
                  <span>テキストをコピー</span>
                </button>
              )}
              {ctxMenu.msg.attachment?.kind === 'image' && (
                <button
                  type="button"
                  onClick={() => {
                    setZoomImageUrl(ctxMenu.msg.attachment!.dataUrl);
                    setCtxMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-white hover:bg-white/10"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#9AA4B4]" />
                  <span>画像を拡大表示</span>
                </button>
              )}
              {ctxMenu.ytId && (
                <button
                  type="button"
                  onClick={() => {
                    setPlayingYoutubeId(ctxMenu.ytId!);
                    setCtxMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-white hover:bg-white/10"
                >
                  <Youtube className="w-3.5 h-3.5 text-red-400" />
                  <span>動画を再生</span>
                </button>
              )}
            </>
          )}

          {ctxMenu.kind === 'friend' && (
            <>
              <button
                type="button"
                onClick={() => {
                  const dmId = canonicalFor(ctxMenu.friend.uuid || ctxMenu.friend.id) || `dm:${ctxMenu.friend.id}`;
                  onSelectChannel(dmId);
                  setCtxMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-white hover:bg-white/10"
              >
                <Send className="w-3.5 h-3.5 text-frost-ice" />
                <span>チャットを開く</span>
              </button>
              {!isAiFriendEntry(ctxMenu.friend) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onStartDirectCall(ctxMenu.friend);
                      setCtxMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-emerald-200 hover:bg-emerald-500/15"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>通話する</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fUuid = ctxMenu.friend.uuid || ctxMenu.friend.id;
                      setNewGroupSelectedUuids([fUuid]);
                      setShowCreateGroup(true);
                      setCtxMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-white hover:bg-white/10"
                  >
                    <Users className="w-3.5 h-3.5 text-[#9AA4B4]" />
                    <span>グループを作成</span>
                  </button>
                </>
              )}
              <div className="h-px bg-[var(--frost-border)] my-1" />
              <button
                type="button"
                onClick={() => {
                  onRemoveFriend(ctxMenu.friend);
                  setCtxMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-amber-200 hover:bg-amber-500/15"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>フレンド削除</span>
              </button>
              {!isAiFriendEntry(ctxMenu.friend) && (
                <button
                  type="button"
                  onClick={() => {
                    onBlockUser({
                      uuid: ctxMenu.friend.uuid || ctxMenu.friend.id,
                      name: ctxMenu.friend.mcid,
                    });
                    setCtxMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/15"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>ブロック</span>
                </button>
              )}
            </>
          )}

          {ctxMenu.kind === 'group' && (
            <>
              <button
                type="button"
                onClick={() => {
                  onSelectChannel(`group:${ctxMenu.group.id}`);
                  setCtxMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-white hover:bg-white/10"
              >
                <Users className="w-3.5 h-3.5 text-frost-ice" />
                <span>グループを開く</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartGroupCall(ctxMenu.group);
                  setCtxMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-emerald-200 hover:bg-emerald-500/15"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>グループ通話</span>
              </button>
              <div className="h-px bg-[var(--frost-border)] my-1" />
              <button
                type="button"
                onClick={() => {
                  onLeaveGroup(ctxMenu.group.id);
                  setCtxMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/15"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>グループから退出</span>
              </button>
            </>
          )}
        </div>
      )}

      {expandedScreenStream && (
        <div
          id="frost-expanded-screen-modal"
          className="fixed inset-0 z-[120] bg-black flex flex-col"
          onClick={() => setExpandedScreenStream(null)}
        >
          <div
            className="px-4 py-2.5 bg-[#070b13]/95 border-b border-white/10 flex items-center justify-between shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-sm font-bold text-white flex items-center gap-2">
              <Monitor className="w-4 h-4 text-frost-ice" />
              <span>{expandedScreenStream.label}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const vid = document.getElementById('frost-expanded-screen-video') as HTMLVideoElement | null;
                  if (vid && vid.requestFullscreen) {
                    void vid.requestFullscreen().catch(() => {});
                  }
                }}
                className="h-7 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white"
              >
                全画面表示
              </button>
              <button
                type="button"
                onClick={() => setExpandedScreenStream(null)}
                className="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-red-500/30 text-white inline-flex items-center gap-1 text-[11px] font-bold"
                title="閉じる"
              >
                <X className="w-3.5 h-3.5" />
                <span>閉じる</span>
              </button>
            </div>
          </div>
          <div
            className="flex-1 min-h-0 flex items-center justify-center bg-black p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <video
              id="frost-expanded-screen-video"
              autoPlay
              playsInline
              controls
              muted={expandedScreenStream.label === '自分の画面共有'}
              ref={(el) => {
                if (el && el.srcObject !== expandedScreenStream.stream) {
                  el.srcObject = expandedScreenStream.stream;
                }
              }}
              className="w-full h-full object-contain bg-black"
            />
          </div>
        </div>
      )}
      {showScreenSourceModal && (
        <div
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowScreenSourceModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-2xl border border-frost-ice/35 bg-[#0c121e] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Monitor className="w-4 h-4 text-frost-ice" />
                <span className="text-sm font-bold text-white">共有する画面を選択</span>
              </div>
              <button
                type="button"
                onClick={() => setShowScreenSourceModal(false)}
                className="p-1 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
                title="閉じる"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#070b13] border border-white/10 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setScreenSourceTab('screen')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    screenSourceTab === 'screen'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  画面全体 ({screenSources.filter((s) => s.kind === 'screen').length})
                </button>
                <button
                  type="button"
                  onClick={() => setScreenSourceTab('window')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    screenSourceTab === 'window'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#9AA4B4] hover:text-white'
                  }`}
                >
                  ウィンドウ / タブ ({screenSources.filter((s) => s.kind === 'window').length})
                </button>
              </div>
              <label className="flex items-center gap-1.5 text-xs text-[#C5CEDD] cursor-pointer">
                <input
                  type="checkbox"
                  checked={screenAudio}
                  onChange={(e) => setScreenAudio(e.target.checked)}
                  className="rounded accent-[#3B82F6]"
                />
                <span>システム音声を共有</span>
              </label>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
              {loadingScreenSources ? (
                <div className="col-span-full py-10 text-center text-xs text-[#8E99AD]">
                  共有可能な画面・ウィンドウを取得中...
                </div>
              ) : (
                screenSources
                  .filter((s) => s.kind === screenSourceTab)
                  .map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={async () => {
                        const desk = getFrostDesktop();
                        await desk?.setScreenSource?.({
                          sourceId: src.id,
                          withAudio: screenAudio,
                        });
                        setShowScreenSourceModal(false);
                        const dims =
                          screenQuality === '1080p'
                            ? { width: 1920, height: 1080 }
                            : screenQuality === '720p'
                            ? { width: 1280, height: 720 }
                            : { width: 854, height: 480 };
                        void onStartScreenShare?.({
                          ...dims,
                          fps: screenFps,
                          audio: screenAudio,
                        }).then((ok) => {
                          if (ok) setShowScreenPanel(false);
                        });
                      }}
                      className="group rounded-xl overflow-hidden border border-white/10 hover:border-frost-ice/60 bg-[#070b13] text-left transition-all"
                    >
                      <div className="aspect-video bg-black flex items-center justify-center overflow-hidden">
                        {src.thumbnailDataUrl ? (
                          <img
                            src={src.thumbnailDataUrl}
                            alt={src.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                          />
                        ) : (
                          <Monitor className="w-8 h-8 text-[#475569]" />
                        )}
                      </div>
                      <div className="px-2.5 py-2 text-[11px] font-semibold text-[#DCE6F7] truncate">
                        {src.name}
                      </div>
                    </button>
                  ))
              )}
              {!loadingScreenSources &&
                screenSources.filter((s) => s.kind === screenSourceTab).length === 0 && (
                  <div className="col-span-full py-10 text-center text-xs text-[#8E99AD]">
                    表示できるソースがありません
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
