import { isBlackKey, midiToName } from '../audio/music';

interface Props {
  from?: number;
  to?: number;
  full?: [number, number];
  comfortable?: [number, number];
  /** Notes to light individually (e.g. passed in the range test). */
  marks?: number[];
  current?: number;
  height?: number;
}

/**
 * A piano strip: unlit keys are outside the voice, dim gold is the full range, bright gold the comfortable range.
 * Keys stretch to the container; labels are real text underneath, so they stay legible at any width.
 */
export function Keyboard({ from = 36, to = 84, full, comfortable, marks = [], current, height = 52 }: Props) {
  const whites: number[] = [];
  for (let m = from; m <= to; m++) if (!isBlackKey(m)) whites.push(m);
  const W = 14;
  const width = whites.length * W;
  const xOfWhite = new Map(whites.map((m, i) => [m, i * W]));
  const inR = (m: number, r?: [number, number]) => !!r && m >= r[0] && m <= r[1];
  const fill = (m: number, black: boolean) => {
    if (m === current) return '#eef1fb';
    if (marks.includes(m) || inR(m, comfortable)) return black ? '#a8842a' : '#ffcb52';
    if (inR(m, full)) return black ? '#3d3615' : '#6b5f2c';
    return black ? '#060a1a' : '#2c3769';
  };
  const cs = whites.filter((m) => m % 12 === 0);
  return (
    <div class="kbd-wrap">
      <svg class="kbd" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ height: `${height}px` }} role="img" aria-label={comfortable ? `Range ${midiToName(comfortable[0])} to ${midiToName(comfortable[1])}` : 'Keyboard'}>
        {whites.map((m) => (
          <rect key={m} x={xOfWhite.get(m)! + 0.6} y="0" width={W - 1.2} height={height} rx="2" fill={fill(m, false)} style={{ transition: 'fill .3s' }} />
        ))}
        {Array.from({ length: to - from + 1 }, (_, i) => from + i)
          .filter((m) => isBlackKey(m) && xOfWhite.has(m - 1))
          .map((m) => (
            <rect key={m} x={xOfWhite.get(m - 1)! + W * 0.68} y="0" width={W * 0.64} height={height * 0.6} rx="1.5" fill={fill(m, true)} stroke="#111836" stroke-width="1.2" vector-effect="non-scaling-stroke" style={{ transition: 'fill .3s' }} />
          ))}
      </svg>
      <div style={{ position: 'relative', height: '18px', marginTop: '4px' }} aria-hidden="true">
        {cs.map((m) => (
          <span key={m} class="tiny dim num" style={{ position: 'absolute', left: `${((xOfWhite.get(m)! + W / 2) / width) * 100}%`, transform: 'translateX(-50%)' }}>
            {midiToName(m)}
          </span>
        ))}
      </div>
    </div>
  );
}
