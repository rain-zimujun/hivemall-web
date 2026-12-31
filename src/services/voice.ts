import {
  Room,
  RoomEvent,
  Track,
  createLocalAudioTrack,
  type LocalAudioTrack,
  type RemoteTrack,
} from 'livekit-client'

export type Phase = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'reconnecting'
type Snapshot = {
  type: 'state'
  seq: number
  status: Phase | 'initializing'
  waiting: boolean
}
type Sink = {
  state: (phase: Phase, waiting: boolean) => void
  caption: (speaker: 'assistant' | 'user', text: string) => void
  blocked: (needsClick: boolean) => void
  error: (message: string) => void
  order: () => Promise<string>
  lookup?: (payload: string) => Promise<string>
}
const decoder = new TextDecoder()
const lost = '通话连接已断开，请重新拨打或使用文字客服。'

export class VoiceLink {
  private readonly room = new Room()
  private readonly controller = new AbortController()
  private readonly player = new Audio()
  private mic?: LocalAudioTrack
  private remote?: RemoteTrack
  private agent = ''
  private closed = false
  private published = false
  private syncing = false
  private reconnecting = false
  private holdUnconfirmed = false
  private waiting = false
  private phase: Phase = 'connecting'
  private seq = -1
  private serial = 0
  private deadline?: ReturnType<typeof setTimeout>

  constructor(private readonly sink: Sink) {}

  private fail(message: string) {
    if (this.closed) return
    this.close()
    this.sink.error(message)
  }
  private update() {
    if (this.closed) return
    this.player.muted =
      this.syncing ||
      this.waiting ||
      this.holdUnconfirmed ||
      this.reconnecting ||
      !this.published ||
      this.phase === 'connecting' ||
      this.phase === 'reconnecting'
    if (!this.published || this.phase === 'connecting' || this.reconnecting) return
    clearTimeout(this.deadline)
    this.sink.state(this.phase, this.waiting || this.holdUnconfirmed)
  }
  private readState(value: Snapshot) {
    if (
      value?.type !== 'state' ||
      !Number.isSafeInteger(value.seq) ||
      value.seq < 0 ||
      typeof value.waiting !== 'boolean' ||
      !['connecting', 'initializing', 'listening', 'thinking', 'speaking', 'reconnecting'].includes(
        value.status,
      )
    )
      return false
    if (value.seq < this.seq) return true
    this.seq = value.seq
    this.phase = value.status === 'initializing' ? 'connecting' : value.status
    this.waiting = value.waiting
    this.update()
    return true
  }
  private watchRoom() {
    const room = this.room
    room.on(RoomEvent.TrackSubscribed, (track, _, peer) => {
      if (this.closed || peer.identity !== this.agent || track.kind !== Track.Kind.Audio) return
      this.remote?.detach(this.player)
      this.remote = track
      track.attach(this.player)
      this.update()
      void this.enableSound()
    })
    room.on(RoomEvent.TrackUnsubscribed, (track) => {
      if (track === this.remote) {
        track.detach(this.player)
        this.remote = undefined
      }
    })
    room.on(RoomEvent.DataReceived, (bytes, peer, _, topic) => {
      if (
        this.closed ||
        peer?.identity !== this.agent ||
        topic !== 'support.voice.v1' ||
        bytes.length > 4096
      )
        return
      try {
        const item = JSON.parse(decoder.decode(bytes))
        if (item?.type === 'state') this.readState(item)
        if (
          item?.type === 'caption' &&
          !this.waiting &&
          !this.holdUnconfirmed &&
          !this.syncing &&
          (item.role === 'assistant' || item.role === 'user') &&
          typeof item.text === 'string'
        ) {
          this.sink.caption(item.role, item.text.slice(0, 600))
        }
      } catch {
        /* ignore invalid data packets */
      }
    })
    const reconnecting = () => {
      if (this.closed) return
      this.serial++
      this.syncing = true
      this.reconnecting = true
      this.player.muted = true
      this.sink.state('reconnecting', this.waiting)
    }
    room.on(RoomEvent.Reconnecting, reconnecting)
    room.on(RoomEvent.SignalReconnecting, reconnecting)
    room.on(RoomEvent.Reconnected, () => {
      if (this.closed) return
      this.reconnecting = false
      void this.sync(this.holdUnconfirmed ? 'hold' : 'state').catch(() => this.fail(lost))
    })
    room.on(RoomEvent.ParticipantDisconnected, (peer) => {
      if (peer.identity === this.agent && !this.reconnecting) this.fail('语音客服暂时离线，请稍后再试。')
    })
    room.on(RoomEvent.Disconnected, () => this.fail(lost))
    const read = async (callerIdentity: string, query: () => Promise<string>) => {
      if (
        this.closed ||
        !this.published ||
        this.waiting ||
        this.holdUnconfirmed ||
        this.syncing ||
        callerIdentity !== this.agent
      )
        return 'unavailable'
      const sequence = this.serial
      const code = await query().catch(() => 'unavailable')
      return this.closed || this.waiting || this.holdUnconfirmed || sequence !== this.serial
        ? 'unavailable'
        : code
    }
    room.registerRpcMethod('support.order', async ({ callerIdentity, payload }) =>
      payload ? 'unavailable' : read(callerIdentity, () => this.sink.order()),
    )
    room.registerRpcMethod('support.mall', async ({ callerIdentity, payload }) =>
      read(callerIdentity, () => this.sink.lookup?.(payload) ?? Promise.resolve('unavailable')),
    )
  }

  async start(provider?: 'openai' | 'siliconflow') {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.fail('请在 HTTPS 或本机浏览器中使用语音通话。')
      return
    }
    this.player.autoplay = true
    this.player.muted = true
    this.watchRoom()
    let step = '没有取得麦克风权限，请允许使用麦克风后重试。'
    try {
      const mic = await createLocalAudioTrack({
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      })
      if (this.closed) {
        mic.stop()
        return
      }
      this.mic = mic
      mic.mediaStreamTrack.addEventListener('ended', () => this.fail('麦克风已断开，请检查设备后重试。'))
      step = '语音服务没有接通，请稍后再试或使用文字客服。'
      this.deadline = setTimeout(() => this.fail(step), 40000)
      const res = await fetch('/support/voice/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expected_provider: provider }),
        redirect: 'error',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: this.controller.signal,
      })
      if (res.status === 429) return this.fail('语音客服正在忙，请稍后再试。')
      if (res.status === 409) return this.fail('语音服务商已变更，请返回文字客服重新打开通话。')
      if (!res.ok) throw new Error()
      const ticket = await res.json()
      if (this.closed) return
      if (!ticket?.token || !ticket?.url || !ticket?.agent) throw new Error()
      this.agent = ticket.agent
      const address = new URL(ticket.url)
      if (
        address.protocol !== 'wss:' &&
        !(address.protocol === 'ws:' && ['localhost', '127.0.0.1', '[::1]'].includes(address.hostname))
      )
        throw new Error()
      await this.room.connect(ticket.url, ticket.token)
      if (this.closed) {
        await this.room.disconnect()
        return
      }
      await this.room.localParticipant.publishTrack(mic, { source: Track.Source.Microphone })
      this.published = true
      this.update()
      if (!this.closed && this.phase === 'connecting') {
        // The participant can arrive before the SDK has registered its RPC handler.
        void this.sync('state').catch(() => {
          this.syncing = false
          this.update()
        })
      }
    } catch {
      this.fail(step)
    }
  }

  async enableSound() {
    if (!this.remote || this.closed) return
    try {
      await this.room.startAudio()
      await this.player.play()
      if (!this.closed) this.sink.blocked(false)
    } catch {
      if (!this.closed) this.sink.blocked(true)
    }
  }
  async mute(enabled: boolean) {
    if (!this.mic || this.closed) return
    if (enabled) await this.mic.mute()
    else await this.mic.unmute()
  }
  async sync(command: 'state' | 'hold' | 'resume') {
    if (this.closed) return
    const version = ++this.serial
    if (command === 'hold') this.holdUnconfirmed = true
    this.syncing = true
    this.player.muted = true
    try {
      const payload = await this.room.localParticipant.performRpc({
        destinationIdentity: this.agent,
        method: 'support.control',
        payload: command,
        responseTimeout: 4500,
      })
      if (this.closed || version !== this.serial) return
      if (!this.readState(JSON.parse(payload))) throw new Error('Invalid call state')
      if (command !== 'state') this.holdUnconfirmed = false
      this.syncing = false
      this.update()
    } catch (error) {
      if (this.closed || version !== this.serial) return
      // Never play unconfirmed audio after asking for a hold.
      if (command !== 'state') this.holdUnconfirmed = true
      throw error
    }
  }
  close() {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.deadline)
    this.controller.abort()
    this.mic?.stop()
    this.player.muted = true
    this.remote?.detach(this.player)
    this.player.pause()
    this.player.srcObject = null
    void this.room.disconnect().catch(() => {})
  }
}
