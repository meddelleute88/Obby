import { useMemo } from 'react';
import { MinimapPoint } from '../game/types';

interface RouteMinimapProps {
  points: MinimapPoint[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  currentStage: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
}

const SIZE = 104;
const PAD = 10;

export function RouteMinimap({
  points,
  bounds,
  currentStage,
  playerX,
  playerZ,
  playerYaw,
}: RouteMinimapProps) {
  const { pathAll, pathDone, mapX, mapZ, finishPt, startPt } = useMemo(() => {
    const w = Math.max(10, bounds.maxX - bounds.minX);
    const h = Math.max(10, bounds.maxZ - bounds.minZ);
    const scale = (SIZE - PAD * 2) / Math.max(w, h);
    const offX = (SIZE - w * scale) / 2;
    const offZ = (SIZE - h * scale) / 2;

    const mx = (x: number) => offX + (x - bounds.minX) * scale;
    const mz = (z: number) => offZ + (z - bounds.minZ) * scale;

    const toPath = (pts: MinimapPoint[]) =>
      pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mx(p.x).toFixed(1)},${mz(p.z).toFixed(1)}`).join(' ');

    const donePts = points.filter((p) => p.stage <= currentStage);

    return {
      pathAll: toPath(points),
      pathDone: donePts.length >= 2 ? toPath(donePts) : '',
      mapX: mx,
      mapZ: mz,
      startPt: points[0] ? { x: mx(points[0].x), y: mz(points[0].z) } : null,
      finishPt: points.length ? { x: mx(points[points.length - 1].x), y: mz(points[points.length - 1].z) } : null,
    };
  }, [points, bounds, currentStage]);

  const px = mapX(playerX);
  const pz = mapZ(playerZ);
  // yaw = 0 faces -Z (up on minimap)
  const deg = (-playerYaw * 180) / Math.PI;

  if (!points.length) return null;

  return (
    <div
      className="pointer-events-none hidden overflow-hidden rounded-xl bg-slate-950/78 p-1.5 shadow-lg sm:block"
      aria-hidden="true"
    >
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block">
        {/* Full winding route */}
        <path
          d={pathAll}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Completed / current progress route */}
        {pathDone && (
          <path
            d={pathDone}
            fill="none"
            stroke="#34d399"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {/* Start dot */}
        {startPt && <circle cx={startPt.x} cy={startPt.y} r="3" fill="#22c55e" />}
        {/* Summit crown dot */}
        {finishPt && <circle cx={finishPt.x} cy={finishPt.y} r="3.6" fill="#facc15" />}
        {/* Player directional chevron */}
        <g transform={`translate(${px.toFixed(1)}, ${pz.toFixed(1)}) rotate(${deg.toFixed(1)})`}>
          <polygon points="0,-5.5 4.2,4.5 0,2.2 -4.2,4.5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" />
        </g>
      </svg>
    </div>
  );
}
