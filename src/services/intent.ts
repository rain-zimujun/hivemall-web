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
  | 'refundProgress'
  | 'cancelGuide'
  | 'withdrawGuide'
  | 'addressGuide'
export type Decision = {
  text: string
  actions?: ReplyAction[]
  intent: string
  context?: string
  operation?: 'status' | 'handoff'
}
export type Context = {
  selected: boolean
  previous?: string
  productName?: string
  productIntro?: string
  productPrice?: string
}
const decision = (intent: string, text: string, ...actions: ReplyAction[]): Decision => ({
  intent,
  context: intent,
  operation: intent === 'STATUS' ? 'status' : intent === 'HANDOFF' ? 'handoff' : undefined,
  text,
  actions,
})

// 仅供未启用独立服务的离线演示。在线问答完全交由服务端路由。
// 不允许这里调用订单写接口，也不能把口头肯定当成购物助手的确认。
export function decide(raw: string, ctx: Context): Decision {
  const s = raw
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s/g, '')
    .replace(/人功客服/g, '人工客服')
  const clauses = s
    .split(/[，。！；,;!?？]|但是|其实|改成|我是想|我要的是|只想|而是|还是想/)
    .filter(Boolean)
  const tail = clauses.at(-1) || ''
  if (/^(算了|不用了|停一下|别说了|不要了)$/.test(tail)) return decision('STOP', '好的，先停在这里。')
  if (ctx.previous === 'CLARIFY_REFUND') {
    if (/^(第[一1]个|前者|怎么申请|怎么办理)$/.test(tail))
      return decide('怎么办理退款', { ...ctx, previous: undefined })
    if (/^(第[二2]个|后者)$/.test(tail)) return decide('查退款进度', { ...ctx, previous: undefined })
  }
  if (
    ctx.previous &&
    ['CLARIFY_REFUND', 'REFUND_GUIDE', 'AFTERSALE', 'REFUND_WITHDRAW'].includes(ctx.previous)
  ) {
    if (/^(那|帮我|我想)?(查一下|查询|查|看)?(进度|状态|到哪了|多久到账|钱呢)(呢|吗)?$/.test(tail))
      return decide('查退款进度', { ...ctx, previous: undefined })
    if (/^(那|我想)?(怎么|如何|在哪)?(撤回|撤销|取消)(申请)?(呢|啊|吗)?$/.test(tail))
      return decide('怎么取消退款', { ...ctx, previous: undefined })
  }
  if (ctx.previous === 'MULTI' && /^第[一二12]个$/.test(tail))
    return decide(/[一1]/.test(tail) ? '修改收货地址' : '查订单状态', { ...ctx, previous: undefined })
  const noHuman =
    /(别|不(?:用|想|需要|要|必)?|无需)(?:再|给我|帮我|找|转接?|联系|接通|找个){0,4}(人工|真人)/
  const yesHuman =
    /(转接?|联系|找|接通|要|叫)(个|一下|到|一位)?(真人|人工)|^(人工|真人)(客服|服务|坐席)?[吧啊吗呢]?$/
  const humanClause = clauses.filter((c) => /人工|真人/.test(c)).at(-1)
  if (
    humanClause &&
    yesHuman.test(humanClause) &&
    !noHuman.test(humanClause) &&
    !/别|不要|不想|不用|无需|不是|不需要|没说要|怎么|如何|哪里|为什么/.test(humanClause)
  )
    return decision('HANDOFF', '正在请求人工接管。')
  if (/停一下|停止|别说了|(?:不用|不必|别|不要|不需要|无需|不想)(?:再|帮我|给我)*查/.test(tail))
    return decision('STOP', '好的，已停下。')
  if (/(?:改|修改|换|变更)(?:收货)?地址/.test(s) && /发货|出库|订单状态/.test(s))
    return decision('MULTI', '你提到了修改地址和查询发货状态。想先看哪一项？', 'addressGuide', 'status')
  if (
    /(?:不要|不想|别|不用|不是要|没说要|不).{0,8}(?:取消|撤回|撤销).{0,4}(?:退款|退货|售后)|退款(?:申请)?(?:不要|别|不用)(?:撤回|取消|撤销)/.test(
      tail,
    )
  )
    return decision('REFUND_WITHDRAW_DENIED', '好的，不撤回退款申请。我没有更改申请或订单。')
  if (/(?:不想|不要|别|不用|没说要)(?:申请|办理)?退(?:货|款)/.test(tail))
    return decision('REFUND_DENIED', '好的，我不会申请退款或退货。')
  if (/(?:取消|撤回|撤销)(?:了|一下)?退款|退款(?:申请)?(?:怎么)?(?:撤回|取消|撤销)/.test(tail))
    return decision(
      'REFUND_WITHDRAW',
      '你问的是撤回售后申请。这里还不能办理撤回，也不会取消你的订单。',
      'handoff',
      'orders',
    )
  if (
    /(不想|不要|不能给我|别|不用|不需要|不是要|无需|不打算)(再|帮我|给我|直接|去|把订单){0,3}取消/.test(
      tail,
    )
  )
    return decision('CANCEL_DENIED', '好的，我不会取消订单。需要帮你看看订单当前状态吗？', 'status')
  if (/(退货|退款|退钱|退单|售后|退换|换货|退回)/.test(tail)) {
    if (/^(退货|退款|售后)$/.test(tail))
      return decision(
        'CLARIFY_REFUND',
        '你想了解怎么办理售后，还是想查退款进度？',
        'refundGuide',
        'refundProgress',
      )
    if (/(?:怎么办理|申请|怎么退)/.test(tail))
      return decision('REFUND_GUIDE', '当前商城还没有在线退换货或申请退款的入口。', 'orders', 'handoff')
    return decision(
      'AFTERSALE',
      '当前商城没有接入退款进度或退换货办理。订单关闭也无法证明款项到账。',
      'orders',
      'handoff',
    )
  }
  if (
    /(快递|包裹|物流|运到|送到|派送|配送|揽收|哪个城市|到哪|几天能到|什么时候到)/.test(tail) &&
    !/在哪(里)?(看|查)订单/.test(tail)
  )
    return decision(
      'TRACKING',
      '现在能查到商城是否出库，还看不到快递所在城市和预计送达时间。',
      'status',
      'handoff',
    )
  if (
    /(取消|关闭)(这笔|这个|我的|一下|下)?(订单|单子|这一单)|订单.*(取消|关闭)|取消这单|取消成功|^取消$/.test(
      tail,
    )
  ) {
    if (/成功|了没|了[吗么]|已取消/.test(tail)) return decision('STATUS', '')
    if (/(如何|怎么|在哪|哪里|可以|能不能|方法|步骤)/.test(tail))
      return decision(
        'CANCEL_GUIDE',
        '打开「我的订单」，进入对应订单详情。如果页面有「取消订单」，请核对后自行确认。',
        ctx.selected ? 'order' : 'orders',
      )
    return decision(
      'CANCEL_REQUEST',
      '请到订单详情里核对并确认取消。我没有替你操作。',
      ctx.selected ? 'order' : 'orders',
    )
  }
  if (/地址|收货人|收件人/.test(tail)) {
    return decision(
      'ADDRESS',
      '可以在个人中心管理收货地址。修改地址簿不会更改已经提交的订单。',
      'account',
      'handoff',
    )
  }
  if (
    /(去哪|在哪|哪里|如何|怎么).{0,5}(找|看|查|打开).{0,4}(订单|我的单)|订单(在|去)哪(里)?(看|查|找)|我的订单在哪|去哪查$/.test(
      tail,
    )
  )
    return decision(
      'ORDER_GUIDE',
      '在「我的订单」里可以按状态筛选，打开详情能查看每笔订单的商品和金额。',
      'orders',
    )
  if (
    /已发货|发货|出库|配货|订单(状态|进度|怎么样)|查(下|一下|一查|我的|这笔|看看)?订单|这(一)?单|支付了吗|付款了吗|^订单$/.test(
      tail,
    )
  )
    return decision('STATUS', '')
  if (/购物车|加购/.test(tail))
    return decision('CART', '打开商品详情，选好数量后点击「加入购物车」。同一件商品最多购买 5 件。', 'cart')
  if (/付款|支付|下单|结算|怎么买/.test(tail))
    return decision('BUY', '先把商品加入购物车，勾选后去结算。确认收货地址和总额，再提交订单。', 'cart')
  if (ctx.productName && /价格|多少[钱元]|介绍|这(个|件|款)|规格|商品/.test(tail))
    return decision(
      'PRODUCT',
      [ctx.productName, ctx.productIntro, ctx.productPrice].filter(Boolean).join('，') + '。',
      'product',
    )
  if (/(你好|您好|在吗|早上好|嗨|hi|hello|能做什么)/.test(tail))
    return decision(
      'HELLO',
      '你好，我是小蜂。可以帮你查订单状态、找商品入口，或说明怎么修改收货地址。',
      'status',
      'shop',
    )
  if (/谢谢|再见|不用了/.test(tail)) return decision('THANKS', '好的，需要的时候再来找我。')
  if (humanClause && noHuman.test(humanClause))
    return decision('NO_HANDOFF', '好的，继续由我来帮你。想查订单，还是了解购物流程？', 'status', 'shop')
  if (/^(第?[一二两三四五六七八九0-9]+个|就这个|就它)$/.test(tail))
    return decision('REFERENCE', '请直接点击要查询的订单，避免选错。', 'status')
  return decision(
    'CLARIFY',
    '你想查订单状态、了解取消步骤，还是咨询其他问题？',
    'status',
    'orders',
    'handoff',
  )
}

// 只在已显示的选单快照内使用序号，不从自由文本或订单号猜选单。
export function orderChoice(raw: string): number | undefined {
  const choice = /^(?:就|选|我选|我要)?第?([一二两三四1-4])个(?:吧|订单)?[。.!！]?$/.exec(
    raw.normalize('NFKC').replace(/\s/g, ''),
  )?.[1]
  if (!choice) return
  return '一二三四'.includes(choice) ? '一二三四'.indexOf(choice) : choice === '两' ? 1 : Number(choice) - 1
}
