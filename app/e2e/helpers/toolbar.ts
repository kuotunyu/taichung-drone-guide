import type { Page } from "@playwright/test";

type ToolbarOption = string | { index: number };

async function selectToolbarOption(page: Page, selector: string, option: ToolbarOption): Promise<void> {
  const select = page.locator(selector);
  const more = page.locator(".map-toolbar__more");
  const opened = await more.evaluate((element) => (element as HTMLDetailsElement).open);
  const didOpen = !opened && !(await select.isVisible());
  if (didOpen) await page.locator(".map-toolbar__more > summary").click();
  const teaching = page.locator("#mapTeachingTools");
  const needsTeaching = selector === "#mapPointSelect" && !(await teaching.evaluate(element => (element as HTMLDetailsElement).open));
  if (needsTeaching) await teaching.locator(":scope > summary").click();
  await select.selectOption(option);
  if (needsTeaching) await teaching.locator(":scope > summary").click();
  if (didOpen) await page.locator(".map-toolbar__more > summary").click();
}

/** 透過使用者可見的「更多地圖工具」進入官方場域下拉，選完後還原選單開合狀態。 */
export async function selectToolbarZone(page: Page, value: string): Promise<void> {
  await selectToolbarOption(page, "#mapZoneSelect", value);
}

export async function selectToolbarPoint(page: Page, option: ToolbarOption): Promise<void> {
  await selectToolbarOption(page, "#mapPointSelect", option);
}
