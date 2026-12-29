import { defineProperties } from "figma:shaders"

export default function Effect() {}

export function setup(device, frame) {
  var wgsl = `
diagnostic(off,derivative_uniformity);
struct Uniforms {
  frameData: vec4f,
  inputDimsData: vec4f,
  preset: vec4f,
  tone: vec4f,
  toneStrength: vec4f,
  luminance: vec4f,
  contrastAmt: vec4f,
  streakLen: vec4f,
  direction: vec4f,
  soften: vec4f,
  warpStr: vec4f,
  warpScale: vec4f,
  grainStr: vec4f,
  grainSz: vec4f,
};
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var inputTex: texture_2d<f32>;

struct VsIn {
  @location(0) pos: vec2f,
  @location(1) uv: vec2f,
};
struct VsOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

fn sampleInput(p: vec2f) -> vec4f {
  return textureSampleLevel(inputTex, samp, clamp(p, vec2f(0.0), vec2f(1.0)), 0.0);
}

// Like sampleInput but returns transparent (premultiplied zero) outside the
// input rect instead of repeating the edge texel.
fn sampleInputOrZero(p: vec2f) -> vec4f {
  let inside = step(vec2f(0.0), p) * step(p, vec2f(1.0));
  return sampleInput(p) * (inside.x * inside.y);
}

fn hash2(p: vec2f) -> f32 {

  var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031);

  p3 = p3 + dot(p3, p3.yzx + 33.33);

  return fract((p3.x + p3.y) * p3.z);

}

@vertex fn vs_main(in: VsIn) -> VsOut {
  var out: VsOut;
  out.position = vec4f(in.pos, 0.0, 1.0);
  out.uv = in.uv;
  return out;
}

@fragment fn fs_main(@location(0) outputUv_in: vec2f) -> @location(0) vec4f {
  let time = u.frameData.x;
  let outputUv = outputUv_in;
  let dims = max(u.frameData.yz, vec2f(1.0));
  let inputDims = max(u.inputDimsData.xy, vec2f(1.0));
  let inputTexel = vec2f(1.0) / inputDims;
  let uv = outputUv;
  // texel and aspect are input-relative to match uv. Zoom fills rescale texel
  // alongside their uv redefinition below (see zoomLocal).
  let texel = inputTexel;
  let aspect = inputDims.x / max(inputDims.y, 1.0);
  // preset: 0=自动, 1=竖版 3:4, 2=竖版 9:16, 3=竖版 1:2, 4=横版 4:3, 5=横版 16:9, 6=横版 2:1
  let preset = i32(u.preset.x + 0.5);
  // tone: 0=冷蓝灰, 1=暖砂岩, 2=琥珀黑
  let tone = i32(u.tone.x + 0.5);
  let toneStrength = u.toneStrength.x;
  let luminance = u.luminance.x;
  let contrastAmt = u.contrastAmt.x;
  let streakLen = u.streakLen.x;
  let direction = u.direction.x;
  let soften = u.soften.x;
  let warpStr = u.warpStr.x;
  let warpScale = u.warpScale.x;
  let grainStr = u.grainStr.x;
  let grainSz = u.grainSz.x;
  let inputColor = sampleInput(uv);
  // Determine effective aspect ratio from preset
  var presetAspect = aspect;
  if (preset == 1) { presetAspect = 3.0 / 4.0; }
  else if (preset == 2) { presetAspect = 9.0 / 16.0; }
  else if (preset == 3) { presetAspect = 1.0 / 2.0; }
  else if (preset == 4) { presetAspect = 4.0 / 3.0; }
  else if (preset == 5) { presetAspect = 16.0 / 9.0; }
  else if (preset == 6) { presetAspect = 2.0 / 1.0; }
  // Scale factors based on preset aspect
  let aspectFactor = clamp(presetAspect, 0.3, 3.0);
  let streakMul = mix(0.6, 1.4, clamp((aspectFactor - 0.5) / 1.5, 0.0, 1.0));
  let softMul = mix(1.2, 0.8, clamp((aspectFactor - 0.5) / 1.5, 0.0, 1.0));
  // Direction vector in UV space corrected for aspect
  let angle = direction * 3.14159265 / 180.0;
  let dirVec = vec2f(cos(angle), sin(angle));
  let dirUv = vec2f(dirVec.x / aspect, dirVec.y);
  let perpUv = vec2f(-dirUv.y, dirUv.x);
  // Effective blur extents
  let effStreak = streakLen * 0.15 * streakMul;
  let effSoft = soften * 0.03 * softMul;
  // Warp distortion
  let wp = uv * dims;
  let warpAmt = warpStr * 0.02;
  let wFreq = 3.14159265 / (warpScale * min(dims.x, dims.y) * 0.5);
  let warpOff = vec2f(
    sin(wp.y * wFreq + 1.7) * warpAmt,
    sin(wp.x * wFreq * 0.7 + 2.3) * warpAmt
  );
  // Multi-tap directional blur with perpendicular softening
  var acc = vec4f(0.0);
  var totalW = 0.0;
  for (var i = 0; i < 32; i = i + 1) {
    let t = (f32(i) / 31.0) - 0.5;
    let wMain = exp(-t * t * 8.0);
    for (var j = 0; j < 5; j = j + 1) {
      let s = (f32(j) / 4.0) - 0.5;
      let wPerp = exp(-s * s * 12.0);
      let sampleUv = clamp(uv + warpOff + dirUv * t * effStreak + perpUv * s * effSoft, vec2f(0.0), vec2f(1.0));
      let w = wMain * wPerp;
      acc = acc + sampleInput(sampleUv) * w;
      totalW = totalW + w;
    }
  }
  let col = acc / totalW;
  // Luminance for grading
  let lum = dot(col.rgb, vec3f(0.299, 0.587, 0.114));
  // Tone palette: shadows, midtones, highlights
  var shadows = vec3f(0.25, 0.30, 0.38);
  var mids = vec3f(0.45, 0.50, 0.58);
  var highs = vec3f(0.72, 0.76, 0.82);
  if (tone == 1) {
    shadows = vec3f(0.32, 0.26, 0.20);
    mids = vec3f(0.55, 0.47, 0.38);
    highs = vec3f(0.82, 0.76, 0.68);
  } else if (tone == 2) {
    shadows = vec3f(0.08, 0.06, 0.05);
    mids = vec3f(0.45, 0.28, 0.12);
    highs = vec3f(0.90, 0.82, 0.68);
  }
  // Three-zone luminance mapping
  var graded = vec3f(0.0);
  if (lum < 0.33) {
    graded = mix(shadows, mids, lum / 0.33);
  } else {
    graded = mix(mids, highs, (lum - 0.33) / 0.67);
  }
  // Mix graded with blurred color
  var finalRgb = mix(col.rgb, graded, toneStrength);
  // Brightness and contrast
  finalRgb = finalRgb + vec3f(luminance, luminance, luminance);
  finalRgb = (finalRgb - vec3f(0.5)) * (1.0 + contrastAmt) + vec3f(0.5);
  finalRgb = clamp(finalRgb, vec3f(0.0), vec3f(1.0));
  // Monochromatic grain
  let grainCoord = uv * dims / grainSz;
  let grain = (hash2(floor(grainCoord)) - 0.5) * grainStr;
  finalRgb = clamp(finalRgb + vec3f(grain, grain, grain), vec3f(0.0), vec3f(1.0));
  // Premultiplied alpha
  return vec4f(finalRgb * col.a, col.a);
}
`
  frame.state.module = device.createShaderModule({ code: wgsl })
  frame.state.pipeline = null
  frame.state.pipelineFormat = null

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
    size: 224,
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
  function boolParam(name, fallback) {
    if (typeof params[name] === 'boolean') return params[name] ? 1 : 0
    return fallback ? 1 : 0
  }
  function selectParam(name, count, fallbackIndex) {
    // A select is a numeric dropdown: params[name] is the chosen option's index.
    var index = Math.round(Number(params[name]))
    return Number.isFinite(index) && index >= 0 && index < count ? index : fallbackIndex
  }
  function colorParam(name, fallback) {
    var value = params[name] || {}
    return [
      finiteNumber(value.r, fallback[0]),
      finiteNumber(value.g, fallback[1]),
      finiteNumber(value.b, fallback[2]),
      finiteNumber(value.a, fallback[3]),
    ]
  }
  function pointParam(name, fallback) {
    var value = params[name] || {}
    return [
      finiteNumber(value.x, fallback[0]),
      finiteNumber(value.y, fallback[1]),
    ]
  }
  function pointRadiusParam(name, fallback) {
    var value = params[name] || {}
    return [
      finiteNumber(value.x, fallback[0]),
      finiteNumber(value.y, fallback[1]),
      finiteNumber(value.radius, fallback[2]),
    ]
  }
  function pointPointLineParam(name, fallback) {
    var value = params[name] || {}
    return [
      finiteNumber(value.x, fallback[0]),
      finiteNumber(value.y, fallback[1]),
      finiteNumber(value.x2, fallback[2]),
      finiteNumber(value.y2, fallback[3]),
    ]
  }
  function pointAngleRadiusParam(name, fallback) {
    var value = params[name] || {}
    return [
      finiteNumber(value.x, fallback[0]),
      finiteNumber(value.y, fallback[1]),
      finiteNumber(value.radius, fallback[2]),
      finiteNumber(value.angle, fallback[3]),
    ]
  }
  function colorPointParam(name, fallback) {
    var value = params[name] || {}
    var color = value.color || {}
    return [
      finiteNumber(value.x, fallback[0]),
      finiteNumber(value.y, fallback[1]),
      0,
      0,
      finiteNumber(color.r, fallback[2]),
      finiteNumber(color.g, fallback[3]),
      finiteNumber(color.b, fallback[4]),
      finiteNumber(color.a, fallback[5]),
    ]
  }
  function gradientParam(name, fallback) {
    var value = params[name] || {}
    var stops = Array.isArray(value.stops) && value.stops.length > 0 ? value.stops : fallback
    // Layout: 8 stop colors (rgba), then 8 positions packed 4-per-vec4, then the live count.
    var out = new Array(44).fill(0)
    var count = Math.min(stops.length, 8)
    for (var i = 0; i < count; i++) {
      var stop = stops[i] || {}
      var color = stop.color || {}
      out[i * 4] = finiteNumber(color.r, 0)
      out[i * 4 + 1] = finiteNumber(color.g, 0)
      out[i * 4 + 2] = finiteNumber(color.b, 0)
      out[i * 4 + 3] = finiteNumber(color.a, 1)
      out[32 + i] = finiteNumber(stop.position, 0)
    }
    out[40] = count
    return out
  }

  var output = frame.output || {}
  var width = Math.max(1, finiteNumber(output.width, 1))
  var height = Math.max(1, finiteNumber(output.height, 1))
  var time = 0
  var inputWidth = width
  var inputHeight = height

  device.queue.writeBuffer(
    frame.state.uniformBuf,
    0,
    new Float32Array([
      time, width, height, 0,
      inputWidth, inputHeight, 0, 0,
      selectParam("preset", 7, 0), 0, 0, 0,
      selectParam("tone", 3, 0), 0, 0, 0,
      numberParam("toneStrength", 0.7), 0, 0, 0,
      numberParam("luminance", 0), 0, 0, 0,
      numberParam("contrastAmt", 0), 0, 0, 0,
      numberParam("streakLen", 0.5), 0, 0, 0,
      numberParam("direction", 0), 0, 0, 0,
      numberParam("soften", 0.3), 0, 0, 0,
      numberParam("warpStr", 0.15), 0, 0, 0,
      numberParam("warpScale", 0.5), 0, 0, 0,
      numberParam("grainStr", 0.12), 0, 0, 0,
      numberParam("grainSz", 1), 0, 0, 0,
    ]),
  )

  var inputView = frame.input != null
    ? frame.input.createView()
    : frame.state.placeholder.createView()

  var outputFormat = frame.output.format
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

  var bindGroup = device.createBindGroup({
    layout: frame.state.pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frame.state.uniformBuf } },
      { binding: 1, resource: frame.state.sampler },
      { binding: 2, resource: inputView },
    ],
  })

  var encoder = device.createCommandEncoder()
  var pass = encoder.beginRenderPass({
    colorAttachments: [{
      view: frame.output.createView(),
      loadOp: 'clear',
      clearValue: { r: 0, g: 0, b: 0, a: 0 },
      storeOp: 'store',
    }],
  })
  pass.setPipeline(frame.state.pipeline)
  pass.setBindGroup(0, bindGroup)
  pass.setVertexBuffer(0, frame.state.quad)
  pass.draw(6)
  pass.end()
  device.queue.submit([encoder.finish()])
}

defineProperties(Effect, {
  "preset": {
    type: "number",
    label: "画幅预设",
    defaultValue: 0,
    control: "select",
    options: [{"value":0,"label":"自动"},{"value":1,"label":"竖版 3:4"},{"value":2,"label":"竖版 9:16"},{"value":3,"label":"竖版 1:2"},{"value":4,"label":"横版 4:3"},{"value":5,"label":"横版 16:9"},{"value":6,"label":"横版 2:1"}],
  },
  "tone": {
    type: "number",
    label: "色调",
    defaultValue: 0,
    control: "select",
    options: [{"value":0,"label":"冷蓝灰"},{"value":1,"label":"暖砂岩"},{"value":2,"label":"琥珀黑"}],
  },
  "toneStrength": {
    type: "number",
    label: "调色强度",
    defaultValue: 0.7,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "luminance": {
    type: "number",
    label: "亮度",
    defaultValue: 0,
    control: "slider",
    min: -0.5,
    max: 0.5,
    step: 0.01,
  },
  "contrastAmt": {
    type: "number",
    label: "对比度",
    defaultValue: 0,
    control: "slider",
    min: -0.5,
    max: 0.5,
    step: 0.01,
  },
  "streakLen": {
    type: "number",
    label: "拖影长度",
    defaultValue: 0.5,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "direction": {
    type: "number",
    label: "方向",
    defaultValue: 0,
    control: "slider",
    min: -180,
    max: 180,
    step: 1,
  },
  "soften": {
    type: "number",
    label: "柔化程度",
    defaultValue: 0.3,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "warpStr": {
    type: "number",
    label: "形变强度",
    defaultValue: 0.15,
    control: "slider",
    min: 0,
    max: 1,
    step: 0.01,
  },
  "warpScale": {
    type: "number",
    label: "波纹大小",
    defaultValue: 0.5,
    control: "slider",
    min: 0.1,
    max: 2,
    step: 0.01,
  },
  "grainStr": {
    type: "number",
    label: "颗粒强度",
    defaultValue: 0.12,
    control: "slider",
    min: 0,
    max: 0.5,
    step: 0.01,
  },
  "grainSz": {
    type: "number",
    label: "颗粒大小",
    defaultValue: 1,
    control: "slider",
    min: 0.5,
    max: 4,
    step: 0.1,
  },
})
