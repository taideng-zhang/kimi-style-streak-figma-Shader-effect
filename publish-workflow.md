# Figma Community 发布流程

这份流程覆盖 shader、generative plugin、classic plugin 和 widget。先把作品做成默认就能用的结果，再一次性填完发布页。发布弹窗在退出登录后会清空，所以账号检查和素材准备要放在打开弹窗之前。

官方步骤以 Figma Help Center 为准：

- [Publish shaders](https://help.figma.com/hc/en-us/articles/43029251008663-Publish-shaders-to-the-Figma-Community)
- [Shader review guidelines](https://help.figma.com/hc/en-us/articles/43029233324695-Shader-review-guidelines)
- [Publish generative plugins](https://help.figma.com/hc/en-us/articles/43029200314135-Publish-generative-plugins-to-the-Figma-Community)
- [Publish classic plugins](https://help.figma.com/hc/en-us/articles/360042293394-Publish-classic-plugins-to-the-Figma-Community)
- [Publish widgets](https://help.figma.com/hc/en-us/articles/4410337103639-Publish-widgets-to-the-Figma-Community)
- [Plugin and widget review guidelines](https://help.figma.com/hc/en-us/articles/360039958914-Plugin-and-widget-review-guidelines)

## 1. 先写产品说明，再写代码

在动手前写下这 6 项，并让作者确认：

1. 用户要完成的事。例如把一张照片处理成背景。
2. 资源类型。Shader 再分成 effect 和 fill。Effect 处理图层已有画面。Fill 自己生成像素。
3. 默认结果。大多数人不会改参数，所以默认值就是成品。
4. 适用输入和会失败的输入。
5. 必须暴露的控件，以及每个控件的范围和默认值。
6. 明确不做的事。例如不改图层尺寸，不加文字，不使用别人的 logo。

把这份说明存成 `product-brief.md`。之后改控件、默认值或色值，先改说明，再改代码。

名称里不要放别人的品牌，除非你有书面许可。Listing 不能暗示不存在的官方关系。控件标签如果带品牌名，也按同一条规则处理。

## 2. 在 Figma 里创建并更新

Shader 和 generative plugin 用 Figma MCP 写入账号库。

1. 调用 `whoami`，确认计划和账号。
2. 创建时只得到起步代码。立刻读取返回的源文件，再写入完整替换文件。
3. 更新前先读取 Figma 里的当前源码。以 Figma 里的版本为准，不要用过期的本地副本覆盖。
4. Shader 更新必须提交完整 `main.ts`，并且 `kind` 与现有资源一致。
5. Generative plugin 更新提交完整的 `code.ts`，界面有变化时同时提交完整的 `ui.html`。不要在源码里放密钥。
6. 编译失败时，按返回的报错做最小修正，只重试一次。仍然失败就停下来，把报错交给作者。
7. 用 git 记录本地历史。Figma 里继续更新同一个资源，不要为了留版本另建一个。
8. 每次作者确认一版可回退的结果后，提交一次。提交说明写用户能看到的变化。
9. 发布到 Community 的那一版打一个 tag，例如 `community-2026-12-29`。之后要回退时，从对应提交或 tag 取出源码，再写回同一个 Figma 资源。
10. `backup/` 只作为 git 建立之前的旧副本。有了提交记录后，以 git 历史为准。

Classic plugin 和 widget 按各自的开发方式构建。发布前确认桌面端能运行，并且没有崩溃。

## 3. 按审核要求测试

Shader 至少检查这些情况：

- 作者点名的画幅和图层尺寸。
- 每个控件的最小值、默认值和最大值。
- 旋转、遮罩、裁切框，以及图层自身的透明度。
- 透明边缘没有黑边。
- 同一页放多个实例时仍然可用。

如果 shader 会动，让它连续运行一段时间。如果它响应鼠标，检查没有鼠标、贴边和中途离开这三种情况。

Plugin 和 widget 至少检查主流程、空选择、错误输入、重复运行，以及关闭后文件是否保持可编辑。

把测试结果记下来。没有跑过的项写成未检查，不要写成已通过。

## 4. 准备发布材料

在打开 Publish 之前准备好这些内容：

| 材料 | 要求 |
| --- | --- |
| 名称 | 说明作品做什么。避免未授权品牌名。 |
| Tagline | 一句话说明结果。 |
| Description | 写清用途、默认行为、主要控件、适用输入。 |
| Category | 选用户会去浏览的那一类，不要默认留在 Other。 |
| Tags | 最多 5 个，每个词都对应真实能力。 |
| Icon | 128 x 128。用作品自己的真实输出，不要放 logo 和文字。 |
| Thumbnail | 1920 x 1080。同样用真实输出。 |
| Carousel | 最多 9 张。覆盖说明里承诺的输入类型。 |
| 发布身份 | 本人、团队或组织。 |
| Support contact | 默认填 `shixin.world`。作者当场改成别的值时，用作者给的值。 |
| 2FA | 先在账号设置里打开。Widget 和 classic plugin 的文档明确要求 2FA。这次发布 shader 时，弹窗也拦住了未开启 2FA 的账号。 |

Icon、thumbnail 和 carousel 都从当前代码渲染，不要用参考图原图，也不要用 AI 另画一张假效果图。

把最终文案和图片路径写进一份清单。发布时只使用清单里的内容。

## 5. 一次填完发布页

1. 确认 2FA 已开启。如果刚开启，先退出并重新登录，再打开发布页。旧弹窗可能继续显示未开启。
2. 打开对应入口。Shader 和 generative plugin 在设计文件左侧的 Tools。Classic plugin 在 Plugins，然后 Manage plugins。Widget 在 Widgets，然后 Manage widgets。
3. 选择 Publish，再选择 Publish to Community。
4. 按清单填写名称、tagline、description、category 和 tags。
5. 上传 icon、thumbnail 和 carousel。Carousel 一次只接受一张时，就逐张上传，并核对数量。
6. 选择发布身份。Support contact 填 `shixin.world`，除非作者当场给出别的联系方式。
7. 停在最后一页，让作者检查。
8. 只有作者明确要求时，才勾选条款并点击 Publish。

不要在填到一半时退出登录。退出后，未提交的内容会消失。

提交成功后，Tools 列表应出现 In review。Figma 会把审核结果发到账号邮箱。

## 6. 审核期间和通过之后

审核期间仍可更新代码或取消提交。通过后，发布更新会直接替换所有已安装用户的版本，用户不能退回旧版本。回退时从 git 里取出旧提交，再写回同一个 Figma 资源。

如果外观或交互发生重大变化，考虑做成一个新资源再提交，不要把旧 listing 改成另一个作品。

## 这次 shader 里要记住的检查

这些检查来自 Kimi Style Streak 的实际过程：

- 先确认名称和品牌。审核说明不允许暗示不存在的官方关系。名称、介绍和控件标签要一起检查。
- Category 由作者选定。这次作者选了 Distortion。
- 默认画面要能代表作品。Icon 和 thumbnail 使用当前 shader 的真实渲染。
- Carousel 用说明里写过的输入类型：云、水面、建筑光影、虚焦灯光。
- 2FA 打开后，旧的发布弹窗仍可能显示未开启。重新登录后再发布。
- 重新登录会清空未提交的发布内容。文案和图片要先存在本地。
- Support contact 默认使用 `shixin.world`。
- 版本历史记在 git 里。Figma 资源保持同一个 id。
- 点击 Publish 之前，先让作者看最后一页。
