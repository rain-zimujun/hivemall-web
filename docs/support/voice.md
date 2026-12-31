# 网页语音通话与管理后台

通话入口在客服面板顶部的电话按钮。点击“开始通话”才请求麦克风权限。文字框旁的麦克风仍用于单次听写。两种方式不会同时占用麦克风。

## 本机接入

1. 先按[语音服务指南](https://github.com/rain-zimujun/support-router/blob/main/docs/voice.md)启动 LiveKit、意图路由和语音入口。语音服务端配置 `HIVEMALL_BASE_URL` 指向已启动的商城 Java 服务，另设独立的 `VOICE_CONFIG_KEY` 用于加密密钥。本机 HTTP 调试时，在语音服务端设置 `VOICE_ADMIN_INSECURE_LOCAL=1`。线上保持默认值并使用 HTTPS。
2. 在本仓库根目录的 `.env.local` 增加以下配置。`VOICE_GATEWAY_KEY` 必须与私有语音服务端相同。它只供本机 Vite 代理使用。模型密钥、LiveKit API 密钥、购物服务密钥都不应放在前端仓库。

```dotenv
VITE_VOICE_ENABLED=true
VOICE_GATEWAY=http://127.0.0.1:8004
VOICE_GATEWAY_KEY=
```

3. 安装依赖后运行 `npm run dev:support`。使用真实商城后端时改用 `npm run dev:api`。访问终端输出的本机地址。只有 HTTPS 或浏览器认可的本机安全环境才能开启麦克风。

## 管理员设置

从商城页脚“管理后台”或 `/#/admin/voice` 进入，使用商城管理员账号登录。演示商城的顾客账号不能管理语音服务。开通语音代理是一次性部署工作，日常开关与模型变更均在页面中保存，无需重新构建或重启。

1. 选择“实时全双工”或“分段语音”。全双工可选 OpenAI 的语音模型和音色。「任务委派」展示服务端配置，接入后复用现有购物智能体的模型与知识库。分段语音可选硅基流动的识别模型、兜底模型、语音合成模型和音色，路由命中时跳过兜底模型。
2. 用输入框右侧的箭头选择预设，或直接输入兼容的模型 ID。两套方案分别保留配置。服务端已有密钥时留空即可，输入新密钥会替换当前方案的凭证。页面不会回显现有密钥。保存时不调用付费模型，需另行验证账户权限。
3. 开启右上角开关并保存。切换或关闭只影响新的通话。出现版本冲突时请重新加载配置，再修改。关闭后，顾客重新打开客服面板就不再看到通话按钮，文字服务保持可用。

## 顾客通话

| 入口 | 行为 |
| --- | --- |
| 语音通话 | 打开通话说明。此时尚未申请麦克风和房间。 |
| 等我一下 | 暂停客服播报并保留话题。没有静音时，用户可以说“我回来了”或继续提问。 |
| 静音 | 停止发送自己的声音。静音和等待各自独立。继续听客服时也可以静音。 |
| 字幕 | 只显示最近两条转写，可清除和关闭显示。转写不证明完整语音已被听到。 |
| 收起 | 保持通话，可以在商城页面间切换。浮窗可恢复或直接挂断。 |
| 挂断 | 关闭音轨与房间，回到原来的文字客服。退出账号、离开整个页面也会释放通话。 |

如果要查单，先在“我的订单”里点击“问这笔订单”，再拨打。通话只认发起时选中的订单，语音服务不能传入订单号。网页用当前账号向商城读取订单详情，只通过 `support.order` 返回状态码。通话中不执行提交、支付、取消或退款。若需切换订单，先挂断并重新选择。

已登录的顾客还可以问「我的购物车里有什么」或「帮我搜一下耳机」。网页通过 `support.mall` 提供最多三项购物车明细及总数、商品合计，或者最多五条商品摘要。查询详情须来自当前商品页或本次搜索结果。等待、换账号、断开时丢弃未完成的读取。网页不会把商城登录凭证、购物车条目编号、完整订单或地址交给语音服务。

全双工的[购物智能体接入配置](https://github.com/rain-zimujun/support-router/blob/main/docs/voice.md#接入现有购物智能体)只保留在服务端。接入后可以继续问「第一款多少钱」或比较商品。加购、取消订单和支付在商城原页面办理。

拨号前显示当次音频处理方。若准备拨号时切换了服务商，请返回文字客服后重新打开通话。等待时若不希望环境音被听到，应点“静音”。静音和等待不会结束通话，实时模型可能继续计费。刷新页面、系统休眠、关掉浏览器或长时间断网都有可能使通话中断。

## 发布

默认构建不含语音 SDK。使用 `VITE_VOICE_ENABLED=true` 构建后，只有用户打开通话面板时才异步加载语音组件。`VOICE_GATEWAY` 和 `VOICE_GATEWAY_KEY` 不带 `VITE_` 前缀，不能进入客户端构建。

Vite 的本机代理不会随构建产物发布。线上同源网关只代理下表中的路径到私网语音入口。检查请求来源、登录权限、频率、大小与并发，不开放跨域。剔除顾客 Cookie、令牌和伪造的服务端请求头，网关单独注入 `X-Voice-Key`。禁止缓存或记录请求正文、Cookie、密钥及通话令牌。生产浏览器只连接 `wss://` 房间。普通文字问答仍按[文字客服指南](integration.md)部署。

| 方法及路径 | 转发要求 |
| --- | --- |
| `GET /support/voice/status` | 保留 `X-Voice-Client: 1`。仅查询入口是否开启及音频服务商。 |
| `POST /support/voice/session` | 保留请求体中的 `expected_provider` 供服务端核对，防止确认期间更换音频服务商。 |
| `POST /support/voice/admin/login`、`POST /support/voice/admin/logout` | 要求同源、`X-Voice-Admin: 1`。只转发管理专用的 `hm_voice_admin` Cookie，保留此 Cookie 的响应头。 |
| `GET /support/voice/admin/config`、`PUT /support/voice/admin/config` | 同样只携带管理 Cookie 和管理请求头。服务端每次向 Java 验证管理员，未登录或账号被锁定时无法读写。 |

## 运行跨仓库测试

先在客服仓库启动本机 LiveKit 和 `python -m support_voice.tests.loopback`。将前端的 `VOICE_GATEWAY` 指向 `http://127.0.0.1:15815`，在 `.env.local` 开启语音并填写相同的测试用 `VOICE_GATEWAY_KEY`。测试请使用专用本机环境，不能指向正式服务。启动网页并在另一个终端运行以下测试。

```sh
npm ci
npm run dev:support -- --port 15817 --strictPort
```

```sh
npm run test:voice
npm run test:voice -- --mobile --order --drop-model
npm run test:voice -- --soak --mobile --order --drop-model
```

- 测试使用 Playwright 的 Chromium。Windows 默认使用本机 Edge，可以用 `PW_CHANNEL` 覆盖。其他系统缺少浏览器时运行 `npx playwright install chromium`。
- `--mobile` 切换到手机视口，`--order` 从示例订单进入，`--drop-model` 在等待时断开一次模型 WebSocket。`--long-hold` 会静默等待 9 分钟。每个模拟器一次只运行一条用例。
- 按[跨服务回归说明](https://github.com/rain-zimujun/support-router/blob/main/docs/voice.md#不连接真实模型的回归)启动带购物智能体的本机模拟器后，运行 `npm run test:voice -- --order --agent-fixture`。测试覆盖购物车、搜索与追问、测试发票知识和取消订单指引。测试发票规则仅存在于模拟器。
- `--soak` 持续约 30 分钟。在第 7 分 50 秒进入等待，保持至少 15 分钟，再追问退款进度。检查期间不重拨、WebRTC 连接未更换、接收音频能量没有异常增加、恢复后可以双向收发，最后检查挂断与麦克风释放。
- 环境变量 `VOICE_TEST_OUTPUT` 可指定截图与采样记录目录。测试用合成音和明确注入的模型事件，不读真实麦克风。真实语音验收时请另测口音、打断、长静默、后台切换、转写错误和模型端延迟。
- 单独运行 `npm run test:voice:switch` 前设置 `VOICE_TEST_WAV`，指向约 2 到 4 秒、发音清晰、无个人信息的合成语音 WAV。测试会把声音送入本机真实 VAD，转写、模型选择和 TTS 输出由隔离模拟器提供。它会依次验证全双工、分段语音、切回全双工、关闭与重新开启。加 `-- --soak` 时在分段语音中静默等待至少 510 秒。
