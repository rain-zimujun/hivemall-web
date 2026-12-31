# HiveMall 商城前端

HiveMall 的独立商城前端，使用 Vue 3、TypeScript、Vue Router 与 Vite，适配桌面和手机。通过 HTTP 分别访问 [商城后端](https://github.com/rain-zimujun/hivemall-api) 和 [客服网关](https://github.com/rain-zimujun/support-router/tree/main/integrations/hivemall)。支持本地示例、独立客服联调和真实商城三种模式。

## 直接体验

使用 Node.js 22.12+，本地开发使用 Node 24。进入本目录后运行以下命令。若 Windows PowerShell 限制加载脚本，把 `npm` 写成 `npm.cmd` 即可。

```sh
npm ci
npm run dev
```

打开终端给出的本机地址，通常为 [http://127.0.0.1:5173/](http://127.0.0.1:5173/)。默认使用体验账号、快捷自助入口及 18 件示例商品。图片与内容仅用于演示。不会访问 Java、模型、运营商或支付系统。点击语音输入由浏览器单独处理，详见下文。

1. 从首页「立即选购」打开耳机，选择数量，加入购物车或立即购买。可勾选部分商品、选择地址、提交订单、模拟支付并查看详情。
2. 在「我的订单」打开一笔已出库的订单，点击「问这笔订单」，再点「发货了吗」查看当前订单状态。
3. 输入“帮我取消订单”只会收到办理入口。订单状态只能在详情页确认操作后变更。
4. 在客服面板点「转人工」→「打开演示坐席页」→ 新标签页点「接单」。保留原商城页，在两个标签页分别发消息。结束接待后恢复自助入口。
5. 从个人中心可以编辑地址、退出体验账号或重置示例数据。购物车、地址与订单保存在当前标签页的 `sessionStorage`，演示收藏保存在当前浏览器的 `localStorage`。请使用示例信息。

## 使用独立客服

启动 [support-router](https://github.com/rain-zimujun/support-router) 和商城客服网关后运行 `npm run dev:support`。这个模式保留示例商品与示例订单，通过 HTTP 调用真实的意图路由服务。可以依次问“退款”“查进度”“那怎么取消”“不要取消退款”。手机从底部导航「客服」进入。

完整命令和部署约定见[独立客服接入指南](docs/support/integration.md)。连接 Java 时默认启用同一套客服。在 `.env.local` 设置 `VITE_SUPPORT_ROUTER=false` 可仅保留快捷自助。项目密钥只在服务端配置。

语音通话可选开启，支持插话、静音和等待。商城管理员可从页脚的“管理后台”或 `/#/admin/voice` 选择实时全双工或分段语音，配置模型、音色与凭证。详见[语音通话接入指南](docs/support/voice.md)。

## 对接商城后端

先启动具备 MySQL、Redis、RabbitMQ 的 Java 服务。关闭同目录的普通开发进程后运行以下命令。

```sh
npm run dev:api
```

开发服务器将同源 `/api/v1/`、`/upload/` 和 `/goods-img/` 代理至 `http://127.0.0.1:28019`。如需改地址，在本目录创建被 Git 忽略的 `.env.local`。服务端地址和模拟支付选项如下。

```dotenv
MALL_SERVER=http://127.0.0.1:28019
SUPPORT_GATEWAY=http://127.0.0.1:8003
VITE_SUPPORT_ROUTER=true
VITE_ALLOW_SIMULATED_PAYMENT=false
```

- 接口模式使用实际商城用户和业务数据。后端不可达时展示错误，绝不回退到模拟账号。创建、取消订单、确认收货、修改地址会影响所连接的数据库。请先在开发环境验证。
- 登录使用现有 `passwordMd5` 请求字段，注册使用 `password`。客户端读取 `data.accessToken`，后续携带 `token`，处理 `X-Access-Token` 续签。刷新 Cookie 由浏览器管理。正式部署使用同源 HTTPS。
- `resultCode` 为 200 才按业务成功处理。商品详情和搜索的控制器使用 `@TokenToMallUser`，接口模式会引导登录后回到原页面。跳转登录不自动重放写请求。
- 首页商品来自后端推荐、新品和热销配置。种子 SQL 的轮播链接仅为 `##`，首页主推位直接取有效的商品。无关键词和分类时后端搜索会拒绝请求，所以未筛选的列表展示首页各组商品的去重合集。选择分类下的末级类目或填写搜索词后使用分页查询。
- 现有仓库没有用户收藏接口。真实接口模式的收藏只保留在当前页面会话，退出或刷新后清空。登录凭证和真实订单不会写入演示数据。
- 同一商品再次加入购物车使用数量更新，单品数量上限为 5。后端异步落库，收到订单号后若首次查不到详情，短暂等待并复查一次。提交结果未知时禁止当前页面自动重试下单。
- `/paySuccess` 是原项目的模拟支付回调。接口模式默认隐藏模拟支付，只有在专用测试环境显式设置 `VITE_ALLOW_SIMULATED_PAYMENT=true` 并重启或重新构建才启用。没有对接真实支付渠道。

## 页面、模块和接口

| 前端模块 | 路由或用途 | Java 路径，前缀为 `/api/v1` |
| --- | --- | --- |
| `pages/Home.vue` | 首页、分类、商品推荐 | `GET /index-infos`、`GET /categories` |
| `pages/Browse.vue` | `#/browse`、`#/favorites`，搜索、分类、排序、收藏 | `GET /search` |
| `pages/Detail.vue` | `#/goods/:id`，商品图、规格、购买与咨询 | `GET /goods/detail/{goodsId}` |
| `components/Login.vue`、`pages/Account.vue` | `#/account`，登录、注册、个人中心和地址簿 | `/user/login`、`/user/register`、`/user/info`、`/user/logout`、`/address` |
| `pages/Bag.vue` | `#/cart`、`#/checkout`，购物车和结算 | `/shop-cart`、`/shop-cart/settle`、`POST /saveOrder` |
| `pages/Orders.vue` | `#/orders`、`#/orders/:no`，状态筛选、详情、二次确认 | `/order`、`/order/{orderNo}`、`/cancel` 与 `/finish` 子路径 |
| `components/Support.vue`、`services/support.ts` | 客服、选单、文字与可选语音输入 | 独立模式调用同源 `POST /support/route`，订单列表及详情仍由商城只读查询 |
| `components/VoiceCall.vue`、`services/voice.ts` | 可选的实时语音通话 | 同源 `POST /support/voice/session` 签票，音频经 LiveKit 传输 |
| `pages/VoiceAdmin.vue`、`services/voiceAdmin.ts` | 语音客服管理 | 通过独立管理会话访问 `/support/voice/admin/`，商城后端负责验证管理员 |
| `pages/Desk.vue`、`services/desk.ts` | 演示坐席页 | 同源标签页 `BroadcastChannel`，仅演示模式注册路由 |

请求类型集中在 `src/domain.ts`。`src/services/java.ts` 对接 Java，`src/services/demo.ts` 提供同一接口的本地实现。`src/store.ts` 负责登录、购物车和客服上下文。

## 客服能力边界

离线体验支持快捷按钮和已显示订单的序号选择。独立客服处理自由文本和连续语音通话。语音咨询可以核对当前选中的订单状态，不执行写操作。尚未对接电话线路、真实人工排队、快递轨迹或退款到账查询。

语音输入需要支持语音识别的浏览器和麦克风权限。首次点击显示说明，再次点击才开始录入。浏览器的识别服务可能会联网，转写由用户核对后手动发送。播报尝试使用系统本地中文语音，缺少语音时继续使用文字。演示坐席仅用于同一浏览器、同一来源下的交互测试，请勿输入真实客户资料。

[历史架构草案](https://github.com/rain-zimujun/support-router/tree/main/docs/architecture) 和 [OpenAPI 接入提案](https://github.com/rain-zimujun/support-router/blob/main/docs/architecture/support.openapi.yaml) 保留早期设计。当前网页接口见[接入指南](docs/support/integration.md)。

## 构建与验证

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 类型检查并生成演示版 `dist/` |
| `npm run build:support` | 生成使用示例商品和独立客服的联调版 |
| `npm run build:api` | 类型检查并生成 Java 对接版 `dist/`。正式部署请选择这个命令 |
| `npm run preview` | 本机预览上次构建。接口版追加 `-- --mode api`，客服联调版追加 `-- --mode support` |
| `npm test` | 客服网关、订单状态、金额及请求封装单元测试 |
| `npm run test:e2e` | 浏览器流程测试，使用 5187 与 5188 两个回环端口。接口测试使用拦截的模拟响应，独立于真实 Java 服务 |
| `npm run test:e2e:support` | 在 5189 端口验证独立客服、手机端选单、转接与迟到回复处理，需先运行网关和独立服务 |
| `npm run test:e2e:live` | 真实注册、搜索、下单、客服查单，需先准备[隔离测试环境](docs/support/integration.md#完整联调) |
| `npm run format` | 用 Prettier 整理源码 |

Windows 测试默认使用本机 Edge。其他平台运行 `npx playwright install chromium` 安装 Chromium 后即可测试。可通过环境变量 `PW_CHANNEL` 调整浏览器。构建产物采用哈希路由，部署时静态托管 `dist/`，在同一来源另外配置 API 与图片的反向代理。Vite 的开发代理不会被打包到静态文件内。
