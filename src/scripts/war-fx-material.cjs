const {mkdirSync, readFileSync, writeFileSync} = require("node:fs");
const {join} = require("node:path");
const {createHash} = require("node:crypto");
const {decodeBLP, getBLPImageData} = require("war3-model");
const {PNG} = require("pngjs");

const directory = "materials/wtd_war3/fx";
const number = value => value.toFixed(7).replace(/0+$/, "").replace(/\.$/, ".0");
const unit = value => Math.max(0, Math.min(1, value));

// Source 2 采样颜色纹理时会转入线性空间。先在线性空间预乘，再转回 PNG 的 sRGB。
const linear = Array.from({length: 256}, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
function premultiply(channel, a) {
  if (a === 255 || a === 0) return a === 255 ? channel : 0;
  const v = linear[channel] * (a / 255);
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}

function decode(texture) {
  const bytes = readFileSync(texture);
  const {width, height, data} = getBLPImageData(decodeBLP(new Uint8Array(bytes).buffer), 0);
  if (!width || !height || data.length !== width * height * 4) throw Error("无效的特效贴图 " + texture);
  return {width, height, rgba: Buffer.from(data)};
}

// 帧内保留整块平铺副本，避免跨越 UV 整数边界的三角形采到相邻帧。
function atlas({files, repeat}) {
  const frames = files.map(decode), {width: w, height} = frames[0];
  const width = w * repeat * frames.length;
  const rgba = Buffer.alloc(width * height * 4);
  for (const [i, frame] of frames.entries()) {
    if (frame.width !== w || frame.height !== height) throw Error("动画贴图尺寸不一致 " + files[i]);
    for (let y = 0; y < height; y++) for (let j = 0; j < repeat; j++) {
      frame.rgba.copy(rgba, (y * width + (i * repeat + j) * w) * 4, y * w * 4, (y + 1) * w * 4);
    }
  }
  return {width, height, rgba};
}

function textures(texture, out, mode, sequence) {
  const {width, height, rgba} = sequence ? atlas(sequence) : decode(texture);
  const mask = Buffer.alloc(rgba.length, 255);
  let transparent = false;
  for (let i = 0; i < rgba.length; i += 4) {
    let a = rgba[i + 3];
    if (mode === 3 || mode === 4) {
      // 加色图在 War3 中黑色即透明。给 Source 2 同时提供真实遮罩，
      // 避免雾和光照在透明黑边上画出整块矩形。在线性空间补偿遮罩的衰减。
      if (mode === 4) for (let c = i; c < i + 3; ++c) rgba[c] = premultiply(rgba[c], a);
      const peak = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
      a = peak < 6 ? 0 : peak;
      for (let c = i; c < i + 3; ++c) {
        const v = a ? unit(linear[rgba[c]] * 255 / a) : 0;
        rgba[c] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * (v ** (1 / 2.4)) - 0.055));
      }
    }
    if (a !== 255) transparent = true;
    mask[i] = mask[i + 1] = mask[i + 2] = a;
    rgba[i + 3] = 255;
  }
  function save(pixels) {
    const png = PNG.sync.write({width, height, data: pixels});
    const name = createHash("sha256").update(png).digest("hex").slice(0, 18);
    const path = directory + "/t" + name + ".png";
    writeFileSync(join(out, path), png);
    return path;
  }
  return {
    colorMap: save(rgba),
    alphaMap: transparent ? save(mask) : "[1.0 1.0 1.0 1.0]"
  };
}

// pulse 的上下界是图层的绝对不透明度，alpha 仅作静态值，避免重复衰减。
function emitMaterial({texture, out, color = [1, 1, 1], alpha = 1, mode, uv, pulse, key, sequence}) {
  if (!/^[a-z0-9_]+$/.test(key) || ![0, 2, 3, 4].includes(mode)) throw Error("无效的特效材质 " + key + " / " + mode);
  const rgb = Array.from(color, unit);
  if (rgb.length !== 3 || (uv && uv.length !== 2) ||
      ![...rgb, alpha, ...(uv || []), ...(pulse ? [pulse.min, pulse.max, pulse.period] : [])].every(Number.isFinite)) {
    throw Error("无效的特效参数 " + key);
  }
  mkdirSync(join(out, directory), {recursive: true});
  const {colorMap, alphaMap} = textures(texture, out, mode, sequence);
  const additive = mode === 3 || mode === 4;
  const opacity = unit(alpha);
  const tint = rgb.map(c => number(c * (additive ? opacity : 1)));
  const lines = [
    "Layer0", "{",
    '  shader "global_lit_simple.vfx"',
    "  F_RENDER_BACKFACES 1",
    "  F_FULLBRIGHT " + Number(mode !== 0),
    "  F_DISABLE_FOG_IN_TRANSLUCENT " + Number(mode !== 0),
    "  F_TRANSLUCENT " + Number(mode !== 0),
    "  F_ADDITIVE_BLEND " + Number(additive),
    '  TextureColor "' + colorMap + '"',
    '  TextureTranslucency "' + alphaMap + '"',
    '  g_vColorTint "[' + tint.join(" ") + ' 0.0]"',
    '  g_flOpacityScale "' + number(additive ? 1 : opacity) + '"',
    '  g_vTexCoordScale "[1.0 1.0]"',
    '  g_vTexCoordOffset "[0.0 0.0]"'
  ];
  const dynamic = [];
  if (sequence) {
    const {files, repeat, period, scroll} = sequence;
    const index = "floor(frac(time() / " + number(period) + ") * " + number(files.length) + ")";
    const phase = "(1.0 - frac(time() / " + number(scroll.period) + "))";
    // MDX 的纹理序列和 UV 平移各自使用全局时钟。SMD 横坐标已除以图集宽度。
    const x = index + " / " + number(files.length) + " + " + number(scroll.x / (repeat * files.length)) + " * " + phase;
    dynamic.push('    g_vTexCoordOffset "float2(' + x + ', ' + number(scroll.y) + ' * ' + phase + ')"');
  } else if (uv && (uv[0] || uv[1])) {
    dynamic.push('    g_vTexCoordOffset "frac(float2(' + number(uv[0]) + ', ' + number(uv[1]) + ') * time())"');
  }
  if (pulse && pulse.period > 0 && pulse.max > pulse.min) {
    const min = unit(pulse.min), max = unit(pulse.max);
    const wave = "(" + number((min + max) / 2) + " + " + number((max - min) / 2) +
      " * sin(" + number(2 * Math.PI / pulse.period) + " * time()))";
    dynamic.push(additive
      ? '    g_vColorTint "float3(' + rgb.map(number).join(", ") + ') * ' + wave + '"'
      : '    g_flOpacityScale "' + wave + '"');
  }
  if (dynamic.length) lines.push("  DynamicParams", "  {", ...dynamic, "  }");
  lines.push("}", "");
  const path = directory + "/" + key + ".vmat";
  writeFileSync(join(out, path), lines.join("\n"));
  return path;
}

module.exports = {emitMaterial};
