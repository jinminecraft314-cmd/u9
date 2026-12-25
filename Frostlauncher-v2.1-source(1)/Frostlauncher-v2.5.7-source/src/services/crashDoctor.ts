import type { Instance, LanguageCode } from '../types/launcher';
import { apiUrl } from './apiBase';

export interface CrashFixAction {
  label: string;
  reason: string;
  actionType:
    | 'bump_ram'
    | 'disable_mod'
    | 'apply_aikars'
    | 'apply_zgc'
    | 'install_mod'
    | 'set_java_hint';
  targetValue?: string;
  ramMb?: number;
}

export interface CrashDiagnosis {
  summary: string;
  severity: 'critical' | 'warning' | 'info';
  causes: string[];
  fixes: CrashFixAction[];
  source: 'local' | 'ai';
}

export function runLocalCrashCheck(instance: Instance): CrashDiagnosis | null {
  const causes: string[] = [];
  const fixes: CrashFixAction[] = [];
  const enabledMods = instance.mods.filter((m) => m.enabled);
  const slugs = new Set(enabledMods.map((m) => m.slug.toLowerCase()));
  const names = enabledMods.map((m) => m.name.toLowerCase());
  const logText = instance.logs.map((l) => `${l.level} ${l.source}: ${l.message}`).join('\n');

  // 1. OptiFine + Sodium conflict
  const hasSodium = slugs.has('sodium') || names.some((n) => n.includes('sodium'));
  const hasOptifine =
    slugs.has('optifine') ||
    slugs.has('optifabric') ||
    names.some((n) => n.includes('optifine') || n.includes('optifabric'));
  if (hasSodium && hasOptifine) {
    causes.push('Sodium と OptiFine / OptiFabric が同時に入っており、描画エンジンが競合します。');
    const opti = enabledMods.find(
      (m) =>
        m.slug.toLowerCase().includes('optifine') ||
        m.name.toLowerCase().includes('optifine') ||
        m.name.toLowerCase().includes('optifabric')
    );
    if (opti) {
      fixes.push({
        label: `${opti.name} を無効化する`,
        reason: 'Sodium（+Irisシェーダー）環境ではOptiFineを外すことで競合とクラッシュを解消できます。',
        actionType: 'disable_mod',
        targetValue: opti.id,
      });
    }
  }

  // 2. Missing Fabric API on Fabric instance
  if (
    instance.loader === 'fabric' &&
    enabledMods.some((m) => (m.projectType || 'mod') === 'mod') &&
    !slugs.has('fabric-api') &&
    !names.some((n) => n.includes('fabric api'))
  ) {
    causes.push('Fabric環境に必須前提MOD「Fabric API」が入っていません。');
    fixes.push({
      label: 'Fabric API を追加',
      reason: 'ほとんどのFabric MODは起動に Fabric API を必要とします。',
      actionType: 'install_mod',
      targetValue: 'fabric-api',
    });
  }

  // 3. Duplicate slugs
  const seen = new Map<string, string>();
  for (const mod of enabledMods) {
    if ((mod.projectType || 'mod') !== 'mod') continue;
    const key = mod.slug.toLowerCase();
    if (seen.has(key)) {
      causes.push(`同じMOD「${mod.name}」が重複して有効になっています。`);
      fixes.push({
        label: `重複している ${mod.name} を無効化`,
        reason: '同じMODが2つ以上入ると起動時にクラッシュします。',
        actionType: 'disable_mod',
        targetValue: mod.id,
      });
    } else {
      seen.set(key, mod.id);
    }
  }

  // 4. OutOfMemoryError / low RAM
  if (/OutOfMemoryError|Java heap space/i.test(logText) || (enabledMods.length >= 25 && instance.settings.maxRamMb < 4096)) {
    causes.push('メモリ（RAM）割り当て不足による停止・カクつきの可能性があります。');
    const targetRam = enabledMods.length >= 60 ? 6144 : 4096;
    fixes.push({
      label: `最大メモリを ${targetRam} MB に引き上げる`,
      reason: 'MOD数に対してJVMヒープサイズを増やすとクラッシュやGCフリーズを防げます。',
      actionType: 'bump_ram',
      ramMb: targetRam,
    });
  }

  // 5. Java version mismatch in logs
  if (/UnsupportedClassVersionError|class file version 65|class file version 61/i.test(logText)) {
    const mcMinor = instance.mcVersion;
    const needJava = /^1\.(20\.[56]|21|22)/.test(mcMinor)
      ? 'Java 21'
      : /^1\.(17|18|19|20)/.test(mcMinor)
      ? 'Java 17'
      : 'Java 8';
    causes.push(`Javaバージョンの不一致が検出されました（${mcMinor} には ${needJava} が必要です）。`);
    fixes.push({
      label: `${needJava} に自動切り替え（起動時自動導入）`,
      reason: 'デスクトップ版なら起動時に適切なEclipse Temurin JREを自動でダウンロード・設定します。',
      actionType: 'set_java_hint',
      targetValue: needJava,
    });
  }

  // 6. Missing dependency / Mixin crash in logs
  const modResMatch = logText.match(/Could not find required mod:\s*([A-Za-z0-9_-]+)/i);
  if (modResMatch) {
    causes.push(`必須前提MOD「${modResMatch[1]}」が見つかりません。`);
    fixes.push({
      label: `${modResMatch[1]} を検索して導入`,
      reason: '不足している前提MODを導入すると起動できるようになります。',
      actionType: 'install_mod',
      targetValue: modResMatch[1],
    });
  } else if (/MixinApplyError|Incompatible mods found|Exception in thread "main"/i.test(logText)) {
    causes.push('MOD間のMixin競合またはバージョン不一致エラーが発生しています。');
    fixes.push({
      label: 'Frostlauncher AIで詳しく解析',
      reason: 'ログとMOD構成をAIで解析し、原因MODを特定します。',
      actionType: 'apply_aikars',
    });
  }

  if (causes.length === 0) return null;

  const isCritical =
    /OutOfMemoryError|UnsupportedClassVersionError|Incompatible mods found|MixinApplyError|Could not find required mod/i.test(
      logText
    ) ||
    (hasSodium && hasOptifine);

  return {
    summary: causes[0],
    severity: isCritical ? 'critical' : 'warning',
    causes,
    fixes,
    source: 'local',
  };
}

export async function runAiCrashDiagnose(
  instance: Instance,
  language: LanguageCode = 'ja'
): Promise<CrashDiagnosis> {
  try {
    const res = await fetch(apiUrl('/api/ai/diagnose'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        logs: instance.logs
          .slice(-80)
          .map((l) => `[${l.timestamp}] ${l.level} (${l.source}): ${l.message}`),
        mods: instance.mods.map((m) => ({
          name: m.name,
          slug: m.slug,
          version: m.version,
          enabled: m.enabled,
        })),
        mcVersion: instance.mcVersion,
        loader: instance.loader,
        maxRamMb: instance.settings.maxRamMb,
        language,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as CrashDiagnosis & {
      error?: string;
      code?: string;
    };
    if (res.ok && data.summary) {
      return {
        summary: data.summary,
        severity: data.severity || 'info',
        causes: Array.isArray(data.causes) ? data.causes : [],
        fixes: Array.isArray(data.fixes) ? data.fixes : [],
        source: 'ai',
      };
    }

    const fallback = runLocalCrashCheck(instance);
    if (fallback) {
      return {
        ...fallback,
        summary: `[ローカル診断] ${fallback.summary}`,
        causes: [
          ...fallback.causes,
          res.status === 429
            ? 'オンラインAIが一時制限中のため、ローカル自動診断で表示しています。'
            : 'オンラインAI未接続のため、ローカル自動診断で表示しています。',
        ],
        source: 'local',
      };
    }
    return {
      summary:
        res.status === 429
          ? 'オンラインAIが一時制限中のため、既知エラーをローカル確認しました（重大パターン未検出）。'
          : 'オンラインAI未設定のためローカル確認しました。コンソールの赤いエラー行をご確認ください。',
      severity: 'info',
      causes: [data.error || '既知のクラッシュパターンは検出されませんでした。'],
      fixes: [
        {
          label: 'メモリを4096MBに調整',
          reason: '直近に追加したMODを一時的にOFFにするか、メモリを増やすと改善する場合があります。',
          actionType: 'bump_ram',
          ramMb: 4096,
        },
        {
          label: 'Java自動設定に切り替え',
          reason: '詳細設定でJavaパスを空欄にすると、適切なポータブルJavaが自動導入されます。',
          actionType: 'set_java_hint',
          targetValue: 'auto',
        },
      ],
      source: 'local',
    };
  } catch {
    const fallback = runLocalCrashCheck(instance);
    if (fallback) {
      return {
        ...fallback,
        summary: `[ローカル診断] ${fallback.summary}`,
        source: 'local',
      };
    }
    return {
      summary: 'AIサーバーへ接続できなかったためローカル診断を実行しました。',
      severity: 'info',
      causes: ['オフライン環境または一時的な通信エラー'],
      fixes: [
        {
          label: 'メモリを4096MBに調整',
          reason: 'コンソールタブで赤文字のERROR行を確認し、必要に応じてメモリを調整してください。',
          actionType: 'bump_ram',
          ramMb: 4096,
        },
        {
          label: 'Java自動設定を確認',
          reason: 'MODのバージョンやJavaバージョンが一致しているか確認してください。',
          actionType: 'set_java_hint',
          targetValue: 'auto',
        },
      ],
      source: 'local',
    };
  }
}
