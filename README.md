# 墨页 Folio

[在线打开墨页](https://duanyuanzhe.github.io/folio-wechat/) · [本地部署](#本地运行) · [查看主题效果](#主题和模板)

一个可以自己部署的微信公众号图文排版工作台。免费，无需注册，无充值入口，无水印。可以直接写文章，也可以先选整篇模板，再把示例文字和照片换成自己的。

![墨页工作台，左侧写稿、中间手机预览、右侧调整主题](docs/workspace.png)

## 写一篇图文

1. 点击「新建」或「模板库」。选模板会创建新文稿，保留原稿。
2. 在左侧直接编辑，或切到 Markdown。用「插入组件」添加双图、三图、图注、摘要、列表、表格和文末落款。点击配图可换图、排序或删除。
3. 在「排版样式」中切换主题，调整字体、主题色、字号、行高、字距、段距、页边距和图片圆角。中间的手机和电脑预览会同步更新，也可以放大查看。
4. 点击「复制到公众号」，在微信公众号后台的正文区域粘贴，检查文章标题是否重复，发送手机预览。微信可能过滤样式或无法转存某些图片。如有缺图，可在「导出 → 全部配图」下载按顺序编号的图片，再上传到公众号后台。

墨页在浏览器里生成带行内样式的富文本，不需要提供公众号凭据。复制操作不会发布文章。实际显示以微信预览为准。

## 主题和模板

内置 20 套主题、8 套整篇模板、19 个可编辑组件。主题会改变标题、引用、配色和字体，适合用同一份稿件比较不同效果。

![山岚、书笺、薄荷三套主题的同文对比](docs/themes.png)

| 想写的内容 | 推荐整篇模板 | 推荐主题 |
| --- | --- | --- |
| 旅行、摄影、生活 | 山野随笔、摄影图集、灵感清单 | 山岚、薄荷 |
| 读书、个人专栏 | 阅读札记、深度观察 | 书笺、水墨 |
| 技术教程、项目总结 | 步骤教程、项目复盘 | 简白、深蓝 |
| 读书会、活动预告 | 活动邀请 | 暖杏、陶红 |

## 草稿、备份和隐私

- 点击顶部文稿名称可打开草稿列表，切换、重命名、复制或删除文稿。编辑后自动保存至当前浏览器的 IndexedDB，也可用 `⌘ S` 或 `Ctrl S` 保存。当两个标签页修改同一份旧稿时，发生冲突的内容会另存为副本。
- **本机地址和线上地址的草稿彼此独立。** 换浏览器、域名或端口也会切换存储空间。清除站点数据、关闭无痕窗口或磁盘空间不足可能导致草稿丢失。定期导出「墨页原稿」，换设备时再导入。
- 应用没有账号服务、数据上报或云同步。内置照片、图标和代码均随应用分发。打开含外链图片的内容时，浏览器会向图片所在站点发起请求。对隐私敏感的稿件建议使用本机版和本地图片。
- 部分图片会保留原文件及元数据，请在公开分享前检查。大图会在本地尝试缩放压缩，动画 GIF 保留原文件。外链图片若受跨域限制，可先换成本地图片再导出。

| 文件 | 用途 |
| --- | --- |
| 墨页原稿 `.folio` | 保存正文、排版参数和本地图片。支持重新导入，外链图片保留原链接 |
| HTML | 带行内样式和内嵌图片的独立网页，可离线查看 |
| PNG | 手机宽度长图。超长文章请分段导出 |
| Markdown | 便于二次编辑，图片和复杂组件可能带内嵌 HTML |
| ZIP | 按出现顺序提取文章配图 |
| TXT | 纯文字 |

支持导入墨页原稿、Markdown、HTML 和 TXT。导入时会过滤脚本和不支持的样式。普通文件上限 32 MB，墨页原稿上限 64 MB，本地单张图片上限 30 MB。

## 本地运行

使用 Node.js 22.12 或更高版本，以及 npm。

```bash
git clone https://github.com/duanyuanzhe/folio-wechat.git
cd folio-wechat
npm ci
npm run build
npm start
```

打开 [http://127.0.0.1:4176/](http://127.0.0.1:4176/)。本地静态服务器只监听回环地址，按 `Ctrl C` 停止。需要更换端口时可用 `PORT=4177 npm start`。

### macOS 登录后自动运行

完成构建后，先停止手动启动的服务，在项目目录运行以下命令。无需 sudo。

```bash
bash scripts/macos-install.sh
```

脚本将构建产物复制到 `~/Library/Application Support/FolioWechat/`，并创建当前用户的登录启动项 `~/Library/LaunchAgents/io.github.duanyuanzhe.folio-wechat.plist`。更新代码后重新构建并运行安装脚本即可。如需卸载本地服务，运行以下命令，浏览器草稿会保留。

```bash
bash scripts/macos-uninstall.sh
```

### 自行部署和开发

- `npm run dev` 启动开发服务器，`npm run check` 检查 TypeScript 类型。
- `npm run build` 生成纯静态目录 `dist/`。将目录内容放到支持 HTTPS 的静态站点即可，可部署在子目录。请通过 HTTPS 或本机回环地址访问，以便使用浏览器剪贴板等接口。
- 技术栈包括 Vue 3、TypeScript、Tiptap、Vite 和 IndexedDB。主题参数在 [themes.ts](src/core/themes.ts)，模板在 [library.ts](src/core/library.ts)，排版渲染器在 [render.ts](src/core/render.ts)。

## 授权与素材

本项目为独立实现，源码使用 [MIT 许可证](LICENSE)。本项目与微信官方无隶属关系。

内置示例照片经 Wikimedia Commons 获取，采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。

- Pixel.la Free Stock Photos 的 [雾林](https://commons.wikimedia.org/wiki/File:Mountains-forest-fog-mist_%2824244093431%29.jpg) 和 [山脊](https://commons.wikimedia.org/wiki/File:Mountains-fog-green-beauty_%2823958764519%29.jpg)
- Bonnie Moreland 的 [山湖](https://commons.wikimedia.org/wiki/File:Lake_Mountain_Landscape.jpg)
