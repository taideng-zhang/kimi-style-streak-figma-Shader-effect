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

Confirmed controls, use concise Chinese UI names and sensible ranges:
- 画幅预设: Auto/自动 from current layer size recommended as default, plus six manual choices in WIDTH:HEIGHT notation communicated and accepted by user: 竖版 3:4, 竖版 9:16, 竖版 1:2, 横版 4:3, 横版 16:9, 横版 2:1. Presets adjust the base length, softness, warp and grain proportions (e.g. reduced horizontal sweep for narrow portrait crops, longer for banners); numeric control values are modifiers to the preset, not programmatically rewritten fields. Do not resize, rotate, crop or letterbox the actual Figma layer; use actual layer size for sampling metrics and preserve readable settings when selected ratio differs from layer. Auto should approximate/interpolate sensible values from true aspect.
- 色调 select: 冷蓝灰 default, 暖砂岩, 琥珀黑. 调色强度 slider (0 preserves source chroma, default stylized), 亮度 and 对比度 independently adjustable with neutral defaults.
- 拖影长度 (0 disables stretch; neutral ratio-relative tuning default), 方向 (degrees, default 0° horizontal), 柔化程度 (0 disables perpendicular softening).
- 形变强度 (low by default, 0 bypass), 波纹大小 (adjust coherent broad-band wavelength).
- 颗粒强度 (0 bypass), 颗粒大小 (fine default, scalable).
- User did not select halftone or global mix. Do not expose those; halftone is off and global mix is full. Keep slider default values and labels discoverable; adjust preset baselines in the math rather than claiming visible slider values are updated.
