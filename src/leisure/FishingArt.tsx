import { Waterscape } from "./Waterscape";
import { rods, type Setup } from "./tackle";
import { memo, useId } from "react";
import type { Species } from "./fishing";

const forest = Array.from({ length: 29 }, (_, i) => ({
  x: i * 17,
  y: (i * 11) % 9,
  scale: 0.19 + ((i * 13) % 17) / 38,
}));
const sparkles = Array.from({ length: 58 }, (_, i) => ({
  x: 300 + Math.sin(i * 43) * (i * 0.95 + 15),
  y: 164 + i * 3.3,
  w: 5 + ((i * 79) % 40),
}));
const strokes = Array.from({ length: 120 }, (_, i) => ({
  x: (i * 701) % 1000,
  y: 164 + ((i * 41) % 202),
  w: 6 + ((i * 73) % 52),
}));
const commonDefs = (
  <defs>
    <linearGradient id="dusk" x2="0" y2="1">
      <stop stopColor="#8fc9c8" />
      <stop offset=".43" stopColor="#f3e5bc" />
      <stop offset="1" stopColor="#ffcc88" />
    </linearGradient>
    <linearGradient id="lake" x2="0" y2="1">
      <stop stopColor="#b3d5bb" />
      <stop offset=".35" stopColor="#6abab1" />
      <stop offset="1" stopColor="#287577" />
    </linearGradient>
    <radialGradient id="glow">
      <stop stopColor="#fff6c4" />
      <stop offset="1" stopColor="#fff4c1" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="moss" x2=".2" y2="1">
      <stop stopColor="#377763" />
      <stop offset="1" stopColor="#17494b" />
    </linearGradient>
    <linearGradient id="timber" x2=".3" y2="1">
      <stop stopColor="#f8c582" />
      <stop offset="1" stopColor="#aa653f" />
    </linearGradient>
    <g id="pine">
      <path d="M0 0L-3 -55H4L2 0" />
      <path d="M0 -102Q-6 -81 -15 -76L-8 -77Q-15 -65 -22 -61L-12 -63Q-16 -53 -29 -47L-17 -49Q-22 -39 -34 -32L-18 -34Q-24 -25 -36 -19Q-11 -19 0 -24Q17 -19 32 -21Q21 -28 19 -34L33 -32L17 -48L28 -47L12 -63L23 -60L9 -77L14 -76Z" />
    </g>
    <g id="pines">
      {forest.map((t, i) => (
        <use
          key={i}
          href="#pine"
          transform={`translate(${t.x},${t.y}) scale(${t.scale})`}
        />
      ))}
    </g>
    <g id="leaf">
      <path
        d="M-27 0Q-20 -12 3 -9Q25 -8 27 0Q19 9 -1 9Q-24 9 -27 0"
        fill="#195c54"
      />
      <path
        d="M-27 -2Q-20 -14 3 -11Q25 -10 27 -2L4 -3L21 2Q-18 13 -27 -2"
        fill="#8cb46b"
      />
      <path
        d="M-23 -6Q-12 -12 8 -10M-19 -1L0 -3"
        stroke="#d5d994"
        strokeWidth="1.5"
        fill="none"
      />
    </g>
    <g id="bloom">
      <path d="M0 0Q-13 -7 -5 -27Q11 -16 0 0" fill="#fff4d4" />
      <path
        d="M0 0Q-12 -1 -19 -19Q-3 -15 0 0Q6 -18 19 -20Q14 -2 0 0"
        fill="#f6a995"
      />
      <path
        d="M0 0Q-16 1 -25 -9Q-10 -12 0 0Q4 -11 23 -10Q17 -1 0 0"
        fill="#ffe8c5"
      />
    </g>
    <g id="post">
      <path d="M-12 0V52Q0 61 12 52V0" fill="#704932" />
      <path d="M-10 0V50M-4 2V43" stroke="#bf8451" strokeWidth="3" />
      <ellipse rx="12" ry="5" fill="#ffd593" />
      <ellipse rx="7" ry="2.6" fill="none" stroke="#c88856" />
      <path
        d="M-14 10Q3 16 14 10M-14 15Q3 21 14 15"
        fill="none"
        stroke="#e3b578"
        strokeWidth="4"
      />
    </g>
  </defs>
);
const backdrop = (
  <>
    <path d="M0 0H1000V170H0Z" fill="url(#dusk)" />
    <circle cx="310" cy="94" r="145" fill="url(#glow)" />
    <circle cx="310" cy="94" r="35" fill="#fff9d7" />
    <g fill="#fff9dc" opacity=".62">
      <path d="M108 65Q147 52 170 58Q187 39 214 50Q250 43 267 62L379 68Z" />
      <path d="M437 41Q493 36 516 36Q527 27 551 30Q585 13 611 34L688 41Z" />
      <path d="M690 82Q759 79 771 70Q805 53 834 74L899 80Z" />
    </g>
    <path
      d="M0 116L94 51L155 89L216 103L250 125L320 139L381 109L419 102L461 69L490 83L510 79L562 102L594 101L670 58L697 66L748 38L792 55L865 83L905 54L1000 64V166H0"
      fill="#a1b9a3"
    />
    <path
      d="M0 66L121 88L190 107L245 110L298 144L352 147L415 120L465 123L539 91L584 115L614 110L663 88L725 118L769 102L837 76L912 69L1000 118V169H0"
      fill="#79a595"
    />
    <path
      d="M0 100L144 111L206 137L256 143L326 152L390 151L457 138L502 136L559 112L594 124L629 117L699 132L764 114L803 88L878 91L938 50L1000 35V168H0"
      fill="#548e82"
    />
    <path d="M0 161H1000V370H0Z" fill="url(#lake)" />
    <ellipse
      cx="310"
      cy="170"
      rx="220"
      ry="169"
      fill="url(#glow)"
      opacity=".82"
    />
    <g fill="#38786c">
      <use href="#pines" transform="translate(540 163) scale(.7 .38)" />
      <use href="#pines" transform="translate(110 162) scale(.35 .29)" />
    </g>
    <path
      d="M0 165Q214 159 453 162L315 165L511 168L280 168H0Z"
      fill="#ffffda"
      opacity=".85"
    />
    <g strokeWidth="1.6" opacity=".41" strokeLinecap="round">
      {strokes.map(({ x, y, w }, i) => (
        <path
          key={i}
          d={`M${x} ${y}h${w}`}
          stroke={i % 3 ? "#e6f6d9" : "#207573"}
        />
      ))}
    </g>
    <g
      stroke="#fff4bf"
      className="lakeSun"
      strokeWidth="2"
      strokeLinecap="round"
    >
      {sparkles.map(({ x, y, w }, i) => (
        <path key={i} d={`M${x - w / 2} ${y}h${w}`} opacity={1 - i / 76} />
      ))}
    </g>
    <g fill="none" stroke="#3a6359" strokeWidth="2.2" strokeLinecap="round">
      <path d="M382 58q8 0 13 6q4 -9 14 -10M426 43q7 -1 11 4q4 -7 12 -7M449 61q6 1 9 5q1 -5 8 -7" />
    </g>
    <g fill="#255e58" opacity=".35">
      <path d="M0 166H228L164 177L198 180L124 193L167 197L79 207L126 217L0 242Z" />
      <path d="M1000 165H676L720 175L708 181L808 185L776 193L859 205L845 220L1000 235" />
    </g>
    <g fill="#28655c">
      <use href="#pines" transform="translate(-84 165) scale(.61 .92)" />
      <use href="#pines" transform="translate(722 167) scale(.66 .84)" />
    </g>
    <g transform="translate(744 157)">
      <rect x="-25" y="-29" width="49" height="37" fill="#845035" />
      <path d="M-21 -22H21V-4H-21Z" fill="#ffc776" />
      <path d="M-8 -22V-4M8 -22V-4M0 -5V5" stroke="#85482d" strokeWidth="4" />
      <path
        d="M-45 -25Q-25 -25 -11 -45L0 -53L11 -45Q27 -27 45 -25L31 -21H-30Z"
        fill="#1f4943"
      />
      <path d="M-38 -24H36" stroke="#f3aa61" strokeWidth="2" />
    </g>
    <path
      d="M0 125L67 137L117 154L163 158L210 169L230 173H0ZM1000 103L919 108L842 151L788 147L777 159L715 158L677 169L1000 178Z"
      fill="url(#moss)"
    />
    <path
      d="M0 178Q161 175 239 176M656 171Q736 174 890 178M400 185H610"
      fill="none"
      stroke="#fcf4c0"
      strokeWidth="2"
      opacity=".8"
    />
    <g fill="#194b49">
      <use href="#pine" transform="translate(30 186) scale(1.6)" />
      <use href="#pine" transform="translate(73 187) scale(1.08)" />
      <use href="#pine" transform="translate(109 188) scale(.84)" />
      <use href="#pine" transform="translate(875 181) scale(1.02)" />
      <use href="#pine" transform="translate(936 192) scale(1.61)" />
      <use href="#pine" transform="translate(991 192) scale(2)" />
    </g>
    <path
      d="M0 170L59 169L92 177L124 177L177 194L0 196M1000 170L928 173L883 186L837 189L818 198L1000 202"
      fill="#164b47"
    />
    <g className="lakePads">
      <use href="#leaf" transform="translate(95 279) scale(1.3)" />
      <use href="#leaf" transform="translate(157 291) rotate(-7)" />
      <use href="#leaf" transform="translate(187 267) scale(.57)" />
      <use href="#bloom" transform="translate(124 276) scale(.97)" />
      <use href="#leaf" transform="translate(238 346) scale(1.44)" />
      <use href="#leaf" transform="translate(294 322) scale(.94)" />
      <use href="#bloom" transform="translate(249 341) scale(.78)" />
      <use href="#leaf" transform="translate(661 305) scale(.9)" />
      <use href="#leaf" transform="translate(622 315) scale(.51)" />
    </g>
    <g fill="#143f3f">
      <path d="M0 297L55 304L84 347L160 354L193 370H0" />
      {Array.from({ length: 28 }, (_, i) => {
        const x = i * 5,
          y = 250 + ((i * 47) % 90),
          d = i % 3 ? 42 : -35;
        return (
          <path
            key={i}
            fill={i % 3 ? "#225b45" : "#4b8155"}
            d={`M${x} 372Q${x} ${y + 36} ${x + d} ${y}Q${x + 12} ${y + 34} ${x + 13} 372`}
          />
        );
      })}
    </g>
  </>
);
const dock = (
  <>
    <path d="M690 370L780 275H1000V370Z" fill="#634330" />
    {Array.from({ length: 6 }, (_, i) => {
      let y = 276 + i * 12 + i * i,
        x = 780 - i * 12 - i * i;
      return (
        <path
          key={i}
          fill="url(#timber)"
          d={`M${x} ${y} H1000v${10 + i * 2}H${x - 10 - i * 2}Z`}
        />
      );
    })}
    <path
      d="M842 293h66m-105 20h152m-89 22h126m-178 2h24m-70 20h147"
      fill="none"
      stroke="#814d35"
      strokeWidth="2"
      opacity=".55"
    />
    <use href="#post" transform="translate(788 233) scale(.93)" />
    <use href="#post" transform="translate(981 254) scale(1.37)" />
    <use href="#post" transform="translate(726 292) scale(1.42)" />
  </>
);
export const Lake = memo(function Lake({
  phase,
  setup,
}: {
  setup: Setup;
  phase: "idle" | "wait" | "bite" | "landed";
}) {
  const cast = phase === "wait" || phase === "bite";
  return (
    <svg
      className="lakeArt"
      viewBox="0 0 1000 370"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {commonDefs}
      {setup.water === "lake" ? backdrop : <Waterscape water={setup.water} />}
      {dock}
      <g className="lakeRod" data-cast={cast}>
        <path
          d="M968 370Q764 87 594 75"
          stroke="#603c29"
          strokeWidth="6"
          fill="none"
        />
        <path
          d="M968 370Q764 87 594 75"
          stroke={rods[setup.rod].color}
          strokeWidth="3"
          strokeDasharray="48 4"
          fill="none"
        />
        <path
          d="M970 371L905 288"
          stroke="#583627"
          strokeWidth="15"
          strokeLinecap="round"
        />
        <path
          d="M970 371L905 288"
          stroke={rods[setup.rod].color}
          strokeWidth="11"
          strokeDasharray="5 3"
          strokeLinecap="round"
        />
        <circle
          cx="911"
          cy="317"
          r="13"
          fill="#384c47"
          stroke="#e8b45c"
          strokeWidth="4"
        />
      </g>
      {cast && (
        <g>
          <path
            className="lakeLine"
            d="M594 75Q523 101 498 253"
            stroke="#fff6d5"
            strokeWidth="1.6"
            fill="none"
          />
          {[0, 1, 2].map((i) => (
            <ellipse
              key={i}
              className="lakeRipple"
              style={{ animationDelay: `-${i * 0.7}s` }}
              cx="498"
              cy="255"
              rx="53"
              ry="10"
              fill="none"
              stroke="#fffdd8"
              strokeWidth="2"
            />
          ))}
          <g className="lakeFloat">
            <path d="M498 212V258" stroke="#582d1b" strokeWidth="4" />
            <rect x="495" y="206" width="6" height="16" rx="2" fill="#ff4c29" />
            <ellipse
              cx="498"
              cy="242"
              rx="9"
              ry="15"
              fill="#fff3cb"
              stroke="#703d26"
              strokeWidth="1.5"
            />
            <path d="M489 242a9 15 0 0 1 18 0Z" fill="#ed4021" />
          </g>
          {phase === "bite" && (
            <g className="lakeBite">
              <path
                d="M478 241l-15 -13m44 14l15 -14m-70 15l15 5m55 1l18 -6"
                stroke="#fff"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle
                cx="498"
                cy="176"
                r="24"
                fill="#feecd3"
                stroke="#ce542d"
                strokeWidth="3"
              />
              <path
                d="M498 162v15m0 10v1"
                stroke="#ce542d"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
      )}
    </svg>
  );
});
export function CatchArt({ fish: f }: { fish: Species }) {
  const id = useId(),
    body = `url(#${id})`;
  const { shape, fin } = f;
  const eye = (
    <g>
      <circle cx="32" cy="41" r="5.5" fill="#fff5cf" />
      <circle cx="31" cy="41" r="3.6" fill="#21363b" />
      <circle cx="30" cy="39" r="1.2" fill="white" />
    </g>
  );
  return (
    <svg className="catchArt" viewBox="0 0 124 90" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2=".2" y2="1">
          <stop stopColor={fin} />
          <stop offset=".45" stopColor={f.body} />
          <stop offset="1" stopColor="#fff3ce" />
        </linearGradient>
      </defs>
      {shape === "shoe" ? (
        <g transform="rotate(-12 60 45)">
          <path d="M85 16H49L47 43Q37 50 24 51Q11 54 16 68H88Z" fill={f.body} />
          <path d="M13 68H91M51 16H84" stroke={fin} strokeWidth="9" />
          <path
            d="M43 49l18 6m-15 -16l19 5m-17 -16l17 4"
            stroke="#eed4a4"
            strokeWidth="4"
          />
        </g>
      ) : shape === "can" ? (
        <g transform="rotate(22 62 45)">
          <rect x="39" y="18" width="46" height="55" rx="7" fill={body} />
          <ellipse
            cx="62"
            cy="18"
            rx="23"
            ry="5"
            fill="#466562"
            stroke="#bfd3c7"
            strokeWidth="3"
          />
          <path d="M40 33h44v25H40Z" fill={f.body} />
          <path
            d="M48 45Q57 32 70 45L78 38V53L70 45Q57 57 48 45Z"
            fill="#fbebc4"
          />
        </g>
      ) : shape === "twig" ? (
        <g>
          <path
            d="M20 72L88 15M68 32L60 12M35 59L83 54"
            stroke={f.body}
            strokeLinecap="round"
            strokeWidth="9"
          />
          <path
            d="M56 43Q55 8 29 19Q24 38 56 43M80 54Q99 28 111 42Q106 63 80 54"
            fill={fin}
          />
        </g>
      ) : shape === "squid" || shape === "jelly" ? (
        <g transform="translate(0 -3)">
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={`M${41 + i * 11} 45c-14 18 12 19 ${i % 2 ? 0 : -9} ${i % 2 ? 30 : 37}`}
              stroke={f.body}
              strokeWidth="5"
              fill="none"
              strokeLinecap="round"
            />
          ))}
          <path
            d={
              shape === "squid"
                ? "M62 6Q42 12 33 32L44 29Q21 60 62 61T80 29L91 32Q80 11 62 6"
                : "M23 49C26 -3 99 -3 101 49Q94 58 83 51Q69 60 62 52Q45 59 40 51Q29 58 23 49"
            }
            fill={body}
            stroke={fin}
            strokeWidth="2"
          />
          <g transform="translate(20 0)">{eye}</g>
          <g transform="translate(40 0)">{eye}</g>
        </g>
      ) : f.id === "end" ? (
        <g transform="translate(19 -7) scale(1.07 1.15)">
          <path fill={fin} d="M39 30Q54 7 68 19L60 31Z" />
          <path
            d="M10 47Q36 14 67 31L62 39L68 45L62 52L67 61Q34 77 10 47Z"
            fill={body}
            stroke={fin}
            strokeWidth="2"
          />
          {eye}
          <path
            d="M45 36Q56 47 45 56M14 51L23 49"
            fill="none"
            stroke={fin}
            strokeWidth="2"
          />
          <path d="M53 48L64 61L58 48" fill={fin} />
          <g fill={fin}>
            <circle cx="78" cy="45" r="2" />
            <circle cx="85" cy="45" r="2" />
            <circle cx="92" cy="45" r="2" />
          </g>
        </g>
      ) : shape === "whale" ? (
        <g>
          <path
            d="M13 49C17 5 67 19 79 40Q104 65 101 32Q82 34 84 13L102 25Q107 12 121 13Q123 27 108 32C106 87 21 89 13 49"
            fill={body}
          />
          <path d="M51 55Q52 78 75 74L66 54" fill={fin} />
          {eye}
          <path
            d="M15 52Q26 60 39 54"
            fill="none"
            stroke={fin}
            strokeWidth="2"
          />
          <path
            d="M51 17Q38 3 32 8M51 17Q57 1 64 8"
            fill="none"
            stroke="#80c3cf"
            strokeWidth="3"
          />
        </g>
      ) : (
        <g
          transform={
            shape === "round"
              ? "translate(8 -12) scale(.86 1.27)"
              : shape === "long"
                ? "translate(-3 10) scale(1.06 .76)"
                : undefined
          }
        >
          <path
            d="M86 45Q99 23 119 24L110 44L119 66Q102 65 86 51M44 26Q62 6 83 22L76 35M65 57L78 73Q57 73 49 59"
            fill={fin}
          />
          <path
            d="M10 47Q38 5 96 43L96 50Q38 89 10 47"
            fill={body}
            stroke={fin}
            strokeWidth="1.4"
          />
          {f.id === "perch" ? (
            <path
              d="M48 29L53 43L54 29M60 30L65 46L67 32M72 34L76 45L78 36"
              fill="#3e642c"
            />
          ) : f.id === "outline" ? (
            <path
              d="M47 45H90M57 45L49 36M57 45L49 54M69 45L62 37M69 45L62 53M79 45L75 40M79 45L75 50"
              stroke="#fff8dc"
              strokeWidth="2.5"
              fill="none"
            />
          ) : f.id === "trout" ? (
            <path d="M47 47Q71 39 96 45Q69 45 47 51Z" fill={fin} />
          ) : shape === "koi" ? (
            <path
              d="M21 35Q38 21 49 28Q54 41 36 44ZM59 29Q85 30 90 41Q77 55 66 47Z"
              fill={fin}
            />
          ) : (
            <path
              d="M47 32Q57 34 53 39M62 34Q72 36 67 41M76 38Q85 40 79 44M57 43Q66 44 62 48M70 45Q78 46 73 51"
              stroke="#ffefbe"
              strokeWidth="2"
              opacity=".65"
              fill="none"
            />
          )}
          {eye}
          <path
            d="M40 35Q47 47 40 55M14 51L23 49"
            fill="none"
            stroke={fin}
            strokeWidth="2"
          />
          <path d="M48 49Q55 67 69 58L61 49Z" fill={fin} />
        </g>
      )}
    </svg>
  );
}
