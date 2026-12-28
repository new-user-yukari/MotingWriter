import { btcPrice } from "./mountain";
import { eventSlot, plan, type Shock } from "./mountainShocks";
export type MarketFlash = {
  start: number;
  until: number;
  live: boolean;
  title: string;
  body: string;
};
function announce(e: Shock, now: number): MarketFlash {
  const until = Math.min(now, e.end);
  const up = e.side === 1;
  let title: string, body: string;
  switch (e.kind) {
    case "whale":
      title = "巨鲸抛售";
      body = "大额卖单连续吃掉买盘，市场承接压力上升。";
      break;
    case "buy":
      title = "巨额买单";
      body = "多笔大额买单扫过卖盘，短时成交价被推高。";
      break;
    case "cascade":
      title = "连环爆仓";
      body = up
        ? "空头仓位接连触发强平，回补买单集中涌入。"
        : "多头仓位接连触发强平，被动卖单压低报价。";
      break;
    case "panic":
      title = "极端恐慌";
      body = "利空传闻扩散，买盘撤离，抛售在震荡中加速。";
      break;
    case "rush":
      title = "疯狂追涨";
      body = "追涨买盘集中涌入，市场波动迅速放大。";
      break;
    case "thin":
      title = "流动性枯竭";
      body = "挂单深度突然下降，小额成交也会引发大幅跳价。";
      break;
    case "wick":
      title = "短时插针";
      body = "订单簿出现价格空档，成交价短时偏离原有区间。";
      break;
    case "break": {
      const confirm = e.start + Math.ceil((e.end - e.start) * 0.75);
      if (until < confirm) {
        title = "突破观察";
        body = up ? "买盘正在试探前期高位。" : "卖盘正在试探前期低位。";
      } else if ((btcPrice(confirm) - btcPrice(e.start - 1)) * e.side < 0) {
        title = "假突破";
        body = up
          ? "上冲后买盘未能跟进，价格反向回落。"
          : "下探后卖单未能延续，价格反向回升。";
      } else {
        title = "突破延续";
        body = up ? "上冲后仍有买盘跟进。" : "下探后卖盘继续占优。";
      }
      break;
    }
  }
  return { start: e.start, until, live: now <= e.end, title, body };
}
export function flashAt(sec: number) {
  const e = plan(Math.floor(sec / eventSlot));
  if (sec >= e.start && sec <= e.end) return announce(e, sec);
}
export function flashes(from: number, now: number) {
  const result: MarketFlash[] = [];
  for (
    let i = Math.floor(now / eventSlot);
    i >= Math.floor(from / eventSlot);
    i--
  ) {
    const e = plan(i);
    if (e.start <= now && e.end >= from) result.push(announce(e, now));
  }
  return result;
}
