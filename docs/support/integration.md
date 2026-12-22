# HiveMall 独立客服接入

商城保留订单、商品、登录、人工接待和操作确认。[support-router](https://github.com/rain-zimujun/support-router) 是单独部署的 HTTP 服务，维护每个项目自己的问法、话术与意图规则。两边可分开升级。此处说明已经实现的文字客服，[完整客服架构提案](README.md) 还包含未来的语音与电话规划。

| 入口 | 怎样调用 | 结果如何使用 |
| --- | --- | --- |
| 默认体验 `npm run dev` | 仅使用浏览器里的简化演示逻辑 | 离线体验商品、订单和转接演示 |
| `npm run dev:support` | 浏览器 → 同源 `POST /support/route` → 商城网关 → 独立客服 | 显示话术，必要时读取示例订单。未命中时追问 |
| `npm run dev:api` 配合 `VITE_SUPPORT_ROUTER=true` | 走同一套网关，业务数据按原方式访问 Java | 只按登录权限查询，变更订单需去详情页操作 |
| Python 购物助手 `POST /agent/chat` | 服务器先检查待确认操作，再向独立客服请求意图 | 常见问题直接通过 SSE 回复。动态购物需求和未命中问题交给原有 LangGraph 流程 |

## 本地运行

下面假定两个仓库都克隆到同一个工作目录。三个终端分别从这个目录开始。Python 3.11+ 和 Node.js 22.12+ 即可体验示例订单。对外只需保留网页入口，本机测试建议只监听回环地址。

### 1. 启动独立客服

```sh
git clone https://github.com/rain-zimujun/support-router.git
cd support-router
python -m pip install -r requirements.txt
python -m support_router --demo --watch
```

服务监听 `127.0.0.1:8002`。在此仓库运行 `python example.py` 可以比较“退款 → 查进度”在商城与课堂项目中的不同答复。两套知识库都只是演示配置。

### 2. 启动轻量商城网关

Windows PowerShell 可以使用以下命令。示例值只适用于本机演示。

```powershell
Set-Location hivemall-api/python-agent
python -m pip install "fastapi>=0.115,<1" "uvicorn>=0.30,<1" "pydantic>=2.7,<3" "httpx>=0.27,<1"
$env:SUPPORT_ROUTER_URL = "http://127.0.0.1:8002"
$env:SUPPORT_ROUTER_KEY = "local-demo-hivemall"
python -m uvicorn support_gateway:app --host 127.0.0.1 --port 8003
```

macOS 或 Linux 下进入同一目录，安装相同依赖，用 `export SUPPORT_ROUTER_URL=http://127.0.0.1:8002` 和 `export SUPPORT_ROUTER_KEY=local-demo-hivemall` 设置环境变量。

[网关](../../../python-agent/support_gateway.py) 固定调用 `POST /v1/projects/hivemall/route`。浏览器只传当前问题和可选的上一轮主题标记。网关遮挡常见邮箱、长号码及示例订单号，不转发用户 token、Cookie、账号或整笔订单。脱敏有局限，请不要在演示中输入敏感信息。

### 3. 打开商城

```sh
cd hivemall-api/frontend
npm ci
npm run dev:support
```

桌面端点右下角「智能客服」，手机点底部「客服」。看到「示例商城 · 智能问答」即进入联调模式。命令行会显示实际访问地址。

| 试着输入 | 预期行为 |
| --- | --- |
| 退款 → 第二个 → 那怎么取消 → 不要取消退款 | 从退款进度转入撤回咨询，最后尊重否定，订单不变 |
| 别给我转人工我想查订单 → 第二个 | 从本轮展示的订单中选择第二笔，避免误转接 |
| 怎么取消订单 / 帮我取消订单 | 区分方法与请求。网页只提供详情入口 |
| 我想改地址，顺便查发货没 → 第一个 | 先询问处理顺序，再解释地址簿的限制 |
| 不用查了，转人工 | 暂停机器人，进入本浏览器的演示接待 |

## 换成真实业务

- 在服务器配置 `SUPPORT_ROUTER_URL` 和 `SUPPORT_ROUTER_KEY`。生产环境用独立的随机服务密钥，与路由服务中 `SUPPORT_PROJECT_KEYS` 的 `hivemall` 项对应。不要把密钥写进前端、静态文件或带 `VITE_` 前缀的变量。
- 可使用轻量网关，也可在已有 [Python 购物助手](../../../python-agent/README.md) 上启用同一个 `/support/route`。运行完整助手时请按其说明配置 Redis、模型和业务服务。在开发环境中把前端 `.env.local` 的 `SUPPORT_GATEWAY` 指向该服务，例如 `http://127.0.0.1:8001`。
- Java 联调或部署时，在 `frontend/.env.local` 设置 `VITE_SUPPORT_ROUTER=true`，运行 `npm run dev:api` 或 `npm run build:api`。部署静态文件时需用同源反向代理把 `POST /support/route` 精确转发给商城网关。Vite 代理只用于开发和本机预览。业务路由 `/api/v1/` 仍指向 Java。不要对浏览器公开购物助手内部的聊天、确认和历史管理接口。
- 路由建议中只有核对当前订单、展示商品资料与请求人工等受支持动作能触发网页流程。新业务动作需要宿主显式接入。独立服务不持有业务权限。网页无法读取物流城市和退款到账时间，也不能代办订单取消。
- 上一轮主题保存在当前网页会话或对应购物线程。新对话、用户切换、客服接管后不沿用旧选项。旧回合迟到的回复会被丢弃。服务已启用但超时或返回异常时，提示重试，避免将未经判断的请求升级为有写权限的工具调用。

## 维护话术与验证

优先在 [商城知识库](https://github.com/rain-zimujun/support-router/blob/main/projects/hivemall.json) 修改 `examples` 和 `reply`，再补充相近问法的反例。真实私有知识库通过 `SUPPORT_PROJECT_DIR` 挂载，在服务端执行 `python -m support_router --check`。启用 `--watch` 时该项目的有效新配置可独立生效。新增意图使用原有按钮和动作时不需要重新编译前端。

| 目录 | 命令 | 范围 |
| --- | --- | --- |
| `support-router` | `python -m pip install -r requirements-dev.txt` 后执行 `python -m pytest -q` | 规则、项目隔离、无效配置回退和接口契约 |
| `hivemall-api/python-agent` | 按项目安装完整依赖及 pytest，执行 `python -m pytest -q tests/test_tools_mock.py tests/test_support.py` | 模拟外部调用，验证话术、购物工具和二次确认 |
| `hivemall-api/frontend` | `npm test` 和 `npm run test:e2e` | 单元测试与常规商城流程 |
| `hivemall-api/frontend` | `npm run test:e2e:support` | 前两步服务保持运行。浏览器在 5189 端口连接本机真实路由，订单使用示例数据 |
