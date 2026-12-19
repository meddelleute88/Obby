import { useMemo, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { BuiltCourse } from '../game/course';
import {
  generateRobloxDoubleJumpScript,
  generateRobloxMusicScript,
  generateRobloxServerScript,
} from '../game/robloxExporter';
import { STAGES } from '../game/types';

interface RobloxExportModalProps {
  course: BuiltCourse | null;
  onClose: () => void;
}

export function RobloxExportModal({ course, onClose }: RobloxExportModalProps) {
  const [tab, setTab] = useState<'server' | 'music' | 'doublejump'>('server');
  const [includeLeaderstats, setIncludeLeaderstats] = useState(true);
  const [includeSounds, setIncludeSounds] = useState(true);
  const [includeAtmosphere, setIncludeAtmosphere] = useState(true);
  const [includeBuildings, setIncludeBuildings] = useState(true);
  const [scale, setScale] = useState(2);
  const [copied, setCopied] = useState(false);

  const code = useMemo(() => {
    if (!course) return '';
    if (tab === 'music') return generateRobloxMusicScript();
    if (tab === 'doublejump') return generateRobloxDoubleJumpScript();
    return generateRobloxServerScript(course, {
      includeLeaderstats,
      includeSounds,
      includeAtmosphere,
      includeBuildings,
      scale,
    });
  }, [course, tab, includeLeaderstats, includeSounds, includeAtmosphere, includeBuildings, scale]);

  const stats = useMemo(() => {
    if (!course) return { parts: 0, coins: 0, sweepers: 0, buildings: 0, trees: 0, islands: 0 };
    return {
      parts: course.platforms.length,
      coins: course.coins.length,
      sweepers: course.sweepers.length,
      buildings: course.buildingParts.length + course.archData.length + course.bannerData.length,
      trees: course.treeData.length,
      islands: course.islandData.length,
    };
  }, [course]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy via textarea
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const filename =
      tab === 'server'
        ? 'MegaObby_40Stufen_ServerScript.luau'
        : tab === 'music'
          ? 'MegaObby_Music_LocalScript.luau'
          : 'MegaObby_DoubleJump_LocalScript.luau';
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-slate-900 shadow-2xl border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-white">
              Roblox Studio Code
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              {STAGES.length} Stufen · {stats.parts} Blöcke · {stats.buildings} Gebäude/Deko-Teile · {stats.trees} Bäume · {stats.islands} Inseln · {stats.coins} Münzen
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-200 transition-colors hover:bg-white/20 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Script Tabs + Quick Paste Instructions */}
        <div className="flex flex-col gap-3 border-b border-white/10 bg-slate-950/40 px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('server');
                  setCopied(false);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'server'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ServerScript (Welt)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('music');
                  setCopied(false);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'music'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Musik-Script (Copyright-frei)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('doublejump');
                  setCopied(false);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'doublejump'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Doppelsprung &amp; Dash
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                <Download className="h-3.5 w-3.5" />
                Herunterladen
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  copied
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                }`}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Kopiert!' : 'Code kopieren'}
              </button>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-300">
            {tab === 'server' ? (
              <>
                <strong className="text-white">So geht&apos;s:</strong> Roblox Studio öffnen → rechts im Explorer auf{' '}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-amber-200">
                  ServerScriptService
                </code>{' '}
                → <strong className="text-white">+ Script</strong> → Code einfügen → <strong className="text-white">Play</strong> drücken. Enthält Sofort-Respawn zum letzten Checkpoint!
              </>
            ) : tab === 'music' ? (
              <>
                <strong className="text-white">100% Copyright-frei:</strong> Im Explorer unter{' '}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-amber-200">
                  StarterPlayer → StarterPlayerScripts
                </code>{' '}
                → <strong className="text-white">+ LocalScript</strong> → Code einfügen. Spielt eigene Obby-Musik inklusive An/Aus-Button!
              </>
            ) : (
              <>
                <strong className="text-white">Optional:</strong> Im Explorer unter{' '}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-amber-200">
                  StarterPlayer → StarterPlayerScripts
                </code>{' '}
                → <strong className="text-white">+ LocalScript</strong> → Code einfügen.
              </>
            )}
          </p>

          {tab === 'server' && (
            <div className="flex flex-wrap items-center gap-4 pt-0.5 text-xs text-slate-200">
              <label className="flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={includeBuildings}
                  onChange={(e) => setIncludeBuildings(e.target.checked)}
                  className="accent-amber-400"
                />
                Gebäude, Türme, Bäume &amp; Inseln
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={includeLeaderstats}
                  onChange={(e) => setIncludeLeaderstats(e.target.checked)}
                  className="accent-amber-400"
                />
                Leaderstats (Stage &amp; Coins)
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={includeSounds}
                  onChange={(e) => setIncludeSounds(e.target.checked)}
                  className="accent-amber-400"
                />
                Sounds
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={includeAtmosphere}
                  onChange={(e) => setIncludeAtmosphere(e.target.checked)}
                  className="accent-amber-400"
                />
                Himmel &amp; Meer
              </label>
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Größe:</span>
                {[1.5, 2, 2.5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScale(s)}
                    className={`rounded px-2 py-0.5 font-mono text-xs transition-colors ${
                      scale === s
                        ? 'bg-white text-slate-950 font-bold'
                        : 'bg-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Luau Code Viewer */}
        <div className="min-h-0 flex-1 overflow-auto bg-slate-950 p-4">
          <pre className="font-mono text-[12px] leading-relaxed text-sky-100 select-text whitespace-pre">
            {code}
          </pre>
        </div>
      </div>
    </div>
  );
}
