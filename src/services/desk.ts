export type ChatLine = { from: 'user' | 'bot' | 'staff' | 'system'; text: string }
export type DeskEvent =
  | { type: 'hello'; seat: string }
  | { type: 'history'; seat: string; lines: ChatLine[] }
  | { type: 'claim' | 'joined' | 'busy' | 'leave'; seat: string }
  | { type: 'message'; seat: string; from: 'user' | 'staff'; text: string }
  | { type: 'end' }
export type DeskLink = { send: (event: DeskEvent) => void; close: () => void }
// 只供本地演示。消息在两个同源标签页间直接传递，不保存客服记录。
export function link(id: string, receive: (e: DeskEvent) => void): DeskLink {
  const channel = new BroadcastChannel('hive-local-desk-' + id)
  channel.onmessage = (e) => receive(e.data)
  return { send: (e) => channel.postMessage(e), close: () => channel.close() }
}
export function redact(text: string) {
  return text.replace(/\bHM\d{8,}\b/gi, '[订单号]').replace(/\d{7,}/g, '[已隐藏]')
}
