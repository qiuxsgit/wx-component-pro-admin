# 前端编码规范

> 质量门控：`npm run typecheck` + `npm run lint`（零 error）+ `npm run test` + `npm run build`
> 四项通过，方可提交／标记完成。Node 20（`nvm use`）。

## 目录与命名

- 组件文件 `PascalCase.tsx`，一个文件一个主组件（同文件内的私有子组件不导出）
- 非组件模块 `camelCase.ts`（`api.ts`、`funcids.ts`）
- `src/components/ui/` 是 shadcn 原语层，**只放无业务语义的通用件**；带业务含义的放 `src/components/`
- 页面放 `src/features/<域>/`，域与设计 §6 的信息架构一致：`setup` / `auth` / `platform` / `account`
- import 用 `@/` 别名，不用 `../../..`

## 数据获取

- **只经 `src/lib/api.ts`**。业务代码不出现 `fetch`（ESLint 会拦）
- 每个端点在 `src/lib/queries.ts` 里有一个 hook；`queryKey` 只从 `qk` 常量取，不手写字符串
- `retry: false` 是全局默认，别在单个查询里打开——信封错误重试一次也不会变对
- 写操作用 `useMutation`，在 `onSettled` 里 `invalidateQueries`；失败也要 invalidate，
  因为服务端可能已经改了状态（重放就是这样）

## 样式

- 管理端按桌面布局设计、开发和验收。主内容区左右各留 22px，列表、表格和多栏设置页占满侧栏以外的可用宽度。弹窗和单列短表单可按内容限制宽度。
- 颜色**只用** `styles/tokens.css` 的变量（经 Tailwind 映射成 `bg-surface` / `text-muted` /
  `border-border` / `text-ok` …）。**禁止**写死 `#rrggbb`，**禁止** `bg-slate-*` 这类自带调色板
- 状态色只有四种（ok / warn / bad / idle）。要"第五种状态"时先想清楚它属于哪一种
- 数据看板的指标和趋势通过 `--chart-*` 区分数据系列。
- `--accent` 只用于可交互元素
- 明暗主题靠 `:root[data-theme]` 换同名变量的值，不写第二套类名
- 等宽用 `<Mono>`，不要各处手写 `font-mono`

## 组件写法

- 函数组件 + `export function Foo()`，不用 `React.FC`
- props 用 `React.ComponentProps<'div'>` 之类派生，别手抄 HTML 属性表
- 变体用 `cva`，`className` 合并用 `cn()`
- **不在渲染期写 ref / 改状态**（`react-hooks/refs` 会拦）
- 列表 `key` 用业务 id，不用数组下标

## 类型

- 接口响应类型写在 `src/lib/types.ts`，字段名与服务端 JSON **逐字保持一致**（保留下划线命名）。
  转驼峰要多一层映射，那层映射是纯粹的出错机会
- 禁止 `any`；确实未知用 `unknown` 再收窄
- 服务端 `BIGINT` 主键在类型里是 `string`，**不要**改成 `number`

## 表单

- react-hook-form + zod，schema 与组件分文件（`schema.ts`），**schema 要有单测**
- 与服务端有对应校验的规则，注释里写清服务端那侧的约束
  （例：密码长度数的是**字节**，因为 Go 的 `len(string)` 数字节）
- 错误呈现：字段级用 `FieldError`，提交级用 `Alert tone="bad"`。**不用 toast**

## 测试

- Vitest + Testing Library。只测两类东西：
  1. **纯逻辑**（api 信封解包与错误分流、表单 schema、格式化）
  2. **容易错且错了难查的流程**（引导三态：未初始化 / 未登录 / 已登录）
- 断言用用户看得见的东西（`findByText` / `findByRole`），不断言 class 名
- 网络一律 `vi.stubGlobal('fetch', …)`，**禁止真发请求**
- **不做 E2E**（设计 §2 明确不做）

## 提交

- Conventional Commits 前缀
- 只 `git add` 本任务涉及的文件，**禁止** `git add -A` / `git add .`
- 结构性改动（新增/删除/重命名 页面、路由、`lib/` 模块、核心组件）收尾时提示用户跑
  `/code-map-update` 同步父仓 `docs/code-map/admin.md`
