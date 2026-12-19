import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Coins,
  Music,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { RobloxExportModal } from './components/RobloxExportModal';
import { RouteMinimap } from './components/RouteMinimap';
import { TouchControls } from './components/TouchControls';
import { ObbyEngine } from './game/engine';
import { formatTime, HudSnapshot, SKINS, STAGES } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  stage: 1,
  totalStages: STAGES.length,
  stageName: STAGES[0].name,
  highestStage: 1,
  coins: 0,
  totalCoins: 48,
  elapsedTime: 0,
  deaths: 0,
  bestTime: null,
  isNewBest: false,
  dashReadyRatio: 1,
  jumpsLeft: 2,
  skin: 'classic',
  muted: false,
  musicMuted: false,
  toast: null,
  flash: null,
  cameraZoom: 'normal',
  progressRatio: 0,
  playerX: 0,
  playerZ: 2.5,
  playerYaw: 0,
};

function getMedal(time: number): { label: string; color: string } {
  if (time <= 420) return { label: 'Gold-Medaille', color: 'text-amber-300' };
  if (time <= 620) return { label: 'Silber-Medaille', color: 'text-slate-200' };
  return { label: 'Bronze-Medaille', color: 'text-orange-300' };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ObbyEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [dockOpen, setDockOpen] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new ObbyEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const flashBg =
    hud.flash?.color === 'red'
      ? 'bg-red-500/40'
      : hud.flash?.color === 'green'
        ? 'bg-emerald-400/30'
        : hud.flash?.color === 'gold'
          ? 'bg-amber-300/35'
          : '';

  const medal = getMedal(hud.elapsedTime);

  return (
    <div className="relative h-full w-full overflow-hidden bg-sky-900 text-white">
      {/* Isolated WebGL canvas mount (never recreated by React state updates) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Brief impact flash */}
      {hud.flash && (
        <div
          key={hud.flash.id}
          className={`pointer-events-none absolute inset-0 z-10 flash-animate ${flashBg}`}
        />
      )}

      {/* ================================================================= */}
      {/* TITLE SCREEN (Live 3D Orbit Background, Minimal Clear Focal CTA)  */}
      {/* ================================================================= */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-between px-6 py-10 md:py-14">
          {/* Top bar scrim for legibility */}
          <div className="flex flex-col items-center text-center">
            <h1
              className="font-display text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_22px_rgba(15,23,42,0.55)] sm:text-7xl"
              style={{ textWrap: 'balance' }}
            >
              MEGA OBBY
            </h1>
            <p className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-sm font-medium text-white drop-shadow-[0_2px_10px_rgba(15,23,42,0.65)] sm:text-base">
              <span>40 riesige Welten</span>
              <span aria-hidden="true">·</span>
              <span>Musik</span>
              <span aria-hidden="true">·</span>
              <span>Sofort-Respawn</span>
              {hud.bestTime !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-amber-200">
                    Bestzeit {formatTime(hud.bestTime)}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-5">
            {/* Skin selector row */}
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-950/75 p-1.5 shadow-lg">
              {SKINS.map((s) => {
                const active = hud.skin === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => engineRef.current?.setSkin(s.id)}
                    className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-black/25"
                      style={{ backgroundColor: s.swatch }}
                    />
                    {s.name}
                  </button>
                );
              })}
            </div>

            {/* Primary Start CTA + Roblox Code Export */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex cursor-pointer items-center gap-3 rounded-2xl bg-amber-400 px-10 py-4 text-lg font-extrabold text-slate-950 shadow-[0_10px_28px_rgba(15,23,42,0.4)] transition-transform duration-150 hover:scale-[1.03] hover:bg-amber-300 active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-current" />
                Spielen
              </button>
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="flex cursor-pointer items-center gap-2 rounded-2xl bg-slate-950/82 px-5 py-4 text-sm font-bold text-white shadow-[0_10px_28px_rgba(15,23,42,0.35)] transition-colors hover:bg-slate-900"
              >
                <Code2 className="h-4 w-4 text-sky-300" />
                Roblox Code
              </button>
            </div>

            <p className="text-xs font-medium text-white/95 drop-shadow-[0_2px_6px_rgba(15,23,42,0.8)]">
              WASD Laufen · Leertaste Doppelsprung · Shift Dash · Maus ziehen Kamera
            </p>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ACTIVE GAMEPLAY HUD                                               */}
      {/* ================================================================= */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <>
          {/* Top-left compact run stats (no backdrop-filter over WebGL) */}
          <div className="pointer-events-none fixed left-4 top-4 z-20 flex flex-col gap-1.5">
            <div className="overflow-hidden rounded-xl bg-slate-950/78 px-4 py-2.5 shadow-lg">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono text-sm font-bold tabular-nums text-amber-300">
                    {hud.stage}/{hud.totalStages}
                  </span>
                  <span className="text-sm font-semibold text-white whitespace-nowrap">
                    {hud.stageName}
                  </span>
                </div>

                <span className="text-slate-600" aria-hidden="true">
                  |
                </span>

                <div className="flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-amber-200">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <span>
                    {hud.coins}/{hud.totalCoins}
                  </span>
                </div>

                <span className="text-slate-600" aria-hidden="true">
                  |
                </span>

                <span className="font-mono text-sm font-semibold tabular-nums text-sky-200">
                  {formatTime(hud.elapsedTime)}
                </span>

                {hud.deaths > 0 && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">
                      |
                    </span>
                    <span className="font-mono text-xs font-medium tabular-nums text-rose-300">
                      {hud.deaths}× Fail
                    </span>
                  </>
                )}
              </div>

              {/* Progress hairline bar */}
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-amber-400 transition-transform duration-150 ease-out"
                  style={{
                    width: '100%',
                    transformOrigin: 'left',
                    transform: `scaleX(${hud.progressRatio})`,
                  }}
                />
              </div>
            </div>

            {engineRef.current && (
              <RouteMinimap
                points={engineRef.current.getCourse().minimapPoints}
                bounds={engineRef.current.getCourse().minimapBounds}
                currentStage={hud.stage}
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerYaw={hud.playerYaw}
              />
            )}
          </div>

          {/* Top-right compact icon actions */}
          <div className="fixed right-4 top-4 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                engineRef.current?.setPaused(true);
                setExportOpen(true);
              }}
              title="Roblox Studio Code kopieren"
              aria-label="Roblox Code anzeigen"
              className="flex h-10 items-center gap-1.5 rounded-xl bg-slate-950/78 px-3 text-xs font-bold text-sky-200 shadow-md transition-colors hover:bg-slate-800 hover:text-white"
            >
              <Code2 className="h-4 w-4" />
              <span className="hidden sm:inline">Roblox</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.respawnAtCheckpoint(true)}
              title="Checkpoint (R)"
              aria-label="Zum Checkpoint zurück"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/78 text-slate-100 shadow-md transition-colors hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMusic()}
              title={hud.musicMuted ? 'Musik an' : 'Musik aus'}
              aria-label={hud.musicMuted ? 'Musik einschalten' : 'Musik ausschalten'}
              className={`flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/78 shadow-md transition-colors hover:bg-slate-800 hover:text-white ${
                hud.musicMuted ? 'text-rose-300' : 'text-amber-300'
              }`}
            >
              <Music className={`h-4 w-4 ${hud.musicMuted ? 'opacity-50' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              title={hud.muted ? 'Ton an' : 'Ton aus'}
              aria-label={hud.muted ? 'Ton einschalten' : 'Ton stummschalten'}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/78 text-slate-100 shadow-md transition-colors hover:bg-slate-800 hover:text-white"
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.setPaused(hud.phase !== 'paused')}
              title="Pause (Esc)"
              aria-label="Pause"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/78 text-slate-100 shadow-md transition-colors hover:bg-slate-800 hover:text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* Transient Toast notification */}
          {hud.toast && (
            <div
              key={hud.toast.id}
              className={`toast-animate pointer-events-none fixed left-1/2 top-20 z-20 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold shadow-lg ${
                hud.toast.tone === 'success'
                  ? 'bg-emerald-600/95 text-white'
                  : hud.toast.tone === 'warn'
                    ? 'bg-rose-600/95 text-white'
                    : 'bg-slate-950/88 text-white'
              }`}
            >
              {hud.toast.text}
            </div>
          )}

          {/* Collapsible Bottom Control Dock (Desktop) */}
          <div
            className="fixed bottom-4 left-1/2 z-20 hidden -translate-x-1/2 flex-col items-center transition-transform duration-200 md:flex"
            style={{
              transform: dockOpen ? 'translate(-50%, 0)' : 'translate(-50%, calc(100% - 28px))',
            }}
          >
            <button
              type="button"
              onClick={() => setDockOpen((p) => !p)}
              className="mb-1 flex items-center gap-1 rounded-t-lg bg-slate-950/78 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-900"
            >
              {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              <span>{dockOpen ? 'Steuerung ausblenden (H)' : 'Steuerung (H)'}</span>
            </button>

            <div className="flex max-w-[94vw] items-center gap-4 rounded-2xl bg-slate-950/82 px-4 py-2 shadow-xl">
              {/* Dash meter */}
              <div className="flex items-center gap-2 whitespace-nowrap">
                <Zap
                  className={`h-4 w-4 ${
                    hud.dashReadyRatio >= 0.99 ? 'text-sky-300' : 'text-slate-500'
                  }`}
                />
                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full transition-colors ${
                      hud.dashReadyRatio >= 0.99 ? 'bg-sky-400' : 'bg-slate-400'
                    }`}
                    style={{
                      width: '100%',
                      transformOrigin: 'left',
                      transform: `scaleX(${hud.dashReadyRatio})`,
                    }}
                  />
                </div>
                <span className="text-xs font-medium text-slate-300">Shift</span>
              </div>

              <span className="h-4 w-px bg-white/15" aria-hidden="true" />

              {/* Skin swatches */}
              <div className="flex items-center gap-1.5">
                {SKINS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => engineRef.current?.setSkin(s.id)}
                    title={`Skin: ${s.name}`}
                    aria-label={`Skin ${s.name} wählen`}
                    className={`h-5 w-5 rounded-full border-2 transition-transform hover:scale-110 ${
                      hud.skin === s.id ? 'border-white scale-110' : 'border-transparent opacity-80'
                    }`}
                    style={{ backgroundColor: s.swatch }}
                  />
                ))}
              </div>

              <span className="h-4 w-px bg-white/15" aria-hidden="true" />

              {/* Camera zoom segmented buttons */}
              <div className="flex items-center gap-1 rounded-lg bg-white/10 p-0.5 text-xs font-medium">
                {(
                  [
                    ['near', 'Nah'],
                    ['normal', 'Normal'],
                    ['far', 'Weit'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => engineRef.current?.setCameraZoom(val)}
                    className={`whitespace-nowrap rounded-md px-2 py-1 transition-colors ${
                      hud.cameraZoom === val
                        ? 'bg-white text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Unlocked Checkpoint selector */}
              {hud.highestStage > 1 && (
                <>
                  <span className="h-4 w-px bg-white/15" aria-hidden="true" />
                  <div className="flex max-w-[340px] items-center gap-1 overflow-x-auto">
                    {STAGES.slice(0, hud.highestStage).map((st) => (
                      <button
                        key={st.index}
                        type="button"
                        onClick={() => engineRef.current?.teleportToStage(st.index)}
                        title={`Stufe ${st.index}: ${st.name}`}
                        className={`h-6 w-6 shrink-0 rounded-md font-mono text-xs font-bold transition-colors ${
                          hud.stage === st.index
                            ? 'bg-emerald-400 text-slate-950'
                            : 'bg-white/10 text-slate-200 hover:bg-white/25'
                        }`}
                      >
                        {st.index}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <span className="h-4 w-px bg-white/15" aria-hidden="true" />

              <span className="whitespace-nowrap text-xs text-slate-300">
                WASD · Space ×2 · Maus ziehen
              </span>
            </div>
          </div>

          {/* Mobile Touch Controls */}
          {hud.phase === 'playing' && (
            <TouchControls
              onMove={(x, y) => engineRef.current?.setVirtualInput(x, y)}
              onJump={() => engineRef.current?.triggerJump()}
              onDash={() => engineRef.current?.triggerDash()}
              dashReadyRatio={hud.dashReadyRatio}
            />
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* PAUSE OVERLAY                                                     */}
      {/* ================================================================= */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 px-6">
          <div className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl bg-slate-900 px-7 py-7 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold text-white">Pause</h2>
            <p className="text-sm text-slate-300">
              Stufe {hud.stage}/{hud.totalStages} · {hud.coins}/{hud.totalCoins} Münzen ·{' '}
              <span className="font-mono tabular-nums">{formatTime(hud.elapsedTime)}</span>
            </p>
            <div className="flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="w-full rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 transition-colors hover:bg-amber-300"
              >
                Weiterspielen
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setPaused(false);
                  engineRef.current?.respawnAtCheckpoint(true);
                }}
                className="w-full rounded-xl bg-white/10 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                Zum Checkpoint
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartRun()}
                className="w-full rounded-xl bg-white/10 px-5 py-3 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-500/25"
              >
                Neu starten
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VICTORY OVERLAY (Over Live Fireworks & Dancing Avatar)            */}
      {/* ================================================================= */}
      {hud.phase === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-end justify-center px-6 pb-10 sm:items-center sm:pb-0">
          <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl bg-slate-950/88 px-7 py-7 text-center shadow-2xl">
            <Trophy className="h-12 w-12 text-amber-400" />
            <div>
              <h2 className="font-display text-4xl font-extrabold text-white">Geschafft!</h2>
              <p className={`mt-1 text-sm font-bold ${medal.color}`}>
                {medal.label}
                {hud.isNewBest && ' · Neuer Rekord!'}
              </p>
            </div>

            <div className="grid w-full grid-cols-3 gap-3 border-y border-white/10 py-4">
              <div>
                <div className="font-mono text-lg font-bold tabular-nums text-sky-300">
                  {formatTime(hud.elapsedTime)}
                </div>
                <div className="text-xs text-slate-400">Zeit</div>
              </div>
              <div>
                <div className="font-mono text-lg font-bold tabular-nums text-amber-300">
                  {hud.coins}/{hud.totalCoins}
                </div>
                <div className="text-xs text-slate-400">Münzen</div>
              </div>
              <div>
                <div className="font-mono text-lg font-bold tabular-nums text-rose-300">
                  {hud.deaths}
                </div>
                <div className="text-xs text-slate-400">Fails</div>
              </div>
            </div>

            {hud.bestTime !== null && (
              <p className="text-xs text-slate-300">
                Persönliche Bestzeit:{' '}
                <span className="font-mono font-semibold tabular-nums text-amber-200">
                  {formatTime(hud.bestTime)}
                </span>
              </p>
            )}

            <div className="flex w-full gap-2.5">
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-sky-400"
              >
                <Code2 className="h-4 w-4" />
                Roblox Code
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartRun()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-3.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-amber-300"
              >
                <RotateCcw className="h-4 w-4" />
                Nochmal spielen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ROBLOX STUDIO LUAU CODE EXPORT MODAL                              */}
      {/* ================================================================= */}
      {exportOpen && (
        <RobloxExportModal
          course={engineRef.current?.getCourse() ?? null}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
