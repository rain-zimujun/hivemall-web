import { expect, test } from '@playwright/test'

const config = {
  enabled: true,
  mode: 'duplex',
  duplex: { model: 'gpt-live-1.1', voice: 'marin' },
  pipeline: {
    asr: 'FunAudioLLM/SenseVoiceSmall',
    llm: 'Qwen/Qwen3-8B',
    tts: 'FunAudioLLM/CosyVoice2-0.5B',
    voice: 'claire',
  },
}
const snapshot = {
  admin: 'admin',
  delegation: 'agent',
  config,
  version: 3,
  sources: { duplex: 'saved', pipeline: 'empty' },
  can_store_keys: true,
  environment: { duplex: false, pipeline: false },
}
test('管理页阻止覆盖新版本，并能在小屏上重新加载', async ({ page }) => {
  let writes = 0
  let reads = 0
  await page.setViewportSize({ width: 320, height: 660 })
  await page.route('**/support/voice/admin/config', async (route) => {
    const r = route.request()
    expect(r.headers()['x-voice-admin']).toBe('1')
    if (r.method() === 'GET') {
      reads++
      await route.fulfill({ json: { ...snapshot, version: 2 + reads } })
    } else {
      writes++
      expect(r.postDataJSON()).toMatchObject({
        version: 3,
        keys: { pipeline: 'example-api-credential' },
        config: { mode: 'pipeline' },
      })
      await route.fulfill({ status: 409, json: { detail: '配置已更新，请重新加载' } })
    }
  })
  await page.goto('/#/admin')
  await expect(page.locator('.va-body')).toBeVisible()
  await expect(page.locator('.support-fab')).toHaveCount(0)
  await expect(page.getByLabel('任务委派')).toHaveValue('商城购物智能体 · 只读')
  await expect(page.getByLabel('任务委派')).not.toBeEditable()
  await expect(page.getByLabel('后台推理模型')).toHaveCount(0)
  await page.getByText('分段语音', { exact: true }).click()
  const save = page.getByRole('button', { name: '保存设置' })
  await expect(save).toBeDisabled()
  await page.getByLabel('硅基流动 API 密钥').fill('example-api-credential')
  await expect(save).toBeInViewport()
  await save.click()
  await expect(page.getByRole('alert')).toContainText('重新加载')
  await expect(save).toBeDisabled()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: '重新加载' }).click()
  await expect(page.getByLabel('实时全双工', { exact: true })).toBeChecked()
  await expect(page.getByLabel('OpenAI API 密钥')).toHaveValue('')
  expect([reads, writes]).toEqual([2, 1])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
test('移除已保存的密钥时必须先关停服务或设置替代密钥', async ({ page }) => {
  await page.route('**/support/voice/admin/config', (r) => r.fulfill({ json: snapshot }))
  await page.goto('/#/admin/voice')
  const save = page.getByRole('button', { name: '保存设置' })
  await page.getByRole('button', { name: '移除密钥' }).click()
  await expect(save).toBeDisabled()
  await page.getByRole('switch').click()
  await expect(save).toBeEnabled()
  await page.getByRole('button', { name: '撤销更改' }).click()
  await expect(page.getByRole('switch')).toBeChecked()
  await expect(save).toBeDisabled()
  await expect(page.getByRole('button', { name: '移除密钥' })).toBeVisible()
  await page
    .getByRole('link', { name: '前往商城' })
    .getAttribute('href')
    .then((href) => expect(href).toMatch(/#\/$/))
})
