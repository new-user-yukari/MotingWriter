import { WindowPrint } from "../edition/WindowPrint";
import { printOf } from "../bitcoin/wallet";
import { shift, displacement } from "./roomLayout";
import { memo, type CSSProperties } from "react";
import { Award } from "lucide-react";
import type { Book } from "../library/shelf";
import { symbols } from "../author/BadgeGallery";
import { CatchArt } from "./FishingArt";
import { byId, type Catch } from "./fishing";
import { finishMap, lighting, type Room } from "./room";
const row = (n: number, render: (i: number) => React.ReactNode) =>
  Array.from({ length: n }, (_, i) => render(i));
const spines = [
  "#813e35",
  "#cd9a52",
  "#506d60",
  "#68818a",
  "#964e45",
  "#5d5374",
  "#b66a3c",
  "#42665f",
  "#d0a669",
  "#835743",
  "#477884",
];
const bookName = (name: string) => {
  const letters = Array.from(name || "未命名作品");
  return letters.length > 6
    ? letters.slice(0, 5).join("") + "…"
    : letters.join("");
};
function Stack({
  x,
  y,
  n,
  seed = 0,
}: {
  x: number;
  y: number;
  n: number;
  seed?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {row(n, (i) => {
        const k = i + seed,
          h = 37 + ((k * 17) % 22);
        return (
          <g key={i} transform={`translate(${i * 14} ${-h})`}>
            <rect
              width="14"
              height={h}
              rx="2"
              fill={spines[(k * 7) % spines.length]}
              stroke="#402b28"
              strokeWidth="1.2"
            />
            <path
              d={`M3 2v${h - 5}`}
              stroke="#fff0c3"
              opacity=".26"
              strokeWidth="2"
            />
            <path
              d={`M2 6h10M2 9h10M2 ${h - 6}h10`}
              stroke="#efc681"
              strokeWidth="1.4"
            />
            {i % 2 === 0 ? (
              <path d="M7 15l3 5 -3 5 -3 -5Z" fill="#f8d390" />
            ) : (
              <path d="M7 15v13" stroke="#d6ac72" strokeWidth="3" />
            )}
          </g>
        );
      })}
    </g>
  );
}
function Plant({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <ellipse cy="1" rx="34" ry="5" fill="#291b21" opacity=".3" />
      {row(9, (i) => (
        <g
          key={i}
          transform={`translate(0 -23) rotate(${((i * 47) % 170) - 85}) scale(${0.65 + ((i * 5) % 9) / 17})`}
        >
          <path
            d="M0 0Q-33 -28 4 -63Q27 -31 0 0"
            fill={
              ["#2f6047", "#587841", "#819c46", "#476a41", "#95a853"][i % 5]
            }
            stroke="#315b37"
            strokeWidth="1.5"
          />
          <path
            d="M0 0Q-6 -23 4 -56"
            stroke="#ccd876"
            opacity=".65"
            fill="none"
            strokeWidth="1.8"
          />
        </g>
      ))}
      <path
        d="M-23 -28H23L18 0H-18Z"
        fill="#cb7050"
        stroke="#713c34"
        strokeWidth="2"
      />
      <path d="M10 -25h12L17 -1H6Z" fill="#9c4b38" />
      <rect
        x="-26"
        y="-34"
        width="52"
        height="10"
        rx="2"
        fill="#ea9561"
        stroke="#874832"
        strokeWidth="2"
      />
      <path d="M-14 -19v11" stroke="#ffbd83" strokeWidth="4" />
    </g>
  );
}
const scenery = {
  day: ["#83cbc9", "#fff2be", "#b3c9a3", "#639681", "#376861", "#7bb2a3"],
  dusk: ["#ad91b4", "#ffcd88", "#cf9886", "#926970", "#614c60", "#c99077"],
  night: ["#1b284b", "#7577ad", "#595982", "#393d68", "#172744", "#446290"],
};
function WindowView({
  room,
  hour,
  art,
}: {
  room: Room;
  hour: number;
  art?: string;
}) {
  const time = lighting(room.time, hour),
    night = time === "night",
    c = scenery[time],
    curtain = finishMap.get(room.decor.curtain)!.colors;
  return (
    <g>
      <defs>
        <linearGradient id="studySky" x2="0" y2="1">
          <stop stopColor={c[0]} />
          <stop offset="1" stopColor={c[1]} />
        </linearGradient>
        <clipPath id="studyPane">
          <rect x="321" y="46" width="358" height="211" />
        </clipPath>
      </defs>
      <rect
        x="308"
        y="34"
        width="384"
        height="241"
        fill="var(--room-shade)"
        rx="6"
      />
      <g clipPath="url(#studyPane)">
        <rect x="320" y="42" width="362" height="173" fill="url(#studySky)" />
        {night ? (
          row(54, (i) => (
            <circle
              key={i}
              cx={325 + ((i * 131) % 351)}
              cy={48 + ((i * 47) % 92)}
              r={i % 3 ? 0.8 : 1.3}
              fill="#ffefa5"
            />
          ))
        ) : (
          <path
            d="M396 96q16 -15 32 -8q18 -18 42 5l34 4ZM505 70q25 -8 44 -2l31 3Z"
            fill="#fff7d9"
            opacity=".7"
          />
        )}
        <circle cx="562" cy={night ? 91 : 108} r="48" fill="url(#studyLight)" />
        <circle cx="562" cy={night ? 91 : 108} r="21" fill="#fff4c7" />
        <path
          d="M310 105L362 89 411 127 468 105 517 135 561 147 626 97 706 76V204H310"
          fill={c[2]}
        />
        <path
          d="M310 126L379 141 415 126 452 153 479 150 504 170 555 144 591 150 630 119 704 109V213H310"
          fill={c[3]}
        />
        <path d="M312 181H697V258H312Z" fill={c[5]} />
        {row(29, (i) => (
          <path
            key={i}
            d={`M${348 + ((i * 79) % 287)} ${184 + ((i * 13) % 74)}h${7 + ((i * 17) % 39)}`}
            stroke="#fff7cf"
            opacity={0.26 + (i % 4) * 0.12}
            strokeWidth="1.6"
          />
        ))}
        <path
          d="M321 135L475 185 362 184 321 197ZM679 105L604 145 545 189 682 187"
          fill={c[4]}
        />
        {row(25, (i) => (
          <use
            key={i}
            href="#studyFir"
            fill={c[4]}
            transform={`translate(${i < 13 ? 316 + i * 11 : 557 + (i - 13) * 12} ${i < 13 ? 156 + i * 2.4 : 184 - (i - 13) * 1.5}) scale(${0.25 + ((i * 7) % 9) * 0.054})`}
          />
        ))}
        <path d="M395 160h35v23h-35Z" fill="#915246" />
        <path
          d="M386 162l24 -18 28 18Z"
          fill={room.sky === "snow" ? "#e6efff" : "#533c42"}
        />
        <path d="M401 167h7v9h-7ZM418 167h7v9h-7Z" fill="#ffdb86" />
        <path
          d="M315 201Q395 186 475 256H310ZM690 199Q618 205 548 256H690Z"
          fill={c[4]}
        />
        {row(12, (i) => (
          <use
            key={i}
            href="#studyFir"
            fill={c[4]}
            transform={`translate(${i < 6 ? 323 + i * 22 : 562 + (i - 6) * 22} ${i < 6 ? 207 + i * 10 : 255 - (i - 6) * 10}) scale(${0.55 + ((i * 13) % 8) * 0.065})`}
          />
        ))}
        {art && <WindowPrint inRoom item={printOf(art)} />}
        {room.sky !== "clear" && (
          <>
            <rect
              x="318"
              y="39"
              width="365"
              height="222"
              fill={room.sky === "rain" ? "#2e4462" : "#dce8ef"}
              opacity=".25"
            />
            {row(room.sky === "snow" ? 80 : 110, (i) => (
              <g
                key={i}
                className={room.sky === "rain" ? "studyRain" : "studySnow"}
                style={{
                  animationDelay: `-${(((i * 37) % 100) / 100) * (room.sky === "rain" ? 0.75 : 6)}s`,
                  animationDuration:
                    room.sky === "rain"
                      ? `${0.53 + (i % 4) * 0.08}s`
                      : `${4.8 + (i % 6) * 0.55}s`,
                }}
              >
                {room.sky === "rain" ? (
                  <path
                    d={`M${350 + ((i * 123) % 410)} 18l-4 14`}
                    stroke="#d5edf5"
                    opacity=".65"
                    strokeWidth="1.35"
                  />
                ) : (
                  <circle
                    cx={308 + ((i * 131) % 378)}
                    cy="28"
                    r={1.15 + (i % 4) * 0.48}
                    fill="#fff"
                    opacity=".92"
                  />
                )}
              </g>
            ))}
          </>
        )}
        <path
          d="M330 243L478 46H514L366 254M548 253L683 65V107L580 253Z"
          fill="white"
          opacity=".09"
        />
        <path
          d="M498 44V261M316 130H688"
          stroke="var(--room-shade)"
          strokeWidth="10"
        />
        <path
          d="M496 45V259M317 128H684"
          stroke="var(--room-mid)"
          strokeWidth="4"
        />
      </g>
      <path d="M302 254H697L706 265H296Z" fill="var(--room-lit)" />
      <rect
        x="296"
        y="265"
        width="410"
        height="11"
        rx="3"
        fill="var(--room-mid)"
        stroke="var(--room-shade)"
        strokeWidth="3"
      />
      {[false, true].map((right) => (
        <g
          key={String(right)}
          transform={right ? "translate(1000 0) scale(-1 1)" : undefined}
        >
          <path
            d="M299 35H404Q390 119 347 176L374 247Q349 257 328 250L309 258 287 252 305 178Q286 112 299 35"
            stroke={curtain[2]}
            strokeWidth="3"
            fill={curtain[1]}
          />
          <path
            d="M307 37Q296 103 316 175L301 246 315 244 322 177Q309 93 329 37ZM358 38Q347 132 327 171L332 177 359 248 345 246 338 174Q375 105 375 38Z"
            fill={curtain[0]}
          />
          <path
            d="M331 35Q314 124 323 173Q332 109 348 35M398 35Q384 95 340 173Q379 128 404 35"
            fill={curtain[2]}
          />
          <path
            d="M301 165l46 8 -2 12 -44 -9Z"
            fill="#dfa759"
            stroke="#794331"
            strokeWidth="2"
          />
          <path d="M345 180L357 204" stroke="#e7be6e" strokeWidth="3" />
          <path d="M357 198l-4 16 13 -2Z" fill="#f4c576" />
        </g>
      ))}
      <path d="M282 34H718" stroke="#633c2a" strokeWidth="9" />
      {[282, 718].map((x) => (
        <circle
          key={x}
          cx={x}
          cy="34"
          r="9"
          fill="#dfab58"
          stroke="#795039"
          strokeWidth="2"
        />
      ))}
    </g>
  );
}
function Bookcase({ books }: { books: Book[] }) {
  return (
    <g>
      <rect
        x="40"
        y="84"
        width="235"
        height="365"
        rx="5"
        fill="#361d1b"
        opacity=".32"
      />
      <rect
        x="42"
        y="78"
        width="225"
        height="360"
        rx="2"
        fill="var(--room-mid)"
        stroke="var(--room-shade)"
        strokeWidth="5"
      />
      <rect x="57" y="91" width="195" height="261" fill="var(--room-shade)" />
      {[90, 170, 264].map((y) => (
        <g key={y}>
          <rect
            x="62"
            y={y}
            width="184"
            height="69"
            fill="#2b1f24"
            opacity=".23"
          />
          <rect
            x="61"
            y={y + 17}
            width="187"
            height="55"
            fill="var(--room-mid)"
            opacity=".4"
          />
        </g>
      ))}
      <Stack x={65} y={155} n={7} seed={3} />
      <g transform="translate(181 155)">
        {row(3, (i) => (
          <g key={i} transform={`translate(${i % 2 ? -5 : 0} ${-i * 13})`}>
            <rect
              y="-13"
              width="59"
              height="13"
              fill={spines[i + 3]}
              stroke="#472723"
              strokeWidth="1.7"
              rx="2"
            />
            <rect x="3" y="-10" width="50" height="7" fill="#efdbaf" />
          </g>
        ))}
      </g>
      <rect
        x="65"
        y="178"
        width="178"
        height="65"
        fill="#fbc16e"
        opacity=".08"
      />
      {books.length === 0 ? (
        <g>
          <Stack x={66} y={249} n={4} seed={9} />
          <Plant x={180} y={248} size={0.71} />
          <Stack x={216} y={249} n={2} />
        </g>
      ) : (
        books.slice(0, 5).map((b, i) => (
          <g key={b.id} transform={`translate(${66 + i * 36} 178)`}>
            <rect
              x="0"
              y="0"
              width="33"
              height="71"
              rx="2"
              fill={spines[(i * 3 + 4) % spines.length]}
              stroke="#3e2224"
              strokeWidth="2"
            />
            <path
              d="M3 2V68M7 4H30M7 66H30"
              stroke="#f6c575"
              opacity=".78"
              strokeWidth="1.5"
            />
            <text
              x="18"
              y="36"
              style={{ writingMode: "vertical-rl" }}
              textAnchor="middle"
              fontSize={Array.from(b.title).length > 4 ? 9 : 12}
              fill="#fff1bf"
              fontWeight="bold"
            >
              {bookName(b.title)}
            </text>
          </g>
        ))
      )}
      {books.length > 0 && books.length < 5 && (
        <Stack
          x={68 + books.length * 36}
          y={249}
          n={Math.floor((177 - books.length * 36) / 14)}
          seed={5}
        />
      )}
      <Stack x={66} y={336} n={4} seed={1} />
      <Stack x={163} y={336} n={6} seed={6} />
      <g transform="translate(139 337) rotate(-14)">
        <Stack x={0} y={0} n={1} seed={2} />
      </g>
      {[73, 156, 249, 336, 423].map((y, i) => (
        <g key={y}>
          <rect
            x={i === 0 ? 31 : 40}
            y={y}
            width={i === 0 ? 247 : 229}
            height="13"
            rx="2"
            fill="var(--room-mid)"
            stroke="var(--room-shade)"
            strokeWidth="3"
          />
          <path
            d={`M${i === 0 ? 33 : 42} ${y + 2}h${i === 0 ? 242 : 224}`}
            stroke="var(--room-lit)"
            strokeWidth="4"
          />
        </g>
      ))}
      {[56, 157].map((x) => (
        <g key={x}>
          <rect
            x={x}
            y="356"
            width="94"
            height="60"
            fill="var(--room-lit)"
            stroke="var(--room-shade)"
            strokeWidth="2"
            rx="2"
          />
          <rect
            x={x + 5}
            y="361"
            width="84"
            height="50"
            fill="var(--room-mid)"
          />
          <circle
            cx={x === 56 ? 137 : 170}
            cy="385"
            r="4.5"
            fill="#eebe66"
            stroke="#69422e"
            strokeWidth="2"
          />
        </g>
      ))}
      <Plant x={90} y={73} size={0.8} />
      <path d="M178 71h61l-4 -12h-53Z" fill="#76472d" />
      <circle
        cx="208"
        cy="44"
        r="24"
        fill="#784d32"
        stroke="#523127"
        strokeWidth="3"
      />
      <circle cx="208" cy="44" r="19" fill="#fae8b9" />
      <path
        d="M197 40L208 45 213 32"
        fill="none"
        stroke="#704124"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </g>
  );
}
function Desk({ lamp }: { lamp: boolean }) {
  return (
    <g>
      <ellipse
        cx="494"
        cy="432"
        rx="192"
        ry="17"
        fill="#472220"
        opacity=".25"
      />
      <path
        d="M320 332H679V435H664L656 361H343L336 435H320Z"
        fill="var(--room-mid)"
        stroke="var(--room-shade)"
        strokeWidth="4"
      />
      <rect
        x="559"
        y="341"
        width="100"
        height="82"
        rx="2"
        fill="var(--room-shade)"
      />
      {[348, 383].map((y) => (
        <g key={y}>
          <rect
            x="564"
            y={y}
            width="90"
            height="32"
            rx="1"
            fill="var(--room-mid)"
          />
          <path
            d={`M565 ${y + 2}h87`}
            stroke="var(--room-lit)"
            strokeWidth="3"
          />
          <path
            d={`M599 ${y + 15}h20`}
            stroke="#f2c177"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      ))}
      <path
        d="M330 301H668L699 329H300Z"
        fill="var(--room-lit)"
        stroke="var(--room-shade)"
        strokeWidth="3"
      />
      <path
        d="M300 328H699V342H300Z"
        fill="var(--room-mid)"
        stroke="var(--room-shade)"
        strokeWidth="3"
      />
      <path d="M307 330H693" stroke="#f6d390" opacity=".65" strokeWidth="2" />
      <Plant x={653} y={304} size={0.51} />
      <g transform="translate(589 310)">
        <ellipse rx="24" ry="6" fill="#482c23" opacity=".35" />
        <path
          d="M-12 -20H13V-7Q13 5 -1 3Q-12 4 -12 -9Z"
          fill="#f9ebc5"
          stroke="#94614a"
          strokeWidth="2"
        />
        <path
          d="M13 -16q16 -4 7 9l-8 2"
          stroke="#fff0cb"
          strokeWidth="4"
          fill="none"
        />
        <ellipse
          cy="-20"
          rx="12"
          ry="3"
          fill="#743d28"
          stroke="#ffe1a7"
          strokeWidth="2"
        />
        <path
          d="M0 -27q-5 -7 0 -11t1 -11M6 -28q5 -7 1 -10"
          fill="none"
          stroke="#fff5de"
          strokeWidth="2.5"
          className="studySteam"
        />
      </g>
      <path
        d="M442 302L425 323L544 324L533 302Z"
        fill="#754231"
        stroke="#582e28"
        strokeWidth="3"
      />
      <path
        d="M442 299Q478 294 486 303Q508 294 532 299L544 321Q506 315 486 324Q468 317 428 320Z"
        fill="#fff0c4"
        stroke="#ba8850"
        strokeWidth="1.6"
      />
      <path
        d="M486 303v21M445 305h31m-34 5h28m-32 5h38m19 -10h31m-31 5h37m-36 5h24"
        stroke="#c79f75"
        strokeWidth="1.7"
      />
      <path d="M493 315v15" stroke="#9c4439" strokeWidth="4" />
      <path
        d="M522 319l24 -20"
        stroke="#473e3f"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M522 319l-5 4" stroke="#e1a447" strokeWidth="2" />
      <g transform="translate(386 309)">
        <ellipse rx="32" ry="7" fill="#513929" opacity=".42" />
        <path
          d="M-19 0Q-14 -12 -3 -9H6Q20 -8 24 0Z"
          fill="#487259"
          stroke="#493a23"
          strokeWidth="2"
        />
        <path
          d="M0 -8L-20 -53L14 -86"
          stroke="#66402b"
          strokeWidth="8"
          fill="none"
        />
        <path
          d="M0 -8L-20 -53L14 -86"
          stroke="#dfaa56"
          strokeWidth="4"
          fill="none"
        />
        <circle
          cx="-20"
          cy="-53"
          r="6"
          fill="#e5b367"
          stroke="#76522d"
          strokeWidth="2"
        />
        {lamp && (
          <>
            <path
              d="M6 -62L53 -70 126 7Q72 16 -12 4Z"
              fill="#fff2a6"
              opacity=".24"
            />
            <circle
              cx="34"
              cy="-55"
              r="92"
              fill="url(#studyLight)"
              opacity=".82"
            />
          </>
        )}
        <g transform="translate(23 -80) rotate(-17)">
          <circle cy="18" r="9" fill={lamp ? "#fffbc0" : "#cdc4a3"} />
          <path
            d="M-26 17Q-17 -18 -3 -13H6Q19 -11 27 17Z"
            fill="#2a624b"
            stroke="#3b342a"
            strokeWidth="2.5"
          />
          <path
            d="M-20 11Q-9 -10 -4 -9"
            stroke="#83a479"
            strokeWidth="4"
            fill="none"
          />
          <path d="M-27 17H27" stroke="#ecc56c" strokeWidth="4" />
        </g>
      </g>
      <ellipse cx="454" cy="473" rx="77" ry="11" fill="#47212b" opacity=".31" />
      <g fill="var(--room-mid)" stroke="var(--room-shade)" strokeWidth="4">
        <path d="M399 409L393 475H405L418 419H496L509 475H521L511 410Z" />
        <rect x="386" y="404" width="139" height="21" rx="9" />
        <path d="M398 411L392 359Q392 338 413 338H499Q520 338 519 359L511 411Z" />
      </g>
      <rect
        x="402"
        y="346"
        width="107"
        height="59"
        rx="16"
        fill="#32614d"
        stroke="#233d37"
        strokeWidth="3"
      />
      <rect
        x="407"
        y="350"
        width="96"
        height="48"
        rx="12"
        fill="#568066"
        stroke="#93ab79"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <path d="M468 351L479 409H503L492 349Z" fill="#d8904a" />
      <path
        d="M475 350L485 408M485 350L496 407"
        stroke="#ffd17b"
        strokeWidth="3"
      />
    </g>
  );
}
function Awards({ ids }: { ids: string[] }) {
  return (
    <g>
      <rect
        x="731"
        y="60"
        width="214"
        height="111"
        rx="4"
        fill="var(--room-mid)"
        stroke="var(--room-shade)"
        strokeWidth="4"
      />
      <rect
        x="739"
        y="69"
        width="198"
        height="91"
        rx="2"
        fill="#3d3630"
        stroke="var(--room-lit)"
        strokeWidth="3"
      />
      <path d="M740 73H936V157H740Z" fill="#25473b" />
      {row(3, (i) => {
        const Icon = symbols[ids[i]] ?? Award;
        return (
          <g key={i} transform={`translate(${774 + i * 64} 111)`}>
            <path
              d="M-17 10L-21 38L0 28L19 38L16 7Z"
              fill={ids[i] ? ["#c85538", "#578aa3", "#9671a0"][i] : "#424e3d"}
            />
            <circle
              r="25"
              fill={ids[i] ? "#a56427" : "#355448"}
              stroke={ids[i] ? "#f9d473" : "#667354"}
              strokeWidth="3"
            />
            <circle r="20" fill={ids[i] ? "#edd079" : "#294337"} />
            <Icon
              x={-13}
              y={-13}
              width={26}
              height={26}
              color={ids[i] ? "#834124" : "#687e5e"}
              style={{ width: 26, height: 26 }}
            />
          </g>
        );
      })}
      <rect
        x="718"
        y="160"
        width="241"
        height="14"
        rx="2"
        fill="var(--room-mid)"
        stroke="var(--room-shade)"
        strokeWidth="3"
      />
      <path d="M721 162H957" stroke="var(--room-lit)" strokeWidth="4" />
    </g>
  );
}
function Cabinet() {
  return (
    <g>
      <rect
        x="723"
        y="327"
        width="239"
        height="111"
        rx="2"
        fill="var(--room-mid)"
        stroke="var(--room-shade)"
        strokeWidth="4"
      />
      {[738, 848].map((x, i) => (
        <g key={i}>
          <rect
            x={x}
            y="347"
            width="98"
            height="77"
            rx="2"
            fill="var(--room-shade)"
          />
          <rect
            x={x + 4}
            y="351"
            width="90"
            height="68"
            rx="2"
            fill="var(--room-mid)"
          />
          {row(8, (n) => (
            <path
              d={`M${x + 12 + n * 10} 357v56`}
              key={n}
              stroke="var(--room-lit)"
              opacity=".55"
              strokeWidth="3"
            />
          ))}
          <circle
            cx={i ? 862 : 822}
            cy="385"
            r="5"
            stroke="#603520"
            strokeWidth="2"
            fill="#f2c075"
          />
        </g>
      ))}
      <rect
        x="707"
        y="322"
        width="269"
        height="16"
        rx="3"
        fill="var(--room-lit)"
        stroke="var(--room-shade)"
        strokeWidth="3"
      />
      <rect
        x="713"
        y="195"
        width="256"
        height="132"
        rx="7"
        fill="#234442"
        stroke="#362b24"
        strokeWidth="4"
      />
      <path d="M719 197h244" stroke="#6e9689" strokeWidth="3" />
    </g>
  );
}
export const Aquarium = memo(function Aquarium({
  fish,
  tank,
}: {
  fish: Catch[];
  tank: string;
}) {
  const colors = finishMap.get(tank)!.colors,
    plants =
      tank === "coral"
        ? ["#c05767", "#e77f6a", "#ffac68"]
        : tank === "nebula"
          ? ["#764d9a", "#af70b5", "#61a4b6"]
          : ["#196761", "#4d9c71", "#86c573"];
  return (
    <div
      className="studySea"
      style={{ background: `linear-gradient(180deg,${colors.join(",")})` }}
    >
      <svg className="seaScape" viewBox="0 0 300 144" aria-hidden="true">
        <path
          d="M16 1H66L24 130H0ZM150 1H191L119 130H100ZM222 1H284L199 122H187Z"
          fill="#fffeeb"
          opacity=".14"
        />
        <path d="M0 117Q40 101 74 120Q219 139 300 110V145H0Z" fill="#38635b" />
        <path d="M0 125Q78 119 145 133Q262 123 300 117V145H0" fill="#d9bc84" />
        {row(49, (i) => (
          <ellipse
            key={i}
            cx={(i * 71) % 297}
            cy={126 + ((i * 41) % 18)}
            rx={2 + (i % 5)}
            ry={2 + (i % 3)}
            fill={
              ["#a9916d", "#ffe1a5", "#877456", "#dbb478", "#776760"][i % 5]
            }
          />
        ))}
        <path d="M184 132L200 102L219 95L242 107L259 132Z" fill="#3c6969" />
        <path d="M198 107L218 94L246 111L219 104L207 120Z" fill="#8ab2a1" />
        <path d="M196 132q20 -50 42 0" fill="#164652" />
        {row(29, (i) => {
          const x = i < 14 ? i * 5 : 299 - (i - 14) * 4,
            h = 28 + ((i * 43) % 84);
          return (
            <path
              key={i}
              className="studyWeed"
              style={{ animationDelay: `-${i % 7}s` }}
              transform={`translate(${x} ${126 + (i % 7)})`}
              d={`M0 0q-17 -22 -3 -${h * 0.5}Q12 -${h * 0.8} -7 -${h}Q19 -${h * 0.74} 6 -${h * 0.44}Q-2 -15 7 0`}
              fill={plants[i % 3]}
            />
          );
        })}
        {row(17, (i) => (
          <circle
            className="studyBubble"
            key={i}
            cx={32 + ((i * 37) % 239)}
            cy="124"
            r={1.6 + (i % 4) * 0.75}
            fill="#d9ffff"
            fillOpacity=".23"
            stroke="#e9ffff"
            strokeWidth=".8"
            opacity=".72"
            style={{
              animationDelay: `-${i * 1.74}s`,
              animationDuration: `${3 + (i % 6) * 0.65}s`,
            }}
          />
        ))}
        <path
          d="M0 6Q30 2 56 6T127 6T209 7T302 6"
          fill="none"
          stroke="#dfefea"
          strokeWidth="3"
        />
      </svg>
      {fish.map((item, i) => {
        const f = byId.get(item.species)!;
        // Stagger turns and use separate ranges for pairs sharing the same depth.
        const size =
          (fish.length > 3 ? 13 : 16) +
          Math.min(fish.length > 3 ? 9 : 12, Math.log10(item.grams) * 2.25);
        const lane = i % 3,
          paired = fish.length > lane + 3;
        const span = paired ? (i < 3 ? [3, 28] : [50, 75]) : [3, 70];
        const duration = (paired ? 8 : 13) + lane * 1.8;
        return (
          <div
            className="swimPath"
            key={item.id}
            title={f.name}
            style={
              {
                top: (fish.length === 1 ? 29 : [3, 56, 29, 4, 56, 30][i]) + "%",
                "--fish-start": span[0] + "%",
                "--fish-end": span[1] + "%",
                width: size + "%",
                left: (paired ? (i < 3 ? 18 : 58) : [44, 30, 57][lane]) + "%",
                animationDuration: duration + "s",
                animationDelay:
                  -duration * [0.22, 0.65, 0.35, 0.84, 0.19, 0.56][i] + "s",
              } as CSSProperties
            }
          >
            <CatchArt fish={f} />
          </div>
        );
      })}
      <div className="tankGlass" />
    </div>
  );
});
export const RoomArt = memo(function RoomArt({
  room,
  art,
  hour,
  books,
  trophies,
  fish,
}: {
  room: Room;
  hour: number;
  art?: string;
  books: Book[];
  trophies: string[];
  fish: Catch[];
}) {
  const time = lighting(room.time, hour),
    wall = finishMap.get(room.decor.wall)!.colors,
    wood = finishMap.get(room.decor.wood)!.colors,
    rug = finishMap.get(room.decor.rug)!.colors,
    floor = finishMap.get(room.decor.floor)!.colors;
  return (
    <div
      className="studyArt"
      style={
        {
          "--room-lit": wood[0],
          "--room-mid": wood[1],
          "--room-shade": wood[2],
        } as CSSProperties
      }
    >
      <svg className="studyScene" viewBox="0 0 1000 530" aria-hidden="true">
        <defs>
          <linearGradient id="studyWall" x2="0" y2="1">
            <stop stopColor={wall[1]} />
            <stop offset=".47" stopColor={wall[0]} />
            <stop offset="1" stopColor={wall[1]} />
          </linearGradient>
          <radialGradient id="studyLight">
            <stop stopColor="#fffade" />
            <stop offset=".4" stopColor="#ffde81" stopOpacity=".6" />
            <stop offset="1" stopColor="#ffbb55" stopOpacity="0" />
          </radialGradient>
          <pattern
            id="roomWallpaper"
            width="42"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M21 12L27 24L21 36L15 24ZM0 0l7 12M42 0L35 12M0 48l7 -12M42 48L35 36"
              fill="none"
              stroke={wall[2]}
              strokeWidth="2"
            />
            <circle cx="21" cy="24" r="2" fill={wall[2]} />
          </pattern>
          <path
            id="studyFir"
            d="M0 0l-3 -9 -23 2 14 -18 -11 1 14 -18 -9 1 12 -16 -6 1 12 -27 12 27 -6 -1 13 17 -10 -3 14 19 -11 -2 16 20 -25 -3L2 0Z"
          />
        </defs>
        <path d="M0 0H1000V413H0Z" fill="url(#studyWall)" />
        <path d="M0 0H1000V406H0Z" fill="url(#roomWallpaper)" opacity=".25" />
        <rect y="292" width="1000" height="117" fill={wood[1]} />
        {row(32, (i) => (
          <rect
            key={i}
            x={i * 32}
            y="305"
            width="31"
            height="98"
            fill={i % 3 ? wood[0] : wood[2]}
            opacity=".3"
          />
        ))}
        {[0, 292, 396].map((y) => (
          <g key={y}>
            <rect y={y} width="1000" height="15" fill={wood[2]} />
            <rect y={y + 2} width="1000" height="8" fill={wood[1]} />
            <path d={`M0 ${y + 3}H1000`} stroke={wood[0]} strokeWidth="3" />
          </g>
        ))}
        <path d="M0 410H1000V530H0Z" fill={floor[1]} />
        {row(6, (i) => {
          const y = 410 + 12 * i + 2 * i * i;
          return (
            <g key={i}>
              <path d={`M0 ${y}H1000`} stroke={floor[2]} strokeWidth="2" />
              <path d={`M0 ${y + 3}H1000`} stroke={floor[0]} strokeWidth="3" />
              {row(8, (j) => (
                <path
                  key={j}
                  d={`M${j * 160 + (i % 2) * 71} ${y}l${(j - 3) * 6} ${14 + i * 4}M${(j * 191 + i * 39) % 1000} ${y + 8}h${40 + j * 9}`}
                  stroke={floor[2]}
                  strokeWidth="1.5"
                  opacity=".8"
                />
              ))}
            </g>
          );
        })}
        <path d="M0 411H1000V432H0" fill="#362127" opacity=".18" />
        <ellipse
          transform={shift(room.layout, "books")}
          cx="159"
          cy="438"
          rx="143"
          ry="15"
          fill="#392622"
          opacity=".33"
        />
        <ellipse
          transform={shift(room.layout, "tank")}
          cx="844"
          cy="438"
          rx="148"
          ry="15"
          fill="#392622"
          opacity=".33"
        />
        <g transform={shift(room.layout, "rug")}>
          <path
            d="M303 430H696L800 511H199Z"
            fill={rug[2]}
            stroke="#794833"
            strokeWidth="3"
          />
          <path
            d="M314 438H685L766 502H233Z"
            stroke={rug[0]}
            strokeWidth="3"
            fill={rug[1]}
          />
          <path
            d="M340 448H659L715 490H284Z"
            stroke={rug[0]}
            strokeWidth="2"
            fill="none"
            opacity=".68"
          />
          {row(14, (i) => (
            <path
              key={i}
              d={`M${324 + i * 27} 443l-6 3 6 4 6 -4ZM${282 + i * 33} 494l-6 4 6 3 6 -3Z`}
              fill={rug[0]}
            />
          ))}
          {row(39, (i) => (
            <path
              key={i}
              d={`M${212 + i * 15} 512l${(i - 19) * 0.32} 6`}
              stroke={rug[0]}
              strokeWidth="3"
            />
          ))}
          <path
            d="M378 470l119 -17 124 17 -124 16Z"
            fill={rug[2]}
            stroke={rug[0]}
            strokeWidth="2"
          />
        </g>
        <WindowView room={room} hour={hour} art={art} />
        {time !== "night" && room.sky === "clear" && (
          <path d="M353 264H657L874 530H458Z" fill="#ffeba1" opacity=".21" />
        )}
        <g transform={shift(room.layout, "books")}>
          <Bookcase books={books} />
        </g>
        <g transform={shift(room.layout, "awards")}>
          <Awards ids={trophies} />
        </g>
        <g transform={shift(room.layout, "tank")}>
          <Cabinet />
        </g>
        <g transform={shift(room.layout, "desk")}>
          <Desk lamp={room.lamp} />
        </g>
        <g transform={shift(room.layout, "left")}>
          <Plant x={42} y={459} size={1.42} />
        </g>
        <g transform={shift(room.layout, "right")}>
          <Plant x={951} y={456} size={1.16} />
        </g>
        <path
          d="M0 0H1000V530H0Z"
          fill={time === "dusk" ? "#cd5e33" : "#15183f"}
          opacity={
            time === "night"
              ? 0.43
              : time === "dusk"
                ? 0.1
                : room.sky === "clear"
                  ? 0
                  : 0.11
          }
        />
        {room.lamp && (
          <ellipse
            transform={shift(room.layout, "desk")}
            cx="437"
            cy="292"
            rx="185"
            ry="154"
            fill="url(#studyLight)"
            opacity={time === "night" ? 0.52 : 0.18}
          />
        )}
        <path
          d="M281 13Q490 117 719 13"
          stroke="#53412d"
          fill="none"
          strokeWidth="2"
        />
        {row(13, (i) => {
          const t = (i + 1) / 14,
            x = 281 * (1 - t) ** 2 + 980 * t * (1 - t) + 719 * t * t,
            y = 13 + 208 * t * (1 - t);
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <path d="M0 0v9" stroke="#5f4634" strokeWidth="2" />
              <circle cy="12" r="15" fill="url(#studyLight)" />
              <circle cy="12" r="4" fill="#fff5be" />
            </g>
          );
        })}
      </svg>
      <div className="roomOffset" style={displacement(room.layout, "tank")}>
        <div className="studyTank">
          <Aquarium fish={fish} tank={room.decor.tank} />
        </div>
      </div>
    </div>
  );
});
