import { useId } from "react";
import type { Print } from "../bitcoin/wallet";
const skies = [
  ["#6badaf", "#ffe6b5", "#769a93", "#366b66", "#203f46", "#ffe7a1"],
  ["#9294b4", "#f9ceb1", "#858aaa", "#54688b", "#283d59", "#fff0d2"],
  ["#c9645b", "#ffd488", "#a05755", "#6a394c", "#352b42", "#ffe1a0"],
  ["#d38f46", "#fff2bb", "#bc955d", "#765e41", "#3c4a3c", "#fff7c8"],
  ["#cb7882", "#ffc987", "#93616f", "#6e5366", "#383750", "#ffedba"],
  ["#7bbbbb", "#ffedcc", "#68999f", "#346b75", "#234554", "#ffffed"],
  ["#354571", "#c1b3d7", "#655d8a", "#484d78", "#242d52", "#fff5d2"],
  ["#242546", "#a66577", "#64354f", "#442d4c", "#231e40", "#ffd385"],
  ["#e998a3", "#ffeac5", "#c5989a", "#815b72", "#4c354b", "#fff8e0"],
  ["#c26334", "#ffd98f", "#ca7b43", "#88533e", "#452e35", "#ffb344"],
  ["#9280c6", "#f7dbe7", "#958aae", "#5d5884", "#33294a", "#ead8ff"],
  ["#24204f", "#ca7999", "#845272", "#4b3461", "#2b183e", "#fff5d7"],
  ["#243055", "#b485ad", "#624c84", "#423763", "#201d3f", "#fff1cb"],
  ["#123554", "#81cebe", "#448997", "#27657b", "#193751", "#d4ffee"],
  ["#273572", "#e58f85", "#866692", "#414870", "#222447", "#ffe6a8"],
  ["#151b42", "#477f8b", "#305472", "#223454", "#111633", "#98f8cd"],
];
export function WindowPrint({
  item,
  inRoom = false,
}: {
  item: Print;
  inRoom?: boolean;
}) {
  const id = useId().replaceAll(":", ""),
    n = item.kind * 4 + item.style,
    [top, bottom, far, mid, near, sun] = skies[n];
  const sx = [210, 84, 228, 160][item.style],
    sy = [43, 55, 51, 46][item.style];
  const night = item.kind === 3 || n === 11 || n === 7 || n === 6;
  const row = (amount: number, fn: (i: number) => React.ReactNode) =>
    Array.from({ length: amount }, (_, i) => fn(i));
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      data-print={item.id}
      aria-label={item.name}
      role="img"
      {...(inRoom
        ? { x: 320, y: 45, width: 360, height: 214 }
        : { className: "windowPrint" })}
    >
      <defs>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset=".7" stopColor={bottom} />
        </linearGradient>
        <linearGradient id={id + "water"} x2="0" y2="1">
          <stop stopColor={far} />
          <stop offset="1" stopColor={near} />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#${id}sky)`} />
      {night &&
        row(54, (i) => (
          <circle
            key={i}
            cx={(37 * i + 57 * n) % 320}
            cy={2 + ((i * i * 19 + i * 7) % 96)}
            r={i % 6 ? 0.65 : 1.2}
            fill="#fff8e2"
            opacity=".82"
          />
        ))}
      {item.kind === 3 && (
        <g>
          {row(n === 14 ? 7 : 24, (i) =>
            n === 14 ? (
              <path
                key={i}
                d={`M${20 + 51 * i} ${54 - (i % 3) * 18}l-45 26`}
                stroke={sun}
                strokeWidth={i % 3 ? 1 : 2}
              />
            ) : (
              <path
                key={i}
                d={`M-10 ${32 + i}Q70 ${100 + i * 0.6} 148 ${39 + i}T340 ${52 + i}`}
                stroke={sun}
                opacity={0.055 + i * 0.008}
                fill="none"
                strokeWidth="1.5"
              />
            ),
          )}
        </g>
      )}
      <circle cx={sx} cy={sy} r={item.style === 3 ? 26 : 18} fill={sun} />
      {n === 6 && <circle cx={sx - 6} cy={sy - 5} r="17" fill={top} />}
      {row(5, (i) => (
        <path
          key={i}
          d={`M${(i * 79 + n * 16) % 285} ${22 + i * 12}h${22 + i * 5}`}
          stroke="#fff5da"
          opacity=".46"
          strokeWidth={i % 2 ? 2 : 1}
          strokeLinecap="round"
        />
      ))}
      <path
        d="M0 96L35 62 71 81 106 53 151 93 217 74 253 47 284 80 320 51V146H0Z"
        fill={far}
      />
      <path
        d={`M0 100L49 79 88 99 139 ${item.kind === 0 ? 37 : 82} 190 96 224 80 269 97 320 73V158H0Z`}
        fill={mid}
      />
      {item.kind === 0 && (
        <path d="M116 65l23-28 24 28-19-12-7 7-4-7Z" fill={sun} opacity=".9" />
      )}
      <path d="M0 107Q47 94 89 106T175 105Q244 83 320 102V180H0Z" fill={near} />
      <path d="M0 111H320V180H0Z" fill={`url(#${id}water)`} />
      {row(23, (i) => (
        <path
          key={i}
          d={`M${i % 2 ? sx - 14 + ((i * 23) % 25) : (i * 31) % 312} ${113 + ((i * 17) % 64)}h${6 + ((i * 17) % 37)}`}
          stroke={sun}
          strokeWidth={i % 2 ? 1.6 : 1}
          opacity={i % 2 ? 0.58 : 0.23}
        />
      ))}
      {item.kind === 1 && (
        <g fill={sun}>
          {n === 7 ? (
            row(19, (i) => (
              <g
                key={i}
                transform={`translate(${(i * 101) % 310} ${80 + ((i * 47) % 90)})`}
              >
                <circle r="8" opacity=".2" />
                <rect width="6" height="5" x="-3" y="-2" rx="2" />
              </g>
            ))
          ) : (
            <g transform={`translate(${n === 4 ? 85 : 164} 130)`}>
              <path d="M-31 0H32L19 7H-22Z" fill={near} />
              <path d="M0-43V-4H-23ZM4-32L21-5H4Z" />
              <path d="M2-45V0" stroke={near} strokeWidth="2" />
            </g>
          )}
        </g>
      )}
      {item.kind !== 1 && (
        <path
          d="M0 110L45 120 80 117 130 157 210 159 273 118 320 112V180H0Z"
          fill={near}
        />
      )}
      {item.kind === 2 ? (
        <g>
          <path
            d="M0 180L19 93 10 39 39 20 35 65 88 42 111 49 38 84 34 114 27 180ZM320 0L258 25 234 50 295 31 320 41Z"
            fill={near}
          />
          {row(120, (i) => (
            <circle
              key={i}
              cx={i < 80 ? (i * 29) % 124 : 234 + ((i * 43) % 92)}
              cy={i < 80 ? ((i * 19) % 49) + 9 : 2 + ((i * 19) % 35)}
              r={3 + (i % 7)}
              fill={
                [
                  sun,
                  n === 9 ? "#ed6f34" : n === 10 ? "#a485d7" : "#f998ad",
                  bottom,
                ][i % 3]
              }
              opacity=".86"
            />
          ))}
          {row(34, (i) => (
            <ellipse
              key={i}
              cx={(i * 47) % 320}
              cy={46 + ((i * 31) % 120)}
              rx="2.3"
              ry="1.2"
              fill={sun}
            />
          ))}
        </g>
      ) : (
        row(14, (i) => (
          <path
            key={i}
            d="M0-42L-9-20 -5-21 -14-6 -9-8 -18 3H18L9-8 14-6 5-21 9-20Z"
            transform={`translate(${i < 7 ? i * 11 : 320 - (i - 7) * 11} ${159 + ((i * 5) % 22)}) scale(${(1.8 - (i % 7) * 0.19) * (item.kind === 1 ? 0.53 : 1)})`}
            fill={near}
          />
        ))
      )}
      {n === 1 &&
        row(63, (i) => (
          <circle
            key={i}
            cx={(i * 67) % 320}
            cy={(i * 23) % 180}
            r={0.6 + (i % 2)}
            fill="#fff"
            opacity=".8"
          />
        ))}
      {item.kind === 0 &&
        row(4, (i) => (
          <path
            key={i}
            d={`M${49 + i * 19} ${37 + i * 6}q5 -3 9 1q4 -5 9 -3`}
            fill="none"
            stroke={near}
            strokeWidth="1.4"
          />
        ))}
    </svg>
  );
}
