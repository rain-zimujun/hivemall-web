import { afterEach, describe, expect, it, vi } from 'vitest'
import { adminAPI, AdminError, configured, pendingKeys, type Settings } from '../../src/services/voiceAdmin'

afterEach(() => vi.unstubAllGlobals())

describe('Voice admin', () => {
  const saved: Settings = {
    version: 4,
    admin: 'admin',
    delegation: 'agent',
    sources: { duplex: 'saved', pipeline: 'empty' },
    can_store_keys: true,
    environment: { duplex: false, pipeline: false },
    config: {
      enabled: true,
      mode: 'duplex',
      duplex: { model: 'gpt-live-1', voice: 'marin' },
      pipeline: { asr: 'asr', llm: 'chat', tts: 'tts', voice: 'anna' },
    },
  }
  it('preserves blank inputs and treats removal separately for each provider', () => {
    const remove = { duplex: false, pipeline: false }
    const keys = pendingKeys({ duplex: '', pipeline: '  example-service-key  ' }, remove)
    expect(keys).toEqual({ pipeline: 'example-service-key' })
    expect(configured(saved, 'duplex', keys)).toBe(true)
    expect(configured(saved, 'pipeline', keys)).toBe(true)
    expect(configured(saved, 'pipeline', {})).toBe(false)
    const cleared = pendingKeys({ duplex: 'unused', pipeline: '' }, { ...remove, duplex: true })
    expect(cleared).toEqual({ duplex: null })
    expect(configured(saved, 'duplex', cleared)).toBe(false)
    expect(
      configured({ ...saved, environment: { duplex: true, pipeline: false } }, 'duplex', cleared),
    ).toBe(true)
    expect(configured({ ...saved, sources: { duplex: 'locked', pipeline: 'empty' } }, 'duplex', {})).toBe(
      false,
    )
  })
  it('uses a separate admin session and the existing mall password format', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ admin: 'admin' }))
    vi.stubGlobal('fetch', fetch)
    await adminAPI.login(' admin ', 'test-password')
    expect(fetch.mock.calls[0][0]).toBe('/support/voice/admin/login')
    const opts = fetch.mock.calls[0][1]
    expect(opts).toMatchObject({
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'error',
      headers: { 'X-Voice-Admin': '1' },
    })
    expect(opts.body).not.toContain('test-password')
    expect(JSON.parse(opts.body)).toEqual({
      userName: 'admin',
      passwordMd5: expect.stringMatching(/^[a-f0-9]{32}$/),
    })
  })
  it('sends only version, config and key changes on save', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(saved))
    vi.stubGlobal('fetch', fetch)
    await adminAPI.save(saved.version, saved.config, {})
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ version: 4, config: saved.config, keys: {} })
  })
  it('reports a conflict without resubmitting stale edits', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ detail: '重新加载' }, { status: 409 }))
    vi.stubGlobal('fetch', fetch)
    await expect(adminAPI.save(2, saved.config, {})).rejects.toMatchObject({
      status: 409,
      message: '重新加载',
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('handles an unconfigured proxy without showing a raw server error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>internal message</html>')))
    await expect(adminAPI.read()).rejects.toThrow(AdminError)
  })
})
