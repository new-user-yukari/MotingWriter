import type { Water } from "./tackle";
import { memo } from "react";

const glints = Array.from({ length: 105 }, (_, i) => (
  <path
    key={i}
    d={`M${(i * 293) % 1000} ${169 + ((i * 43) % 197)}h${5 + ((i * 37) % 46)}`}
    stroke={i % 3 ? "#d1fff4" : "#135866"}
    strokeWidth={i % 2 ? 1.4 : 2}
    opacity={0.18 + (i % 6) * 0.04}
    strokeLinecap="round"
  />
));
const skyDots = Array.from({ length: 88 }, (_, i) => (
  <circle
    key={i}
    cx={(i * 421 + 67) % 990}
    cy={7 + ((i * 61) % 110)}
    r={i % 5 === 0 ? 1.45 : 0.8}
    fill="#f9edcf"
    opacity={0.36 + (i % 5) * 0.14}
  />
));
const stripe = Array.from({ length: 56 }, (_, i) => (
  <path
    key={i}
    d={`M${321 + Math.sin(i * 75) * (13 + i * 1.09)} ${164 + i * 3.5}h${9 + ((i * 31) % 40)}`}
    stroke="#bafdf6"
    strokeWidth="2.4"
    opacity={0.91 - i * 0.011}
    strokeLinecap="round"
  />
));
const bay = (
  <>
    <defs>
      <linearGradient id="baySky" x2="0" y2="1">
        <stop stopColor="#182f60" />
        <stop offset=".61" stopColor="#625b98" />
        <stop offset="1" stopColor="#eea2aa" />
      </linearGradient>
      <linearGradient id="bayWater" x2=".04" y2="1">
        <stop stopColor="#758fc3" />
        <stop offset=".24" stopColor="#3c79a7" />
        <stop offset="1" stopColor="#103857" />
      </linearGradient>
      <radialGradient id="bayMoon">
        <stop stopColor="#d9fff9" stopOpacity=".86" />
        <stop offset="1" stopColor="#9fd0ff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="beam">
        <stop stopColor="#ffffe3" stopOpacity=".03" />
        <stop offset="1" stopColor="#fff5b9" stopOpacity=".74" />
      </linearGradient>
    </defs>
    <path d="M0 0H1000V163H0Z" fill="url(#baySky)" />
    {skyDots}
    <circle cx="340" cy="76" r="123" fill="url(#bayMoon)" />
    <circle cx="340" cy="76" r="37" fill="#faf9e0" />
    <path
      d="M60 81L148 72L226 79L282 78L308 82ZM270 97L322 91L362 95L402 88L462 98ZM440 62L543 52L636 64Z"
      fill="#e5d6ef"
      opacity=".45"
    />
    <path
      d="M0 108L52 95 143 113 162 132 203 125 297 162H0M550 162L609 135 643 137 690 114 717 120 735 112 798 135 861 107 933 73 1000 84V163"
      fill="#454578"
    />
    <path d="M0 162H1000V370H0Z" fill="url(#bayWater)" />
    <g className="lakeSun">{stripe}</g>
    {glints}
    <path
      d="M0 83L58 112 70 103 133 137 165 144 192 169 222 175H0ZM622 177L707 158 756 157 784 133 827 129 840 125 885 136 913 107 967 94 1000 72V180Z"
      fill="#243764"
    />
    <g transform="translate(824 53)">
      <path d="M-6 6L-318 -41L-303 54Z" fill="url(#beam)" />
      <path d="M-11 16L-18 85H18L11 16Z" fill="#f5d9bd" />
      <path d="M3 16H11L18 85H8Z" fill="#9a92a9" />
      <path d="M-12 29H12L14 44H-14ZM-15 59H15L17 74H-17Z" fill="#be5966" />
      <path d="M-11 -1H11V16H-11Z" fill="#ffda73" />
      <path d="M-16 0L0 -15L16 0ZM-18 14H18V20H-18Z" fill="#212e4e" />
      <circle r="28" cy="7" fill="url(#bayMoon)" />
      <path
        d="M-12 1V15M12 1V15M5 1V15M-6 1V15"
        stroke="#46364d"
        strokeWidth="2"
      />
    </g>
    <path
      d="M0 146L34 132 89 153 104 174 153 169 192 195H0ZM690 190L721 179 782 151 810 149 835 133 876 149 936 131 991 160 1000 155V205Z"
      fill="#112c47"
    />
    <g className="lakePads" transform="translate(0 0)">
      <path d="M427 172h48l-8 8h-29Z" fill="#242b50" />
      <path d="M448 169V127L430 169ZM451 169V136L472 169Z" fill="#f9e3d4" />
      <path d="M425 183h56m-46 4h34" stroke="#cee2ee" strokeWidth="1.4" />
    </g>
    <g fill="none" stroke="#9be2e3" opacity=".75" strokeWidth="2">
      <path d="M0 198Q78 191 152 198T267 198M678 194Q785 180 900 209L973 214M41 280Q108 266 171 283T284 283M187 337Q246 320 370 340M606 343Q709 324 784 345" />
    </g>
    <path
      d="M0 370V227L33 216 65 246 101 269 118 302 157 306 190 344 223 348 256 370"
      fill="#11243c"
    />
    <path
      d="M0 247L33 216 65 246 43 235 12 263M52 297L100 268 119 303 97 288 61 311M104 342L156 306 190 344 159 330Z"
      fill="#31526e"
    />
    {Array.from({ length: 30 }, (_, i) => (
      <circle
        key={i}
        cx={77 + ((i * 59) % 235)}
        cy={255 + ((i * 31) % 120)}
        r={1 + (i % 3)}
        fill="#82ffd6"
        opacity={0.3 + (i % 7) * 0.095}
      />
    ))}
  </>
);
const creek = (
  <>
    <defs>
      <linearGradient id="creekSky" x2="0" y2="1">
        <stop stopColor="#91dace" />
        <stop offset="1" stopColor="#f6f5c6" />
      </linearGradient>
      <linearGradient id="creekWater" x2="0" y2="1">
        <stop stopColor="#c6f1c2" />
        <stop offset=".35" stopColor="#65c9ae" />
        <stop offset="1" stopColor="#216c69" />
      </linearGradient>
      <g id="bambooLeaves" fill="currentColor">
        <path d="M0 0Q23 -17 63 -4Q23 -8 0 0Q40 0 48 27Q20 3 0 0Q21 19 11 44Q9 12 0 0Q-5 21 -27 39Q-18 9 0 0Q-32 -5 -47 -16Q-17 -16 0 0Z" />
      </g>
      <g id="bambooPole">
        <path
          d="M0 0Q-4 -134 20 -358"
          stroke="#225d40"
          strokeWidth="16"
          fill="none"
        />
        <path
          d="M3 0Q-2 -134 23 -358"
          stroke="#6e9c4f"
          strokeWidth="7"
          fill="none"
        />
        <path
          d="M-10 -55H10M-9 -134H12M-2 -214H18M2 -291H25"
          stroke="#afc367"
          strokeWidth="4"
        />
        <path
          d="M0 -134L39 -190 74 -201M10 -214L-22 -252 -90 -274"
          fill="none"
          stroke="#24573d"
          strokeWidth="3"
        />
        <use href="#bambooLeaves" x="74" y="-201" color="#387443" />
        <use href="#bambooLeaves" x="-90" y="-274" color="#286b4b" />
      </g>
      <g id="creekRock">
        <path d="M-45 2L-28 -25 7 -31 30 -23 48 4Z" fill="#42665c" />
        <path
          d="M-37 -9L-27 -31 5 -39 31 -26 36 -12 6 -18 -23 -11Z"
          fill="#90ac52"
        />
        <path d="M-26 -28L2 -39 27 -27 2 -31Z" fill="#d4db81" />
      </g>
    </defs>
    <path d="M0 0H1000V180H0Z" fill="url(#creekSky)" />
    <circle cx="448" cy="53" r="32" fill="#fffbd6" />
    <path
      d="M0 165V17L144 44 175 69 223 60 267 80 349 73 400 110 450 136 546 97 600 95 637 64 716 52 774 13 890 21 1000 0V171Z"
      fill="#83b79a"
    />
    <path
      d="M0 8L101 23 173 79 205 87 223 133 286 140 319 168H0ZM587 169L650 113 731 94 774 63 827 87 843 51 1000 5V180"
      fill="#42866b"
    />
    <path d="M0 166H1000V370H0Z" fill="url(#creekWater)" />
    <path d="M126 175Q339 51 566 167L556 178Q342 87 136 190Z" fill="#956444" />
    <path
      d="M127 148Q340 28 565 144M154 155V136M199 139V117M247 123V98M294 114V90M349 110V82M398 113V88M454 124V99M507 144V118M547 161V135"
      stroke="#ab5e38"
      fill="none"
      strokeWidth="5"
    />
    <path
      d="M0 190L179 160 226 164 281 181 348 187 393 194H0ZM469 171L518 150 593 148 638 99 760 103 814 75 1000 88V224L775 208 578 193Z"
      fill="#2c6e57"
    />
    <path
      d="M706 101L749 101Q731 143 756 193H670Q707 130 706 101"
      fill="#d6f3d9"
    />
    <path
      d="M713 104Q703 161 689 183M737 108Q722 161 736 188"
      stroke="#95d5bd"
      fill="none"
      strokeWidth="6"
    />
    <g fill="#ecfee3">
      <ellipse cx="712" cy="191" rx="67" ry="7" />
      <ellipse cx="706" cy="184" rx="35" ry="10" />
    </g>
    {glints}
    <g className="lakeSun" opacity=".65">
      {stripe}
    </g>
    {[
      [88, 201, 1.8],
      [221, 192, 0.8],
      [292, 198, 0.6],
      [351, 204, 0.4],
      [573, 192, 0.7],
      [654, 191, 0.45],
      [813, 210, 1.2],
      [943, 229, 1.9],
      [58, 321, 1.75],
      [158, 351, 1.42],
      [282, 353, 0.7],
    ].map(([x, y, r], i) => (
      <use
        href="#creekRock"
        key={i}
        transform={`translate(${x} ${y}) scale(${r})`}
      />
    ))}
    <path d="M0 269L73 293 136 337 189 371H0" fill="#24563d" />
    {[
      [39, 348, -7],
      [61, 331, 7],
      [101, 333, 13],
      [154, 193, -12],
      [943, 245, -2],
      [1002, 281, -11],
      [867, 195, 16],
    ].map(([x, y, r], i) => (
      <use
        href="#bambooPole"
        key={i}
        transform={`translate(${x} ${y}) rotate(${r})`}
      />
    ))}
    {Array.from({ length: 18 }, (_, i) => (
      <use
        key={i}
        href="#bambooLeaves"
        color={["#235d3c", "#357747", "#629949"][i % 3]}
        transform={`translate(${i < 9 ? i * 31 : 1020 - (i - 9) * 26} ${((i * 61) % 86) - 24}) rotate(${i * 11}) scale(${1.72 - (i % 4) * 0.21})`}
      />
    ))}
    <g fill="none" stroke="#d1f0ca" opacity=".74" strokeWidth="2">
      <path d="M82 206Q162 214 203 202T343 206M206 280Q283 266 385 285M614 202Q710 222 841 207M530 327Q640 300 693 319" />
    </g>
    <g className="lakePads">
      {Array.from({ length: 19 }, (_, i) => (
        <ellipse
          key={i}
          cx={137 + ((i * 79) % 674)}
          cy={190 + ((i * 41) % 159)}
          rx="7"
          ry="2.3"
          fill={i % 3 ? "#bbd252" : "#f6df75"}
          transform={`rotate(${i % 2 ? 12 : -25} ${137 + ((i * 79) % 674)} ${190 + ((i * 41) % 159)})`}
        />
      ))}
    </g>
  </>
);
export const Waterscape = memo(function Waterscape({
  water,
}: {
  water: Exclude<Water, "lake">;
}) {
  return water === "creek" ? creek : bay;
});
