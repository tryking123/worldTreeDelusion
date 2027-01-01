const {mkdirSync, readFileSync, writeFileSync} = require("node:fs");
const {join} = require("node:path");
const {createHash} = require("node:crypto");
const {decodeBLP, getBLPImageData} = require("war3-model");
const {PNG} = require("pngjs");

const defaultDir = "particles/wtd_war3/fx/";
const header = format => "<!-- kv3 encoding:text:version{e21c7f3c-8a33-41c5-9977-a76d3a32aa0d} format:" + format + " -->\n";
const vpcf = header("vpcf66:version{dd571be4-586e-4f41-8b2d-5bbc969e1c53}");
const vtex = header("generic:version{7412167c-06e9-4698-aff2-e63eb59037e7}");
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const hash = bytes => createHash("sha256").update(bytes).digest("hex").slice(0, 18);

function kv(value, indent = "") {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("War3 粒子参数不是有限数值");
    return String(+value.toFixed(7));
  }
  if (Array.isArray(value)) return "[ " + value.map(v => kv(v, indent)).join(", ") + " ]";
  if (typeof value !== "object") return JSON.stringify(value);
  const child = indent + "  ";
  const lines = Object.entries(value).map(([key, item]) =>
    child + key + " = " + (key === "m_hTexture" || key === "m_ChildRef" ? "resource:" : "") + kv(item, child));
  return "{\n" + lines.join("\n") + "\n" + indent + "}";
}

// 未接入动作时间轴的标量轨道采用非零关键帧中位数，避免把停播帧误作实际速度。
function sample(track, fallback = 0) {
  if (Number.isFinite(track)) return track;
  const values = (track?.Keys ?? []).map(key => key.Vector[0]).filter(n => Number.isFinite(n) && n !== 0);
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] ?? fallback;
}

// PRE2 两个阶段分别指定首尾格子、重复次数。MKS 使用包含右下端点的像素坐标。
function sequence(e, tail, split, image) {
  const cols = Math.max(1, e.Columns || 1);
  const rows = Math.max(1, e.Rows || 1);
  if (rows * cols === 1) return "";
  const frames = ["packmode flat", "sequence 0"];
  function append(uv, duration) {
    if (duration <= 0) return;
    const [a, b, n] = uv || [0, 0, 1];
    const last = cols * rows - 1;
    const start = clamp(a, 0, last), end = clamp(b, 0, last);
    const count = 1 + Math.abs(end - start);
    const repeats = count === 1 ? 1 : clamp(n, 1, 64);
    const time = (duration * 1000 / (count * repeats)).toFixed(6);
    for (let i = 0; i < repeats * count; i++) {
      const cell = start + (i % count) * Math.sign(end - start);
      const x = cell % cols, y = Math.floor(cell / cols);
      const left = Math.round(x * image.width / cols), top = Math.round(y * image.height / rows);
      const right = Math.round((x + 1) * image.width / cols) - 1;
      const bottom = Math.round((y + 1) * image.height / rows) - 1;
      frames.push("frame " + image.name + "(" + [left, top, right, bottom].join(",") + ") " + time);
    }
  }
  append(tail ? e.TailUVAnim : e.LifeSpanUVAnim, split);
  append(tail ? e.TailDecayUVAnim : e.DecayUVAnim, 1 - split);
  return frames.join("\n") + "\n";
}

function writeTexture(out, dir, texture, e, tail, split) {
  const bytes = readFileSync(texture);
  const blp = decodeBLP(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const {width, height, data} = getBLPImageData(blp, 0);
  const name = "tex_" + hash(bytes) + ".png";
  const mks = sequence(e, tail, split, {width, height, name});
  const base = "sheet_" + hash(mks || name);
  writeFileSync(join(out, dir, name), PNG.sync.write({width, height, data: Buffer.from(data)}));
  if (mks) writeFileSync(join(out, dir, base + ".mks"), mks);
  const file = dir + base + ".vtex";
  const input = dir + (mks ? base + ".mks" : name);
  const desc = {
    m_inputTextureArray: [{m_name: "0", m_fileName: input, m_colorSpace: "srgb", m_typeString: "2D"}],
    m_outputTypeString: "2D", m_outputFormat: "DXT5",
    m_textureOutputChannelArray: [{
      m_srcChannels: "rgba", m_dstChannels: "rgba", m_outputColorSpace: "srgb",
      m_mipAlgorithm: {m_algorithm: "Box"}, m_inputTextureArray: ["0"]
    }],
    m_vClamp: [1, 1, 1]
  };
  writeFileSync(join(out, file), vtex + kv(desc) + "\n");
  return {file, animated: !!mks};
}

const age = {m_nType: "PF_TYPE_PARTICLE_AGE_NORMALIZED"};
const literal = n => ({m_nType: "PF_TYPE_LITERAL", m_flLiteralValue: n});
const vector = v => ({m_nType: "PVEC_TYPE_LITERAL", m_vLiteralValue: v});

// 使用独立进、出切线作分段线性插值，保留中间关键帧处的转折和非零末值。
function splineInput(type, times, values) {
  const points = times.map((x, i) => ({x, y: values[i]}));
  const slope = (a, b) => (b.y - a.y) / (b.x - a.x);
  const spline = points.map((p, i) => ({
    ...p,
    m_flSlopeIncoming: i ? slope(points[i - 1], p) : 0,
    m_flSlopeOutgoing: i + 1 < points.length ? slope(p, points[i + 1]) : 0
  }));
  return {m_nType: type, m_nMapType: "PF_MAP_TYPE_CURVE", m_Curve: {
    m_spline: spline,
    m_tangents: times.map(() => ({m_nIncomingTangent: "CURVE_TANGENT_FREE", m_nOutgoingTangent: "CURVE_TANGENT_FREE"})),
    m_vDomainMins: [0, Math.min(0, ...values)], m_vDomainMaxs: [times.at(-1), Math.max(1, ...values)]
  }};
}

function curve(field, keys, values) {
  return {
    _class: "C_OP_SetFloat", m_nOutputField: field, m_nSetMethod: "PARTICLE_SET_REPLACE_VALUE",
    m_InputValue: splineInput(age.m_nType, keys.map(k => k.time), keys.map(k => values[k.index]))
  };
}

// 发射参数以粒子系统启动后的秒数为横轴，单颗粒子的尺寸/颜色才使用归一化寿命。
function track(frames, read) {
  const values = frames.map(read);
  if (values.every(x => x === values[0])) return literal(values[0]);
  // 时间轴合并了全部分量的关键帧。移除本分量落在同一直线上的冗余采样，
  // 保留突变前后的双键，避免为恒速段写入几十个完全相同的值。
  const keep = [0];
  for (let i = 1; i + 1 < frames.length; i++) {
    const a = keep.at(-1), b = i + 1;
    const t = (frames[i].time - frames[a].time) / (frames[b].time - frames[a].time);
    if (Math.abs(values[i] - (values[a] + (values[b] - values[a]) * t)) > 1e-6) keep.push(i);
  }
  keep.push(frames.length - 1);
  return splineInput("PF_TYPE_COLLECTION_AGE", keep.map(i => frames[i].time), keep.map(i => values[i]));
}
function vectorTrack(frames, read) {
  const axes = [0, 1, 2].map(i => track(frames, f => read(f)[i]));
  if (axes.every(a => a.m_nType === "PF_TYPE_LITERAL")) return vector(axes.map(a => a.m_flLiteralValue));
  return {m_nType: "PVEC_TYPE_FLOAT_COMPONENTS", m_FloatComponentX: axes[0],
    m_FloatComponentY: axes[1], m_FloatComponentZ: axes[2]};
}

function gradient(keys, colors) {
  const stops = keys.map(({time, index}) => ({m_flPosition: time, m_Color: colors[index]}));
  return {
    _class: "C_OP_SetVec", m_nOutputField: 6, m_nSetMethod: "PARTICLE_SET_REPLACE_VALUE",
    m_InputValue: {m_nType: "PVEC_TYPE_FLOAT_INTERP_GRADIENT", m_FloatInterp: age, m_Gradient: {m_Stops: stops}}
  };
}

// 源模型局部 Z 轴为出射方向。全向发射用球形速度，窄锥及线形用局部轴速度范围近似。
function spawn(e, transform, scale, frames) {
  const position = {_class: "C_INIT_CreateWithinSphereTransform", m_TransformInput: transform};
  const init = [position];
  const samples = frames.map(f => {
    const speed = sample(f.Speed) * scale;
    const variation = Math.abs(speed * sample(f.Variation));
    const angle = clamp(Math.abs(sample(f.Latitude)), 0, 180) * Math.PI / 180;
    const side = (Math.abs(speed) + variation) * Math.sin(Math.min(Math.PI / 2, angle));
    const x = (e.Flags & 131072) ? 0 : side;
    const z = [speed - variation, speed + variation].flatMap(v => [v, v * Math.cos(angle)]);
    return {time: f.time, speed, variation, angle, min: [-x, -side, Math.min(...z)], max: [x, side, Math.max(...z)],
      w: Math.abs(sample(f.Width)) * scale, h: Math.abs(sample(f.Length)) * scale};
  });
  const {speed, variation, angle, min, max} = samples[0];
  if (samples.some(s => s.speed !== speed || s.variation !== variation || s.angle !== angle)) {
    init.push({_class: "C_INIT_VelocityRandom", m_nControlPointNumber: transform.m_nControlPoint,
      m_LocalCoordinateSystemSpeedMin: vectorTrack(samples, f => f.min),
      m_LocalCoordinateSystemSpeedMax: vectorTrack(samples, f => f.max)});
  } else if (angle === Math.PI && !(e.Flags & 131072)) {
    position.m_fSpeedMin = Math.abs(speed) - variation;
    position.m_fSpeedMax = Math.abs(speed) + variation;
  } else {
    position.m_LocalCoordinateSystemSpeedMin = min;
    position.m_LocalCoordinateSystemSpeedMax = max;
  }
  if (samples.some(s => s.w || s.h)) init.push({
    _class: "C_INIT_PositionOffset", m_TransformInput: transform, m_bLocalCoords: true,
    m_OffsetMin: vectorTrack(samples, f => [-f.w, -f.h, 0]), m_OffsetMax: vectorTrack(samples, f => [f.w, f.h, 0])
  });
  return init;
}

function emitParticle({emitter: e, cp, scale, texture, out, key, rate, frames, dir = defaultDir}) {
  if (!/^particles\/wtd_war3\/[a-z0-9_]+\/$/.test(dir)) throw new Error("非法粒子目录 " + dir);
  if (!/^[a-z0-9_]+$/.test(key) || !Number.isInteger(cp) || cp < 0 || cp >= 64) {
    throw new Error("非法粒子名称或控制点 " + key + " / " + cp);
  }
  mkdirSync(join(out, dir), {recursive: true});
  const split = clamp(sample(e.Time, 0.5), 0, 1);
  const keys = [0, split, 1].map((time, index) => ({time, index}))
    .filter(k => k.index !== (split === 0 ? 0 : split === 1 ? 2 : -1));
  const radii = Array.from(e.ParticleScaling ?? [1, 1, 1], n => Math.max(0, n * scale));
  const alpha = Array.from(e.Alpha ?? [255, 255, 0], n => clamp(n / 255, 0, 1));
  const colors = [0, 1, 2].map(i => Array.from(e.SegmentColor?.[i] ?? [1, 1, 1], n => Math.round(clamp(n, 0, 1) * 255)));
  const transform = {m_nType: "PT_TYPE_CONTROL_POINT", m_nControlPoint: cp, m_bUseOrientation: true};
  const init = spawn(e, transform, scale, frames ?? [e]);
  if (frames) rate = Math.max(...frames.map(f => f.EmissionRate));
  const renderers = [];
  const flags = e.FrameFlags || 1;
  function render(tail) {
    const sheet = writeTexture(out, dir, texture, e, tail, split);
    const r = {
      _class: tail ? "C_OP_RenderTrails" : "C_OP_RenderSprites",
      m_vecTexturesInput: [{m_hTexture: sheet.file}],
      m_nOutputBlendMode: "PARTICLE_OUTPUT_BLEND_MODE_" + (["ALPHA", "ADD", "MOD2X", "MOD2X", "ALPHA"][e.FilterMode] ?? "ALPHA")
    };
    if (sheet.animated) r.m_nAnimationType = "ANIMATION_TYPE_FIT_LIFETIME";
    if (tail) {
      r.m_flLengthFadeInTime = 0;
      r.m_flMaxLength = 4096;
      init.push({_class: "C_INIT_InitFloat", m_nOutputField: 10, m_InputValue: literal(sample(e.TailLength))});
    } else if (e.Flags & 1048576) {
      r.m_nOrientationType = "PARTICLE_ORIENTATION_ALIGN_TO_PARTICLE_NORMAL";
      init.push({
        _class: "C_INIT_InitFloat", m_nOutputField: 4,
        m_InputValue: {m_nType: "PF_TYPE_RANDOM_UNIFORM", m_flRandomMin: 0, m_flRandomMax: 360,
          m_nRandomMode: "PF_RANDOM_MODE_CONSTANT"}
      });
    }
    renderers.push(r);
  }
  if (flags & 1) render(false);
  if (flags & 2) render(true);
  const operators = [
    {_class: "C_OP_BasicMovement", m_Gravity: [0, 0, -sample(e.Gravity) * scale]},
    {_class: "C_OP_Decay"}
  ];
  // ModelSpace 的已有粒子随发射器一起转动。世界空间的尘土、火星只在出生时取挂点。
  if (e.Flags & 524288) operators.push({_class: "C_OP_PositionLock", m_TransformInput: transform, m_bLockRot: true});
  if (radii.some(n => n !== radii[0])) operators.push(curve(3, keys, radii));
  if (alpha.some(n => n !== alpha[0])) operators.push(curve(7, keys, alpha));
  if (colors.some(c => c.join() !== colors[0].join())) operators.push(gradient(keys, colors));

  const life = Math.max(0.001, sample(e.LifeSpan, 1));
  const first = keys[0].index;
  const system = {
    _class: "CParticleSystemDefinition", m_nBehaviorVersion: 5,
    m_nMaxParticles: Math.ceil((e.Squirt ? 1 : life) * rate) + 2,
    m_flConstantLifespan: life, m_flConstantRadius: radii[first],
    m_ConstantColor: [...colors[first], Math.round(255 * alpha[first])],
    // Squirt 是关键帧瞬发的数量。若按每秒速率处理，11 ms 的碎片爆点会完全漏掉。
    ...(e.Squirt ? {m_nInitialParticles: Math.ceil(rate)} :
      {m_Emitters: [{_class: "C_OP_ContinuousEmitter",
        m_flEmitRate: frames ? track(frames, f => Math.max(0, f.EmissionRate)) : literal(rate)}]}),
    m_Initializers: init, m_Operators: operators, m_Renderers: renderers
  };
  const path = dir + key + ".vpcf";
  writeFileSync(join(out, path), vpcf + kv(system) + "\n");
  return path;
}

module.exports = {emitParticle, kv, vpcf, vtex, literal, vector, curve};
