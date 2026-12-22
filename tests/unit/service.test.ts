import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { createDemo } from '../../src/services/demo'
import { total, statusText, validCount } from '../../src/domain'
import { java, LoginRequired, UncertainResult, setToken } from '../../src/services/java'

beforeEach(() => setToken(''))
afterEach(() => vi.unstubAllGlobals())
it('只有同一购物车里的商品才能结算', async () => {
  const db = createDemo()
  const [line] = await db.cart()
  await expect(db.settle([line.cartItemId, line.cartItemId])).rejects.toThrow()
  await expect(db.settle([9999])).rejects.toThrow()
  await expect(db.add(line.goodsId, 1)).rejects.toThrow()
  await db.change(line.cartItemId, 3)
  expect((await db.cart())[0].goodsCount).toBe(3)
})
it('提交只移除被选中的商品，关闭后不能再支付', async () => {
  const db = createDemo()
  const [line] = await db.cart()
  const no = await db.submit([line.cartItemId], (await db.addresses())[0].addressId)
  expect((await db.cart()).length).toBe(1)
  expect((await db.order(no)).totalPrice).toBe(line.sellingPrice)
  await db.cancel(no)
  expect((await db.order(no)).orderStatus).toBe(-1)
  await expect(db.pay(no, 1)).rejects.toThrow()
})
it('出库成功可以确认收货，已支付不能', async () => {
  const db = createDemo()
  const [o1, o2] = (await db.orders(1)).list
  await db.finish(o1.orderNo)
  expect((await db.order(o1.orderNo)).orderStatus).toBe(4)
  await expect(db.finish(o2.orderNo)).rejects.toThrow()
  expect(statusText(3)).toBe('出库成功')
  expect(statusText(-9)).toBe('暂时无法确认')
})
it('单件限购及金额按分求和', async () => {
  for (const n of [-1, 0, 1.2, 6]) expect(() => validCount(n)).toThrow()
  const demoLine = (await createDemo().cart())[0]
  expect(total([{ ...demoLine, sellingPrice: 0.1, goodsCount: 3 }])).toBe(0.3)
})
it('Java 返回 HTTP 200 也要检查业务码和续签头', async () => {
  const f = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ resultCode: 200, data: { accessToken: 'first', refreshToken: 'never-copy' } }),
    )
    .mockResolvedValueOnce(
      Response.json({ resultCode: 200, data: {} }, { headers: { 'X-Access-Token': 'updated' } }),
    )
    .mockResolvedValueOnce(Response.json({ resultCode: 416, message: '未登录！' }))
  vi.stubGlobal('fetch', f)
  await java.login('13800000000', 'mock-password')
  await java.profile()
  await expect(java.cart()).rejects.toBeInstanceOf(LoginRequired)
  expect(f.mock.calls[1][1].headers.token).toBe('first')
  expect(f.mock.calls[2][1].headers.token).toBe('updated')
  expect(JSON.parse(f.mock.calls[0][1].body).passwordMd5).toMatch(/^[a-f0-9]{32}$/)
})
it('下单响应中断时绝不补发', async () => {
  const f = vi.fn().mockRejectedValue(new TypeError('network'))
  vi.stubGlobal('fetch', f)
  await expect(java.submit([11], 12)).rejects.toBeInstanceOf(UncertainResult)
  expect(f).toHaveBeenCalledTimes(1)
})
it('搜索参数由 URLSearchParams 转义', async () => {
  const f = vi.fn().mockResolvedValue(Response.json({ resultCode: 200, data: {} }))
  vi.stubGlobal('fetch', f)
  await java.search({ keyword: 'A&B + 电脑', pageNumber: 2 })
  const url = new URL(f.mock.calls[0][0], 'https://localhost')
  expect(url.pathname).toBe('/api/v1/search')
  expect(url.searchParams.get('keyword')).toBe('A&B + 电脑')
  expect(url.searchParams.get('pageNumber')).toBe('2')
})
