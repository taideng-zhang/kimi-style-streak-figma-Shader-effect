import { defineProperties } from "figma:shaders"

export default function Effect() {}

export function setup(device, frame) {
  var wgsl = `
diagnostic(off,derivative_uniformity);
struct Uniforms {
  dims: vec4f,     // width, height, renderScale, unused
  streak: vec4f,   // dirUv.xy, main length, prefilter length
  soften: vec4f,   // perpUv.xy, length, tap count
  warp: vec4f,     // amplitude, wave size, unused, unused
  shadows: vec4f,
  mids: vec4f,
  highs: vec4f,
  grade: vec4f,    // tone strength, brightness, contrast, unused
  grain: vec4f,    // strength, cell size in px, unused, unused
  decode: vec4f,   // style, mix, cell size in px, unused
  levels: vec4f,   // auto levels on, minimum half span, unused, unused
};
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var srcTex: texture_2d<f32>;
@group(0) @binding(3) var origTex: texture_2d<f32>;
@group(0) @binding(4) var statsTex: texture_2d<f32>; // 1x1: black point, white point

struct VsIn {
  @location(0) pos: vec2f,
  @location(1) uv: vec2f,
};
struct VsOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@vertex fn vs_main(in: VsIn) -> VsOut {
  var out: VsOut;
  out.position = vec4f(in.pos, 0.0, 1.0);
  out.uv = in.uv;
  return out;
}

fn sampleSrc(p: vec2f) -> vec4f {
  return textureSampleLevel(srcTex, samp, clamp(p, vec2f(0.0), vec2f(1.0)), 0.0);
}

// Pass 1: box blur exactly one pass-2 tap spacing wide, which cancels the
// stripes that sparse tapping would otherwise leave. Midpoint samples matter.
@fragment fn fs_prefilter(@location(0) uv: vec2f) -> @location(0) vec4f {
  let len = u.streak.w;
  if (len <= 0.0) { return sampleSrc(uv); }
  var acc = vec4f(0.0);
  for (var i = 0; i < 24; i = i + 1) {
    let t = (f32(i) + 0.5) / 24.0 - 0.5;
    acc = acc + sampleSrc(uv + u.streak.xy * t * len);
  }
  return acc / 24.0;
}

// Pass 2: long directional streak with a subtle coherent warp.
@fragment fn fs_streak(@location(0) uv: vec2f) -> @location(0) vec4f {
  let dims = u.dims.xy;
  let wp = uv * dims;
  let wFreq = 3.14159265 / (u.warp.y * min(dims.x, dims.y) * 0.5);
  let warpOff = vec2f(
    sin(wp.y * wFreq + 1.7),
    sin(wp.x * wFreq * 0.7 + 2.3)
  ) * u.warp.x;
  let base = uv + warpOff;
  let len = u.streak.z;
  if (len <= 0.0) { return sampleSrc(base); }
  var acc = vec4f(0.0);
  var totalW = 0.0;
  for (var i = 0; i < 32; i = i + 1) {
    let t = (f32(i) / 31.0) - 0.5;
    let w = exp(-t * t * 8.0);
    acc = acc + sampleSrc(base + u.streak.xy * t * len) * w;
    totalW = totalW + w;
  }
  return acc / totalW;
}

// Pass 3: softening perpendicular to the streak.
@fragment fn fs_soften(@location(0) uv: vec2f) -> @location(0) vec4f {
  let len = u.soften.z;
  if (len <= 0.0) { return sampleSrc(uv); }
  var acc = vec4f(0.0);
  var totalW = 0.0;
  // Fixed loop bound. The tap count follows the length in pixels so thin lines do not ghost.
  let taps = clamp(i32(u.soften.w + 0.5), 2, 96);
  for (var i = 0; i < 96; i = i + 1) {
    if (i < taps) {
      let s = f32(i) / f32(taps - 1) - 0.5;
      let w = exp(-s * s * 12.0);
      acc = acc + sampleSrc(uv + u.soften.xy * s * len) * w;
      totalW = totalW + w;
    }
  }
  return acc / totalW;
}

fn hash2(p: vec2f) -> f32 {
  var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031);
  p3 = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn valueNoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (vec2f(3.0) - 2.0 * f);
  return mix(
    mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), w.x),
    mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), w.x),
    w.y
  );
}

fn luma(c: vec3f) -> f32 {
  return dot(c, vec3f(0.299, 0.587, 0.114));
}

// Premultiplied to straight color. Falls back where there is no coverage.
fn toStraight(c: vec4f, fallback: vec3f) -> vec3f {
  if (c.a > 0.001) { return clamp(c.rgb / c.a, vec3f(0.0), vec3f(1.0)); }
  return fallback;
}

fn brightnessContrast(c: vec3f) -> vec3f {
  let lifted = c + vec3f(u.grade.y);
  let out = (lifted - vec3f(0.5)) * (1.0 + u.grade.z) + vec3f(0.5);
  return clamp(out, vec3f(0.0), vec3f(1.0));
}

// Auto levels: 2nd and 98th luminance percentiles from a 32x32 grid.
// Each cell averages a 2x2 block so 1x and 2x exports measure a similar range.
@fragment fn fs_stats(@location(0) uv: vec2f) -> @location(0) vec4f {
  var hist: array<f32, 64>;
  var total = 0.0;
  for (var y = 0; y < 32; y = y + 1) {
    for (var x = 0; x < 32; x = x + 1) {
      var s = vec4f(0.0);
      for (var oy = 0; oy < 2; oy = oy + 1) {
        for (var ox = 0; ox < 2; ox = ox + 1) {
          let offset = (vec2f(f32(ox), f32(oy)) + vec2f(0.5)) / 2.0;
          s = s + sampleSrc((vec2f(f32(x), f32(y)) + offset) / 32.0);
        }
      }
      s = s / 4.0;
      if (s.a > 0.01) {
        let bin = min(i32(luma(toStraight(s, vec3f(0.0))) * 64.0), 63);
        hist[bin] = hist[bin] + s.a;
        total = total + s.a;
      }
    }
  }
  var lo = 0.0;
  var hi = 1.0;
  if (total > 0.0) {
    var acc = 0.0;
    var foundLo = false;
    for (var i = 0; i < 64; i = i + 1) {
      acc = acc + hist[i];
      if (!foundLo && acc >= total * 0.02) {
        lo = f32(i) / 64.0;
        foundLo = true;
      }
      if (acc >= total * 0.98) {
        hi = f32(i + 1) / 64.0;
        break;
      }
    }
  }
  // A minimum span keeps nearly flat images from being stretched into noise.
  let center = (lo + hi) * 0.5;
  let halfSpan = max((hi - lo) * 0.5, u.levels.y);
  return vec4f(center - halfSpan, center + halfSpan, 0.0, 1.0);
}

// Stretches the measured range to 0..1 by shifting luminance and keeping chroma.
fn levelColor(c: vec3f) -> vec3f {
  if (u.levels.x < 0.5) { return c; }
  let range = textureLoad(statsTex, vec2i(0, 0), 0);
  let lum = luma(c);
  let mapped = clamp((lum - range.r) / max(range.g - range.r, 0.001), 0.0, 1.0);
  return clamp(c + vec3f(mapped - lum), vec3f(0.0), vec3f(1.0));
}

// Three-zone luminance mapping mixed with the source color.
fn gradeColor(c: vec3f) -> vec3f {
  let lum = luma(c);
  var graded = vec3f(0.0);
  if (lum < 0.33) {
    graded = mix(u.shadows.rgb, u.mids.rgb, lum / 0.33);
  } else {
    graded = mix(u.mids.rgb, u.highs.rgb, (lum - 0.33) / 0.67);
  }
  return brightnessContrast(mix(c, graded, u.grade.x));
}

fn cellColor(centerPx: vec2f, fallback: vec3f) -> vec3f {
  return levelColor(toStraight(sampleSrc(centerPx / u.dims.xy), fallback));
}

// Colored mosaic with jittered luminance steps and a thin gap between cells.
fn decodePixelGrid(px: vec2f, fallback: vec3f) -> vec3f {
  let size = u.decode.z;
  let cell = floor(px / size);
  let c = cellColor((cell + vec2f(0.5)) * size, fallback);
  let lum = luma(c);
  let jitter = (hash2(cell + vec2f(5.0, 11.0)) - 0.5) * 0.7;
  let stepped = floor(lum * 8.0 + 0.5 + jitter) / 8.0;
  let color = gradeColor(clamp(c + vec3f(stepped - lum), vec3f(0.0), vec3f(1.0)));
  let local = px - cell * size;
  var gap = 0.0;
  if (size >= 5.0 * u.dims.z && min(local.x, local.y) < u.dims.z) { gap = 0.14; }
  return color * (1.0 - gap);
}

// Vertical bars whose width follows the luminance, with stepped edges.
fn decodeBars(px: vec2f, fallback: vec3f) -> vec3f {
  let size = u.decode.z;
  let cell = floor(px / vec2f(size, size * 0.5));
  let center = (cell + vec2f(0.5)) * vec2f(size, size * 0.5);
  let lum = luma(brightnessContrast(cellColor(center, fallback)));
  let level = smoothstep(0.22, 0.72, lum + (hash2(cell) - 0.5) * 0.12);
  let dist = abs(px.x - center.x);
  let halfWidth = level * size * 0.5;
  // Overlap between this pixel and the bar, correct even for sub-pixel bars.
  let cover = clamp(min(dist + 0.5, halfWidth) - max(dist - 0.5, -halfWidth), 0.0, 1.0);
  return mix(u.shadows.rgb, u.highs.rgb, cover);
}

// Clumped random dots thresholded by luminance.
fn decodeDissolve(px: vec2f, fallback: vec3f) -> vec3f {
  let dotSize = max(u.dims.z, u.decode.z * 0.25);
  let cell = floor(px / dotSize);
  let lum = luma(brightnessContrast(cellColor((cell + vec2f(0.5)) * dotSize, fallback)));
  let level = smoothstep(0.2, 0.78, lum);
  let threshold = mix(hash2(cell + vec2f(17.0, 43.0)), valueNoise(cell / 10.0), 0.5);
  return mix(u.shadows.rgb, u.highs.rgb, step(threshold, level));
}

// Pass 4: grading, decode texture, grain and the original layer alpha.
@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let original = textureSampleLevel(origTex, samp, uv, 0.0);
  let originalColor = toStraight(original, vec3f(0.0));
  let base = toStraight(sampleSrc(uv), originalColor);
  var color = gradeColor(levelColor(base));

  let px = uv * u.dims.xy;
  let style = i32(u.decode.x + 0.5);
  if (style > 0) {
    var decoded = color;
    if (style == 1) { decoded = decodePixelGrid(px, base); }
    else if (style == 2) { decoded = decodeBars(px, base); }
    else { decoded = decodeDissolve(px, base); }
    color = mix(color, decoded, u.decode.y);
  }

  let grain = (hash2(floor(px / u.grain.y)) - 0.5) * u.grain.x;
  color = clamp(color + vec3f(grain), vec3f(0.0), vec3f(1.0));
  return vec4f(color * original.a, original.a);
}
`
  frame.state.module = device.createShaderModule({ code: wgsl })
  frame.state.blurPipelines = ['fs_prefilter', 'fs_streak', 'fs_soften'].map(function (entryPoint) {
    return device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: frame.state.module,
        entryPoint: 'vs_main',
        buffers: [{
          arrayStride: 16,
          attributes: [
            { shaderLocation: 0, format: 'float32x2', offset: 0 },
            { shaderLocation: 1, format: 'float32x2', offset: 8 },
          ],
        }],
      },
      fragment: {
        module: frame.state.module,
        entryPoint: entryPoint,
        targets: [{ format: 'rgba16float' }],
      },
      primitive: { topology: 'triangle-list' },
    })
  })
  frame.state.statsPipeline = device.createRenderPipeline({
    layout: 'auto',
    vertex: {
      module: frame.state.module,
      entryPoint: 'vs_main',
      buffers: [{
        arrayStride: 16,
        attributes: [
          { shaderLocation: 0, format: 'float32x2', offset: 0 },
          { shaderLocation: 1, format: 'float32x2', offset: 8 },
        ],
      }],
    },
    fragment: {
      module: frame.state.module,
      entryPoint: 'fs_stats',
      targets: [{ format: 'rgba16float' }],
    },
    primitive: { topology: 'triangle-list' },
  })
  frame.state.statsTex = device.createTexture({
    size: [1, 1, 1],
    format: 'rgba16float',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
  })
  frame.state.pipeline = null
  frame.state.pipelineFormat = null
  frame.state.targets = null
  frame.state.targetWidth = 0
  frame.state.targetHeight = 0

  frame.state.quad = device.createBuffer({
    size: 6 * 4 * 4,
    usage: GPUBufferUsage.VERTEX,
    mappedAtCreation: true,
  })
  new Float32Array(frame.state.quad.getMappedRange()).set([
    -1, -1,   0, 1,
     1, -1,   1, 1,
    -1,  1,   0, 0,
    -1,  1,   0, 0,
     1, -1,   1, 1,
     1,  1,   1, 0,
  ])
  frame.state.quad.unmap()

  frame.state.uniformBuf = device.createBuffer({
    size: 176,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  frame.state.sampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  })

  frame.state.placeholder = device.createTexture({
    size: [1, 1, 1],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  device.queue.writeTexture(
    { texture: frame.state.placeholder },
    new Uint8Array([0, 0, 0, 0]),
    { bytesPerRow: 4 },
    { width: 1, height: 1, depthOrArrayLayers: 1 },
  )
}

export function render(device, frame) {
  var params = frame.params || {}
  function finiteNumber(value, fallback) {
    var num = Number(value)
    return Number.isFinite(num) ? num : fallback
  }
  function numberParam(name, fallback) {
    return finiteNumber(params[name], fallback)
  }
  function selectParam(name, count, fallbackIndex) {
    // A select is a numeric dropdown: params[name] is the chosen option's index.
    var index = Math.round(Number(params[name]))
    return Number.isFinite(index) && index >= 0 && index < count ? index : fallbackIndex
  }
  function hex(value) {
    return [
      parseInt(value.slice(0, 2), 16) / 255,
      parseInt(value.slice(2, 4), 16) / 255,
      parseInt(value.slice(4, 6), 16) / 255,
      1,
    ]
  }

  var output = frame.output
  var width = Math.max(1, Math.round(finiteNumber(output.width, 1)))
  var height = Math.max(1, Math.round(finiteNumber(output.height, 1)))
  var renderScale = finiteNumber(frame.renderScale, 1)
  if (renderScale <= 0) renderScale = 1
  var aspect = width / height

  // Shadows, midtones, highlights. Order matches the tone options.
  var palettes = [
    ['395767', '7D92A1', 'C0C1CB'], // Slate Blue
    ['7A6655', 'AB8F75', 'C8B397'], // Sandstone
    ['16100C', '5A2E17', 'F8DCC4'], // Dark Amber
    ['202C3B', '2D4C54', '5D7477'], // Deep Teal
    ['6B777C', '8B9598', 'B0A8A4'], // Warm Mist
    ['002F5B', '3C7EBE', 'A0DAF7'], // Kimi Blue, midtone softened from brand 007CFF
  ]
  var palette = palettes[selectParam("tone", 6, 0)]

  // [aspect, streak, soften, warp, grain strength] multipliers, sorted by aspect.
  var anchors = [
    [1 / 2, 0.55, 1.30, 0.65, 0.90],
    [9 / 16, 0.65, 1.22, 0.75, 0.92],
    [3 / 4, 0.80, 1.12, 0.88, 0.96],
    [4 / 3, 1.10, 0.95, 1.05, 1.00],
    [16 / 9, 1.30, 0.85, 1.15, 1.04],
    [2 / 1, 1.45, 0.80, 1.25, 1.06],
  ]
  // Option index to anchor index; option 0 follows the layer aspect.
  var presetAnchor = [-1, 2, 1, 0, 3, 4, 5]
  var preset = selectParam("preset", 7, 0)
  var fit
  if (preset > 0) {
    fit = anchors[presetAnchor[preset]]
  } else {
    var clamped = Math.min(Math.max(aspect, anchors[0][0]), anchors[anchors.length - 1][0])
    var hi = 1
    while (hi < anchors.length - 1 && clamped > anchors[hi][0]) hi++
    var a = anchors[hi - 1]
    var b = anchors[hi]
    var k = Math.log(clamped / a[0]) / Math.log(b[0] / a[0])
    fit = a.map(function (value, i) { return value + (b[i] - value) * k })
  }

  // Offsets are measured in layer heights, then converted to UV.
  var angle = numberParam("direction", 0) * Math.PI / 180
  var dirX = Math.cos(angle)
  var dirY = Math.sin(angle)
  // Linear up to 0.5, then accelerates so the top of the slider gives long bands.
  var streakParam = numberParam("streakLen", 0.5)
  var streakBoost = Math.max(0, streakParam - 0.5)
  var streakLength = (streakParam * 0.15 + streakBoost * streakBoost * 1.8) * fit[1]
  var softLength = numberParam("soften", 0.3) * 0.03 * fit[2]
  var warpAmount = numberParam("warpStr", 0.15) * 0.02 * fit[3]

  var shadows = hex(palette[0])
  var mids = hex(palette[1])
  var highs = hex(palette[2])
  var autoLevels = params.autoLevels !== false

  // Blur buffers are capped to bound GPU memory on very large exports.
  var needsBlur = streakLength > 0 || softLength > 0 || warpAmount > 0
  var bufferScale = Math.min(1, 4096 / Math.max(width, height))
  var bufferWidth = Math.max(1, Math.round(width * bufferScale))
  var bufferHeight = Math.max(1, Math.round(height * bufferScale))
  var softTaps = Math.min(96, Math.max(25, Math.ceil(softLength * bufferHeight / 2) + 1))

  device.queue.writeBuffer(
    frame.state.uniformBuf,
    0,
    new Float32Array([
      width, height, renderScale, 0,
      dirX / aspect, dirY, streakLength, streakLength / 31,
      -dirY / aspect, dirX, softLength, softTaps,
      warpAmount, Math.max(0.1, numberParam("warpScale", 0.5)), 0, 0,
      shadows[0], shadows[1], shadows[2], 1,
      mids[0], mids[1], mids[2], 1,
      highs[0], highs[1], highs[2], 1,
      numberParam("toneStrength", 0.9), numberParam("luminance", 0), numberParam("contrastAmt", 0), 0,
      numberParam("grainStr", 0.09) * fit[4], Math.max(0.5, numberParam("grainSz", 1)) * renderScale, 0, 0,
      selectParam("decodeStyle", 4, 0), numberParam("decodeMix", 1), Math.max(2, numberParam("pixelSize", 12) * renderScale), 0,
      autoLevels ? 1 : 0, 0.125, 0, 0,
    ]),
  )

  if (needsBlur && (frame.state.targets == null || frame.state.targetWidth !== bufferWidth || frame.state.targetHeight !== bufferHeight)) {
    if (frame.state.targets != null) {
      frame.state.targets.forEach(function (texture) { texture.destroy() })
    }
    frame.state.targets = [0, 1].map(function () {
      return device.createTexture({
        size: [bufferWidth, bufferHeight, 1],
        format: 'rgba16float',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
      })
    })
    frame.state.targetWidth = bufferWidth
    frame.state.targetHeight = bufferHeight
  }

  var outputFormat = output.format
  if (frame.state.pipeline == null || frame.state.pipelineFormat !== outputFormat) {
    frame.state.pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: frame.state.module,
        entryPoint: 'vs_main',
        buffers: [{
          arrayStride: 16,
          attributes: [
            { shaderLocation: 0, format: 'float32x2', offset: 0 },
            { shaderLocation: 1, format: 'float32x2', offset: 8 },
          ],
        }],
      },
      fragment: {
        module: frame.state.module,
        entryPoint: 'fs_main',
        targets: [{ format: outputFormat }],
      },
      primitive: { topology: 'triangle-list' },
    })
    frame.state.pipelineFormat = outputFormat
  }

  var inputView = frame.input != null
    ? frame.input.createView()
    : frame.state.placeholder.createView()
  var encoder = device.createCommandEncoder()

  function drawPass(pipeline, source, target, original, stats) {
    var entries = [
      { binding: 0, resource: { buffer: frame.state.uniformBuf } },
      { binding: 1, resource: frame.state.sampler },
      { binding: 2, resource: source },
    ]
    if (original != null) entries.push({ binding: 3, resource: original })
    if (stats != null) entries.push({ binding: 4, resource: stats })
    var pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: target,
        loadOp: 'clear',
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        storeOp: 'store',
      }],
    })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: entries,
    }))
    pass.setVertexBuffer(0, frame.state.quad)
    pass.draw(6)
    pass.end()
  }

  var blurred = inputView
  if (needsBlur) {
    var targetViews = frame.state.targets.map(function (texture) { return texture.createView() })
    drawPass(frame.state.blurPipelines[0], inputView, targetViews[0], null, null)
    drawPass(frame.state.blurPipelines[1], targetViews[0], targetViews[1], null, null)
    drawPass(frame.state.blurPipelines[2], targetViews[1], targetViews[0], null, null)
    blurred = targetViews[0]
  }
  var statsView = frame.state.statsTex.createView()
  if (autoLevels) drawPass(frame.state.statsPipeline, blurred, statsView, null, null)
  drawPass(frame.state.pipeline, blurred, output.createView(), inputView, statsView)
  device.queue.submit([encoder.finish()])
}

defineProperties(Effect, {
  "preset": {
    type: "number",
    label: "画幅适配(宽:高) · Aspect (W:H)",
    defaultValue: 0,
    control: "select",
    options: [{"value":0,"label":"自动(跟随图层) · Auto (Layer)"},{"value":1,"label":"竖版 3:4 · Portrait 3:4"},{"value":2,"label":"竖版 9:16 · Portrait 9:16"},{"value":3,"label":"竖版 1:2 · Portrait 1:2"},{"value":4,"label":"横版 4:3 · Landscape 4:3"},{"value":5,"label":"横版 16:9 · Landscape 16:9"},{"value":6,"label":"横版 2:1 · Landscape 2:1"}],
  },
  "tone": {
    type: "number",
    label: "色调 · Tone",
    defaultValue: 0,
    control: "select",
    options: [{"value":0,"label":"冷蓝灰 · Slate Blue"},{"value":1,"label":"暖砂岩 · Sandstone"},{"value":2,"label":"琥珀黑 · Dark Amber"},{"value":3,"label":"墨青 · Deep Teal"},{"value":4,"label":"雾藕灰 · Warm Mist"},{"value":5,"label":"品牌蓝 · Kimi Blue"}],
  },
  "autoLevels": {
    type: "boolean",
    label: "自动色阶 · Auto Levels",
    defaultValue: true,
  },
  "toneStrength": {
    type: "number",
    label: "调色强度 · Tone Mix",
    defaultValue: 0.9,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "luminance": {
    type: "number",
    label: "亮度 · Brightness",
    defaultValue: 0,
    control: "slider",
    min: -0.5,
    max: 0.5,
    step: 0.01,
  },
  "contrastAmt": {
    type: "number",
    label: "对比度 · Contrast",
    defaultValue: 0,
    control: "slider",
    min: -0.5,
    max: 0.5,
    step: 0.01,
  },
  "streakLen": {
    type: "number",
    label: "拖影长度 · Streak Len",
    defaultValue: 0.5,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "direction": {
    type: "number",
    label: "方向 · Direction",
    defaultValue: 0,
    control: "slider",
    min: -180,
    max: 180,
    step: 1,
  },
  "soften": {
    type: "number",
    label: "柔化程度 · Soften",
    defaultValue: 0.3,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "warpStr": {
    type: "number",
    label: "形变强度 · Warp Amt",
    defaultValue: 0.15,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "warpScale": {
    type: "number",
    label: "波纹大小 · Wave Size",
    defaultValue: 0.5,
    control: "slider",
    min: 0.1,
    max: 2,
    step: 0.01,
  },
  "grainStr": {
    type: "number",
    label: "颗粒强度 · Grain Amt",
    defaultValue: 0.09,
    control: "slider",
    min: 0,
    max: 0.5,
    step: 0.01,
  },
  "grainSz": {
    type: "number",
    label: "颗粒大小 · Grain Size",
    defaultValue: 1,
    control: "slider",
    min: 0.5,
    max: 4,
    step: 0.1,
  },
  "decodeStyle": {
    type: "number",
    label: "解码样式 · Decode",
    defaultValue: 0,
    control: "select",
    options: [{"value":0,"label":"关闭 · Off"},{"value":1,"label":"像素阵列 · Pixel Grid"},{"value":2,"label":"竖条阵列 · Vertical Bars"},{"value":3,"label":"噪点溶解 · Dissolve"}],
  },
  "decodeMix": {
    type: "number",
    label: "解码强度 · Decode Mix",
    defaultValue: 1,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "pixelSize": {
    type: "number",
    label: "单元大小 · Cell Size",
    defaultValue: 12,
    control: "slider",
    min: 2,
    max: 40,
    step: 1,
  },
})
