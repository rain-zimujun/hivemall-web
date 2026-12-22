import { describe, it, expect, vi, afterEach } from 'vitest'
import { decide, orderChoice } from '../../src/services/intent'
import { requestSupport, SupportUnavailable } from '../../src/services/support'

afterEach(() => vi.unstubAllGlobals())

describe('独立客服网关', () => {
  const status = {
    project: 'hivemall',
    intent: 'STATUS',
    reply: '请选择订单。',
    kind: 'action',
    options: [],
    action: 'order.status',
    context: 'hivemall/a1/STATUS',
  }
  const ask = () =>
    requestSupport(
      '发货了吗',
      { selected: true, productName: '不要外发', previous: 'hivemall/a1/ORDER_GUIDE' },
      new AbortController().signal,
    )
  it('只给同源接口发送文本和意图上下文', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(status))
    vi.stubGlobal('fetch', fetch)
    expect(await ask()).toMatchObject({ operation: 'status', context: 'hivemall/a1/STATUS' })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/support/route')
    expect(init.credentials).toBe('omit')
    expect(JSON.parse(init.body)).toEqual({ text: '发货了吗', context: 'hivemall/a1/ORDER_GUIDE' })
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
  })
  it('外部建议不能触发写操作、任意导航或越权查询', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          ...status,
          action: 'order.cancel',
          options: ['order', 'order', '/cancel', 'https://example.org', 'confirm', '__proto__'],
        }),
      ),
    )
    const answer = await ask()
    expect(answer.operation).toBeUndefined()
    expect(answer.actions).toEqual(['order'])
  })
  it('话术中的意图名不能单独触发转接或查单', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ ...status, kind: 'answer', intent: 'HANDOFF' })),
    )
    expect((await ask()).operation).toBeUndefined()
  })
  it('选择订单后，取消请求只给当前订单的办理入口', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ ...status, intent: 'CANCEL_REQUEST', action: 'order.cancel_guide' }),
        ),
    )
    const answer = await ask()
    expect(answer.actions).toEqual(['order'])
    expect(answer.operation).toBeUndefined()
  })
  it.each([
    Response.json({ ...status, project: 'academy' }),
    Response.json({}),
    new Response('', { status: 503 }),
  ])('拒绝串项目、格式错误和网关错误，不擅自改成本地答复', async (response) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    await expect(ask()).rejects.toBeInstanceOf(SupportUnavailable)
  })
})

describe('离线演示', () => {
  it('退款追问与改口不触发取消订单', () => {
    let previous: string | undefined
    for (const [text, intent] of [
      ['退款', 'CLARIFY_REFUND'],
      ['查进度', 'AFTERSALE'],
      ['那怎么取消', 'REFUND_WITHDRAW'],
      ['不要取消退款', 'REFUND_WITHDRAW_DENIED'],
    ]) {
      const answer = decide(text, { selected: true, previous })
      expect(answer.intent).toBe(intent)
      expect(answer.operation).toBeUndefined()
      previous = answer.context
    }
    expect(decide('查进度', { selected: false }).intent).toBe('CLARIFY')
  })
  it('序号必须是完整表达', () => {
    expect(orderChoice('第二个')).toBe(1)
    expect(orderChoice('我选第３个。')).toBe(2)
    expect(orderChoice('不是第一个')).toBeUndefined()
    expect(orderChoice('第一个多少钱')).toBeUndefined()
    expect(orderChoice('HM123456789')).toBeUndefined()
  })
})
