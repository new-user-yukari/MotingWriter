import type { Manuscript } from "../storage/manuscripts";
import "./pressCover.css";

const palettes = [
  ["#233c47", "#608083", "#dfb88e"],
  ["#473854", "#967389", "#ffdbac"],
  ["#283957", "#47789d", "#bce3de"],
  ["#9d5039", "#d59461", "#ffdea2"],
  ["#684234", "#b07e54", "#ffda92"],
  ["#225148", "#638a73", "#ffdd9b"],
];
export function PressCover({ manuscript: m }: { manuscript: Manuscript }) {
  const [dark, mid, light] = palettes[m.genre];
  return (
    <div className="pressCover" aria-hidden="true" style={{ background: dark }}>
      <svg viewBox="0 0 100 142" fill="none">
        <path d="M0 0h100v142H0z" fill={mid} />
        <circle cx={m.genre % 2 ? 33 : 67} cy="71" r="21" fill={light} />
        {m.genre === 2 ? (
          <>
            <ellipse
              cx="67"
              cy="71"
              rx="39"
              ry="8"
              stroke={light}
              strokeWidth="1"
              transform="rotate(-25 67 71)"
            />
            <path d="M0 112 Q53 89 100 98V142H0Z" fill={dark} />
          </>
        ) : (
          <>
            <path
              d="M0 70L13 65 21 69 32 60 45 73 53 71 79 86 100 79V142H0Z"
              fill={dark}
              opacity=".65"
            />
            <path
              d="M0 96L19 91 38 96 62 89 76 82 89 84 100 72V142H0Z"
              fill={dark}
            />
            <path
              d="M20 106H77 M54 109H82 M40 112H63"
              stroke={light}
              opacity=".7"
              strokeWidth="1"
            />
          </>
        )}
        <path d="M6 0V142" stroke="#102d23" opacity=".22" strokeWidth="5" />
        <rect
          x="12"
          y="5"
          width="83"
          height="132"
          stroke={light}
          strokeWidth=".7"
          opacity=".65"
        />
        <text
          x="54"
          y="31"
          fontSize={m.title.length > 5 ? 10 : 13}
          textAnchor="middle"
          fill="#fffbed"
        >
          {Array.from(m.title).length > 7
            ? Array.from(m.title).slice(0, 6).join("") + "…"
            : m.title}
        </text>
        <text
          x="54"
          y="128"
          fontSize="8"
          letterSpacing="2"
          textAnchor="middle"
          fill="#fffbed"
        >
          {Array.from(m.author.name).length > 8
            ? Array.from(m.author.name).slice(0, 7).join("") + "…"
            : m.author.name}
        </text>
      </svg>
    </div>
  );
}
