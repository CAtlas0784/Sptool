import { expect, test, type Page } from '@playwright/test';

async function openSite(page: Page) {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'ผู้เล่น' }).selectOption('10001');
}

const noSidewaysScroll = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

async function openCart(page: Page) {
  const bar = page.getByRole('button', { name: /^ตะกร้า \(/ });
  if (await bar.isVisible()) await bar.click();
}

test('เสกของครบขั้นตอนแล้วเห็นในหน้าของในตัว', async ({ page }, info) => {
  await openSite(page);
  await page.getByRole('button', { name: /ID 900201$/ }).click();
  await page.getByRole('button', { name: /ID 900202$/ }).click();
  await noSidewaysScroll(page);
  await page.screenshot({ path: info.outputPath('items.png') });

  await openCart(page);
  await page.getByRole('textbox', { name: 'จำนวน MOCK วัสดุ 1', exact: true }).fill('50');
  await noSidewaysScroll(page);
  await page.screenshot({ path: info.outputPath('cart.png') });
  await page.getByRole('button', { name: 'เสก 2 รายการ' }).click();
  await expect(page.getByText('บันทึกแล้วและส่งเข้าเกมแล้ว').filter({ visible: true })).toBeVisible();
  await expect(page.getByText('0 → 50').filter({ visible: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('receipt.png') });

  const close = page.getByRole('button', { name: 'ปิดตะกร้า' });
  if (await close.isVisible()) await close.click();
  await page.getByRole('link', { name: 'ของในตัว' }).click();
  await expect(page.getByRole('row', { name: /MOCK วัสดุ 1 .*50/ })).toBeVisible();
  await noSidewaysScroll(page);
  await page.screenshot({ path: info.outputPath('inventory.png') });
});

test('เน็ตหลุดแล้วลองใหม่ได้โดยไม่เสกซ้ำ', async ({ page }, info) => {
  await openSite(page);
  await page.getByRole('button', { name: /ID 900101$/ }).click();
  await openCart(page);
  await page.getByRole('button', { name: 'เสก 1 รายการ' }).click();
  await expect(page.getByRole('button', { name: 'ลองใหม่ด้วยคำสั่งเดิม' })).toBeVisible();
  await noSidewaysScroll(page);
  await page.screenshot({ path: info.outputPath('unknown.png') });
  await page.getByRole('button', { name: 'ลองใหม่ด้วยคำสั่งเดิม' }).click();
  await expect(page.getByText('0 → 1').filter({ visible: true })).toBeVisible();
});

test('เสกได้ด้วยคีย์บอร์ดอย่างเดียว', async ({ page }) => {
  await openSite(page);
  await page.getByRole('button', { name: /ID 900201$/ }).focus();
  await page.keyboard.press('Enter');
  const bar = page.getByRole('button', { name: /^ตะกร้า \(/ });
  if (await bar.isVisible()) {
    await bar.focus();
    await page.keyboard.press('Enter');
  }
  const grant = page.getByRole('button', { name: 'เสก 1 รายการ' });
  for (let i = 0; i < 60 && !(await grant.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(page.getByText('0 → 1').filter({ visible: true })).toBeVisible();
});
