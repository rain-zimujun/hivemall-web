// Local-only cross-repository test. Pass a synthetic, speech-like WAV file for real VAD.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

const base = 'http://127.0.0.1:' + Number(process.env.WEB_PORT || 15817)
const api = 'http://127.0.0.1:' + Number(process.env.VOICE_TEST_PORT || 15815)
const audio = fs.readFileSync(process.env.VOICE_TEST_WAV).toString('base64')
const out = process.env.VOICE_TEST_OUTPUT
if (out) fs.mkdirSync(out, { recursive: true })
const long = process.argv.includes('--soak')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const fixture = async () => {
  const response = await fetch(api + '/stats')
  assert.equal(response.headers.get('x-voice-fixture'), 'local-only')
  return response.json()
}
const until = async (fn, ms = 16000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await fn()) return
    await sleep(120)
  }
  throw new Error('Timed out waiting for local fixture')
}
const request = async (url, data) => {
  const response = await fetch(api + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  assert.ok(response.ok)
}
const guard = await fetch(base + '/support/voice/status', { headers: { 'X-Voice-Client': '1' } })
assert.equal(guard.headers.get('x-voice-fixture'), 'local-only', 'Use only the local test gateway')
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
  headless: true,
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--disable-background-timer-throttling',
  ],
})
const admin = await browser.newPage({ viewport: { width: 1366, height: 880 } })
const visitor = await browser.newPage({ viewport: { width: 390, height: 844 } })
let tickets = 0
const errors = []
for (const p of [admin, visitor]) {
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(18000)
}
const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
const settings = async () =>
  admin.evaluate(async () => {
    const response = await fetch('/support/voice/admin/config', { headers: { 'X-Voice-Admin': '1' } })
    return response.json()
  })
const screenshot = async (p, name) => {
  if (out) await p.screenshot({ path: path.join(out, name + '.png'), fullPage: true })
}
let start = Date.now()
const report = (event, info = {}) => {
  const entry = JSON.stringify({ elapsed: +((Date.now() - start) / 1000).toFixed(2), event, ...info })
  console.log(entry)
  if (out) fs.appendFileSync(path.join(out, long ? 'switch-soak.jsonl' : 'switch.jsonl'), entry + '\n')
}
const save = async () => {
  const response = admin.waitForResponse(
    (r) => r.url().endsWith('/admin/config') && r.request().method() === 'PUT',
  )
  await button(admin, '保存设置').click()
  const result = await response
  assert.ok(result.ok(), 'Config save returned ' + result.status())
  const raw = await result.text()
  assert.doesNotMatch(raw, /local-(pipeline|duplex)-only|local-fixture-only/)
  await admin.getByText('设置已保存，仅对新通话生效。').waitFor()
  return JSON.parse(raw)
}
const select = async (title) => admin.getByText(title, { exact: true }).click()
async function dial() {
  if (!(await button(visitor, '语音通话').isVisible())) {
    await visitor.goto(base + '/#/orders')
    await visitor.getByRole('button', { name: '问这笔订单' }).nth(1).click()
  }
  await button(visitor, '语音通话').click()
  await button(visitor, '开始通话').click()
  await visitor.getByText('小蜂在听', { exact: true }).waitFor({ timeout: 40000 })
  await sleep(700)
}
async function hangup() {
  await button(visitor, '挂断').click()
  await until(async () => (await (await fetch(api + '/health')).json()).calls === 0)
  await button(visitor, '语音通话').waitFor()
}
async function speak(text) {
  await request('/transcript', { text })
  await visitor.evaluate(async (data) => {
    const ctx = window.source.context
    await ctx.resume()
    const player = ctx.createBufferSource()
    player.buffer = await ctx.decodeAudioData(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer)
    player.connect(window.source)
    player.start()
    await new Promise((resolve) => (player.onended = resolve))
  }, audio)
}
async function media() {
  return visitor.evaluate(async () => {
    const list = []
    for (const [index, pc] of window.pcs.entries()) {
      if (pc.connectionState === 'closed') continue
      let tx = 0,
        rx = 0,
        energy = 0
      for (const row of (await pc.getStats()).values()) {
        if (row.kind === 'audio' && row.type === 'outbound-rtp') tx += row.packetsSent || 0
        if (row.kind === 'audio' && row.type === 'inbound-rtp') {
          rx += row.packetsReceived || 0
          energy += row.totalAudioEnergy || 0
        }
      }
      list.push({ index, tx, rx, energy, state: pc.connectionState })
    }
    return list
  })
}
const caption = async (text) => {
  const before = (await fixture()).pipeline.tts.length
  const prev = (await media()).reduce((s, v) => v.energy + s, 0)
  await speak(text)
  await until(async () => (await fixture()).pipeline.tts.length > before)
  await until(async () => (await media()).reduce((s, v) => v.energy + s, 0) > prev + 0.0001)
  await visitor.getByText('小蜂在听', { exact: true }).waitFor()
  const stats = await fixture()
  assert.equal(stats.pipeline.tts.length, before + 1)
  return stats.pipeline.tts.at(-1)
}
try {
  await fixture()
  await admin.goto(base + '/#/admin')
  await admin.getByLabel('管理员账号').fill('admin')
  await admin.getByLabel('密码', { exact: true }).fill('local-test-only')
  await button(admin, '登录管理后台').click()
  await admin.locator('.va-body').waitFor()
  assert.equal(await admin.evaluate(() => document.cookie.includes('hm_voice_admin')), false)
  const toggle = admin.getByRole('switch', { name: '开启语音客服' })
  if ((await toggle.getAttribute('aria-checked')) === 'false') await toggle.click()
  await select('实时全双工')
  await admin.getByLabel('选择预设 · 实时语音模型', { exact: true }).selectOption('gpt-live-1')
  await admin.getByLabel('任务委派', { exact: true }).waitFor()
  assert.equal(await admin.getByLabel('后台推理模型', { exact: true }).count(), 0)
  await admin.getByLabel('客服音色', { exact: true }).selectOption('cedar')
  await admin.getByLabel('OpenAI API 密钥').fill('local-duplex-only')
  const initial = await save()
  assert.equal(initial.sources.duplex, 'saved')
  report('duplex saved', { version: initial.version })
  await screenshot(admin, 'duplex-saved')
  visitor.on('request', (r) => {
    if (r.url().endsWith('/voice/session')) tickets++
  })
  await visitor.addInitScript(() => {
    window.pcs = []
    const PC = window.RTCPeerConnection
    window.RTCPeerConnection = class extends PC {
      constructor(...args) {
        super(...args)
        window.pcs.push(this)
      }
    }
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      window.source = ctx.createMediaStreamDestination()
      await ctx.resume()
      return window.source.stream
    }
  })
  await dial()
  const first = (await fixture()).peer
  assert.equal(first.model, 'gpt-live-1')
  assert.equal(first.delegation, 'client')
  assert.equal(first.voice, 'cedar')
  await select('分段语音')
  if (initial.sources.pipeline === 'empty') assert.equal(await button(admin, '保存设置').isDisabled(), true)
  await admin.getByLabel('选择预设 · 语音识别 · ASR', { exact: true }).selectOption('TeleAI/TeleSpeechASR')
  await admin.getByLabel('兜底模型 · LLM', { exact: true }).fill('Qwen/Qwen3-14B')
  await admin.getByLabel('客服音色', { exact: true }).selectOption('anna')
  await admin.getByLabel('硅基流动 API 密钥').fill('local-pipeline-only')
  const saved = await save()
  await admin.reload()
  await admin.locator('.va-body').waitFor()
  assert.equal(await admin.getByLabel('硅基流动 API 密钥').inputValue(), '')
  assert.equal(
    await admin.getByLabel('语音识别 · ASR', { exact: true }).inputValue(),
    'TeleAI/TeleSpeechASR',
  )
  assert.deepEqual((await settings()).config, saved.config)
  assert.equal(
    await admin.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage]).includes('local-pipeline-only'),
    ),
    false,
  )
  await screenshot(admin, 'pipeline-saved')
  await request('/inject', { text: '退款', tool: true })
  await until(async () => (await fixture()).peer.result?.includes('退款进度'))
  const still = (await fixture()).peer
  assert.equal(still.idx, first.idx)
  assert.equal(tickets, 1)
  report('mode changed during live call', { sameLiveSession: still.idx, tickets })
  await hangup()
  await dial()
  start = Date.now()
  const before = (await fixture()).pipeline
  const answer = await caption('退款')
  assert.match(answer.input, /退款进度/)
  assert.equal(answer.voice, 'FunAudioLLM/CosyVoice2-0.5B:anna')
  assert.equal((await fixture()).pipeline.asr.at(-1), 'TeleAI/TeleSpeechASR')
  assert.equal((await fixture()).pipeline.llm.length, before.llm.length)
  report('pipeline FAQ bypassed LLM', { media: await media(), tickets })
  await speak('等我一下')
  await visitor.getByText('正在等你', { exact: true }).waitFor()
  const held = await media()
  const holdStart = Date.now()
  await screenshot(visitor, 'pipeline-hold')
  await select('实时全双工')
  await save()
  const seconds = long ? 510 : 3
  do {
    const ms = seconds * 1000 - (Date.now() - holdStart)
    if (ms > 0) await sleep(Math.min(ms, 60000))
    const now = await media()
    assert.ok(now.length > 0 && now.every((p) => p.state === 'connected'))
    assert.deepEqual(
      now.map((p) => p.index),
      held.map((p) => p.index),
    )
    assert.equal(tickets, 2)
    assert.ok(now.every((p, i) => p.energy - held[i].energy < 0.0001))
    assert.equal(await visitor.locator('.call-center h2').innerText(), '正在等你')
    report('held during change', { seconds: (Date.now() - holdStart) / 1000, media: now, tickets })
  } while (Date.now() - holdStart < seconds * 1000)
  assert.match((await caption('查进度')).input, /到账时间/)
  assert.match((await caption('帮我查订单')).input, /已支付/)
  assert.equal((await fixture()).pipeline.llm.length, before.llm.length)
  await screenshot(visitor, 'pipeline-resumed')
  const unknown = await caption('甲乙丙')
  assert.match(unknown.input, /地址簿/)
  const after = await fixture()
  assert.deepEqual(after.pipeline.llm.slice(before.llm.length), ['Qwen/Qwen3-14B'])
  assert.equal(after.pipeline.tts.length - before.tts.length, 4)
  report('context, selected order, unknown fallback verified', {
    media: await media(),
    asr: after.pipeline.asr.length - before.asr.length,
    tts: 4,
    llm: 1,
    tickets,
  })
  await hangup()
  await dial()
  const resumed = (await fixture()).peer
  assert.ok(resumed.idx > first.idx)
  assert.equal(resumed.model, first.model)
  assert.equal(tickets, 3)
  await hangup()
  await toggle.click()
  await save()
  const status = await (
    await fetch(base + '/support/voice/status', { headers: { 'X-Voice-Client': '1' } })
  ).json()
  assert.deepEqual(status, { enabled: false })
  await visitor.reload()
  await visitor.getByRole('button', { name: '问这笔订单' }).nth(1).click()
  await sleep(450)
  assert.equal(await button(visitor, '语音通话').count(), 0)
  await toggle.click()
  await save()
  await button(admin, '退出登录').click()
  await admin.getByLabel('管理员账号').waitFor()
  assert.equal((await settings()).config, undefined)
  assert.deepEqual(errors, [])
  report('switched back, disabled entry and logout verified', { tickets })
} catch (e) {
  await screenshot(admin, 'failed-admin')
  await screenshot(visitor, 'failed-visitor')
  console.error('browser errors', errors)
  console.error('current call state', await visitor.locator('.call-center').allTextContents())
  throw e
} finally {
  await browser.close()
}
