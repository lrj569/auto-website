# Astro 模板

本项目使用 Astro 框架。

## 新项目需要改的配置

| 位置 | 要配置的内容 |
| --- | --- |
| [`configs/generated-site.json`](configs/generated-site.json) | 站名 `name`、简介 `description`、项目标识 `slug`、正式域名 `canonicalUrl`、实际工具入口 `toolPath`。Astro、canonical、分享链接与 sitemap 从这里读取正式域名。 |
| [`website-config.js`](website-config.js) | `api.baseUrl`（业务 API 地址）、`api.appId`（请求头 `x-appid`）、`contact.supportEmail`、各页面的 `pageTdk`。模板中的示例值要替换成项目自己的值。 |
| [`.env.example`](.env.example) | 复制为本地 `.env` 或在部署平台设置 `PUBLIC_GOOGLE_CLIENT_ID`。默认只开放 Google 授权登录，可选的邮箱认证通过 `PUBLIC_EMAIL_AUTH_ENABLED=true` 启用。 |
| [`configs/generated-pricing.json`](configs/generated-pricing.json) | 首页和 `/pricing` 共用的价格、币种、积分与套餐 ID。由主工程的 `SyncConfiguration` 生成，套餐 `priceId` 对应业务后端的 `product_id`。 |
| [`configs/generated-public-profile.json`](configs/generated-public-profile.json) | 面向用户和爬虫的项目说明、能力、公开页面及 `/llms.txt` 链接的域名。由主工程的 `SyncConfiguration` 同步。页面与能力条目需标记为 `verified` 并填写 `evidence`，页面还需通过路由策略筛选。 |
| [`src/config/page-policies.json`](src/config/page-policies.json) | 登记每条实际存在的路由，并设置渲染方式、robots、sitemap 和 llms.txt。 |
| [`public/`](public/) 和 [`src/styles/project-fonts.ts`](src/styles/project-fonts.ts) | 更换品牌图标、分享图和 manifest 等静态资源。使用自托管项目字体时，从 `project-fonts.ts` 引入。 |

用主工程创建项目时，通过 `SyncConfiguration` 更新上面的 `generated-*.json`。站点域名以 `generated-site.json` 为准，`website-config.js` 中的 `canonical.url` 会从它派生。

### 登录与支付

- Google Cloud 的 OAuth 客户端应为 Web application。将实际站点来源加入 **Authorized JavaScript origins**。浏览器的 `PUBLIC_GOOGLE_CLIENT_ID` 和业务后端该 App ID 的 Google 登录配置须一致。后端需允许站点跨域请求，并接受 `x-appid` 和 `Authorization` 请求头。
- 登录调用 `POST /api/user/google/web-login` 换取业务 token，再调用 `GET /api/user/info` 加载账户资料。首页 One Tap 在生产构建启用，配置了 Client ID 的开发环境可手动登录。
- 首页与定价页复用 `PricingSection` 和同一份套餐配置。购买请求使用 `POST /api/pay/anyway`，将套餐 ID 作为 `price_id` 发送。

启用邮箱登录时，业务后端需在相同的 `api.baseUrl` 和 `api.appId` 下提供以下接口。

| 功能 | POST 接口 |
| --- | --- |
| 发送验证码 | `/api/user/send_code`。注册和验证码登录使用 `purpose: auth`，找回密码使用 `purpose: reset_password` |
| 邮箱密码登录 | `/api/user/login` |
| 邮箱验证码登录 | `/api/user/email_code_auth` |
| 创建账号 | `/api/user/register` |
| 重置密码 | `/api/user/reset_password` |

## 博客配置

通用模板默认关闭博客。下面的步骤用于需要博客的站点项目。

1. **准备 CMS 文章。** 在项目 CMS 发布一篇测试文章，并配置 `website-config.js` 中的 `api.baseUrl` 和 `api.appId`。Astro 服务端通过 [`lib/server-api.ts`](lib/server-api.ts) 请求 `GET /api/cms/blogList`，用 `x-appid` 区分站点。文章需要标题、正文、URL 标识和时间，封面与 SEO 字段按项目填写。
2. **配置栏目与列表。** 列表、详情查找和 sitemap 当前都采用 `class_id=0`。要读取指定栏目，在 [`BlogIndexView.tsx`](src/components/page-views/blog/BlogIndexView.tsx)、[`blogUtils.ts`](lib/blog/blogUtils.ts) 和 [`lib/sitemap.ts`](lib/sitemap.ts) 同步指定同一个栏目 ID。列表目前只读第 1 页的 20 篇，详情按 slug 在第 1 页的 100 篇中查找。文章增加后，再按需要接入分页或按 slug 查询。
3. **启用 Astro 路由。** 将 [`src/dormant/blog-routes`](src/dormant/blog-routes) 的 `index.astro` 和 `[slug].astro` 复制到站点项目的 `src/pages/blog/`，对应 `/blog` 和 `/blog/<slug>`。两个路由均使用 SSR。当前 slug 优先取包含连字符的 CMS `url`，否则从标题生成。CMS 建议提供稳定的英文连字符标识，例如 `getting-started`。
4. **登记索引策略。** 在 `src/config/page-policies.json` 登记两条路由，设置 `category: public`、`rendering: ssr`，并把各路由和视图列入 `contentWatch`。确认可公开收录后，列表页用 `sitemap: cms-index`，详情页用 `sitemap: cms-items`，两者均设置 `robots.index: true` 和 `robots.follow: true`。两条路由默认设 `llms: false`。列表页的 `configWatch` 可包含 `canonical.url` 与 `pageTdk./blog`，详情页可先填 `["canonical.url"]`。要把博客索引加入 `/llms.txt`，给 `/blog` 开启 `llms` 并补 `llmsLabel`，同时在 `generated-public-profile.json` 登记经核验的 `/blog` 条目。
5. **更新项目文案和入口。** 在 `website-config.js` 设置 `pageTdk['/blog']`，在博客列表和详情视图替换模板作者名和社交账号。需要导航入口时，在 `SiteHeader.astro` 与 `HeaderControls.tsx` 的导航配置加入 `/blog`，覆盖桌面与手机。
6. **更新站点的验证预期。** 通用模板的 [`verify-astro-routes.mjs`](scripts/verify-astro-routes.mjs) 会拒绝发布博客路由。启用博客的站点应将两条路由改为必查项，并验证各自的 PagePolicy。运行 `npm run sync:content-metadata`、`npm run check`、`npm run build`、`npm run verify:routes`，最后打开博客首页、已发布文章、一个不存在的 slug 和 `/sitemap.xml` 核对实际结果。

## 技术栈

- Astro 7，`output: 'server'`
- React 19 islands
- TypeScript
- Tailwind CSS 4
- Google Identity Services
- Vercel adapter

## 开发命令

```bash
npm install
npm run dev
npm run check
npm run sync:content-metadata
npm run verify:standards
npm run verify:islands
npm run build
npm run preview
npm run verify:routes
```

`npm run check` 执行 Astro、TypeScript 和项目技术规范校验。`predev`、`prebuild` 会自动同步稳定的 sitemap 内容指纹。`npm run build` 产出 Vercel SSR 部署结构。开发服务器端口默认是 3000；若被占用，以 Astro 实际打印的地址为准。

## 目录

```text
src/
  components/
    page-views/       页面视图
    AppProviders.tsx  React Island 的共享 Provider
    SiteHeader.astro  静态 Logo 与桌面导航
    HeaderControls.tsx 唯一持久化账户/积分岛和移动菜单
  compat/             Link、Image、Navigation 等适配组件
  entries/            需要水合的页面入口
  layouts/            Astro HTML、SEO 与公共导航布局
  pages/              Astro 文件路由与服务端端点
  styles/             全局 Tailwind 样式
components/           共享 React 组件
lib/                  API、CMS、状态与业务工具
public/               静态资源
website-config.js     站点、API、价格、TDK 与 sitemap 的配置源
src/config/page-policies.json 真实路由的渲染、索引、sitemap 与 llms.txt 策略
```

## 渲染边界

- 预渲染：`/`、`/pricing`、`/terms`、`/privacy`、`/refund`、`/404`。
- SSR：`/profile`、支付状态、`/share/[id]`。
- Endpoint：`/robots.txt`、`/sitemap.xml`、`/llms.txt`。
- React islands：账户控件、首页与定价交互、个人中心和支付成功提示；Logo、桌面导航、Hero、Footer 和公开正文保持服务端 HTML。
- 公共标题、description、canonical、robots、Open Graph 和 Twitter 标签由 `src/layouts/BaseLayout.astro` 输出到原始 HTML。

## Islands 与账户状态

- `HeaderControls.tsx` 是唯一账户驱动，使用 `client:load` 和 `transition:persist`。
- `lib/providers/user-store.ts` 通过 `useSyncExternalStore` 向独立 React roots 发布同一份账户/积分快照。
- 用户信息请求具备并发 Promise 去重、60 秒新鲜度、用户 ID 隔离和迟到响应隔离。
- 页面隐藏时停止兜底刷新；重新可见或聚焦时仅在数据过期后刷新。
- Profile 复用全局账户摘要，只单独请求作品、账单等页面私有数据。
- `/profile`、支付状态和分享状态返回 `Cache-Control: private, no-store`。

新增页面前先阅读 `docs/astro-project-development-standard.md`；涉及 SSR 数据、客户端水合、缓存、媒体或首屏性能时必须阅读 `docs/astro-ssr-performance-standard.md`；新增交互岛还需阅读 `docs/astro-islands-architecture.md`。

默认实现原则是“服务端 HTML + 最小 React Islands”：公开正文、metadata、JSON-LD 与首次公共数据在 Astro/服务端完成；弹框、账户、上传、进度、浏览器 API 等交互在客户端完成。同一份 SSR 数据只获取一次并通过 props 复用，禁止 metadata、正文和 `useEffect` 重复请求。

## 部署

`vercel.json` 使用 Astro 构建配置。部署时检查以下设置。

- Node 版本满足 `>=22.12.0`
- Build Command 为 `npm run build`
- Framework Preset 为 Astro
- Google Web Client ID、业务 API 与支付配置完整
- 深层 URL 可直接打开和刷新

## 验收边界

本地类型检查和生产构建只证明源代码与构建层通过。真实 Google 账号、积分刷新、生成请求、支付回跳、CMS 线上数据、Vercel 预览部署和性能 A/B 需要在有凭据及部署地址的环境中另行验证。
