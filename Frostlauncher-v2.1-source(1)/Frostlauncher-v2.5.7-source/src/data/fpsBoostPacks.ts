export const JVM_PRESETS: Record<
  'default' | 'aikars' | 'shenandoah' | 'zgc',
  { label: string; desc: string; args: string }
> = {
  default: {
    label: '軽量バランス (推奨)',
    desc: '低メモリ・安定フレーム向けG1GC設定',
    args: '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions -XX:+ParallelRefProcEnabled -XX:+DisableExplicitGC -XX:MaxGCPauseMillis=35 -XX:G1ReservePercent=15 -XX:InitiatingHeapOccupancyPercent=20',
  },
  aikars: {
    label: "Modpack最適化",
    desc: 'MOD多数の環境でもカクつきにくいクライアント向けG1GC',
    args: '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=50 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:G1NewSizePercent=25 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=15 -XX:InitiatingHeapOccupancyPercent=15',
  },
  shenandoah: {
    label: 'Shenandoah GC',
    desc: 'ラグスパイクを抑える低遅延GC（Java 17/21）',
    args: '-XX:+UseShenandoahGC -XX:ShenandoahGCHeuristics=adaptive -XX:+DisableExplicitGC',
  },
  zgc: {
    label: 'Generational ZGC',
    desc: 'Java 21+ 向け超低遅延（6GB以上推奨）',
    args: '-XX:+UseZGC -XX:+ZGenerational -XX:+DisableExplicitGC',
  },
};

export const COMMON_PREREQUISITES_MAP: Record<
  string,
  Array<{
    id: string;
    slug: string;
    name: string;
    version: string;
    author: string;
    description: string;
    fileSizeKb: number;
  }>
> = {
  iris: [
    {
      id: 'AANobbMI',
      slug: 'sodium',
      name: 'Sodium',
      version: '0.6.5',
      author: 'jellysquid3',
      description: 'Iris Shadersの動作に必要な必須レンダラー',
      fileSizeKb: 1180,
    },
    {
      id: 'P7dR8mSH',
      slug: 'fabric-api',
      name: 'Fabric API',
      version: '0.114.0',
      author: 'modmuss50',
      description: 'Fabric MOD動作の標準前提ライブラリ',
      fileSizeKb: 2240,
    },
  ],
  sodium: [
    {
      id: 'P7dR8mSH',
      slug: 'fabric-api',
      name: 'Fabric API',
      version: '0.114.0',
      author: 'modmuss50',
      description: 'Fabric MOD動作の標準前提ライブラリ',
      fileSizeKb: 2240,
    },
  ],
  'mod-menu': [
    {
      id: 'P7dR8mSH',
      slug: 'fabric-api',
      name: 'Fabric API',
      version: '0.114.0',
      author: 'modmuss50',
      description: 'Fabric MOD動作の標準前提ライブラリ',
      fileSizeKb: 2240,
    },
  ],
  voicechat: [
    {
      id: 'P7dR8mSH',
      slug: 'fabric-api',
      name: 'Fabric API',
      version: '0.114.0',
      author: 'modmuss50',
      description: 'Fabric MOD動作の標準前提ライブラリ',
      fileSizeKb: 2240,
    },
  ],
  'yet-another-config-lib': [
    {
      id: 'P7dR8mSH',
      slug: 'fabric-api',
      name: 'Fabric API',
      version: '0.114.0',
      author: 'modmuss50',
      description: 'Fabric MOD動作の標準前提ライブラリ',
      fileSizeKb: 2240,
    },
  ],
};
