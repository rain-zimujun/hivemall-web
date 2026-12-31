export type ReplyAction =
  | 'order'
  | 'orders'
  | 'cart'
  | 'account'
  | 'handoff'
  | 'shop'
  | 'status'
  | 'product'
  | 'refundGuide'
  | 'refundPolicy'
  | 'refundProgress'
  | 'notReceived'
  | 'received'
  | 'cartQuery'
  | 'skipLookup'
  | 'tracking'
  | 'invoice'
  | 'cancelGuide'
  | 'withdrawGuide'
  | 'addressGuide'
export type Decision = {
  text: string
  actions?: ReplyAction[]
  intent: string
  context?: string
  operation?: 'status' | 'handoff' | 'cart'
  keyword?: string
}
export type Context = {
  selected: boolean
  previous?: string
  productName?: string
  productIntro?: string
  productPrice?: string
}

// 只在已显示的选单快照内使用序号，不从自由文本或订单号猜选单。
export function orderChoice(raw: string): number | undefined {
  const choice =
    /^(?:就|选|我选|我要)?第?([零一二两三四五六七八九十]|[0-9]{1,2})(?:个|项|笔)(?:吧|订单)?[。.!！]?$/.exec(
      raw.normalize('NFKC').replace(/\s/g, ''),
    )?.[1]
  if (!choice) return
  const ordinal = '零一二三四五六七八九十'.indexOf(choice.replace('两', '二'))
  // Keep out-of-range replies in the order picker so the user can retry.
  return (ordinal >= 0 ? ordinal : Number(choice)) - 1
}

export const remoteSupport =
  import.meta.env.MODE === 'support' ||
  import.meta.env.VITE_SUPPORT_ROUTER === 'true' ||
  (import.meta.env.MODE === 'api' && import.meta.env.VITE_SUPPORT_ROUTER !== 'false')
export class SupportUnavailable extends Error {}

// 只接受商城已有的按钮。服务端不能指定 URL、写接口、工具参数或要查询的订单号。
const allowed = new Set<ReplyAction>([
  'order',
  'orders',
  'cart',
  'account',
  'handoff',
  'shop',
  'status',
  'product',
  'refundGuide',
  'refundPolicy',
  'refundProgress',
  'notReceived',
  'received',
  'cartQuery',
  'skipLookup',
  'tracking',
  'invoice',
  'cancelGuide',
  'withdrawGuide',
  'addressGuide',
])
type Route = {
  project: string
  intent: string
  reply: string
  kind: 'answer' | 'clarify' | 'action' | 'fallback'
  options: ReplyAction[]
  action?: string | null
  keyword?: string | null
  context?: string | null
}

export async function requestSupport(text: string, ctx: Context, signal: AbortSignal): Promise<Decision> {
  try {
    const res = await fetch('/support/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal,
      body: JSON.stringify({ text, context: ctx.previous }),
    })
    if (!res.ok) throw new SupportUnavailable()
    const r: Route = await res.json()
    if (
      r.project !== 'hivemall' ||
      typeof r.intent !== 'string' ||
      typeof r.reply !== 'string' ||
      !r.reply.trim() ||
      !Array.isArray(r.options) ||
      (r.context != null && typeof r.context !== 'string')
    )
      throw new SupportUnavailable()
    const result: Decision = {
      intent: r.intent,
      text: r.reply,
      actions: [...new Set(r.options.filter((a) => allowed.has(a)))],
      context: r.context ?? undefined,
    }
    if (r.kind === 'action') {
      if (r.action === 'order.status' && r.intent === 'STATUS') result.operation = 'status'
      if (r.action === 'cart.view' && r.intent === 'CART_VIEW') result.operation = 'cart'
      if (
        r.action === 'product.search' &&
        r.intent === 'PRODUCT_SEARCH' &&
        typeof r.keyword === 'string' &&
        r.keyword.trim().length >= 2 &&
        r.keyword.length <= 32 &&
        text.includes(r.keyword)
      )
        result.keyword = r.keyword
      if (r.action === 'handoff' && r.intent === 'HANDOFF') result.operation = 'handoff'
      if (r.action === 'product.summary' && r.intent === 'PRODUCT' && ctx.productName) {
        result.text =
          [ctx.productName, ctx.productIntro, ctx.productPrice].filter(Boolean).join('，') + '。'
        result.actions = ['product']
      }
    }
    if (ctx.selected && (r.action === 'order.cancel_guide' || r.intent === 'CANCEL_GUIDE'))
      result.actions = ['order']
    return result
  } catch {
    throw new SupportUnavailable()
  }
}
