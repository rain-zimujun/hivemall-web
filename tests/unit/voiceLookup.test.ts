import { describe, expect, it, vi } from 'vitest'
import { mallReader } from '../../src/services/voiceLookup'

const product = (id: number) => ({
  goodsId: id,
  goodsName: '耳机 ' + id,
  goodsIntro: '<p>轻巧</p>\n简单',
  sellingPrice: 99.9,
  goodsCoverImg: 'sensitive-url',
  goodsDetailContent: '<div>irrelevant</div>',
  cartItemId: 4321,
  goodsCount: 2,
  token: 'demo-never-return',
})

function service() {
  return {
    product: vi.fn().mockImplementation(async (id: number) => product(id)),
    search: vi.fn().mockResolvedValue({ list: Array.from({ length: 8 }, (_, i) => product(i + 1)) }),
    cart: vi.fn().mockResolvedValue([product(42), product(133), product(54), product(34)]),
    cancel: vi.fn(),
    add: vi.fn(),
  }
}
const request = (op: string, data: object = {}) => JSON.stringify({ op, ...data })

describe('Read-only voice queries', () => {
  it('exposes only short summaries and computes the total over the full cart', async () => {
    const mall = service()
    const read = mallReader(mall)
    const result = JSON.parse(await read(request('cart')))
    expect(result).toEqual({
      items: [42, 133, 54].map((id) => ({ id, name: '耳机 ' + id, price: 99.9, count: 2 })),
      quantity: 8,
      total: 799.2,
    })
    expect(await read(request('detail', { goods_id: 42 }))).toBe('unavailable')
  })
  it('checks the displayed product set separately for each call', async () => {
    const mall = service()
    const read = mallReader(mall, 8)
    const detail = request('detail', { goods_id: 1 })
    expect(await read(detail)).toBe('unavailable')
    const search = await read(request('search', { keyword: '耳机' }))
    expect(JSON.parse(search).items).toHaveLength(5)
    expect(search).not.toMatch(/token|goodsIntro|cartItemId|sensitive-url/)
    expect(mall.search).toHaveBeenCalledWith({ keyword: '耳机', pageNumber: 1 })
    expect(JSON.parse(await read(detail)).items[0]).toEqual({
      id: 1,
      name: '耳机 1',
      intro: '轻巧 简单',
      price: 99.9,
    })
    expect(await mallReader(mall)(detail)).toBe('unavailable')
    expect(await read(request('detail', { goods_id: 6 }))).toBe('unavailable')
    expect(JSON.parse(await read(request('selected'))).items[0].id).toBe(8)
    expect(await read(detail)).toBe('unavailable')
    expect(await mallReader(mall)(request('selected'))).toBe('select')
    expect(mall.product).toHaveBeenCalledTimes(2)
  })
  it('never dispatches arbitrary methods or returns exceptions or credentials', async () => {
    const mall = service()
    const read = mallReader(mall)
    for (const payload of [
      'null',
      '1',
      '{}',
      '}',
      request('order'),
      request('cancel'),
      request('add'),
      request('cart', { token: 'spoof' }),
      request('selected', { goods_id: 24 }),
      request('search', { keyword: ' ' }),
      request('search', { keyword: 'a'.repeat(49) }),
      request('search', { keyword: '耳机', url: '/override' }),
      request('detail', { goods_id: -1 }),
      request('detail', { goods_id: '1' }),
    ]) {
      expect(await read(payload)).toBe('unavailable')
    }
    for (const method of Object.values(mall)) expect(method).not.toHaveBeenCalled()
    mall.cart.mockRejectedValueOnce(new Error('do not expose this'))
    expect(await read(request('cart'))).toBe('unavailable')
  })
})
