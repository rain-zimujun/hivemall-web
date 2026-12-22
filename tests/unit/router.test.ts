import { describe, it, expect } from 'vitest'
import { decide } from '../../src/services/intent'
import { redact } from '../../src/services/desk'
const phrases = [
  ['订单在哪里看？', 'ORDER_GUIDE'],
  ['我这单发货了吗？', 'STATUS'],
  ['我这单到哪个城市了？', 'TRACKING'],
  ['怎么取消订单？', 'CANCEL_GUIDE'],
  ['帮我取消订单。', 'CANCEL_REQUEST'],
  ['我不想取消订单，我是想取消退款。', 'REFUND_WITHDRAW'],
  ['不用查了，给我转人工。', 'HANDOFF'],
  ['不要转人工，你告诉我去哪查。', 'ORDER_GUIDE'],
  ['第二个。', 'REFERENCE'],
  ['退款。', 'CLARIFY_REFUND'],
  ['我想改地址，顺便查下发货没。', 'MULTI'],
  ['嗯，对。', 'CLARIFY'],
  ['请不要给我取消订单', 'CANCEL_DENIED'],
  ['这个订单取消成功了吗', 'STATUS'],
  ['别查订单', 'STOP'],
  ['我的包裹什么时候到', 'TRACKING'],
  ['不要转人工', 'NO_HANDOFF'],
  ['不用找真人', 'NO_HANDOFF'],
  ['我不想取消，我要看发货进度', 'STATUS'],
  ['我想查退款进度', 'AFTERSALE'],
  ['收货地址在哪改', 'ADDRESS'],
  ['我该如何下单？', 'BUY'],
  ['人工', 'HANDOFF'],
  ['购物车在哪', 'CART'],
  ['不用查了', 'STOP'],
  ['转人工，不用查了', 'HANDOFF'],
  ['不要取消退款，我想看物流', 'TRACKING'],
]
describe('自助客服路由', () => {
  it.each(phrases)('%s → %s', (text, intent) =>
    expect(decide(text, { selected: false }).intent).toBe(intent),
  )
  it('订单办理只提供导航动作', () => {
    expect(decide('取消订单', { selected: false }).actions).toEqual(['orders'])
    expect(decide('取消订单', { selected: true }).actions).toEqual(['order'])
  })
  it('只在商品上下文里回答这件多少钱', () => {
    expect(decide('这件多少钱', { selected: false }).intent).toBe('CLARIFY')
    expect(
      decide('这件多少钱', { selected: false, productName: '测试耳机', productPrice: '¥100' }).text,
    ).toContain('¥100')
  })
  it('坐席摘要遮挡长数字', () => expect(redact('订单HM1234567890 手机13800000000')).not.toMatch(/\d{7,}/))
})
