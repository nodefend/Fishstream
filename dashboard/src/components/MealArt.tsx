import type { Dish } from '../types';

/** Local vector artwork: no external images, tracking or network dependency. */
export function MealArt({ kind, className = '' }: { kind: Dish['artwork']; className?: string }) {
  const palettes = { tofu: ['#f6e7df', '#b95537'], egg: ['#f4eddb', '#dca637'], porridge: ['#e8efe6', '#899762'], rice: ['#efdfd2', '#9c5e3d'], oats: ['#eae6f3', '#b49662'], vegetables: ['#e1eee4', '#5c8b60'] };
  const [background, accent] = palettes[kind];
  return <svg viewBox="0 0 120 100" className={className} aria-hidden="true">
    <rect width="120" height="100" rx="16" fill={background} />
    <ellipse cx="61" cy="75" rx="39" ry="8" fill="#392e2510" />
    <circle cx="60" cy="48" r="36" fill="#ffffff" /><circle cx="60" cy="48" r="30" fill="#f5f0e5" />
    {kind === 'porridge' || kind === 'oats' ? <><ellipse cx="60" cy="47" rx="26" ry="23" fill={kind === 'oats' ? '#d2be92' : '#e2d8ba'} /><path d="M38 49q20-15 44 1M42 57q15-10 32 0" stroke="#fff8e8" strokeWidth="3" fill="none" />{kind === 'porridge' ? <><ellipse cx="60" cy="42" rx="13" ry="11" fill="#fffcf0" /><circle cx="61" cy="41" r="7" fill="#eab246" /></> : <><circle cx="48" cy="41" r="7" fill="#f4df9c" /><circle cx="59" cy="34" r="7" fill="#f4df9c" /><circle cx="71" cy="39" r="7" fill="#f4df9c" /></>}</> : <>
      <path d="M31 42q3-19 22-18 15 4 12 23-3 18-19 16-16-4-15-21" fill="#fffdf5" />
      {[0, 1, 2, 3, 4].map((index) => <path key={index} d={`M${38 + index * 4} ${34 + index % 2 * 5}l2 4`} stroke="#e7dfc9" strokeWidth="1.8" strokeLinecap="round" />)}
      {kind === 'egg' ? <><path d="M57 40q6-14 20-6 16 7 7 23-7 9-22 2-12-8-5-19" fill="#fffdf1" stroke="#edd4a0" strokeWidth="2" /><circle cx="71" cy="46" r="10" fill="#efb52f" /><circle cx="68" cy="43" r="3" fill="#ffdb6d" /></> : kind === 'tofu' ? <>{[[64, 34], [77, 44], [62, 53]].map(([x, y], i) => <g key={i} transform={`rotate(${i * 15 - 12} ${x} ${y})`}><rect x={x - 8} y={y - 7} width="16" height="14" rx="3" fill="#eccda2" stroke="#d7b27d" /><path d={`M${x - 7} ${y - 5}h12v5h-12z`} fill={accent} opacity=".8" /></g>)}</> : <>{[[64, 35], [76, 42], [65, 53]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="10" ry="7" fill={accent} transform={`rotate(${i * 30} ${x} ${y})`} />)}</>}
      <path d="M43 67q-3-13 8-15 5 8 0 18M52 71q-2-15 9-16 9 11-3 17M64 69q1-11 10-11 5 10-6 13" fill="#679365" />
    </>}
    <path d="m76 24 4 5m-34 33 4-2m21-3 3 2" stroke="#548b59" strokeWidth="2.5" strokeLinecap="round" />
    <path d="m100 18-2 60m8-58-2 60" stroke="#ac805b" strokeWidth="3" strokeLinecap="round" />
  </svg>;
}
