import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VoiceLink } from '../../src/services/voice'

const sdk = vi.hoisted(() => ({
  open: vi.fn(),
  room: vi.fn(),
}))

vi.mock('livekit-client', () => ({
  Room: sdk.room,
  createLocalAudioTrack: sdk.open,
  Track: { Kind: { Audio: 'audio' }, Source: { Microphone: 'microphone' } },
  RoomEvent: {
    TrackSubscribed: 'subscribed',
    TrackUnsubscribed: 'unsubscribed',
    DataReceived: 'data',
    Reconnecting: 'reconnecting',
    SignalReconnecting: 'signal',
    Reconnected: 'reconnected',
    ParticipantDisconnected: 'left',
    Disconnected: 'disconnected',
  },
}))

const agent = { identity: 'support-agent' }
const rpc = { callerIdentity: agent.identity, payload: '' }
const ticket = { token: 'test', url: 'wss://test.invalid', agent: agent.identity }
const snapshot = (seq: number, waiting: boolean) => ({ type: 'state', seq, waiting, status: 'listening' })
function setup() {
  const speaker = { muted: false, pause: vi.fn(), play: vi.fn() }
  const mic = {
    stop: vi.fn(),
    mediaStreamTrack: new EventTarget(),
    mute: vi.fn(),
    unmute: vi.fn(),
  }
  const sink = {
    state: vi.fn(),
    caption: vi.fn(),
    error: vi.fn(),
    blocked: vi.fn(),
    order: vi.fn().mockResolvedValue('1'),
    lookup: vi.fn().mockResolvedValue('private'),
  }
  const room = Object.assign(new EventEmitter(), {
    connect: vi.fn(),
    disconnect: vi.fn().mockResolvedValue(undefined),
    registerRpcMethod: vi.fn(),
    localParticipant: {
      publishTrack: vi.fn(),
      performRpc: vi.fn().mockResolvedValue(JSON.stringify(snapshot(1, false))),
    },
  })
  sdk.open.mockResolvedValue(mic)
  sdk.room.mockImplementation(function () {
    return room
  })
  vi.stubGlobal('window', { isSecureContext: true })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn() } })
  vi.stubGlobal(
    'Audio',
    class {
      constructor() {
        return speaker
      }
    },
  )
  const fetch = vi.fn().mockResolvedValue(Response.json(ticket))
  vi.stubGlobal('fetch', fetch)

  const link = new VoiceLink(sink)
  const receive = (packet: unknown, from = agent) =>
    room.emit('data', new TextEncoder().encode(JSON.stringify(packet)), from, 0, 'support.voice.v1')
  return { room, link, sink, speaker, mic, fetch, receive }
}
let demo: ReturnType<typeof setup>
beforeEach(() => {
  demo = setup()
})
afterEach(() => {
  demo.link.close()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('Full-duplex call controls', () => {
  it('refuses an unexpected audio processor and releases the microphone', async () => {
    demo.fetch.mockResolvedValueOnce(Response.json({}, { status: 409 }))
    await demo.link.start('siliconflow')
    expect(JSON.parse(demo.fetch.mock.calls[0][1].body)).toEqual({ expected_provider: 'siliconflow' })
    expect(demo.room.connect).not.toHaveBeenCalled()
    expect(demo.mic.stop).toHaveBeenCalledOnce()
    expect(demo.sink.error).toHaveBeenCalledWith(expect.stringContaining('服务商已变更'))
  })
  it('never reserves a room without permission', async () => {
    sdk.open.mockRejectedValueOnce(new Error('not allowed'))
    await demo.link.start()
    expect(demo.fetch).not.toHaveBeenCalled()
    expect(demo.sink.error).toHaveBeenCalledWith(expect.stringContaining('麦克风'))
  })
  it('releases the microphone if permission arrives after hangup', async () => {
    const opening = demo.link.start()
    demo.link.close()
    await opening
    expect(demo.mic.stop).toHaveBeenCalledOnce()
    expect(demo.fetch).not.toHaveBeenCalled()
    expect(demo.sink.error).not.toHaveBeenCalled()
  })
  it.each([Response.json({}, { status: 429 }), Response.json({ ...ticket, url: 'ws://insecure.invalid' })])(
    'closes on refused or insecure tickets',
    async (response) => {
      demo.fetch.mockResolvedValueOnce(response)
      await demo.link.start()
      expect(demo.room.connect).not.toHaveBeenCalled()
      expect(demo.mic.stop).toHaveBeenCalledOnce()
      expect(demo.sink.error).toHaveBeenCalledOnce()
    },
  )
  it('only accepts captions and state from the signed-in agent, and ignores stale updates', async () => {
    const { link, receive, speaker, sink, room } = demo
    await link.start()
    receive(snapshot(5, true))
    receive(snapshot(9, false), { identity: 'stranger' })
    receive(snapshot(4, false))
    expect(speaker.muted).toBe(true)
    const note = { type: 'caption', role: 'assistant', text: '你好' }
    receive(note)
    receive(snapshot(6, false))
    receive(note, { identity: 'stranger' })
    expect(sink.caption).not.toHaveBeenCalled()
    receive(note)
    expect(sink.caption).toHaveBeenCalledWith('assistant', '你好')
    expect(speaker.muted).toBe(false)
    room.emit('left', agent)
    expect(sink.error).toHaveBeenCalledOnce()
    expect(speaker.muted).toBe(true)
  })
  it('keeps the loudspeaker muted after a missing hold acknowledgement and across reconnect', async () => {
    const { link, room, speaker, receive } = demo
    await link.start()
    const call = room.localParticipant.performRpc
    call.mockRejectedValueOnce(new Error('lost ack'))
    await expect(link.sync('hold')).rejects.toThrow('lost ack')
    receive(snapshot(3, false))
    expect(speaker.muted).toBe(true)
    room.emit('signal')
    call.mockResolvedValueOnce(JSON.stringify(snapshot(4, true)))
    room.emit('reconnected')
    expect(call).toHaveBeenLastCalledWith(expect.objectContaining({ payload: 'hold' }))
    await Promise.resolve()
    expect(speaker.muted).toBe(true)
    call.mockResolvedValueOnce(JSON.stringify(snapshot(5, false)))
    await link.sync('resume')
    expect(speaker.muted).toBe(false)
    expect(demo.fetch).toHaveBeenCalledOnce()
  })
  it('allows only the current agent to query and suppresses pending results on hold', async () => {
    const { link, room, sink, receive } = demo
    const request = { ...rpc, payload: '{"op":"cart"}' }
    await link.start()
    const [name, read] = room.registerRpcMethod.mock.calls[1]
    expect(name).toBe('support.mall')
    expect(await read({ ...request, callerIdentity: 'someone-else' })).toBe('unavailable')
    expect(sink.lookup).not.toHaveBeenCalled()
    expect(await read(request)).toBe('private')
    const pending = read(request)
    receive(snapshot(2, true))
    expect(await pending).toBe('unavailable')
    expect(await read(request)).toBe('unavailable')
    expect(sink.lookup).toHaveBeenCalledTimes(2)
  })
  it('keeps orders in the browser and discards a read after hold or hangup', async () => {
    const { link, room, sink, receive } = demo
    await link.start()
    const [name, read] = room.registerRpcMethod.mock.calls[0]
    expect(name).toEqual('support.order')
    expect(await read({ ...rpc, callerIdentity: 'other' })).toBe('unavailable')
    expect(await read({ ...rpc, payload: 'different-order' })).toBe('unavailable')
    expect(sink.order).not.toHaveBeenCalled()
    expect(await read(rpc)).toBe('1')
    const pending = read(rpc)
    receive(snapshot(2, true))
    expect(await pending).toBe('unavailable')
    expect(await read(rpc)).toBe('unavailable')
    receive(snapshot(3, false))
    const pending2 = read(rpc)
    link.close()
    expect(await pending2).toBe('unavailable')
    expect(demo.mic.stop).toHaveBeenCalledOnce()
  })
})
