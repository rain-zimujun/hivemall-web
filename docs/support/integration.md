# HiveMall 网页客服接入

网页通过同源 HTTP 接口分别访问 [hivemall-api](https://github.com/rain-zimujun/hivemall-api) 与 [support-router 的 HiveMall 网关](https://github.com/rain-zimujun/support-router/tree/main/integrations/hivemall)。三个仓库可放在不同目录和机器上。

| 前端命令 | 商品与订单 | 客服 |
| --- | --- | --- |
| `npm run dev` | 本地示例数据 | 快捷按钮查单、跳转和同浏览器坐席演示 |
| `npm run dev:support` | 本地示例数据 | 独立网关与真实意图识别 |
| `npm run dev:api` | Java 商城 API | 默认使用独立网关。可用 `VITE_SUPPORT_ROUTER=false` 关闭 |

## 本地启动

1. 在 [support-router](https://github.com/rain-zimujun/support-router/tree/main/integrations/hivemall#先运行网页客服) 根目录按指南启动路由与网关，默认端口分别为 8002 和 8003。文字问答无需模型、向量数据库或商城后端。
2. 在本仓库根目录运行 `npm ci`，然后运行 `npm run dev:support`。打开终端中的网页地址，点「智能客服」并依次输入“退款”“查进度”“那怎么取消”“不要取消退款”。手机可从底部「客服」进入。
3. 需要真实业务数据时，先按 [后端说明](https://github.com/rain-zimujun/hivemall-api) 启动 Java、MySQL、Redis 和 RabbitMQ，再在本仓库运行 `npm run dev:api`。

若端口不同，在本仓库根目录的 `.env.local` 中覆盖开发代理目标，修改后重启 Vite。

```dotenv
MALL_SERVER=http://127.0.0.1:28019
SUPPORT_GATEWAY=http://127.0.0.1:8003
VITE_SUPPORT_ROUTER=true
```

## 调用边界

如需连续语音通话，请单独开启 [LiveKit 语音通话](voice.md)。下面的文字问答配置无需修改。

- 浏览器使用 `POST /support/route`，只传当前文本和可选的上一轮主题标记。请求不带登录凭证。网关固定请求 `/v1/projects/hivemall/route`。清空对话、切换账号或转接后重置主题。请勿在演示中输入隐私数据。
- 网页只接受已知按钮和只读动作。在已展示的选单内处理序号。查单使用商城的登录态，重新请求订单列表或详情。聊天回复不能发起取消、退款或付款。
- 识别逻辑、话术及回归样例统一维护在 [客服项目配置](https://github.com/rain-zimujun/support-router/blob/main/projects/hivemall.json) 和 [回归集](https://github.com/rain-zimujun/support-router/blob/main/tests/hivemall_cases.json)。网关故障时显示错误，不猜测答复。
- 完整购物助手也挂载同一个问答接口。若将 `SUPPORT_GATEWAY` 指向 8001，网页仍只调用 `/support/route`。购物助手的模型回退、写操作确认、清理历史接口仅由可信业务服务调用。

## 部署

使用 `npm run build:api` 生成 `dist/`。静态文件服务器使用哈希路由，反向代理按下表精确分流。Vite 开发代理不会随构建产物发布。

| 同源路径 | 内网目标 |
| --- | --- |
| `/api/v1/`、`/upload/`、`/goods-img/` | 商城后端，默认 28019 |
| 仅 `POST /support/route` | 商城网关，默认 8003 |
| 可选 `POST /support/voice/session` | 可信网关认证后向语音服务申请票据，默认 8004。详见[通话配置](voice.md) |

路由密钥、模型密钥与购物助手内部凭证只保存在服务器上。请勿写入 `VITE_*`、静态文件或浏览器存储。

## 完整联调

`npm run test:e2e` 自行启动本地演示和模拟商城接口。`npm run test:e2e:support` 使用真实客服，先设置可用的 `SUPPORT_GATEWAY`。两者各自独立运行。

`npm run test:e2e:live` 通过浏览器注册临时账号，搜索商品、填写地址、加入购物车并提交订单，随后验证客服查询和取消指引。**测试会写入账号、地址和订单并占用库存**，请使用从商城初始化脚本新建的隔离环境。两个目标必须是本机回环地址。完成后可销毁测试环境。

```powershell
$env:MALL_SERVER = 'http://127.0.0.1:28019'
$env:SUPPORT_GATEWAY = 'http://127.0.0.1:8003'
$env:HIVEMALL_TEST_MUTATIONS = '1'
npm run test:e2e:live
```
