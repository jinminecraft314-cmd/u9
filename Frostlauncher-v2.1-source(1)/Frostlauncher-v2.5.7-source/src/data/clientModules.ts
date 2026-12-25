import type { ClientModeConfig, FpsBoostProfile } from '../types/launcher';

export interface ClientModuleMeta {
  id: string;
  name: string;
  category: 'hud' | 'pvp' | 'utility' | 'visual' | 'social';
  description: string;
  defaultEnabled: boolean;
  defaultX?: number;
  defaultY?: number;
  sampleText?: string;
  supports189?: boolean;
}

export const CLIENT_MODULES: ClientModuleMeta[] = [
  // HUD
  { id: 'fps', name: 'FPS Counter', category: 'hud', description: 'リアルタイムFPSを表示', defaultEnabled: true, defaultX: 4, defaultY: 5, sampleText: '248 FPS', supports189: true },
  { id: 'cps', name: 'CPS Counter', category: 'hud', description: '左右クリックの毎秒回数を表示', defaultEnabled: true, defaultX: 4, defaultY: 13, sampleText: 'CPS 12 | 8', supports189: true },
  { id: 'keystrokes', name: 'Keystrokes', category: 'hud', description: 'WASD / Space / クリック入力を表示', defaultEnabled: true, defaultX: 4, defaultY: 22, sampleText: 'WASD', supports189: true },
  { id: 'ping', name: 'Ping Display', category: 'hud', description: 'サーバー遅延(ms)を表示', defaultEnabled: true, defaultX: 84, defaultY: 5, sampleText: '18 ms', supports189: true },
  { id: 'coords', name: 'Coordinates', category: 'hud', description: 'XYZ座標・方角・バイオーム表示', defaultEnabled: true, defaultX: 4, defaultY: 52, sampleText: 'X: 124 Y: 68 Z: -412 (N)', supports189: true },
  { id: 'armorStatus', name: 'ArmorStatus', category: 'hud', description: '装備の耐久値ゲージを画面に表示', defaultEnabled: true, defaultX: 84, defaultY: 58, sampleText: 'Armor 94%', supports189: true },
  { id: 'potionStatus', name: 'PotionStatus', category: 'hud', description: 'ポーション効果の残り時間を表示', defaultEnabled: true, defaultX: 4, defaultY: 64, sampleText: 'Speed II 01:42', supports189: true },
  { id: 'serverIp', name: 'Server IP', category: 'hud', description: '接続中サーバーアドレス表示', defaultEnabled: false, defaultX: 82, defaultY: 13, sampleText: 'mc.hypixel.net', supports189: true },
  { id: 'clock', name: 'Clock / Biome', category: 'hud', description: '現在時刻とバイオーム名を表示', defaultEnabled: false, defaultX: 82, defaultY: 21, sampleText: '22:14 · Plains', supports189: true },
  { id: 'scoreboard', name: 'Scoreboard', category: 'hud', description: 'スコアボード背景・数字・位置調整', defaultEnabled: true, defaultX: 82, defaultY: 33, sampleText: 'Scoreboard', supports189: true },
  { id: 'waypoints', name: 'Waypoints', category: 'hud', description: '拠点やポータルの距離マーカー', defaultEnabled: true, supports189: true },

  // PvP (Lunar / Badlion / 1.8.9 friendly)
  { id: 'toggleSprint', name: 'ToggleSprint / Sneak', category: 'pvp', description: 'ダッシュ・スニークをトグル化', defaultEnabled: true, defaultX: 4, defaultY: 90, sampleText: '[Sprinting (Toggled)]', supports189: true },
  { id: 'oldAnimations', name: '1.8.9 Animations', category: 'pvp', description: 'ブロックガード・食べ動作を1.8.9風に再現', defaultEnabled: true, supports189: true },
  { id: 'comboCounter', name: 'Combo Counter', category: 'pvp', description: '連続ヒットのコンボ数を表示', defaultEnabled: false, defaultX: 44, defaultY: 18, sampleText: 'Combo: 5', supports189: true },
  { id: 'reachDisplay', name: 'Reach Display', category: 'pvp', description: '直前のヒット距離(ブロック)を表示', defaultEnabled: false, defaultX: 44, defaultY: 26, sampleText: '2.91 blocks', supports189: true },
  { id: 'hurtCam', name: 'No HurtCam', category: 'pvp', description: '被ダメージ時の画面揺れを軽減・無効化', defaultEnabled: true, supports189: true },
  { id: 'lowFire', name: 'Low Fire', category: 'pvp', description: '炎上時の画面下エフェクトを低く抑える', defaultEnabled: true, supports189: true },
  { id: 'hitbox', name: 'Hitbox Customizer', category: 'pvp', description: '当たり判定線の色・視線ライン調整', defaultEnabled: false, supports189: true },
  { id: 'tntTimer', name: 'TNT Timer', category: 'pvp', description: 'TNT爆発までの残り秒数を頭上表示', defaultEnabled: true, supports189: true },
  { id: 'attackIndicator', name: 'Attack Indicator', category: 'pvp', description: '攻撃クールダウンの視認性向上', defaultEnabled: true, supports189: false },
  { id: 'itemPhysics', name: 'Item Physics Lite', category: 'pvp', description: 'ドロップアイテムの自然な倒れ描写', defaultEnabled: false, supports189: true },

  // Visual / Utility
  { id: 'zoom', name: 'Zoom (Cキー)', category: 'visual', description: 'スムーズズームで遠距離を拡大', defaultEnabled: true, supports189: true },
  { id: 'fullbright', name: 'Fullbright / Gamma', category: 'visual', description: '洞窟や夜間でも明るく視認', defaultEnabled: true, supports189: true },
  { id: 'crosshair', name: 'Crosshair Custom', category: 'visual', description: '照準の形・色・サイズを変更', defaultEnabled: true, supports189: true },
  { id: 'blockOverlay', name: 'Block Overlay', category: 'visual', description: '選択ブロックの枠線をカスタムカラー化', defaultEnabled: true, supports189: true },
  { id: 'minimalBobbing', name: 'Minimal View Bobbing', category: 'visual', description: '歩行時の画面酔いを減らす軽量揺れ', defaultEnabled: true, supports189: true },
  { id: 'timeChanger', name: 'TimeChanger', category: 'utility', description: 'クライアント側の空の時間を固定', defaultEnabled: false, supports189: true },
  { id: 'weatherChanger', name: 'WeatherChanger', category: 'utility', description: '雨・雪エフェクトを非表示化', defaultEnabled: false, supports189: true },
  { id: 'autoGg', name: 'AutoGG', category: 'utility', description: '試合終了時に自動でGGを送信', defaultEnabled: false, supports189: true },
  { id: 'chatTimestamps', name: 'Chat Timestamps', category: 'utility', description: 'ゲーム内チャットに時刻を表示', defaultEnabled: true, supports189: true },
  { id: 'chatFilter', name: 'Chat Compact', category: 'utility', description: '重複チャットのまとめ・背景透過', defaultEnabled: true, supports189: true },

  // In-game Social & VC Overlay
  { id: 'inGameChat', name: 'Frost Chat Overlay', category: 'social', description: 'ゲーム内からランチャーのチャットを確認・送信', defaultEnabled: true, supports189: true },
  { id: 'inGameVc', name: 'Frost VC Overlay', category: 'social', description: '通話中のフレンド発話アイコンを画面隅に表示', defaultEnabled: true, supports189: true },
];

export const DEFAULT_CLIENT_MODE_CONFIG: ClientModeConfig = {
  enabled: true,
  editionName: 'Frostclient',
  hotkey: 'RightShift',
  selectedVersion: '1.21.11',
  autoInstallPvpStack: true,
  worldHostEnabled: true,
  autoInstalledVersions: {},
  fpsBoostProfile: 'balanced',
  inGameChatOverlay: true,
  inGameVcOverlay: true,
  oldPvp189Mode: false,
  crosshairStyle: 'cross',
  crosshairColor: '#38bdf8',
  timeOverride: 'off',
  weatherOverride: 'off',
  modules: Object.fromEntries(
    CLIENT_MODULES.map((m) => [
      m.id,
      {
        id: m.id,
        enabled: m.defaultEnabled,
        x: m.defaultX,
        y: m.defaultY,
        scale: 1,
      },
    ])
  ),
};

export type OneClientModCategory = 'performance' | 'pvp' | 'utility' | 'worldhost';

export interface OneClientModSpec {
  slug: string;
  name: string;
  category: OneClientModCategory;
  description: string;
  defaultAutoInstall: boolean;
  oneClientRef: string;
  note?: string;
}

/**
 * Curated OneLauncher / OneClient-inspired PvP, FPS boost, and World Host stack.
 * Every slug is verified live on Modrinth.
 */
export const ONECLIENT_MOD_STACK: OneClientModSpec[] = [
  // Core & Appearance-Preserving Performance
  { slug: 'fabric-api', name: 'Fabric API', category: 'performance', description: '多くの軽量化・PvP MODの必須基盤ライブラリ', defaultAutoInstall: true, oneClientRef: 'Core' },
  { slug: 'sodium', name: 'Sodium', category: 'performance', description: '見た目を変えず描画エンジンを大幅に高速化', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'lithium', name: 'Lithium', category: 'performance', description: 'バニラ挙動を保ったまま処理・物理演算を最適化', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'ferrite-core', name: 'FerriteCore', category: 'performance', description: 'モデル・ブロック状態のRAM使用量を大幅削減', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'immediatelyfast', name: 'ImmediatelyFast', category: 'performance', description: 'GUI・HUD・テキスト・エンティティ描画を高速化', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'entityculling', name: 'Entity Culling', category: 'performance', description: '壁の向こうの見えないエンティティ描画を省略', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'dynamic-fps', name: 'Dynamic FPS', category: 'performance', description: '裏画面・最小化時のGPU/CPU負荷を自動軽減', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'badoptimizations', name: 'BadOptimizations', category: 'performance', description: '見た目を変えず小さな描画・計算ボトルネックを解消', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'scalablelux', name: 'ScalableLux', category: 'performance', description: 'ライティング計算をマルチスレッド高速化', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'moreculling', name: 'More Culling', category: 'performance', description: '見えないブロック面や葉の裏側描画を最適化', defaultAutoInstall: false, oneClientRef: 'OneClient Perf' },
  { slug: 'sodium-extra', name: 'Sodium Extra', category: 'performance', description: 'FPS表示・アニメーション・パーティクルの細かな調整', defaultAutoInstall: true, oneClientRef: 'OneClient Perf' },
  { slug: 'reeses-sodium-options', name: "Reese's Sodium Options", category: 'performance', description: 'Sodium設定画面を見やすいタブUIに整理', defaultAutoInstall: true, oneClientRef: 'OneClient UI' },

  // OneClient-style PvP & HUD
  { slug: 'ukus-armor-hud', name: "uku's Armor HUD", category: 'pvp', description: '装備の耐久値ゲージを画面に常時表示', defaultAutoInstall: true, oneClientRef: 'VanillaHUD' },
  { slug: 'status-effect-bars', name: 'Status Effect Bars', category: 'pvp', description: 'ポーション効果の残り時間バーを表示', defaultAutoInstall: true, oneClientRef: 'VanillaHUD' },
  { slug: 'betterhurtcam', name: 'BetterHurtCam', category: 'pvp', description: '被ダメージ時の画面揺れ軽減（No HurtCam）', defaultAutoInstall: true, oneClientRef: 'PvP' },
  { slug: 'gamma-utils', name: 'Gamma Utils (Fullbright)', category: 'pvp', description: '暗所・洞窟を見やすくする明るさ切り替え', defaultAutoInstall: true, oneClientRef: 'Visual' },
  { slug: 'zoomify', name: 'Zoomify', category: 'pvp', description: 'スムーズな拡大ズーム（Cキー対応）', defaultAutoInstall: true, oneClientRef: 'PvP' },
  { slug: 'freelook', name: 'Freelook', category: 'pvp', description: '視点を固定せず周囲を確認できるフリールック', defaultAutoInstall: true, oneClientRef: 'PvP' },
  { slug: 'appleskin', name: 'AppleSkin', category: 'pvp', description: '満腹度・隠し満腹度と回復量を視覚化', defaultAutoInstall: true, oneClientRef: 'PvP HUD' },
  { slug: 'toggle-sprint', name: 'Toggle Sprint', category: 'pvp', description: 'ダッシュをトグル切り替え（1.8.9/最新両対応）', defaultAutoInstall: true, oneClientRef: 'PolySprint' },

  // Utility & Chat
  { slug: 'modmenu', name: 'Mod Menu', category: 'utility', description: 'ゲーム内から導入MODと設定画面を一覧管理', defaultAutoInstall: true, oneClientRef: 'OneConfig UI' },
  { slug: 'cloth-config', name: 'Cloth Config API', category: 'utility', description: 'PvP / HUD MODの共通設定GUIライブラリ', defaultAutoInstall: true, oneClientRef: 'OneConfig UI' },
  { slug: 'chat-heads', name: 'Chat Heads', category: 'utility', description: 'ゲーム内チャットの送信者横にスキン頭アイコン表示', defaultAutoInstall: true, oneClientRef: 'Chatting' },
  { slug: 'no-chat-reports', name: 'No Chat Reports', category: 'utility', description: '不要なチャット署名・レポート送信を無効化', defaultAutoInstall: false, oneClientRef: 'Chatting' },

  // World Host (PolyPlus-inspired)
  { slug: 'world-host', name: 'World Host', category: 'worldhost', description: 'ポート開放不要でシングルワールドをフレンドと共有', defaultAutoInstall: true, oneClientRef: 'PolyPlus Host', note: '1.21.5以下対応' },
  { slug: 'e4mc', name: 'e4mc', category: 'worldhost', description: 'LAN公開ワンクリックで一時マルチ招待URLを発行', defaultAutoInstall: true, oneClientRef: 'PolyPlus Host', note: '26.3以下対応' },
];

export const FROSTCLIENT_QUICK_VERSIONS: Array<{ version: string; label: string; note: string }> = [
  { version: '26.4.1', label: '26.4.1', note: '最新リリース' },
  { version: '1.21.11', label: '1.21.11', note: 'Frostchat対応' },
  { version: '1.21.4', label: '1.21.4', note: 'World Host安定' },
  { version: '1.20.4', label: '1.20.4', note: '定番MOD多数' },
  { version: '1.19.4', label: '1.19.4', note: '軽量環境' },
  { version: '1.8.9', label: '1.8.9', note: 'クラシックPvP' },
];

export const APPEARANCE_PRESERVING_GUARANTEES = [
  'テクスチャ品質・リソースパック解像度を変更しません',
  'ライティング・空・バイオームの色味を落としません',
  '描画距離（チャンク）を勝手に短縮しません',
  '見えない裏面のカリングとGC最適化だけで高速化します',
];

export interface FpsBoostPresetSpec {
  id: FpsBoostProfile;
  label: string;
  target: string;
  description: string;
  recommendedMods: string[];
  jvmArgs: string;
  optionsHints: Record<string, string>;
}

export const FPS_BOOST_PRESETS: FpsBoostPresetSpec[] = [
  {
    id: 'off',
    label: 'オフ',
    target: '標準',
    description: '最適化オーバーライドを適用しません。',
    recommendedMods: [],
    jvmArgs: '',
    optionsHints: {},
  },
  {
    id: 'balanced',
    label: 'バランス（見た目維持）',
    target: '標準〜ミドルスペック',
    description: '画質・ライティングを一切落とさず描画とメモリだけを高速化します。',
    recommendedMods: ['sodium', 'lithium', 'ferrite-core', 'immediatelyfast', 'entityculling'],
    jvmArgs:
      '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=100 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40',
    optionsHints: {
      simulationDistance: '8',
      entityDistanceScaling: '1.0',
      maxFps: '260',
    },
  },
  {
    id: 'low_spec',
    label: '低スペ向けFPSブースト',
    target: 'ノートPC / 内蔵GPU',
    description: 'ブロックや空の見た目を極力保ちながら、隠れたエンティティ描画やメモリ消費を徹底削減します。',
    recommendedMods: ['sodium', 'lithium', 'ferrite-core', 'entityculling', 'immediatelyfast', 'moreculling', 'dynamic-fps'],
    jvmArgs:
      '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=80 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:G1HeapRegionSize=4M -XX:G1ReservePercent=15 -XX:SurvivorRatio=32',
    optionsHints: {
      simulationDistance: '6',
      entityDistanceScaling: '0.85',
      biomeBlendRadius: '1',
      maxFps: '260',
    },
  },
  {
    id: 'high_spec',
    label: '高スペ向け安定ブースト',
    target: 'ゲーミングPC / 高リフレッシュ',
    description: '高フレームレート時のスタッター（一瞬のカクつき）を消す低遅延GCと非同期描画構成です。',
    recommendedMods: ['sodium', 'lithium', 'ferrite-core', 'immediatelyfast', 'entityculling', 'iris'],
    jvmArgs:
      '-XX:+UseZGC -XX:+ZGenerational -XX:+UnlockExperimentalVMOptions -XX:+AlwaysPreTouch -XX:+DisableExplicitGC -XX:+UseNUMA',
    optionsHints: {
      simulationDistance: '12',
      entityDistanceScaling: '1.0',
      maxFps: '260',
    },
  },
];
