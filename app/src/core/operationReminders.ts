import type { RiskInput } from "../types.ts";

export interface OperationReminder {
  id: string;
  title: string;
  detail: string;
  sourceUrl: string;
}

const CAA_OPERATION_RULES_URL = "https://www.caa.gov.tw/Article.aspx?a=2430&lang=1";

/**
 * 依算分時的輸入快照整理操作限制。提醒只指出要核對的規則，不推定使用者的資格、
 * 核准或例外是否適用，也不輸出許可結論。
 */
export function getOperationReminders(input: RiskInput): OperationReminder[] {
  const reminders: OperationReminder[] = [];

  if (input.isNight) {
    reminders.push({
      id: "night-operation",
      title: "夜間操作原則受限制",
      detail: "一般規則限制夜間操作；如有特定資格或核准，仍須核對適用的例外程序，本站無法代為判定。",
      sourceUrl: CAA_OPERATION_RULES_URL,
    });
  }

  if (input.nearCrowd) {
    reminders.push({
      id: "crowd-overflight",
      title: "確認是否飛越聚集人群",
      detail: "靠近人群不等於飛越群眾上空；請確認航線是否飛越聚集人群，並核對對應限制與適用程序。",
      sourceUrl: CAA_OPERATION_RULES_URL,
    });
  }

  if (Number(input.altitude ?? 0) > 60) {
    reminders.push({
      id: "altitude-reference",
      title: "核對實際飛行高度基準",
      detail:
        "法規高度以距飛行處地面或水面計算；400 呎為 121.92 公尺。120 公尺是本站教學門檻，不是法律許可範圍。",
      sourceUrl: CAA_OPERATION_RULES_URL,
    });
  }

  return reminders;
}
