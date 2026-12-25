import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';

interface Skin3DViewerProps {
  skinSrc?: string;
  capeSrc?: string;
  slim?: boolean;
  height?: number;
  interactive?: boolean;
  initialYaw?: number;
  initialAutoRotate?: boolean;
  className?: string;
}

interface BoxFaces {
  front: string;
  back: string;
  left: string;
  right: string;
  top: string;
  bottom: string;
}

function cropFace(
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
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
  return c.toDataURL('image/png');
}

function extractBoxFaces(
  img: HTMLImageElement,
  u: number,
  v: number,
  w: number,
  h: number,
  d: number,
  flipAllX = false
): BoxFaces {
  return {
    top: cropFace(img, u + d, v, w, d, flipAllX),
    bottom: cropFace(img, u + d + w, v, w, d, flipAllX),
    right: cropFace(img, u, v + d, d, h, flipAllX),
    front: cropFace(img, u + d, v + d, w, h, flipAllX),
    left: cropFace(img, u + d + w, v + d, d, h, flipAllX),
    back: cropFace(img, u + d + w + d, v + d, w, h, flipAllX),
  };
}

interface ExtractedModelTextures {
  head: BoxFaces;
  hat: BoxFaces;
  body: BoxFaces;
  jacket: BoxFaces | null;
  rightArm: BoxFaces;
  rightSleeve: BoxFaces | null;
  leftArm: BoxFaces;
  leftSleeve: BoxFaces | null;
  rightLeg: BoxFaces;
  rightPants: BoxFaces | null;
  leftLeg: BoxFaces;
  leftPants: BoxFaces | null;
}

function extractSkinTextures(
  img: HTMLImageElement,
  slim: boolean
): ExtractedModelTextures {
  const legacy = img.height === 32 && img.width === 64;
  const armW = slim ? 3 : 4;

  const head = extractBoxFaces(img, 0, 0, 8, 8, 8);
  const hat = extractBoxFaces(img, 32, 0, 8, 8, 8);
  const body = extractBoxFaces(img, 16, 16, 8, 12, 4);
  const jacket = legacy ? null : extractBoxFaces(img, 16, 32, 8, 12, 4);

  const rightArm = extractBoxFaces(img, 40, 16, armW, 12, 4);
  const rightSleeve = legacy ? null : extractBoxFaces(img, 40, 32, armW, 12, 4);

  const leftArm = legacy
    ? extractBoxFaces(img, 40, 16, armW, 12, 4, true)
    : extractBoxFaces(img, 32, 48, armW, 12, 4);
  const leftSleeve = legacy ? null : extractBoxFaces(img, 48, 48, armW, 12, 4);

  const rightLeg = extractBoxFaces(img, 0, 16, 4, 12, 4);
  const rightPants = legacy ? null : extractBoxFaces(img, 0, 32, 4, 12, 4);

  const leftLeg = legacy
    ? extractBoxFaces(img, 0, 16, 4, 12, 4, true)
    : extractBoxFaces(img, 16, 48, 4, 12, 4);
  const leftPants = legacy ? null : extractBoxFaces(img, 0, 48, 4, 12, 4);

  return {
    head,
    hat,
    body,
    jacket,
    rightArm,
    rightSleeve,
    leftArm,
    leftSleeve,
    rightLeg,
    rightPants,
    leftLeg,
    leftPants,
  };
}

function extractCapeFaces(img: HTMLImageElement): BoxFaces {
  // Standard Minecraft cape UV: 64x32 (front at 1,1 size 10x16; back at 12,1 size 10x16)
  // Scale coordinates proportionally if HD cape (e.g. 128x64, 512x256)
  const k = Math.max(1, img.width / 64);
  return {
    top: cropFace(img, 1 * k, 0, 10 * k, 1 * k),
    bottom: cropFace(img, 11 * k, 0, 10 * k, 1 * k),
    right: cropFace(img, 0, 1 * k, 1 * k, 16 * k),
    front: cropFace(img, 1 * k, 1 * k, 10 * k, 16 * k),
    left: cropFace(img, 11 * k, 1 * k, 1 * k, 16 * k),
    back: cropFace(img, 12 * k, 1 * k, 10 * k, 16 * k),
  };
}

const Face: React.FC<{
  src: string;
  w: number;
  h: number;
  transform: string;
}> = ({ src, w, h, transform }) => (
  <div
    style={{
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: w,
      height: h,
      marginLeft: -w / 2,
      marginTop: -h / 2,
      transform,
      backgroundImage: src ? `url(${src})` : undefined,
      backgroundSize: '100% 100%',
      imageRendering: 'pixelated',
      backfaceVisibility: 'visible',
    }}
  />
);

const Box3D: React.FC<{
  faces: BoxFaces;
  w: number;
  h: number;
  d: number;
  style?: React.CSSProperties;
}> = ({ faces, w, h, d, style }) => (
  <div
    style={{
      position: 'absolute',
      transformStyle: 'preserve-3d',
      width: 0,
      height: 0,
      ...style,
    }}
  >
    <Face src={faces.front} w={w} h={h} transform={`translateZ(${d / 2}px)`} />
    <Face
      src={faces.back}
      w={w}
      h={h}
      transform={`rotateY(180deg) translateZ(${d / 2}px)`}
    />
    <Face
      src={faces.right}
      w={d}
      h={h}
      transform={`rotateY(-90deg) translateZ(${w / 2}px)`}
    />
    <Face
      src={faces.left}
      w={d}
      h={h}
      transform={`rotateY(90deg) translateZ(${w / 2}px)`}
    />
    <Face
      src={faces.top}
      w={w}
      h={d}
      transform={`rotateX(90deg) translateZ(${h / 2}px)`}
    />
    <Face
      src={faces.bottom}
      w={w}
      h={d}
      transform={`rotateX(-90deg) translateZ(${h / 2}px)`}
    />
  </div>
);

export const Skin3DViewer: React.FC<Skin3DViewerProps> = ({
  skinSrc,
  capeSrc,
  slim = false,
  height = 360,
  interactive = true,
  initialYaw = -24,
  initialAutoRotate = true,
  className = '',
}) => {
  const [textures, setTextures] = useState<ExtractedModelTextures | null>(null);
  const [capeFaces, setCapeFaces] = useState<BoxFaces | null>(null);
  const [error, setError] = useState(false);

  const [yaw, setYaw] = useState(initialYaw);
  const [pitch, setPitch] = useState(-8);
  const [autoRotate, setAutoRotate] = useState(initialAutoRotate);
  const [walking, setWalking] = useState(true);
  const [phase, setPhase] = useState(0);
  const draggingRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  useEffect(() => {
    setError(false);
    setTextures(null);
    if (!skinSrc) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        setTextures(extractSkinTextures(img, slim));
      } catch {
        setError(true);
      }
    };
    img.onerror = () => {
      if (!cancelled) setError(true);
    };
    img.src = skinSrc;
    return () => {
      cancelled = true;
    };
  }, [skinSrc, slim]);

  useEffect(() => {
    setCapeFaces(null);
    if (!capeSrc) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        setCapeFaces(extractCapeFaces(img));
      } catch {
        setCapeFaces(null);
      }
    };
    img.src = capeSrc;
    return () => {
      cancelled = true;
    };
  }, [capeSrc]);

  useEffect(() => {
    if (!autoRotate && !walking) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (autoRotate && !draggingRef.current) {
        setYaw((y) => (y + dt * 36) % 360);
      }
      if (walking) {
        setPhase((p) => p + dt * 4.4);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate, walking]);

  const unit = useMemo(() => Math.max(4, Math.min(9, height / 46)), [height]);
  const armW = slim ? 3 * unit : 4 * unit;
  const swing = walking ? Math.sin(phase) * 20 : 0;
  const capeSway = 10 + (walking ? Math.abs(Math.sin(phase)) * 12 : 2);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    draggingRef.current = { x: e.clientX, y: e.clientY, yaw, pitch };
    setAutoRotate(false);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - draggingRef.current.x;
    const dy = e.clientY - draggingRef.current.y;
    setYaw(draggingRef.current.yaw + dx * 0.65);
    setPitch(Math.max(-55, Math.min(55, draggingRef.current.pitch - dy * 0.45)));
  };

  const onPointerUp = () => {
    draggingRef.current = null;
  };

  if (error || !skinSrc) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-frost-bg/70 text-xs text-[#8E99AD] ${className}`}
        style={{ height }}
      >
        {error ? 'スキン画像を読み込めませんでした' : 'スキン未選択'}
      </div>
    );
  }

  if (!textures) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-frost-bg/70 text-xs text-[#8E99AD] ${className}`}
        style={{ height }}
      >
        読込中...
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center gap-2.5 select-none ${className}`}>
      <div
        className={`relative w-full overflow-hidden rounded-xl ${
          interactive ? 'cursor-grab active:cursor-grabbing touch-none' : ''
        }`}
        style={{ height }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          className="w-full h-full flex items-center justify-center"
          style={{ perspective: 900 }}
        >
          <div
            style={{
              position: 'relative',
              width: 0,
              height: 0,
              transformStyle: 'preserve-3d',
              transform: `rotateX(${pitch}deg) rotateY(${yaw}deg)`,
            }}
          >
            {/* Head + Hat */}
            <Box3D
              faces={textures.head}
              w={8 * unit}
              h={8 * unit}
              d={8 * unit}
              style={{ transform: `translateY(${-10 * unit}px)` }}
            />
            <Box3D
              faces={textures.hat}
              w={8.7 * unit}
              h={8.7 * unit}
              d={8.7 * unit}
              style={{ transform: `translateY(${-10 * unit}px)` }}
            />

            {/* Body + Jacket */}
            <Box3D
              faces={textures.body}
              w={8 * unit}
              h={12 * unit}
              d={4 * unit}
              style={{ transform: 'translateY(0px)' }}
            />
            {textures.jacket && (
              <Box3D
                faces={textures.jacket}
                w={8.5 * unit}
                h={12.5 * unit}
                d={4.5 * unit}
                style={{ transform: 'translateY(0px)' }}
              />
            )}

            {/* Right Arm + Sleeve */}
            <div
              style={{
                position: 'absolute',
                transformStyle: 'preserve-3d',
                transform: `translate3d(${-(4 * unit + armW / 2)}px, ${-5 * unit}px, 0) rotateX(${swing}deg) translateY(${5 * unit}px)`,
              }}
            >
              <Box3D faces={textures.rightArm} w={armW} h={12 * unit} d={4 * unit} />
              {textures.rightSleeve && (
                <Box3D
                  faces={textures.rightSleeve}
                  w={armW + 0.5 * unit}
                  h={12.5 * unit}
                  d={4.5 * unit}
                />
              )}
            </div>

            {/* Left Arm + Sleeve */}
            <div
              style={{
                position: 'absolute',
                transformStyle: 'preserve-3d',
                transform: `translate3d(${4 * unit + armW / 2}px, ${-5 * unit}px, 0) rotateX(${-swing}deg) translateY(${5 * unit}px)`,
              }}
            >
              <Box3D faces={textures.leftArm} w={armW} h={12 * unit} d={4 * unit} />
              {textures.leftSleeve && (
                <Box3D
                  faces={textures.leftSleeve}
                  w={armW + 0.5 * unit}
                  h={12.5 * unit}
                  d={4.5 * unit}
                />
              )}
            </div>

            {/* Right Leg + Pants */}
            <div
              style={{
                position: 'absolute',
                transformStyle: 'preserve-3d',
                transform: `translate3d(${-2 * unit}px, ${6 * unit}px, 0) rotateX(${-swing * 0.85}deg) translateY(${6 * unit}px)`,
              }}
            >
              <Box3D faces={textures.rightLeg} w={4 * unit} h={12 * unit} d={4 * unit} />
              {textures.rightPants && (
                <Box3D
                  faces={textures.rightPants}
                  w={4.5 * unit}
                  h={12.5 * unit}
                  d={4.5 * unit}
                />
              )}
            </div>

            {/* Left Leg + Pants */}
            <div
              style={{
                position: 'absolute',
                transformStyle: 'preserve-3d',
                transform: `translate3d(${2 * unit}px, ${6 * unit}px, 0) rotateX(${swing * 0.85}deg) translateY(${6 * unit}px)`,
              }}
            >
              <Box3D faces={textures.leftLeg} w={4 * unit} h={12 * unit} d={4 * unit} />
              {textures.leftPants && (
                <Box3D
                  faces={textures.leftPants}
                  w={4.5 * unit}
                  h={12.5 * unit}
                  d={4.5 * unit}
                />
              )}
            </div>

            {/* Real Back Cape (pivots smoothly from upper back) */}
            {capeFaces && (
              <div
                style={{
                  position: 'absolute',
                  transformStyle: 'preserve-3d',
                  transform: `translate3d(0, ${-6 * unit}px, ${-2.4 * unit}px) rotateY(180deg) rotateX(${capeSway}deg) translateY(${8 * unit}px)`,
                }}
              >
                <Box3D faces={capeFaces} w={10 * unit} h={16 * unit} d={0.9 * unit} />
              </div>
            )}
          </div>
        </div>
      </div>

      {interactive && (
        <div
          className="inline-flex items-center gap-1 bg-frost-rail/90 backdrop-blur-sm border border-[var(--frost-border)] rounded-xl p-1 whitespace-nowrap"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              setAutoRotate(false);
              setYaw(0);
              setPitch(-6);
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#C5CEDD] hover:text-white hover:bg-white/10 whitespace-nowrap"
          >
            正面
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoRotate(false);
              setYaw(180);
              setPitch(-6);
            }}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#C5CEDD] hover:text-white hover:bg-white/10 whitespace-nowrap"
          >
            背面 / ケープ
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#C5CEDD] hover:text-white hover:bg-white/10 inline-flex items-center gap-1 whitespace-nowrap"
            title="自動回転"
          >
            {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>回転</span>
          </button>
          <button
            type="button"
            onClick={() => setWalking((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
              walking ? 'text-frost-ice-light' : 'text-[#8E99AD]'
            } hover:bg-white/10`}
            title="歩行アニメ"
          >
            歩行
          </button>
          <button
            type="button"
            onClick={() => {
              setYaw(-24);
              setPitch(-8);
              setAutoRotate(false);
            }}
            className="p-1.5 rounded-lg text-[#9AA4B4] hover:text-white hover:bg-white/10"
            title="視点リセット"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
