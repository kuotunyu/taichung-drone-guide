// 徽章文字與 class。從 panel.ts 搬出來(計畫 18):hitList.ts 與 panel.ts 都要用,
// 放在 panel.ts 會變成 hitList → panel → hitList 的循環引用。
import type { CaaAirspaceFeature, OfficialZoneFeature } from "../data/schema.ts";

export const RESTRICTION_LABELS: Record<OfficialZoneFeature["properties"]["restriction"], string> = {
  prohibited: "禁止飛航",
  altitude: "限高",
  conditional: "有條件許可",
  "event-restricted": "演習/重大事件期間限制",
  other: "其他",
};

export const RESTRICTION_BADGE_CLASS: Record<OfficialZoneFeature["properties"]["restriction"], string> = {
  prohibited: "badge danger",
  altitude: "badge high",
  conditional: "badge medium",
  "event-restricted": "badge medium",
  other: "badge low",
};

export const CAA_BADGE_CLASS: Record<CaaAirspaceFeature["properties"]["severity"], string> = {
  prohibited: "badge danger",
  altitude: "badge high",
  other: "badge low",
};
