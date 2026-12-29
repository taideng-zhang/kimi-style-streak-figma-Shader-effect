# Kimi 风格背景

Effect identity:
- id: 2600b9fb-4be5-44a1-915d-dffbc548eacf
- displayName: Kimi 风格背景
- kind: effect
- description: 用方向拖影、柔和调色和细颗粒，把原图处理成 Kimi 风格的背景。

Original user prompt:
Create a shader effect that apply treatments like color shifts, distortions, grain, halftones, or blurs on top of the layer's existing appearance, so that i can get moonshotAI-style image background. 常见的应用尺寸是竖版4:3, 16:9, 2:1,  横版3:4, 9:16, 1:2, 在我选择大致的尺寸后，控制面板上能够直接调整相关默认值并支持手动微调。如果这个对背景图类型和风格有一些要求，从而改变输出结果，那么我们也可以一起讨论并规定原图的选择标准

Description:
Static input-sampling effect. No mouse, time, or animation. Retain the broad luminance composition of the existing image, then create a soft optical sweep with broad elongated light and dark bands, smooth transitions, and fine analog matte grain. Reference images include a blue-gray cloud/water-like panorama with slate-blue shadows, misty gray-blue highlights and textured grain; a tan sandstone version with smoky brown lows and beige highlights; a dark near-black, burnt amber and cream variant with pronounced fine horizontal streaking and warm bright areas driven by source luminance. Don't bake in typography, logos or use the reference images as assets. Make color mapping luminance-based (including amber midtone, not just sepia wash), with adjustable source-color mix. Subtle, coherent warp in broad bands, not obvious waves by default. Use smooth multi-tap directional blur, optional softness across the streak, and pixel-stable fine monochromatic grain added after grading; avoid sharp outlines, visible repeats, flat tint, edge seams, or transparent-edge dark halos. Preserve original layer alpha/footprint and respect real pixel aspect for the drag angle/grain, independent of the selected preset. Design for photo sources with broad light/dark masses, subtle gradients, and low fine detail, such as cloud, water, architecture shadows, and defocused lights.

Confirmed controls (updated 2026-12-29). Labels are fixed bilingual "中文 · English"; a shader panel cannot switch languages.
- 画幅适配(宽:高): 自动(跟随图层) by default, plus six manual choices in WIDTH:HEIGHT notation: 竖版 3:4, 竖版 9:16, 竖版 1:2, 横版 4:3, 横版 16:9, 横版 2:1. Presets adjust the base streak length, softness, warp and grain strength; numeric control values are modifiers to the preset, not programmatically rewritten fields. Do not resize, rotate, crop or letterbox the actual Figma layer; use actual layer size for sampling metrics. Auto interpolates from the true aspect.
- 拖影长度 is linear up to 0.5 and accelerates above it, so the top of the range reaches the long bands seen in the references.
- 色调 select: 冷蓝灰 default, 暖砂岩, 琥珀黑, 墨青, 雾藕灰, 品牌蓝. Shadows / midtones / highlights: 冷蓝灰 #395767 #7D92A1 #C0C1CB, 暖砂岩 #7A6655 #AB8F75 #C8B397, 琥珀黑 #16100C #5A2E17 #F8DCC4, 墨青 #202C3B #2D4C54 #5D7477, 雾藕灰 #6B777C #8B9598 #B0A8A4, 品牌蓝 #002F5B #3C7EBE #A0DAF7. 冷蓝灰, 墨青 and 雾藕灰 follow the reference folder `作品集网站_2026/风格汇总/Kimi设计`. 暖砂岩 midtone and 琥珀黑 highlight were lifted from those references. 品牌蓝 keeps official brand hex codes for shadow and highlight and softens the midtone from #007CFF to #3C7EBE. Defaults since 2026-12-29: 调色强度 0.9, 颗粒强度 0.09, 解码强度 1.0, 单元大小 12. 调色强度 slider (0 preserves source chroma, default stylized), 亮度 and 对比度 independently adjustable with neutral defaults.
- 自动色阶: on by default (2026-12-29). Estimates the 2nd and 98th luminance percentiles from a 32x32 grid, averaging a 2x2 block in each cell, then stretches that range before grading and decode. A minimum half-span of 0.125 keeps nearly flat images from being stretched into noise.
- 解码样式: 关闭 by default, 像素阵列 (colored mosaic), 竖条阵列 and 噪点溶解 (two-color, from the tone's shadow and highlight). 解码强度 mixes with the streak result; 单元大小 is in points. Do not reproduce reference typography or torn edges.
- 拖影长度 (0 disables stretch; neutral ratio-relative tuning default), 方向 (degrees, default 0° horizontal), 柔化程度 (0 disables perpendicular softening).
- 形变强度 (low by default, 0 bypass), 波纹大小 (adjust coherent broad-band wavelength).
- 颗粒强度 (0 bypass), 颗粒大小 (fine default, scalable, minimum 0.5 point).
- No global mix control; global mix is full. Dot and bar textures exist only through 解码样式. Keep slider default values and labels discoverable; adjust preset baselines in the math rather than claiming visible slider values are updated.
- Preserve the original layer alpha and footprint; grade on unpremultiplied color; keep grain, decode cells and auto-levels measurement stable across render scales.
- Soften uses a fixed loop of 96 taps. The active tap count follows the soften length in pixels and stays within that bound.
