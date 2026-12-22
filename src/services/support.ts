import { decide, type Context, type Decision, type ReplyAction } from './intent'

export const remoteSupport =
  import.meta.env.MODE === 'support' || import.meta.env.VITE_SUPPORT_ROUTER === 'true'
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
  'refundProgress',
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
      if (r.action === 'order.status') result.operation = 'status'
      if (r.action === 'handoff') result.operation = 'handoff'
      if (r.action === 'product.summary' && ctx.productName) {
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

export async function resolveSupport(text: string, ctx: Context, signal: AbortSignal) {
  if (remoteSupport) return requestSupport(text, ctx, signal)
  return decide(text, ctx)
}
