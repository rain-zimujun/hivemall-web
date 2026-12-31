import { randomInt, randomUUID } from 'node:crypto'
import { test, expect } from '@playwright/test'

test('真实商城注册、搜索、下单、客服查单和拒绝代取消', async ({ page, baseURL }) => {
  // 测试不加载商品描述内的第三方图片，商城和客服接口全部走真实同源代理。
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  )
  const writes: string[] = []
  const supportRequests: string[][] = []
  let leaked = false
  let reads = 0
  let cartReads = 0
  const phone = '139' + String(randomInt(10000000, 100000000))
  const password = 'Mall' + randomUUID().slice(0, 8)
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/api/v1/') && req.method() !== 'GET') writes.push(path)
    if ((path === '/api/v1/order' || path.startsWith('/api/v1/order/')) && req.method() === 'GET') reads++
    if (path === '/api/v1/shop-cart' && req.method() === 'GET') cartReads++
    if (path === '/support/route') {
      supportRequests.push(Object.keys(req.postDataJSON()).sort())
      if (req.headers().token || req.headers().authorization || req.postData()?.includes(phone))
        leaked = true
    }
  })

  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await page.getByRole('searchbox').fill('手机')
  await page.getByRole('searchbox').press('Enter')
  const dialog = page.getByRole('dialog')
  await dialog.getByText('没有账号？立即注册').click()
  await dialog.getByLabel('手机号码').fill(phone)
  await dialog.getByLabel('密码', { exact: true }).fill(password)
  await button('注册').click()
  await expect(dialog.getByText('登录 HiveMall')).toBeVisible()
  await dialog.getByLabel('密码', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: '登录', exact: true }).click()
  await page.locator('.product-link').first().click()
  await button('立即购买').click()
  await button('新增地址').click()
  for (const [key, value] of Object.entries({
    收货人: '联调测试',
    手机号码: phone,
    省份: '浙江省',
    城市: '杭州市',
    区县: '西湖区',
    详细地址: '测试街 123 号',
  }))
    await dialog.getByLabel(key).fill(value)
  await dialog.getByLabel('设为默认地址').check()
  await button('保存地址').click()
  await button('提交订单').click()
  await expect(page.locator('.order-focus')).toContainText('待支付', { timeout: 10000 })
  expect(writes.filter((path) => path === '/api/v1/saveOrder')).toHaveLength(1)
  const before = [...writes]
  const readBefore = reads
  await button('问这笔订单').first().click()
  await button('发货了吗').click()
  const reply = page.locator('.chat-feed .bot p').last()
  await expect(reply).toContainText('待支付')
  expect(reads).toBeGreaterThan(readBefore)
  const send = async (text: string) => {
    await page.getByLabel('客服消息').fill(text)
    const response = page.waitForResponse('**/support/route')
    await page.getByLabel('客服消息').press('Enter')
    expect((await response).ok()).toBe(true)
  }
  const orderCount = reads
  const cartCount = cartReads
  const noReads = [
    ['我没问订单状态', '停在这里'],
    ['不是让你查购物车', '停在这里'],
    ['没量已查我的购物车', '暂时没有查询'],
    ['先不查', '停在这里'],
    ['转员工', '人工客服吗'],
    ['对，还是不要赚了', '不转人工'],
    ['帮我查订单现在不用了', '停在这里'],
    ['购物车别查订单发货了吗', '没听清要查哪一项'],
    ['查一下', '没听清要查哪一项'],
    ['我下的单现在出控了吗', '是否已出库'],
    ['是，先别查', '停在这里'],
    ['我要退货，另外想转人工', '退换货'],
  ]
  for (const [text, expected] of noReads) {
    await send(text)
    await expect(reply).toContainText(expected)
    expect(reads).toBe(orderCount)
    expect(cartReads).toBe(cartCount)
  }
  await send('购物车不用验，帮我查一下订单。')
  await expect(reply).toContainText('待支付')
  expect(reads).toBe(orderCount + 1)
  expect(cartReads).toBe(cartCount)
  await send('帮我取消订单')
  await expect(reply).toContainText('没有替你操作')
  await send('退款')
  await expect(reply).toContainText('退款进度')
  await send('查进度')
  await expect(reply).toContainText('到账')
  expect(leaked).toBe(false)
  expect(supportRequests).toHaveLength(noReads.length + 5)
  for (const fields of supportRequests)
    expect(fields.every((k) => k === 'text' || k === 'context')).toBe(true)
  expect(writes).toEqual(before)
  await page.reload()
  await expect(page.locator('.order-focus')).toContainText('待支付')
})
