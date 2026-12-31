// Opt-in integration test against support_voice.tests.loopback. No real microphone.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { performance } from 'node:perf_hooks'

const evidence = process.env.VOICE_TEST_OUTPUT
if (evidence) fs.mkdirSync(evidence, { recursive: true })
const model = 'http://127.0.0.1:' + Number(process.env.VOICE_TEST_PORT || 15815)
const mobile = process.argv.includes('--mobile')
const long = process.argv.includes('--soak')
const holdSeconds = long ? 901 : process.argv.includes('--long-hold') ? 540 : 0
const agent = process.argv.includes('--agent-fixture')
const restart = process.argv.includes('--drop-model')
const order = process.argv.includes('--order')
const fixture = async () => {
  const res = await fetch(model + '/stats')
  const data = await res.json()
  assert.ok(data.fixture, 'Local simulator required')
  return data.peer
}
let initialSession
const untilOk = async (predicate, ms = 12000) => {
  const deadline = performance.now() + ms
  while (performance.now() < deadline) {
    if (await predicate()) return
    await wait(100)
  }
  throw new Error('Expected state was not reached')
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms))
const input = async (data) => {
  const r = await fetch(model + '/inject', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
  assert.equal(r.status, 200)
}
let t0 = performance.now(),
  pc0,
  page,
  count = 0
const log = (kind, info) => {
  const row = { elapsedSec: +((performance.now() - t0) / 1000).toFixed(3), kind, info }
  console.log(JSON.stringify(row))
  if (evidence)
    fs.appendFileSync(path.join(evidence, long ? 'soak.jsonl' : 'smoke.jsonl'), JSON.stringify(row) + '\n')
}
async function stats() {
  return page.evaluate(async () => {
    const report = {
      pcs: [],
      energy: 0,
      tx: 0,
      rx: 0,
      events: window.pcEvents,
      state: document.querySelector('.call-center h2')?.innerText,
      clock: document.querySelector('.call-clock')?.innerText,
    }
    for (const [index, pc] of window.pcEntries.entries()) {
      if (pc.connectionState === 'closed') continue
      report.pcs.push({ index, state: pc.connectionState, ice: pc.iceConnectionState })
      const rows = await pc.getStats()
      for (const r of rows.values()) {
        if (r.type === 'inbound-rtp' && r.kind === 'audio') {
          report.energy += r.totalAudioEnergy || 0
          report.rx += r.packetsReceived || 0
        }
        if (r.type === 'outbound-rtp' && r.kind === 'audio') report.tx += r.packetsSent || 0
      }
    }
    return report
  })
}
const screen = async (name) => {
  if (!evidence) return
  await page.waitForTimeout(260)
  const panel = page.locator('.call-panel')
  if (await panel.isVisible())
    await panel.screenshot({
      path: path.join(evidence, 'voice-' + (mobile ? 'mobile-' : '') + name + '.png'),
    })
}
const mute = (value) =>
  page.evaluate(
    (v) => window.gain.gain.setValueAtTime(v ? 0 : 0.18, window.gain.context.currentTime),
    value,
  )
function btn(name) {
  return page.getByRole('button', { name, exact: true }).first()
}
async function check(label) {
  const s = await stats(),
    server = await fixture()
  log(label, { ...s, ws: server.idx, upstream: server.frames, nonSilent: server.signal, tickets: count })
  assert.equal(count, 1)
  assert.ok(s.pcs.length > 0)
  assert.ok(s.pcs.every((p) => p.state === 'connected'))
  assert.equal(s.events.filter((e) => ['disconnected', 'failed', 'closed'].includes(e.state)).length, 0)
  assert.deepEqual(
    s.pcs.map((x) => x.index),
    pc0.pcs.map((x) => x.index),
  )
  return s
}
async function run() {
  await fixture()

  const browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--disable-background-timer-throttling',
      '--no-first-run',
    ],
  })
  try {
    page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1336, height: 830 },
    })
    page.setDefaultTimeout(14000)
    // Do not connect to a real voice provider if Vite points to the wrong gateway.
    await page.route('**/support/voice/session', async (route) => {
      const response = await route.fetch({ maxRedirects: 0 })
      if (response.headers()['x-voice-fixture'] !== 'local-only') {
        await route.abort()
        throw new Error('Start support_voice.tests.loopback and check VOICE_GATEWAY')
      }
      await route.fulfill({ response })
    })
    page.on('pageerror', (e) => log('error', e.message.slice(0, 170)))
    page.on('console', (m) => {
      if (m.type() === 'error') log('console', m.text().split('?')[0].slice(0, 180))
    })
    page.on('request', (req) => {
      if (req.url().endsWith('support/voice/session')) count++
    })
    await page.addInitScript(() => {
      window.pcEntries = []
      window.pcEvents = []
      const Base = window.RTCPeerConnection
      window.RTCPeerConnection = class extends Base {
        constructor(...a) {
          super(...a)
          let index = window.pcEntries.push(this) - 1
          this.addEventListener('connectionstatechange', () =>
            window.pcEvents.push({ index, state: this.connectionState }),
          )
        }
      }
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext(),
          osc = ctx.createOscillator(),
          gain = ctx.createGain(),
          dest = ctx.createMediaStreamDestination()
        osc.frequency.value = 620
        gain.gain.value = 0.18
        window.gain = gain
        osc.connect(gain)
        gain.connect(dest)
        osc.start()
        await ctx.resume()
        window.sourceTrack = dest.stream.getAudioTracks()[0]
        return dest.stream
      }
    })
    await page.goto('http://127.0.0.1:' + Number(process.env.WEB_PORT || 15817) + '/#/')
    if (order) {
      await page.evaluate(() => (location.hash = '#/orders'))
      await page.getByRole('button', { name: '问这笔订单' }).nth(1).click()
      assert.match(await page.locator('.support-panel .context').innerText(), /5038/)
    } else if (mobile) await page.getByRole('button', { name: '联系客服', exact: true }).last().click()
    else await page.locator('button.support-fab').click()
    await btn('语音通话').click()
    await btn('开始通话').waitFor()
    await screen('intro')
    await btn('开始通话').click()
    await page.getByText('小蜂在听', { exact: true }).waitFor({ timeout: 40000 })
    t0 = performance.now()
    await wait(750)
    pc0 = await stats()
    const caller = await fixture()
    initialSession = caller.idx
    log('connected', pc0)
    assert.equal(caller.delegation, 'client')
    assert.deepEqual(caller.tools, [])
    await input({ text: '退款', tool: true })
    await page.getByText('小蜂在说话', { exact: true }).waitFor({ timeout: 5000 })
    await screen('speaking')
    await wait(2350)
    let s = await check('first_reply')
    assert.ok(s.energy > 0.0001)
    assert.ok(s.tx > 0 && s.rx > 0)
    assert.ok((await fixture()).signal > 0)
    assert.match((await fixture()).result, /退款进度/)
    await screen('caption')
    await mute(true)
    const until = async (deadline, tag) => {
      while (true) {
        const gap = deadline * 1000 - (performance.now() - t0)
        if (gap < 10) break
        await wait(Math.min(gap, 60000))
        const now = await check(tag)
        if (tag === 'hold') assert.equal(now.state, '正在等你')
      }
    }
    if (long) await until(470, 'silent-online')
    await input({ text: '等我一下' })
    await page.getByText('正在等你', { exact: true }).waitFor()
    const quietStart = performance.now()
    await screen('waiting')
    const before = await check('hold-start')
    if (restart) {
      await input({ reconnect: true })
      await untilOk(async () => {
        const peer = await fixture()
        return peer.idx > initialSession && peer.holds > 0 && peer.frames > 1
      }, 26000)
      initialSession = (await fixture()).idx
      await check('provider_reconnected')
    }
    await input({ speak: '迟到的回复，应该被抑制' })
    await wait(2600)
    const held = await check('hold')
    assert.ok(held.energy - before.energy < 0.0001, 'unexpected audio while on hold')
    if (holdSeconds) await until((quietStart - t0) / 1000 + holdSeconds, 'hold')
    const still = await check('hold-done')
    assert.ok(still.energy - before.energy < 0.0001)
    log('silence_verified', { holdSeconds: (performance.now() - quietStart) / 1000 })
    const oldSignal = (await fixture()).signal
    await mute(false)
    await input({ text: '查进度', tool: true })
    await page.getByText('小蜂在说话', { exact: true }).waitFor()
    await wait(2500)
    s = await check('resumed')
    assert.ok(s.energy > before.energy + 0.0001)
    const resumeEnergy = s.energy
    const after = await fixture()
    assert.ok(after.signal > oldSignal)
    assert.match(after.result, /到账时间/)
    assert.equal(after.idx, initialSession)
    await screen('resumed')
    await btn('等我一下').click()
    await page.getByText('正在等你', { exact: true }).waitFor()
    await btn('静音').click()
    await btn('取消静音').waitFor()
    await wait(350)
    const signalBeforeMute = (await fixture()).signal
    await wait(750)
    assert.equal((await fixture()).signal, signalBeforeMute)
    await screen('muted')
    await btn('收起通话').click()
    await btn('展开语音通话').waitFor()
    await page.evaluate(() => (location.hash = '#/browse'))
    await wait(450)
    await btn('展开语音通话').click()
    await page.getByText('正在等你', { exact: true }).waitFor()
    await btn('取消静音').click()
    await btn('静音').waitFor()
    await btn('继续').click()
    await page.getByText('小蜂在听', { exact: true }).waitFor()
    await mute(true)
    await check('manual_resume')
    if (long) await until(1801, 'long-connected')
    await mute(false)
    await input({ text: order ? '帮我查订单' : '收货地址怎么修改', tool: true })
    await page.getByText('小蜂在说话', { exact: true }).waitFor()
    await wait(2300)
    s = await check('final')
    assert.ok(s.energy > resumeEnergy + 0.0001)
    const final = await fixture()
    assert.equal(final.idx, initialSession)
    assert.match(final.result, order ? /已支付/ : /地址簿/)
    assert.doesNotMatch(final.result, /5038|HM\d+|1380000/)
    await screen('final')
    if (agent) {
      for (const [text, expected] of [
        ['我的购物车里有什么', /共2件/],
        ['帮我搜一下耳机', /HIVE Studio Pro.*1299/],
        ['第一款多少钱', /1299/],
        ['退款', /办理售后/],
        ['第三个', /只有两项.*办理售后.*退款进度/],
        ['第二个', /退款进度或到账时间/],
        ['怎么退款', /联系商家/],
        ['可以吗', /能不能退款.*怎么办理退款/],
        ['第二个', /联系商家/],
        ['转员工', /想找人工客服吗/],
        ['是，先别转', /不转人工/],
        ['转员工', /想找人工客服吗/],
        ['对，还是不要赚了', /不转人工/],
        ['我要退货，另外想转人工', /没有接入人工坐席.*退换货/],
        ['不是让你查购物车', /停在这里/],
        ['帮我查订单现在不用了', /停在这里/],
        ['购物车别查订单发货了吗', /没听清要查哪一项/],
        ['查一下', /没听清要查哪一项/],
        ['订单先不念看看我的购物车', /共2件/],
        ['没量已查订单', /暂时没有查询/],
        ['先不查', /停在这里/],
        ['快递签收了没，收到怎么办', /没拿到.*已经收到/],
        ['我没拿到', /先别确认收货/],
        ...(order ? [['购物车不用验，帮我查一下订单', /已支付/]] : []),
        ['我想开发票还想查物流', /开发票和查物流/],
        ['第二件', /快递所在城市/],
        ['电子发票怎么开', /订单详情页申请发票/],
        ['帮我取消订单', /订单详情|我的订单/],
      ]) {
        await input({ text, tool: true })
        await untilOk(async () => Boolean((await fixture()).result))
        const result = (await fixture()).result
        assert.match(result, expected)
        assert.doesNotMatch(result, /\[CONFIRM\]|cartItemId|goodsId|HM\d+|已取消/)
        log('agent_query', { text, result })
        await wait(2350)
      }
      s = await check('agent_queries_done')
    }
    if (!long) {
      // Interrupt *during* a fresh burst. Keep sending the test tone to make
      // an unmuted tail observable in receiver stats even if the UI says hold.
      const signal = final.signal
      await input({ speak: '这段说明会被打断' })
      await untilOk(async () => (await stats()).energy > s.energy + 0.0005, 3000)
      await input({ text: '小蜂，等我一下' })
      await page.getByText('正在等你', { exact: true }).waitFor()
      await wait(350)
      const cut = await check('interrupted')
      await wait(1300)
      const afterCut = await check('tail_suppressed')
      assert.ok(afterCut.energy - cut.energy < 0.0001)
      assert.ok((await fixture()).signal > signal, 'full-duplex input stopped')
      await input({ text: '我回来了' })
      await page.getByText('小蜂在听', { exact: true }).waitFor()
    }
    await btn('挂断').click()
    await btn('语音通话').waitFor()
    await untilOk(
      async () => (await fixture()).closed && (await (await fetch(model + '/health')).json()).calls === 0,
    )
    const ended = await page.evaluate(() => ({
      connections: window.pcEntries.map((pc) => pc.connectionState),
      mic: window.sourceTrack.readyState,
    }))
    log('ended', ended)
    assert.equal(ended.mic, 'ended')
    assert.ok(ended.connections.every((x) => x === 'closed'))
    assert.ok((await fixture()).closed)
    log('passed', { soak: long, restart, mobile, order })
  } catch (e) {
    if (page) {
      log('fail', {
        error: e.message.slice(0, 550),
        state: await stats().catch(() => null),
        text: (
          await page
            .locator('aside')
            .last()
            .innerText({ timeout: 2000 })
            .catch(() => '-')
        ).slice(0, 420),
      })
      if (evidence) await page.screenshot({ path: path.join(evidence, 'voice-fail.png') }).catch(() => {})
    }
    throw e
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e.stack)
  process.exitCode = 1
})
