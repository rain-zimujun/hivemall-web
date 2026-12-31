import { test, expect, type Page } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/')
  const mobile = page.getByRole('navigation', { name: '移动导航' })
  if (await mobile.isVisible()) await mobile.getByText('客服', { exact: true }).click()
  else await page.getByRole('button', { name: '智能客服', exact: true }).click()
  await expect(page.getByLabel('客服消息')).toBeVisible()
}
async function send(page: Page, text: string) {
  await page.getByLabel('客服消息').fill(text)
  await page.getByLabel('客服消息').press('Enter')
}
const answer = (page: Page) => page.locator('.chat-feed .bot p').last()

test('购物车和明确商品搜索只读当前商城数据，否定与办理不会误触发', async ({ page }) => {
  await open(page)
  await send(page, '先别给我读购物车')
  await expect(answer(page)).toContainText('停在这里')
  await send(page, '我的购物车里有什么')
  await expect(answer(page)).toContainText('购物车共 2 件')
  await expect(answer(page)).toContainText('Key75')
  await send(page, '帮我搜一下耳机')
  await expect(answer(page)).toContainText('HIVE Studio Pro')
  await send(page, '帮我把耳机加入购物车')
  await expect(answer(page)).toContainText('商品详情')
  await send(page, '购物车里现在有几件')
  await expect(answer(page)).toContainText('购物车共 2 件')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
})

test('近音词先核实，改口后不沿用先前的猜测', async ({ page }) => {
  await open(page)
  await send(page, '转员工')
  await expect(answer(page)).toContainText('想找人工客服吗')
  await expect(page.locator('.desk-options')).toHaveCount(0)
  await send(page, '不是，我想问退款')
  await expect(answer(page)).toContainText('退款')
  await expect(page.locator('.desk-options')).toHaveCount(0)
})

test('真实服务连续追问与改口，清空后不延用之前的退款主题', async ({ page }) => {
  const outgoing: Record<string, unknown>[] = []
  page.on('request', (req) => {
    if (req.url().endsWith('/support/route')) outgoing.push(req.postDataJSON())
  })
  await open(page)
  await send(page, '退款')
  await expect(answer(page)).toContainText('查退款进度')
  await expect(page.getByRole('button', { name: '怎么办理退款' })).toBeVisible()
  await send(page, '查进度')
  await expect(answer(page)).toContainText('查不到退款进度')
  await send(page, '那怎么取消')
  await expect(answer(page)).toContainText('撤回售后申请')
  await send(page, '不要取消退款')
  await expect(answer(page)).toContainText('不撤回退款')
  await page.getByRole('button', { name: '新对话' }).click()
  await send(page, '查进度')
  await expect(answer(page)).toContainText('你想查订单状态')
  expect(outgoing.length).toBe(5)
  expect(outgoing[0]).toEqual({ text: '退款' })
  expect(outgoing[1].context).toMatch(/^hivemall\/[a-z0-9]+\/CLARIFY_REFUND$/)
  expect(outgoing.at(-1)).toEqual({ text: '查进度' })
})

test('只在显示的选项内解析序号，查单留在商城，不能替用户办理取消', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 810 })
  const sent: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/support/route')) sent.push(r.postData() || '')
  })
  await open(page)
  await send(page, '退款')
  await page.getByRole('button', { name: '查退款进度', exact: true }).click()
  await expect(answer(page)).toContainText('查不到退款进度')
  await send(page, '别给我转人工我想查订单')
  await expect(page.locator('.choices button')).toHaveCount(3)
  await send(page, '第四个')
  await expect(answer(page)).toContainText('没有这个选项')
  await send(page, '第二个')
  await expect(answer(page)).toContainText('已支付')
  await expect(page.locator('.support-panel .context')).toContainText('5038')
  const before = await page.locator('.chat-feed .bot p').count()
  await send(page, '查进度')
  await expect(page.locator('.chat-feed .bot p')).toHaveCount(before + 1)
  await expect(answer(page)).toContainText('已支付')
  await send(page, '帮我取消订单')
  await expect(answer(page)).toContainText('没有替你操作')
  await page.getByRole('button', { name: '查看这笔订单' }).click()
  await expect(page.locator('.order-focus')).toContainText('已支付')
  expect(sent.join('')).not.toContain('HM260819105038')
  expect(sent.join('')).not.toContain('5038')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})

test('澄清选项、否定转接、实际转接和退出接管', async ({ page }) => {
  await open(page)
  await send(page, '我想改地址，顺便查下发货没')
  await expect(answer(page)).toContainText('想先看哪一项')
  await send(page, '第一个')
  await expect(answer(page)).toContainText('地址簿')
  await send(page, '不要转人工')
  await expect(answer(page)).toContainText('不转人工')
  await expect(page.locator('.desk-options')).toHaveCount(0)
  await send(page, '不用查了转人工')
  await expect(page.locator('.desk-options')).toBeVisible()
  await page.getByRole('button', { name: '结束接管' }).click()
  await send(page, '查进度')
  await expect(answer(page)).toContainText('你想查订单状态')
})

test('旧回复晚到不能接管新会话，服务失败时不猜答案', async ({ page }) => {
  await open(page)
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/support/route', async (route) => {
    if (route.request().postDataJSON().text === '转人工') {
      const upstream = await route.fetch()
      await gate
      await route.fulfill({ response: upstream }).catch(() => {})
    } else await route.continue()
  })
  const pending = page.waitForRequest('**/support/route')
  await send(page, '转人工')
  await pending
  await page.getByRole('button', { name: '新对话' }).click()
  await send(page, '退款')
  await expect(answer(page)).toContainText('查退款进度')
  release()
  await send(page, '第二个')
  await expect(answer(page)).toContainText('查不到退款进度')
  await expect(page.locator('.desk-options')).toHaveCount(0)
  await page.route('**/support/route', (r) => r.fulfill({ status: 503 }))
  await send(page, '帮我取消订单')
  await expect(answer(page)).toContainText('暂时连不上')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
})
