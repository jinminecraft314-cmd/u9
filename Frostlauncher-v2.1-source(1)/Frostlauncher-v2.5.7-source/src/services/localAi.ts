import type { LanguageCode, RecommendedConfigPatch } from '../types/launcher';
import { JVM_PRESETS } from '../data/fpsBoostPacks';

interface LocalAiContext {
  activeInstance?: {
    id: string;
    name: string;
    mcVersion: string;
    loader: string;
    loaderVersion?: string;
    minRamMb: number;
    maxRamMb: number;
    mods: string[];
    recentLogs: string[];
  };
  deviceMemoryGb?: number;
  hardwareThreads?: number;
}

export interface LocalAiResponse {
  reply: string;
  recommendedConfig?: RecommendedConfigPatch;
}

function pickRecommendedRamMb(modsCount: number, deviceGb?: number): { min: number; max: number } {
  const sysGb = deviceGb && deviceGb >= 4 ? deviceGb : 16;
  const maxSafeMb = Math.min(Math.floor(sysGb * 0.55) * 1024, 10240);
  let targetMb = 4096;
  if (modsCount >= 120) targetMb = 8192;
  else if (modsCount >= 60) targetMb = 6144;
  else if (modsCount >= 25) targetMb = 4096;
  else targetMb = 3072;
  const finalMax = Math.max(2048, Math.min(targetMb, maxSafeMb));
  const finalMin = Math.min(2048, finalMax);
  return { min: finalMin, max: finalMax };
}

function detectLogIssue(logs: string[]): { title: string; fix: string } | null {
  const joined = logs.join('\n').toLowerCase();
  if (!joined.trim()) return null;
  if (joined.includes('outofmemoryerror') || joined.includes('java heap space')) {
    return {
      title: 'メモリ不足 (OutOfMemoryError)',
      fix: '割り当てRAMが不足しています。下のボタンからおすすめRAM設定を適用して再起動してください。',
    };
  }
  if (joined.includes('unsupportedclassversionerror') || joined.includes('compiled by a more recent version of the java runtime')) {
    return {
      title: 'Javaバージョン不一致',
      fix: 'MC 1.20.5〜1.21.xは Java 21、1.18〜1.20.4は Java 17、1.16.5以下は Java 8 が必要です。詳細設定のJavaパスを空欄にすると自動導入されます。',
    };
  }
  if (joined.includes('fabric-api') && (joined.includes('missing') || joined.includes('requires'))) {
    return {
      title: 'Fabric API 不足',
      fix: '検索タブから「Fabric API」を導入してください。前提MOD不足が解消します。',
    };
  }
  if (joined.includes('sodium') && joined.includes('optifine')) {
    return {
      title: 'Sodium と OptiFine の競合',
      fix: 'Sodium と OptiFine は併用できません。OptiFine を無効化し、シェーダーは Iris Shaders を使ってください。',
    };
  }
  if (joined.includes('duplicate') && joined.includes('mod')) {
    return {
      title: 'MODの重複',
      fix: 'modsフォルダ内に同じMODの別バージョンが入っています。古い方を削除してください。',
    };
  }
  if (joined.includes('exception in thread') || joined.includes('fatal') || joined.includes('crash')) {
    return {
      title: 'クラッシュログ検出',
      fix: 'コンソールタブの赤い行を確認し、直前に追加したMODを一時的にOFFにして切り分けてください。',
    };
  }
  return null;
}

export function generateLocalAiReply(
  message: string,
  language: LanguageCode,
  ctx: LocalAiContext
): LocalAiResponse {
  const q = message.toLowerCase();
  const inst = ctx.activeInstance;
  const modsCount = inst?.mods.length ?? 0;
  const ram = pickRecommendedRamMb(modsCount, ctx.deviceMemoryGb);
  const mcVer = inst?.mcVersion || '26.4.1';
  const loader = inst?.loader || 'fabric';
  const isEn = language === 'en';

  const useZgc = (ctx.deviceMemoryGb || 8) >= 16 && ram.max >= 6144 && mcVer.startsWith('1.21');
  const jvmPreset: 'aikars' | 'zgc' = useZgc ? 'zgc' : 'aikars';
  const jvmArgs = JVM_PRESETS[jvmPreset].args;

  const recommendedConfig: RecommendedConfigPatch | undefined = inst
    ? {
        instanceId: inst.id,
        minRamMb: ram.min,
        maxRamMb: ram.max,
        jvmPreset,
        jvmArgs,
        summary: `${inst.name}: ${ram.max / 1024}GB RAM / ${jvmPreset === 'zgc' ? 'ZGC (高スペック向け)' : "Aikar's Flags (安定・低遅延)"}`,
      }
    : undefined;

  const logIssue = inst ? detectLogIssue(inst.recentLogs) : null;

  if (
    q.includes('エラー') ||
    q.includes('クラッシュ') ||
    q.includes('落ち') ||
    q.includes('起動しない') ||
    q.includes('error') ||
    q.includes('crash')
  ) {
    if (logIssue) {
      return {
        reply: isEn
          ? `Detected issue: ${logIssue.title}\n${logIssue.fix}`
          : `ログから原因候補を検出しました：\n■ ${logIssue.title}\n${logIssue.fix}\n\nあわせて ${ram.max / 1024}GB RAM・${jvmPreset.toUpperCase()} 設定もワンクリックで適用できます。`,
        recommendedConfig,
      };
    }
    return {
      reply: isEn
        ? `No fatal error found in recent logs yet. Recommended baseline for ${loader} ${mcVer} (${modsCount} mods): ${ram.max / 1024}GB RAM with ${jvmPreset.toUpperCase()}.`
        : `直近ログに致命的なクラッシュ行はまだ見つかりませんでした。\nチェック手順：\n1. ${mcVer} に対応するJavaバージョン（1.21系はJava 21 / 1.18〜1.20.4はJava 17）\n2. MODの重複や前提MOD（Fabric API等）の入れ忘れ\n3. 下のボタンからおすすめメモリ（${ram.max / 1024}GB）・JVM引数を適用して試してください。`,
      recommendedConfig,
    };
  }

  if (
    q.includes('ram') ||
    q.includes('メモリ') ||
    q.includes('jvm') ||
    q.includes('引数') ||
    q.includes('重い') ||
    q.includes('fps') ||
    q.includes('ラグ') ||
    q.includes('lag')
  ) {
    const fpsMods =
      loader === 'fabric'
        ? 'Sodium + Lithium + FerriteCore + ImmediatelyFast + Entity Culling'
        : loader === 'neoforge'
        ? 'Embeddium / Sodium + FerriteCore + ImmediatelyFast'
        : 'Rubidium / Embeddium + FerriteCore + ModernFix';
    return {
      reply: isEn
        ? `Recommended for ${mcVer} ${loader} (${modsCount} mods): Min ${ram.min}MB / Max ${ram.max}MB, preset ${jvmPreset.toUpperCase()}.\nSuggested FPS mods: ${fpsMods}`
        : `環境に合わせたおすすめ最適化設定です：\n■ 割り当てRAM: 最小 ${ram.min}MB / 最大 ${ram.max}MB（MOD ${modsCount}件・PC搭載RAM ${ctx.deviceMemoryGb ? `${ctx.deviceMemoryGb}GB` : '自動判定'}）\n■ JVMプリセット: ${jvmPreset === 'zgc' ? 'ZGC（GC停止を抑える最新設定）' : "Aikar's Flags（安定性重視）"}\n■ おすすめ軽量化MOD (${loader}):\n${fpsMods}\n\n下のボタンからそのままインスタンスに適用できます。`,
      recommendedConfig,
    };
  }

  if (
    q.includes('mod') ||
    q.includes('シェーダー') ||
    q.includes('リソパ') ||
    q.includes('shader') ||
    q.includes('おすすめ')
  ) {
    return {
      reply: isEn
        ? `For ${mcVer} ${loader}, search on Modrinth tab: Sodium, Iris Shaders, Complementary Reimagined, Mod Menu, Lithium.`
        : `${mcVer} (${loader}) 向けおすすめ構成：\n・軽量化: Sodium / Lithium / FerriteCore\n・シェーダー: Iris Shaders + Complementary Shaders\n・便利系: Mod Menu / AppleSkin / Jade / EMI\n\n検索タブの「MOD」「リソースパック」「シェーダー」「データパック」からそのまま導入できます。`,
      recommendedConfig,
    };
  }

  if (q.includes('テスト') || q.includes('test') || q.includes('こんにちは') || q.includes('hi')) {
    return {
      reply: isEn
        ? 'Frostlauncher built-in AI support is active and ready! Ask me about RAM, JVM args, crashes, or mod recommendations.'
        : 'Frostlauncher 内蔵AIサポートは正常に動作しています！\n「メモリとJVM引数のおすすめは？」「クラッシュした」「軽量化MODを教えて」などと気軽に聞いてみてください。',
      recommendedConfig,
    };
  }

  return {
    reply: isEn
      ? `Got it! For your instance (${inst?.name || 'default'} / ${loader} ${mcVer}), I recommend ${ram.max / 1024}GB RAM with ${jvmPreset.toUpperCase()}. Ask about crashes, FPS, mods, or JVM args anytime.`
      : `了解しました！（内蔵AIサポート応答）\n現在の対象インスタンス（${inst?.name || '未選択'} / ${loader} ${mcVer} / MOD ${modsCount}件）には **${ram.max / 1024}GB RAM・${jvmPreset.toUpperCase()}** がおすすめです。\n\n「クラッシュ原因を調べて」「おすすめメモリとJVM引数は？」「FPSを上げたい」のように聞くと詳しく案内します。`,
    recommendedConfig,
  };
}
