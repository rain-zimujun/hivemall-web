import { test, expect } from '@playwright/test'
const host = 'http://127.0.0.1:5188'
test('接口模式按 Java 契约登录、续签、搜索、选单和下单，兼容异步写入', async ({ page }) => {
  const product = {
    goodsId: 77,
    goodsName: '接口测试手机',
    sellingPrice: 1988,
    goodsCoverImg: '/hive.svg',
    goodsIntro: '接口联调示例',
  }
  const line = { ...product, cartItemId: 29, goodsCount: 1 }
  const no = '20261222111111111111'
  let saved = 0,
    read = 0,
    added = false
  const tokens: string[] = []
  const requests: string[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.replace('/api/v1', '')
    requests.push(path)
    const finish = (data: unknown, headers: Record<string, string> = {}) =>
      route.fulfill({ json: { resultCode: 200, message: 'SUCCESS', data }, headers })
    if (path === '/index-infos')
      return finish({ newGoodses: [], hotGoodses: [product], recommendGoodses: [product] })
    if (path === '/categories')
      return finish([
        {
          categoryId: 2,
          categoryName: '手机',
          secondLevelCategoryVOS: [
            {
              categoryId: 3,
              categoryName: '手机数码',
              thirdLevelCategoryVOS: [{ categoryId: 7, categoryName: '智能手机' }],
            },
          ],
        },
      ])
    if (path === '/user/login') {
      const body = request.postDataJSON()
      expect(body.loginName).toBe('13800000000')
      expect(body.passwordMd5).toMatch(/^[0-9a-f]{32}$/)
      return finish({ accessToken: 'initial', refreshToken: 'cookie-only' })
    }
    if (path === '/user/info')
      return finish({ nickName: '接口用户', loginName: '13800000000' }, { 'X-Access-Token': 'renewed' })
    tokens.push(request.headers().token)
    if (path === '/search') {
      expect(url.searchParams.get('keyword')).toBe('手机')
      return finish({ list: [product], totalCount: 1, totalPage: 1 })
    }
    if (path === '/goods/detail/77')
      return finish({
        ...product,
        goodsDetailContent: '<p>联调测试</p><img src="foo" onerror="window.failure=true">',
      })
    if (path === '/shop-cart') {
      if (request.method() === 'POST') {
        expect(request.postDataJSON()).toEqual({ goodsId: 77, goodsCount: 1 })
        added = true
        return finish(null)
      }
      return finish(added ? [line] : [])
    }
    if (path === '/shop-cart/settle') {
      expect(url.searchParams.get('cartItemIds')).toBe('29')
      return finish([line])
    }
    if (path === '/address')
      return finish([
        {
          addressId: 12,
          userName: '示例',
          userPhone: '13800000000',
          defaultFlag: 1,
          detailAddress: '演示地址',
        },
      ])
    if (path === '/saveOrder') {
      expect(request.postDataJSON()).toEqual({ cartItemIds: [29], addressId: 12 })
      saved++
      added = false
      return finish(no)
    }
    if (path === '/order/' + no) {
      if (++read === 1) return route.fulfill({ json: { resultCode: 500, message: '订单不存在' } })
      return finish({
        orderNo: no,
        orderStatus: 0,
        totalPrice: 1988,
        createTime: '2026-12-22',
        newBeeMallOrderItemVOS: [line],
      })
    }
    return route.abort()
  })
  await page.goto(host)
  await expect(page.locator('h1')).toHaveText('接口测试手机')
  await page.getByRole('searchbox').fill('手机')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByLabel('手机号码').fill('13800000000')
  await page.getByLabel('密码', { exact: true }).fill('example')
  await page.getByRole('dialog').getByRole('button', { name: '登录', exact: true }).click()
  await page.locator('.product-link').first().click()
  await expect(page.locator('.description')).toContainText('联调测试')
  await expect(page.locator('.description img')).toHaveCount(0)
  await page.getByText('立即购买').click()
  await page.getByText('提交订单').click()
  await expect(page.locator('.order-focus')).toContainText('待支付')
  expect(saved).toBe(1)
  expect(read).toBe(2)
  expect(tokens.every((t) => t === 'renewed')).toBe(true)
  await expect(page.getByRole('button', { name: '模拟支付' })).toHaveCount(0)
  expect(requests).not.toContain('/paySuccess')
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('cookie-only')
})
test('后端故障不静默切换到示例商城', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.fulfill({ status: 502, body: 'unavailable' }))
  await page.goto(host)
  await expect(page.getByText(/无法连接 HiveMall/)).toBeVisible()
  await expect(page.locator('.product')).toHaveCount(0)
})
