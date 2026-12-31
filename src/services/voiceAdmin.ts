import md5 from 'blueimp-md5'

export type Mode = 'duplex' | 'pipeline'
export type KeySource = 'saved' | 'environment' | 'empty' | 'locked'
export interface VoiceConfig {
  enabled: boolean
  mode: Mode
  duplex: { model: string; voice: string }
  pipeline: { asr: string; llm: string; tts: string; voice: string }
}
export interface Settings {
  admin: string
  delegation: 'agent' | 'router'
  version: number
  config: VoiceConfig
  sources: Record<Mode, KeySource>
  environment: Record<Mode, boolean>
  can_store_keys: boolean
}
export type Keys = Partial<Record<Mode, string | null>>

export class AdminError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

async function request<T>(
  path: 'login' | 'logout' | 'config',
  method: 'GET' | 'POST' | 'PUT',
  body?: unknown,
): Promise<T> {
  const res = await fetch('/support/voice/admin/' + path, {
    method,
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'X-Voice-Admin': '1', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  })
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new AdminError(503, '未连接语音管理服务，请检查网关配置。')
  }
  const data = await res.json()
  if (!res.ok)
    throw new AdminError(res.status, typeof data?.detail === 'string' ? data.detail : '操作失败，请重试。')
  return data as T
}

export const adminAPI = {
  login: (userName: string, password: string) =>
    request('login', 'POST', { userName: userName.trim(), passwordMd5: md5(password) }),
  logout: () => request<{ revoked: boolean }>('logout', 'POST'),
  read: () => request<Settings>('config', 'GET'),
  save: (version: number, config: VoiceConfig, keys: Keys) =>
    request<Settings>('config', 'PUT', { version, config, keys }),
}

export function pendingKeys(drafts: Record<Mode, string>, remove: Record<Mode, boolean>): Keys {
  const keys: Keys = {}
  for (const mode of ['duplex', 'pipeline'] as const) {
    if (remove[mode]) keys[mode] = null
    else if (drafts[mode].trim()) keys[mode] = drafts[mode].trim()
  }
  return keys
}

export function configured(current: Settings, mode: Mode, keys: Keys): boolean {
  if (keys[mode] === null) return current.environment[mode]
  return !!keys[mode] || ['environment', 'saved'].includes(current.sources[mode])
}
