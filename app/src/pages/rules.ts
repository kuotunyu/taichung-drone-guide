// 法規懶人包(/rules)的 entry。計畫 20 把這一塊從 main.ts 的單頁 bootstrap 拆出來,
// 邏輯原樣搬移,沒有改寫。<script type="module"> 預設是 defer,執行時 DOM 已解析完成,
// 所以不需要再等 DOMContentLoaded。
import { loadFooterSources, mountShell } from "../shell.ts";
import { setHtml } from "../core/dom.ts";
import { droneRules, droneTypes } from "../data/content.ts";
import { buildRuleCards } from "../sections/ruleCards.ts";
import { renderWeightChart } from "../charts/renderers.ts";

mountShell();
loadFooterSources();

setHtml("ruleCards", buildRuleCards(droneRules));
renderWeightChart("chartWeights", droneTypes);
