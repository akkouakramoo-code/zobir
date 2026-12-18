import { useEffect, useRef } from 'react';
import { RadarBox, RadarEntity, RadarHealthItem } from '../game/types';

interface RadarProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  enemies: RadarEntity[];
  allies: RadarEntity[];
  boxes: RadarBox[];
  healthItems: RadarHealthItem[];
  mapSize: number;
}

export function Radar({
  playerX,
  playerZ,
  playerYaw,
  enemies,
  allies,
  boxes,
  healthItems,
  mapSize,
}: RadarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 152;
    const half = size / 2;
    // Show a crisp local tactical window (~260m wide) centered on the player on the huge 1000×1000 map
    const viewRange = Math.min(mapSize, 260);
    const scale = size / viewRange;
    const mapHalf = mapSize * 0.5;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(11, 15, 21, 0.84)';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.clip();

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    const gridWorld = 40;
    const offX = ((-playerX % gridWorld) * scale + size) % (gridWorld * scale);
    const offZ = ((-playerZ % gridWorld) * scale + size) % (gridWorld * scale);
    for (let x = offX; x < size; x += gridWorld * scale) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let z = offZ; z < size; z += gridWorld * scale) {
      ctx.beginPath();
      ctx.moveTo(0, z);
      ctx.lineTo(size, z);
      ctx.stroke();
    }

    // Draw Central Oasis Lagoon in crisp turquoise
    const waterSize = 40 * scale;
    const wx = half + (0 - playerX) * scale - waterSize * 0.5;
    const wz = half + (0 - playerZ) * scale - waterSize * 0.5;
    ctx.fillStyle = 'rgba(28, 178, 194, 0.45)';
    ctx.fillRect(wx, wz, waterSize, waterSize);

    // Draw map walls / houses / amber wall-slide lanes
    for (const b of boxes) {
      const rx = half + (b.x - playerX) * scale - (b.w * scale) * 0.5;
      const ry = half + (b.z - playerZ) * scale - (b.d * scale) * 0.5;
      const rw = b.w * scale;
      const rd = b.d * scale;
      if (rx + rw < -4 || rx > size + 4 || ry + rd < -4 || ry > size + 4) continue;
      if (b.wallRun) {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.8)';
      } else if (b.low) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
      } else {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
      }
      ctx.fillRect(rx, ry, Math.max(1.5, rw), Math.max(1.5, rd));
    }

    // Draw hard map border outline in warning amber-red
    const bx = half + (-mapHalf - playerX) * scale;
    const bz = half + (-mapHalf - playerZ) * scale;
    const bw = mapSize * scale;
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, bz, bw, bw);

    // Healing items (crisp emerald/red '+' cross markers)
    for (const h of healthItems) {
      if (!h.active) continue;
      const hx = half + (h.x - playerX) * scale;
      const hz = half + (h.z - playerZ) * scale;
      if (hx < -6 || hx > size + 6 || hz < -6 || hz > size + 6) continue;
      ctx.fillStyle = h.full ? '#34d399' : '#f87171';
      ctx.fillRect(hx - 3, hz - 1, 6, 2);
      ctx.fillRect(hx - 1, hz - 3, 2, 6);
    }

    // Allies (sky blue; bright emerald ring on real human teammates)
    for (const a of allies) {
      if (!a.alive) continue;
      const ax = Math.max(4, Math.min(size - 4, half + (a.x - playerX) * scale));
      const az = Math.max(4, Math.min(size - 4, half + (a.z - playerZ) * scale));
      if (a.isHuman) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ax, az, 5.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = a.isHuman ? '#22d3ee' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(ax, az, a.isHuman ? 3.5 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies / Zombies
    for (const e of enemies) {
      if (!e.alive) continue;
      const ex = Math.max(4, Math.min(size - 4, half + (e.x - playerX) * scale));
      const ez = Math.max(4, Math.min(size - 4, half + (e.z - playerZ) * scale));
      if (e.isZombie) {
        ctx.fillStyle =
          e.zombieKind === 'brute'
            ? '#fb923c'
            : e.zombieKind === 'runner'
            ? '#f43f5e'
            : '#84cc16';
        ctx.beginPath();
        ctx.arc(ex, ez, e.zombieKind === 'brute' ? 4.4 : 2.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (e.isHuman) {
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(ex, ez, 5.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = e.shooting ? '#ff4d4f' : '#ef4444';
        ctx.beginPath();
        ctx.arc(ex, ez, e.shooting ? 4.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Local Player arrow in exact center
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-playerYaw);

    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-14, -24);
    ctx.lineTo(14, -24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(-4, 4);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, size - 1.5, size - 1.5);
  }, [playerX, playerZ, playerYaw, enemies, allies, boxes, healthItems, mapSize]);

  return (
    <div className="pointer-events-none select-none">
      <canvas
        ref={canvasRef}
        width={152}
        height={152}
        className="block rounded-sm"
      />
      <div className="mt-1 flex items-center justify-between text-[10px] font-mono-nums text-slate-300/80 px-0.5">
        <span className="text-emerald-400">+ Medkits</span>
        <span className="text-amber-400">Amber = Wall</span>
      </div>
    </div>
  );
}
