import type { CartItem, MallService, Product } from '../domain'

type Reads = Pick<MallService, 'cart' | 'search' | 'product'>
const plain = (value: string, size: number) =>
  value
    .replace(/<[^>]*>/g, '')
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim()
    .slice(0, size)
const summary = (item: Product | CartItem) => ({
  id: item.goodsId,
  name: plain(item.goodsName, 100),
  price: item.sellingPrice,
})

// One reader per call. No dispatch by method name, no caller-provided user or order ID.
export function mallReader(mall: Reads, selected?: number) {
  const shown = new Set<number>()
  return async (payload: string): Promise<string> => {
    if (!payload || payload.length > 300) return 'unavailable'
    try {
      const request: unknown = JSON.parse(payload)
      if (!request || typeof request !== 'object' || !('op' in request)) return 'unavailable'
      const size = Object.keys(request).length
      if (request.op === 'cart' && size === 1) {
        const items = await mall.cart()
        const quantity = items.reduce((count, item) => count + item.goodsCount, 0)
        const cents = items.reduce(
          (n, item) => n + Math.round(item.sellingPrice * 100) * item.goodsCount,
          0,
        )
        return JSON.stringify({
          items: items.slice(0, 3).map((item) => ({ ...summary(item), count: item.goodsCount })),
          quantity,
          total: cents / 100,
        })
      }
      if (request.op === 'search' && size === 2 && 'keyword' in request) {
        const keyword = request.keyword
        if (
          typeof keyword !== 'string' ||
          !keyword.trim() ||
          keyword.length > 48 ||
          /\p{Cc}/u.test(keyword)
        )
          return 'unavailable'
        const { list } = await mall.search({ keyword: keyword.trim(), pageNumber: 1 })
        const items = list.slice(0, 5).map(summary)
        shown.clear()
        for (const item of items) shown.add(item.id)
        return JSON.stringify({ items })
      }
      let id: number
      if (request.op === 'selected' && size === 1) {
        if (!selected) return 'select'
        id = selected
      } else if (request.op === 'detail' && size === 2 && 'goods_id' in request) {
        const value = request.goods_id
        if (typeof value !== 'number' || !Number.isSafeInteger(value) || !shown.has(value))
          return 'unavailable'
        id = value
      } else return 'unavailable'
      const product = await mall.product(id)
      if (product.goodsId !== id) return 'unavailable'
      if (request.op === 'selected') {
        shown.clear()
        shown.add(id)
      }
      return JSON.stringify({
        items: [{ ...summary(product), intro: plain(product.goodsIntro ?? '', 180) }],
      })
    } catch {
      return 'unavailable'
    }
  }
}
