const tones = ['#e2a24e', '#8f9f45', '#b23a45', '#8f9f45', '#e2a24e'];
const pt = (r: number, a: number) => `${(32 + Math.cos(a) * r).toFixed(2)} ${(32 - Math.sin(a) * r).toFixed(2)}`;

/** The house mark. `busy` lights its panes in turn. */
export function Fanlight({ busy = false }: { busy?: boolean }) {
  return (
    <svg className={`fanlight ${busy ? 'is-busy' : ''}`} viewBox="0 0 64 34" aria-hidden="true">
      {tones.map((c, i) => {
        const a = Math.PI - (i * Math.PI) / 5 - 0.05, b = Math.PI - ((i + 1) * Math.PI) / 5 + 0.05;
        return <path key={i} fill={c} style={{ animationDelay: `${i * 0.16}s` }} d={`M${pt(12, a)} L${pt(30, a)} A30 30 0 0 1 ${pt(30, b)} L${pt(12, b)} A12 12 0 0 0 ${pt(12, a)}Z`} />;
      })}
      <path fill="#f3dcae" d="M23 32a9 9 0 0 1 18 0z" />
    </svg>
  );
}
