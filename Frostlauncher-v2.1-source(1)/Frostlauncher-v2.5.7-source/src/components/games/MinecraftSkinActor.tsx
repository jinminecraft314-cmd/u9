import React, { useEffect, useState } from 'react';
import type { SkinEntry } from '../../types/launcher';

export type SkinMood = 'idle' | 'shuffle' | 'deal' | 'think' | 'win' | 'lose';

interface SkinParts {
  head: string;
  torso: string;
  /** Character's RIGHT arm -> rendered on VIEWER'S LEFT side! */
  rightArm: string;
  /** Character's LEFT arm -> rendered on VIEWER'S RIGHT side! */
  leftArm: string;
  /** Character's RIGHT leg -> rendered on VIEWER'S LEFT side! */
  rightLeg: string;
  /** Character's LEFT leg -> rendered on VIEWER'S RIGHT side! */
  leftLeg: string;
}

function cropPart(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  overlay?: [number, number, number, number],
  flipX = false
): string {
  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;
  if (flipX) {
    ctx.translate(sw, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  if (overlay && img.height >= overlay[1] + overlay[3]) {
    ctx.drawImage(img, overlay[0], overlay[1], overlay[2], overlay[3], 0, 0, sw, sh);
  }
  return c.toDataURL('image/png');
}

interface MinecraftSkinActorProps {
  skin?: SkinEntry | null;
  username?: string;
  mood: SkinMood;
  caption?: string;
  compact?: boolean;
  showShuffleCards?: boolean;
}

/**
 * Articulated Minecraft Skin Character using the player's REAL launcher skin.
 * Fixed front-facing limb orientation:
 *   Character RIGHT arm/leg (UV 44,20 / 4,20) => Viewer's LEFT
 *   Character LEFT  arm/leg (UV 36,52 / 20,52) => Viewer's RIGHT
 */
export const MinecraftSkinActor: React.FC<MinecraftSkinActorProps> = ({
  skin,
  username,
  mood,
  caption,
  compact = false,
  showShuffleCards = true,
}) => {
  const [parts, setParts] = useState<SkinParts | null>(null);
  const src = skin?.customDataUrl || skin?.skinUrl || '';

  useEffect(() => {
    if (!src) {
      setParts(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const isModern = img.height >= 64;
        const armW = skin?.style === 'slim' ? 3 : 4;
        setParts({
          // Front head face + hat overlay
          head: cropPart(img, 8, 8, 8, 8, [40, 8, 8, 8]),
          // Front torso + jacket overlay
          torso: cropPart(img, 20, 20, 8, 12, isModern ? [20, 36, 8, 12] : undefined),
          // Character's RIGHT arm (front UV 44,20) -> viewer's LEFT
          rightArm: cropPart(img, 44, 20, armW, 12, isModern ? [44, 36, armW, 12] : undefined),
          // Character's LEFT arm (modern UV 36,52, else mirrored right arm) -> viewer's RIGHT
          leftArm: isModern
            ? cropPart(img, 36, 52, armW, 12, [52, 52, armW, 12])
            : cropPart(img, 44, 20, armW, 12, undefined, true),
          // Character's RIGHT leg (front UV 4,20) -> viewer's LEFT
          rightLeg: cropPart(img, 4, 20, 4, 12, isModern ? [4, 36, 4, 12] : undefined),
          // Character's LEFT leg (modern UV 20,52, else mirrored right leg) -> viewer's RIGHT
          leftLeg: isModern
            ? cropPart(img, 20, 52, 4, 12, [4, 52, 4, 12])
            : cropPart(img, 4, 20, 4, 12, undefined, true),
        });
      } catch {
        setParts(null);
      }
    };
    img.onerror = () => {
      if (!cancelled) setParts(null);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, skin?.style]);

  const primary = skin?.primaryColor || '#38bdf8';
  const secondary = skin?.secondaryColor || '#1e3a8a';
  const eyeColor = skin?.eyeColor || '#0f172a';
  const scale = compact ? 0.85 : 1.0;

  // Larger, cuter articulated pixel dimensions!
  const armWpx = skin?.style === 'slim' ? 18 : 22;

  const bodyAnim =
    mood === 'win'
      ? 'anim-mc-win'
      : mood === 'lose'
      ? 'anim-mc-lose'
      : 'anim-mc-idle';

  const viewerLeftArmAnim =
    mood === 'win'
      ? 'anim-mc-arm-cheer-l'
      : mood === 'shuffle'
      ? 'anim-mc-arm-shuffle-l'
      : '';

  const viewerRightArmAnim =
    mood === 'win'
      ? 'anim-mc-arm-cheer-r'
      : mood === 'shuffle'
      ? 'anim-mc-arm-shuffle-r'
      : mood === 'deal'
      ? 'anim-mc-arm-deal'
      : '';

  return (
    <div
      className={`relative flex flex-col items-center select-none shrink-0 ${
        compact ? 'min-w-[116px]' : 'min-w-[152px]'
      }`}
    >
      {/* Win Confetti Burst */}
      {mood === 'win' && (
        <div className="pointer-events-none absolute -top-2 inset-x-0 flex justify-around text-base z-20">
          <span className="anim-confetti" style={{ animationDelay: '0s' }}>✨</span>
          <span className="anim-confetti" style={{ animationDelay: '0.22s' }}>🎉</span>
          <span className="anim-confetti" style={{ animationDelay: '0.45s' }}>⭐</span>
          <span className="anim-confetti" style={{ animationDelay: '0.68s' }}>🎊</span>
        </div>
      )}

      {/* Lose sweat / gloom */}
      {mood === 'lose' && (
        <span className="pointer-events-none absolute -top-1 right-2 text-lg animate-bounce z-20">
          💧
        </span>
      )}

      {/* Character Stage (Larger, crisp, non-squished!) */}
      <div
        style={{ transform: `scale(${scale})`, transformOrigin: 'bottom center' }}
        className="relative flex flex-col items-center justify-end h-[170px] w-[124px]"
      >
        <div className={`relative flex flex-col items-center ${bodyAnim}`}>
          {/* HEAD */}
          <div
            className={`w-[46px] h-[46px] rounded-[3px] border border-black/35 shadow-[0_5px_12px_rgba(0,0,0,0.45)] overflow-hidden relative ${
              mood === 'think' || mood === 'shuffle' ? 'anim-mc-head-bob' : ''
            }`}
            style={{ backgroundColor: '#f1c29b' }}
          >
            {parts?.head ? (
              <img
                src={parts.head}
                alt={username || 'skin'}
                className="w-full h-full [image-rendering:pixelated]"
              />
            ) : (
              <div className="w-full h-full relative" style={{ backgroundColor: '#eec09d' }}>
                <div className="w-full h-[13px]" style={{ backgroundColor: secondary }} />
                <div className="flex justify-between px-[7px] mt-[7px]">
                  <span className="w-[8px] h-[7px] rounded-[1px]" style={{ backgroundColor: eyeColor }} />
                  <span className="w-[8px] h-[7px] rounded-[1px]" style={{ backgroundColor: eyeColor }} />
                </div>
                <div className="mx-auto mt-[6px] w-[14px] h-[4px] rounded-full bg-[#8c5a3c]/70" />
              </div>
            )}
          </div>

          {/* UPPER BODY: Viewer's LEFT = Character's RIGHT arm | Torso | Viewer's RIGHT = Character's LEFT arm */}
          <div className="relative flex items-start justify-center mt-[2px]">
            {/* Viewer's LEFT -> Character's RIGHT Arm */}
            <div
              className={`h-[56px] rounded-[2px] border border-black/30 overflow-hidden shadow-md ${viewerLeftArmAnim}`}
              style={{ width: `${armWpx}px`, backgroundColor: primary }}
            >
              {parts?.rightArm ? (
                <img src={parts.rightArm} alt="" className="w-full h-full [image-rendering:pixelated]" />
              ) : (
                <div className="w-full h-full flex flex-col">
                  <div className="flex-1" style={{ backgroundColor: primary }} />
                  <div className="h-[15px] bg-[#eec09d]" />
                </div>
              )}
            </div>

            {/* Torso */}
            <div
              className="w-[46px] h-[58px] rounded-[2px] border border-black/30 overflow-hidden shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
              style={{ backgroundColor: primary }}
            >
              {parts?.torso && (
                <img src={parts.torso} alt="" className="w-full h-full [image-rendering:pixelated]" />
              )}
            </div>

            {/* Viewer's RIGHT -> Character's LEFT Arm */}
            <div
              className={`h-[56px] rounded-[2px] border border-black/30 overflow-hidden shadow-md ${viewerRightArmAnim}`}
              style={{ width: `${armWpx}px`, backgroundColor: primary }}
            >
              {parts?.leftArm ? (
                <img src={parts.leftArm} alt="" className="w-full h-full [image-rendering:pixelated]" />
              ) : (
                <div className="w-full h-full flex flex-col">
                  <div className="flex-1" style={{ backgroundColor: primary }} />
                  <div className="h-[15px] bg-[#eec09d]" />
                </div>
              )}
            </div>

            {/* Animated Shuffling Mini Cards right in the skin's hands! */}
            {showShuffleCards && mood === 'shuffle' && (
              <div className="pointer-events-none absolute top-[24px] left-1/2 -translate-x-1/2 flex items-center justify-center z-20">
                <div className="w-[30px] h-[42px] rounded-[4px] border-2 border-white bg-gradient-to-br from-red-500 to-rose-800 shadow-lg anim-card-shuffle-l" />
                <div className="w-[30px] h-[42px] rounded-[4px] border-2 border-white bg-gradient-to-br from-blue-500 to-indigo-900 shadow-lg -ml-[24px] anim-card-shuffle-r" />
              </div>
            )}
          </div>

          {/* LEGS: Viewer's LEFT = Character's RIGHT leg | Viewer's RIGHT = Character's LEFT leg */}
          <div className="flex items-start justify-center">
            <div
              className="w-[23px] h-[52px] rounded-[2px] border border-black/30 overflow-hidden"
              style={{ backgroundColor: secondary }}
            >
              {parts?.rightLeg && (
                <img src={parts.rightLeg} alt="" className="w-full h-full [image-rendering:pixelated]" />
              )}
            </div>
            <div
              className="w-[23px] h-[52px] rounded-[2px] border border-black/30 overflow-hidden"
              style={{ backgroundColor: secondary }}
            >
              {parts?.leftLeg && (
                <img src={parts.leftLeg} alt="" className="w-full h-full [image-rendering:pixelated]" />
              )}
            </div>
          </div>
        </div>

        {/* Soft ground shadow (shrinks when jumping!) */}
        <div
          className={`absolute bottom-0 w-[78px] h-[11px] rounded-full bg-black/50 blur-[3px] transition-all ${
            mood === 'win' ? 'scale-75 opacity-55' : 'scale-100 opacity-85'
          }`}
        />
      </div>

      {/* Speech / Name Badge */}
      <div className="mt-1.5 px-3 py-1 rounded-full bg-black/60 border border-white/20 text-[11px] font-black text-amber-100 whitespace-nowrap max-w-[168px] truncate shadow-md">
        {caption ||
          (mood === 'shuffle'
            ? 'シャッフル中！'
            : mood === 'deal'
            ? 'いくぞ！'
            : mood === 'win'
            ? 'やったー！勝利！'
            : mood === 'lose'
            ? 'くっ…リベンジだ！'
            : mood === 'think'
            ? 'うーん…'
            : username || skin?.name || 'PLAYER')}
      </div>
    </div>
  );
};
