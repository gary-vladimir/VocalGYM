import { isBlackKey, midiToName } from '../audio/music';

interface Props {
  from?: number;
  to?: number;
  full?: [number, number];
  comfortable?: [number, number];
  /** Notes to highlight (e.g. passed in the range test). */
  marks?: number[];
  current?: number;
  height?: number;
}

/** A piano strip with the full range lightly tinted and the comfortable range in green. */
export function Keyboard({ from = 36, to = 88, full, comfortable, marks = [], current, height = 64 }: Props) {
  const whites: number[] = [];
  for (let m = from; m <= to; m++) if (!isBlackKey(m)) whites.push(m);
  const W = 14;
  const width = whites.length * W;
  const xOfWhite = new Map(whites.map((m, i) => [m, i * W]));
  const inR = (m: number, r?: [number, number]) => !!r && m >= r[0] && m <= r[1];
  const fill = (m: number, black: boolean) => {
    if (m === current) return '#FFB86B';
    if (marks.includes(m)) return black ? '#4FBF86' : '#7CF2B0';
    if (inR(m, comfortable)) return black ? '#2F6B50' : '#7CF2B0';
    if (inR(m, full)) return black ? '#2A3D35' : '#3A5A4C';
    return black ? '#0F1116' : '#D9D7D0';
  };
  return (
    <div style={{ overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${width} ${height + 16}`} style={{ width: '100%', minWidth: height >= 60 ? '360px' : '0', height: 'auto', display: 'block' }} role="img" aria-label={comfortable ? `Range ${midiToName(comfortable[0])} to ${midiToName(comfortable[1])}` : 'Keyboard'}>
        {whites.map((m) => (
          <rect key={m} x={xOfWhite.get(m)! + 0.5} y="0" width={W - 1} height={height} rx="2.5" fill={fill(m, false)} style={{ transition: 'fill .3s' }} />
        ))}
        {Array.from({ length: to - from + 1 }, (_, i) => from + i)
          .filter((m) => isBlackKey(m))
          .map((m) => {
            const x = (xOfWhite.get(m - 1) ?? 0) + W * 0.68;
            return <rect key={m} x={x} y="0" width={W * 0.64} height={height * 0.6} rx="2" fill={fill(m, true)} stroke="#0F1116" stroke-width="1" style={{ transition: 'fill .3s' }} />;
          })}
        {whites
          .filter((m) => m % 12 === 0)
          .map((m) => (
            <text key={m} x={xOfWhite.get(m)! + W / 2} y={height + 13} text-anchor="middle" font-size="9" fill="#8A90A0" font-family="JetBrains Mono, monospace">
              {midiToName(m)}
            </text>
          ))}
      </svg>
    </div>
  );
}
