import type { CountryCode } from "@/contexts/DeliveryLocationContext";

// Round flags drawn inline (Windows can't render flag emoji). Simplified for ~20px display.
const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    return `${(cx + d * Math.cos(a)).toFixed(2)},${(cy + d * Math.sin(a)).toFixed(2)}`;
  }).join(" ");

const UnionJack = () => (
  <>
    <rect width="20" height="20" fill="#012169" />
    <path d="M0,0 L20,20 M20,0 L0,20" stroke="#fff" strokeWidth="4" />
    <path d="M0,0 L20,20 M20,0 L0,20" stroke="#C8102E" strokeWidth="1.4" />
    <path d="M10,0 V20 M0,10 H20" stroke="#fff" strokeWidth="6" />
    <path d="M10,0 V20 M0,10 H20" stroke="#C8102E" strokeWidth="3.6" />
  </>
);

const FLAGS: Record<CountryCode, JSX.Element> = {
  US: (
    <>
      <rect width="20" height="20" fill="#fff" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} y={(i * 2 * 20) / 13} width="20" height={20 / 13} fill="#B22234" />
      ))}
      <rect width="10" height={(7 * 20) / 13} fill="#3C3B6E" />
      {[2, 5, 8].flatMap((x) => [2.2, 5.4, 8.6].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="0.7" fill="#fff" />))}
    </>
  ),
  GB: <UnionJack />,
  CA: (
    <>
      <rect width="20" height="20" fill="#fff" />
      <rect width="5" height="20" fill="#D52B1E" />
      <rect x="15" width="5" height="20" fill="#D52B1E" />
      <polygon
        fill="#D52B1E"
        points="10,4.5 10.9,6.3 12,5.8 11.6,8.4 13.3,7.1 13.7,8 15,7.7 14.5,9.5 15.2,9.9 12.6,12.1 12.9,13 10.3,12.6 10.3,15 9.7,15 9.7,12.6 7.1,13 7.4,12.1 4.8,9.9 5.5,9.5 5,7.7 6.3,8 6.7,7.1 8.4,8.4 8,5.8 9.1,6.3"
      />
    </>
  ),
  AU: (
    <>
      <rect width="20" height="20" fill="#012169" />
      <svg width="10" height="10" viewBox="0 0 20 20"><UnionJack /></svg>
      <g fill="#fff">
        <polygon points={star(5, 15, 2.4)} />
        <polygon points={star(15, 16.5, 1.4)} />
        <polygon points={star(12.3, 10, 1.3)} />
        <polygon points={star(15, 4, 1.3)} />
        <polygon points={star(17.8, 8.6, 1.3)} />
        <polygon points={star(16, 11.8, 0.7)} />
      </g>
    </>
  ),
};

export function CountryFlag({ code, className = "h-5 w-5" }: { code: CountryCode; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`${className} shrink-0 rounded-full ring-1 ring-black/10`} aria-hidden="true">
      <clipPath id={`flag-${code}`}><circle cx="10" cy="10" r="10" /></clipPath>
      <g clipPath={`url(#flag-${code})`}>{FLAGS[code]}</g>
    </svg>
  );
}
