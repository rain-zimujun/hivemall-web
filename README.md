# HiveMall 商城前端

HiveMall 是一个适配桌面和手机的 Vue 3 商城。顾客可以选购商品、管理购物车、下单，也可以在商品页和订单页直接向客服提问。默认自带 18 件示例商品，启动前端就能走完整个购物流程。

[总览](https://github.com/rain-zimujun/HiveMall) · [本地运行](#本地体验) · [后端](https://github.com/rain-zimujun/hivemall-api) · [客服](https://github.com/rain-zimujun/support-router) · [语音管理](#语音管理)

![HiveMall 桌面首页，顶部可以搜索商品，下方按分类、新品和热销浏览](docs/screenshots/storefront.jpg)

## 本地体验

安装 Node.js 22.12 或更高版本，在项目根目录运行以下命令。Windows PowerShell 如限制执行脚本，可将 `npm` 换成 `npm.cmd`。

```sh
npm ci
npm run dev
```

打开终端显示的地址，通常为 [http://127.0.0.1:5173](http://127.0.0.1:5173)。示例商城提供体验账号和本地数据，无需数据库或模型密钥。模拟支付只会更新演示订单。

### 从选购到下单

在首页切到第二张推荐，点「立即选购」进入相机详情页。加入购物车后只勾选相机，核对合计，提交订单并完成模拟支付。回到订单详情，就能看到「已支付」和「问这笔订单」。

<p align="center">
  <a href="docs/screenshots/product.jpg"><img src="docs/screenshots/product.jpg" width="32%" alt="手机端相机详情，显示价格、购买数量、加入购物车和立即购买"></a>
  <a href="docs/screenshots/cart.jpg"><img src="docs/screenshots/cart.jpg" width="32%" alt="购物车只勾选相机，台灯未计入结算金额"></a>
  <a href="docs/screenshots/order.jpg"><img src="docs/screenshots/order.jpg" width="32%" alt="模拟支付后的相机订单，显示已支付和问这笔订单入口"></a>
</p>

### 带着订单提问

从「我的订单」选一笔已出库的订单，点「问这笔订单」，再问「发货了吗」。客服会围绕选中的订单回答。需要取消时，顾客仍须进入订单详情确认。

![在我的订单中咨询耳机发货状态，客服显示当前订单和查看详情入口](docs/screenshots/order-support.jpg)

此图使用示例订单和独立客服服务。默认演示版可用快捷按钮查单。想测试人工接待，可点「转人工」和「打开演示坐席页」，在新标签页接单。两个标签页通过浏览器本地通信，关闭接待后恢复自助服务。

## 选择运行模式

切换模式前先停止原来的开发进程。三种模式共用一套页面和 TypeScript 类型。

| 启动命令 | 商品与订单 | 客服 |
| --- | --- | --- |
| `npm run dev` | 本地示例数据 | 快捷自助、演示坐席 |
| `npm run dev:support` | 本地示例数据 | 独立意图路由，支持多轮追问 |
| `npm run dev:api` | Java 商城 API | 默认连接客服网关，可单独关闭 |

**联调文字客服**　按[商城接入说明](https://github.com/rain-zimujun/support-router/tree/main/integrations/hivemall#先运行网页客服)启动路由与网关，再运行 `npm run dev:support`。依次输入「退款」「查进度」，观察第二句话如何沿用上一个话题。

**接入商城后端**　先启动 [hivemall-api](https://github.com/rain-zimujun/hivemall-api#快速启动)，再运行 `npm run dev:api`。如需调整代理地址，可参考 [.env.example](.env.example) 在本地创建 `.env.local`。

```dotenv
MALL_SERVER=http://127.0.0.1:28019
SUPPORT_GATEWAY=http://127.0.0.1:8003
VITE_SUPPORT_ROUTER=true
VITE_ALLOW_SIMULATED_PAYMENT=false
```

> API 模式会读写实际连接的数据库。请使用开发环境测试下单和取消。只联调商城时，可将 `VITE_SUPPORT_ROUTER` 设为 `false`。模拟支付默认关闭，项目未接入真实支付渠道。

## 试用客服追问

接入客服网关后，文字和网页语音共用商城的意图规则。可以在客服面板中尝试以下对话。

| 顾客输入 | 页面行为 |
| --- | --- |
| 「退款」→「第三个」→「第二个」 | 重列刚才的两项，依据第二次选择解释退款进度。 |
| 「怎么退款」→「可以吗」 | 显示「退款条件」和「怎么办理退款」，顺序与客服提问一致。 |
| 「我的包裹收了」 | 先区分显示签收但没收到和已经收到两种情况。 |
| 「不是让你查购物车」 | 停止查询。听不清是否要查时，面板提供明确查询和「先不查」两个选项。 |

页面只在当前展示的订单列表中解析订单序号。新对话会清空选择和主题。正式商城尚未接入真人坐席，双标签页接管仅供本地演示。

## 语音管理

按[网页通话接入指南](docs/support/voice.md)部署 LiveKit、语音服务和同源代理，再启用 `VITE_VOICE_ENABLED=true`。商城管理员通过页脚「管理后台」或 `/#/admin/voice` 登录，可以开关语音服务、选择通话方案、配置模型与音色。保存后只影响新通话。

![语音客服管理页，已选择实时全双工，由商城购物智能体承接只读查询](docs/screenshots/voice-admin.png)

全双工将业务问题交给现有购物智能体。顾客可以问「我的购物车里有什么」、搜索商品并追问价格，也能查询选中订单的状态。语音只做咨询和查询，加购、支付、取消订单仍在商城原页面办理。

顾客从客服面板顶部的电话按钮进入持续通话。输入框旁的麦克风仅用于单次听写，文字经用户确认后再发送。模型密钥由语音服务保存，请勿放入 `VITE_*` 变量或静态文件。

## 开发与部署

页面使用 Vue 3、TypeScript 和 Vue Router，Vite 负责开发代理与构建。页面入口见 [src/main.ts](src/main.ts)，商城服务在[本地实现](src/services/demo.ts)与 [Java 客户端](src/services/java.ts)之间切换。

<details>
<summary>查看页面、接口和数据约定</summary>

| 页面 | 路由 | 对应服务 |
| --- | --- | --- |
| [首页](src/pages/Home.vue)与[商品列表](src/pages/Browse.vue) | `#/`、`#/browse`、`#/favorites` | 首页推荐、分类、搜索和收藏 |
| [商品详情](src/pages/Detail.vue) | `#/goods/:id` | 详情、数量、加购与商品咨询 |
| [购物车与结算](src/pages/Bag.vue) | `#/cart`、`#/checkout` | 购物项、勾选结算、提交订单 |
| [订单](src/pages/Orders.vue) | `#/orders`、`#/orders/:no` | 状态筛选、详情、取消和确认收货 |
| [个人中心](src/pages/Account.vue) | `#/account` | 登录、注册、资料与地址簿 |
| [文字客服](src/components/Support.vue)与[语音通话](src/components/VoiceCall.vue) | 商城内浮层 | 意图路由、商品与购物车查询、只读查单和 LiveKit 通话 |
| [管理后台](src/pages/VoiceAdmin.vue) | `#/admin/voice` | 独立管理员会话与语音配置 |
| [演示坐席](src/pages/Desk.vue) | `#/desk` | 示例模式下同源标签页通信 |

- 示例购物车、地址和订单保存在当前标签页，收藏保存在当前浏览器。可从个人中心重置示例数据。API 模式下的收藏仅在当前页面会话有效。
- 商品搜索和详情在 API 模式下需要登录。请求封装处理 `token` 请求头和 `X-Access-Token` 续签，并检查业务字段 `resultCode`。
- 同一商品再次加购会更新数量，单品上限为 5 件。订单异步写入，拿到订单号后可复查详情。提交结果未知时先核对订单列表，避免重复下单。

</details>

<details>
<summary>查看构建与测试命令</summary>

| 命令 | 用途 |
| --- | --- |
| `npm run check`、`npm test` | TypeScript 检查和单元测试 |
| `npm run build`、`npm run build:support`、`npm run build:api` | 分别构建示例版、客服联调版和商城 API 版 |
| `npm run preview` | 预览上次构建，按需追加 `-- --mode support` 或 `-- --mode api` |
| `npm run test:e2e` | 浏览器验证示例商城与模拟接口 |
| `npm run test:e2e:support` | 使用已启动的独立客服验证多轮对话和选单 |
| `npm run test:e2e:live` | 在[隔离环境](docs/support/integration.md#完整联调)注册、搜索和下单，会写入数据 |
| `npm run test:voice`、`npm run test:voice:switch` | 使用[本机模拟器](docs/support/voice.md#运行跨仓库测试)验证通话与后台切换 |

Windows 默认使用 Edge。其他平台可安装 Playwright Chromium，浏览器通道可通过 `PW_CHANNEL` 调整。

</details>

发布时将 `dist/` 作为静态站点托管，按[部署指南](docs/support/integration.md#部署)配置同源反向代理。Vite 开发代理不会随构建产物发布。
