# Kimi Style Streak（Kimi 风格背景）

在 Figma Design 中运行的 **Shader Effect**（`figma:shaders` / WebGPU·WGSL）：保留原图大体明暗结构，用方向拖影、感知调色与细颗粒，把云、水、建筑阴影等低细节照片处理成柔和的长条光暗带背景。

| | |
|---|---|
| **Figma 资源 ID** | `2600b9fb-4be5-44a1-915d-dffbc548eacf` |
| **显示名称** | Kimi 风格背景 |
| **类型** | `effect`（采样图层已有画面，静态、无动画） |

> 本仓库是源码与发布资料的版本记录。Shader 在 Figma 账号库中创建与更新；本地 `main.ts` 用于 diff、备份与协作，推送前请以 Figma 内当前版本为准（见 [publish-workflow.md](./publish-workflow.md)）。

## 主要能力

- **画幅适配**：自动跟随图层，或竖版 / 横版常用比例预设（调整拖影、柔化、形变与颗粒基线）
- **方向拖影**：长度、方向、柔化；形变强度与波纹大小
- **色调方案**：冷蓝灰、暖砂岩、琥珀黑、墨青、雾藕灰、品牌蓝等；调色强度、亮度、对比度
- **自动色阶**：默认开启，拉伸前后再调色
- **颗粒**：强度与大小；解码样式（像素阵列、竖条阵列、噪点溶解）及强度、单元大小

控件标签与默认值见 [product-brief.md](./product-brief.md)。

## 仓库结构

```
main.ts              # Shader 源码（WGSL / TypeScript 封装）
product-brief.md     # 产品说明与控件约定
publish-workflow.md  # Figma Community 上架流程（shader / plugin / widget）
features.json        # 功能元数据
publish/             # 图标、缩略图、轮播等发布素材
backup/              # 历史备份
KIMI-logos/          # 品牌相关素材（上架时注意品牌使用规范）
```

## 适用输入（简要）

适合明暗块面大、细节少、渐变柔和的照片源。不适合高对比硬边、密集纹理或需要保留精细结构的画面。详见 product-brief。

## 相关文档

- [product-brief.md](./product-brief.md) — 效果定义与控件说明
- [publish-workflow.md](./publish-workflow.md) — 发布与审核备忘（Support contact 默认 [shixin.world](https://shixin.world)）

## Topics

`figma` · `webgpu` · `wgsl` · `shader` · `design-tools`