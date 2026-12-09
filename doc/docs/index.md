# 便捷搜索浏览器插件

在搜索结果页快速切换搜索引擎，继续搜索相同关键词；支持页面悬浮切换条、划词悬浮搜索与复制、右键菜单搜索与快捷键切换。支持中英文界面、在线引擎目录、拖拽排序与自动保存，适配 Chrome、Edge 与 Firefox 浏览器。

[GitHub 仓库][1] · [Releases 下载][3] · [Chrome 扩展商店][4] · [Edge 扩展商店][5]

## 功能亮点

- **多引擎快捷切换**：内置 Google、百度、必应和小红书，支持通过弹窗、搜索页悬浮切换条及全局快捷键（`Alt+Shift+P / N`，macOS 为 `⌥+Shift+P / N`）一键切换；按住 `⌘/Ctrl` 点击或鼠标中键可临时在新标签页打开。
- **搜索页悬浮切换条**：在匹配的搜索结果页自动展示切换条，支持 **侧边吸附把手（默认）** 与 **右下角悬浮胶囊条** 双形态互切；胶囊条支持仅显示图标模式，自动适配明暗主题。
- **划词悬浮工具栏**：在任意网页选中文本后弹出极简纯图标工具栏，支持快捷搜索、一键复制、站内搜索（可选引擎，默认关闭）、自定义动作图标位置、按住 `Option/Alt` 触发以及按网站屏蔽（黑名单）。
- **弹窗可选搜索框**：弹窗视觉全面升级并支持深色模式，可在设置中开启「在弹窗显示搜索框」（默认关闭），在任意网页直接输入或修改关键词搜索。
- **右键搜索开关**：支持在设置中开启或关闭右键菜单搜索，关闭后自动清理右键菜单。
- **在线引擎目录与投稿**：实时获取中英文搜索引擎目录（内置 35+ 常用引擎），支持分类筛选、批量添加、离线缓存回退，以及在弹窗内直接「推荐新引擎」供审核上架。
- **AI 辅助提取搜索网址**：设置页内置三步教程与可一键复制的专用 Prompt，帮助新手借助 AI 工具快速提取精简 `%s` 搜索网址。
- **分类设置与自动保存**：设置页采用左侧分类导航布局，修改后自动保存；支持中英文切换、用户反馈（可选留邮箱）与商店评分入口。
- **多浏览器支持**：支持 Chrome、Microsoft Edge 与 Firefox（109+）浏览器。

## 截图

![便捷搜索界面][2]

## 视频演示

<iframe width="100%" height="480px" src="https://www.youtube.com/embed/pE7IEA4xJAk?si=6jT0s_b6H2v8Wlqi" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>

## 安装

### 扩展商店

- [Chrome 扩展商店][4]
- [Microsoft Edge 扩展商店][5]

### 开发者模式

1. 前往 [GitHub Releases][3] 下载并解压插件压缩包（Chrome/Edge 选择 `quickSearch.zip`，Firefox 选择 `quickSearch-firefox.zip`）。
2. Chrome 打开 `chrome://extensions`、Edge 打开 `edge://extensions`，开启“开发者模式”并加载解压目录；Firefox 打开 `about:debugging#/runtime/this-firefox` 临时载入 `manifest.json`。

## 使用与设置

1. 在搜索结果页点击扩展图标、使用页面右侧悬浮切换条，或按 `Alt+Shift+P / N`（macOS：`⌥+Shift+P / N`）即可切换搜索引擎。
2. 在任意网页选中关键词后，划词悬浮工具栏会提供一键搜索、复制与站内搜索；点击末尾禁用图标可将当前网站加入黑名单，也可切换为按住 `Option/Alt` 划词触发。
3. 打开「设置」页可按分类管理搜索引擎、常规与交互、划词工具栏、数据与备份以及反馈与评分；所有修改自动保存并实时生效。

切换搜索引擎默认在当前标签页打开；开启「在新标签页打开」后会保留当前页面，也可随时通过 `⌘/Ctrl + 点击` 或鼠标中键临时在新标签页打开。右键搜索与划词搜索始终在新标签页打开。

## 自定义搜索

将搜索网址中的关键词替换为 `%s`。例如，把 `https://www.baidu.com/s?wd=便捷搜索` 改为 `https://www.baidu.com/s?wd=%s`，填写名称后自动保存。如果不熟悉网址参数，可在设置页搜索引擎列表底部展开「✨ 不会写搜索网址？用 AI 一键提取」复制提示词给任意 AI 工具生成。

以下网址可以通过「自定义」手动添加使用：

| 名称 | 搜索网址 |
| --- | --- |
| 知乎 | `https://www.zhihu.com/search?type=content&q=%s` |
| B站 | `https://search.bilibili.com/all?keyword=%s` |
| 微博 | `https://s.weibo.com/weibo?q=%s` |
| 抖音 | `https://www.douyin.com/search/%s` |
| 小红书 | `https://www.xiaohongshu.com/search_result?keyword=%s&type=51` |
| GitHub | `https://github.com/search?q=%s&type=repositories` |
| 豆瓣 | `https://www.douban.com/search?q=%s` |
| 淘宝 | `https://s.taobao.com/search?page=1&q=%s&tab=all` |
| 京东 | `https://search.jd.com/Search?enc=utf-8&keyword=%s` |
| 搜狗微信 | `https://weixin.sogou.com/weixin?type=2&query=%s` |
| X | `https://x.com/search?q=%s&src=typed_query` |
| YouTube | `https://www.youtube.com/results?search_query=%s` |

## 导入与导出

在设置页的「数据与备份」区域，点击「导出配置」可下载当前搜索引擎和搜索偏好的 JSON 备份。

恢复备份时，点击「导入配置」选择之前导出的 JSON 文件，校验通过后会自动保存生效。导入的配置会替换当前列表；如果只想增加几个搜索引擎，请使用「添加引擎」。

## 数据安全

1. **信息收集**：本插件不会主动收集、存储或上传任何个人身份信息、浏览历史或搜索内容。所有搜索引擎配置与偏好仅保存在本地浏览器或通过浏览器同步机制在你的设备间同步。
2. **主动反馈与投稿**：仅当你主动在设置页提交「用户反馈」或「推荐新引擎」时，才会向官方服务发送你填写的内容；反馈提交时会附带浏览器版本、操作系统等基础诊断信息，**仅用于排查和修复 Bug**。
3. **权限说明**：插件请求的权限仅用于读取和修改当前标签页（切换搜索引擎）、保存自定义配置、提供右键菜单以及在网页中展示悬浮切换条与划词工具栏。
4. **第三方服务**：本插件不集成任何第三方广告或行为追踪服务。

## 开源协议

本项目采用 [MIT License](https://github.com/lemon-codehub/SearchCrutch/blob/master/LICENSE) 开源。

## 更新日志

### v1.0.6

**2026.12.9**

- **工程化升级与多端支持**：迁移至 WXT + TypeScript + React + Vitest 架构，新增 Firefox（MV3）浏览器支持并支持一键双端打包。
- **搜索页悬浮切换条**：新增「侧边吸附把手（默认）」与「右下角悬浮胶囊条」双形态切换，引擎名称前显示网站图标，胶囊条支持「仅显示图标」紧凑模式与 `⌘/Ctrl + 点击` 新标签打开。
- **划词悬浮工具栏**：参考 Selection Command 新增极简纯图标划词工具栏，支持快捷搜索、一键复制、站内搜索（可切换引擎，默认关闭）、自定义动作图标位置（默认靠右）、显示/隐藏「禁用当前网站」图标、按住 `Option/Alt` 触发以及按域名屏蔽黑名单。
- **快捷键与弹窗升级**：快捷键（`Alt+Shift+P / N`）现在可在搜索页直接跳转切换上/下一个引擎；弹窗视觉全面升级、支持深色模式与更紧凑宽度，新增可选的弹窗搜索框开关（默认关闭），设置入口移至底部。
- **右键搜索开关**：支持在设置中关闭右键菜单搜索，关闭后自动移除右键菜单。
- **设置页重构与自动保存**：重构为左侧分类导航（搜索引擎 / 常规与交互 / 划词工具栏 / 数据与备份 / 反馈与评分），支持深色模式、划词栏实时预览、AI 提取搜索网址教程与一键复制 Prompt，并将所有设置升级为自动保存。
- **多语言支持**：完整支持简体中文与 English 界面，默认跟随浏览器语言，可在设置中手动切换并同步更新右键菜单与在线目录语言。
- **PocketBase 后端、用户反馈与投稿**：部署 PocketBase 后端管理在线引擎目录（扩充至 35+ 常用引擎），新增设置页「反馈与评分」入口（含 Chrome / Edge 商店评分引导与附带浏览器诊断信息的反馈提交）以及「推荐新引擎」投稿与审核自动上架机制。

### v1.0.5

**2026.10.8**

- 搜索引擎支持拖拽排序，保存后的顺序同步到弹窗和右键菜单。
- 添加搜索引擎时支持在线搜索、分类筛选和批量添加，并保留手动添加入口。
- 在线搜索引擎列表通过 JSON 文件维护，加载失败时使用缓存或内置列表。
- 优化设置界面，增加“保存设置”按钮和保存状态提示，精简页面文案。
- 修复修改搜索引擎后，浏览器重启或后台唤醒时右键菜单失效的问题，兼容旧配置中的空项。
- 设置页新增 GitHub 仓库入口，完善使用和配置维护说明。
- 采用 MIT 协议开源。

### v1.0.4
**2025.8.10**

- 右键搜索使用新标签页打开
- 切换搜索引擎默认当前标签页
- 内置搜狗搜索改为小红书
- 备份恢复改为导出导入

### v1.0.3
**2025.8.7**
- 适配 Chrome Manifest V3
- 优化设置界面
- 优化切换样式

### v1.0.2
**2023.11.9**

修复右键搜索失效问题

### v1.0.1
**2022.12.22**

1、支持新标签页打开搜索结果

2、修复右键搜索已知问题

3、更新使用文档、建议反馈入口

[1]: https://github.com/lemon-codehub/SearchCrutch
[2]: /cover.jpg
[3]: https://github.com/lemon-codehub/SearchCrutch/releases
[4]: https://chromewebstore.google.com/detail/%E4%BE%BF%E6%8D%B7%E6%90%9C%E7%B4%A2/oldegmeclddhhdpeaedkbfphghkmhnid
[5]: https://microsoftedge.microsoft.com/addons/detail/mpobbihlicncajephnnbcdjmgfinplpf
