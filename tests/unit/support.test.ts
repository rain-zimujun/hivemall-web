import { describe, it, expect, vi, afterEach } from 'vitest'
import { redact } from '../../src/services/desk'
import { orderChoice, requestSupport, SupportUnavailable } from '../../src/services/support'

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
  it('搜索仅使用用户明确说出的商品词，不信任任意查询参数', async () => {
    const search = { ...status, intent: 'PRODUCT_SEARCH', action: 'product.search', keyword: '耳机' }
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(search))
        .mockResolvedValueOnce(Response.json({ ...search, keyword: '更换搜索内容' }))
        .mockResolvedValueOnce(Response.json({ ...search, action: 'cart.view' })),
    )
    const query = () => requestSupport('帮我搜耳机', { selected: false }, new AbortController().signal)
    expect((await query()).keyword).toBe('耳机')
    expect((await query()).keyword).toBeUndefined()
    expect((await query()).operation).toBeUndefined()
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
  it.each([
    ['ASK_ORDER', 'order.status'],
    ['STOP', 'cart.view'],
    ['NO_HANDOFF', 'handoff'],
    ['ASK_LOOKUP', 'product.summary'],
    ['STOP', 'product.search'],
  ])('意图 %s 与动作 %s 不匹配不能触发操作', async (intent, action) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ ...status, intent, action, keyword: '发货' })),
    )
    const reply = await ask()
    expect(reply.operation).toBeUndefined()
    expect(reply.keyword).toBeUndefined()
    expect(reply.text).toBe(status.reply)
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

describe('商城界面', () => {
  it('只在商品上下文里展示商品资料', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          Response.json({
            project: 'hivemall',
            intent: 'PRODUCT',
            reply: '请先选择商品。',
            kind: 'action',
            options: ['shop'],
            action: 'product.summary',
          }),
        ),
      ),
    )
    const signal = new AbortController().signal
    expect((await requestSupport('这件多少钱', { selected: false }, signal)).text).toBe('请先选择商品。')
    const item = await requestSupport(
      '这件多少钱',
      { selected: false, productName: '测试耳机', productPrice: '¥100' },
      signal,
    )
    expect(item.text).toBe('测试耳机，¥100。')
    expect(item.actions).toEqual(['product'])
  })
  it('坐席摘要遮挡长数字', () => expect(redact('订单HM1234567890 手机13800000000')).not.toMatch(/\d{7,}/))
  it('序号必须是完整表达', () => {
    expect(orderChoice('第二个')).toBe(1)
    expect(orderChoice('我选第３个。')).toBe(2)
    expect(orderChoice('第五笔')).toBe(4)
    expect(orderChoice('第10个')).toBe(9)
    expect(orderChoice('第零项')).toBe(-1)
    expect(orderChoice('第二笔，先别查')).toBeUndefined()
    expect(orderChoice('不是第一个')).toBeUndefined()
    expect(orderChoice('第一个多少钱')).toBeUndefined()
    expect(orderChoice('HM123456789')).toBeUndefined()
  })
})
