import { useState } from "react";
import {
  Check,
  LockKeyhole,
  ArrowRight,
  Waves,
  Leaf,
  Moon,
  Fish,
  Clock3,
  Feather,
  Target,
  Wheat,
  Sparkles,
  Compass,
  Anchor,
} from "lucide-react";
import {
  freshTackle,
  waters,
  rods,
  baits,
  options,
  type Setup,
  type Water,
  type Equip,
} from "./tackle";
import { catalog, inhabits, costFor, type Fishing } from "./fishing";
import { Lake } from "./FishingArt";
import { Waterscape } from "./Waterscape";
import "./tackle.css";
const groups = { water: "钓场", rod: "鱼竿", bait: "鱼饵" };
const icons = {
  lake: Waves,
  creek: Leaf,
  bay: Moon,
  bamboo: Anchor,
  willow: Clock3,
  swift: Feather,
  moon: Target,
  plain: Fish,
  rice: Wheat,
  glow: Sparkles,
  atlas: Compass,
};
export function TacklePanel({
  state,
  ink,
  move,
  go,
  initial,
}: {
  state: Fishing;
  ink: number;
  move: (m: Equip) => void;
  go: () => void;
  initial: keyof Setup;
}) {
  const [slot, select] = useState(initial);
  const gear = state.gear ?? freshTackle();
  const selected = {
    water: waters[gear.water],
    rod: rods[gear.rod],
    bait: baits[gear.bait],
  };
  return (
    <div className="tacklePanel">
      <div className="tackleSummary">
        <div>
          {(Object.keys(groups) as (keyof Setup)[]).map((k) => (
            <button
              key={k}
              data-slot={k}
              aria-pressed={slot === k}
              onClick={() => select(k)}
            >
              <small>{groups[k]}</small>
              <strong>{selected[k].name}</strong>
            </button>
          ))}
        </div>
        <button className="toWater" onClick={go}>
          去垂钓 · 每竿 {costFor(state)} 墨水 <ArrowRight />
        </button>
      </div>
      <p className="hubHint">
        {slot === "bait"
          ? "选择免费，抛竿时自动扣除当竿饵费。空竿也会消耗鱼饵，换回素饵即可停止额外消费。"
          : `点击切换${groups[slot]}。用墨水解锁后永久拥有，当前账号可随时免费切换。`}
      </p>
      <div className="tackleCards" data-slot={slot}>
        {Object.entries(options[slot]).map(([id, item]) => {
          const active = gear[slot] === id,
            owned =
              slot === "bait" ||
              (slot === "rod" ? gear.rods : gear.waters).some((x) => x === id);
          const Icon = icons[id as keyof typeof icons];
          const short = !owned && item.cost > ink;
          const pool =
            slot === "water"
              ? catalog.filter((f) => inhabits(f, id as Water))
              : [];
          function equip() {
            if (
              !owned &&
              !window.confirm(
                `花费 ${item.cost} 墨水永久解锁「${item.name}」并立即使用？\n确认后余额为 ${ink - item.cost} 墨水。`,
              )
            )
              return;
            move({ op: "equip", slot, value: id, buy: !owned });
          }
          return (
            <div className="tackleCard" key={id} data-selected={active}>
              {slot === "water" ? (
                <div className="tackleScene">
                  {id === "lake" ? (
                    <Lake phase="idle" setup={{ ...gear, water: "lake" }} />
                  ) : (
                    <svg
                      className="lakeArt"
                      viewBox="0 0 1000 370"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <Waterscape water={id as "creek" | "bay"} />
                    </svg>
                  )}
                </div>
              ) : (
                <div className="gearToken" data-gear={id}>
                  <Icon />
                </div>
              )}
              <h3>
                {item.name}
                {active && <Check />}
              </h3>
              <p>{item.tip}</p>
              {slot === "water" && (
                <small>
                  已点亮 {pool.filter((f) => state.records[f.id]).length} /{" "}
                  {pool.length} 种
                </small>
              )}
              {slot === "bait" && (
                <small>
                  {item.cost ? `每竿额外 ${item.cost} 墨水` : "无需额外墨水"}
                </small>
              )}
              <button disabled={active || short} data-item={id} onClick={equip}>
                {active ? (
                  "使用中"
                ) : owned ? (
                  "切换使用"
                ) : short ? (
                  `还差 ${item.cost - ink} 墨水`
                ) : (
                  <>
                    <LockKeyhole />
                    解锁 · {item.cost} 墨水
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
