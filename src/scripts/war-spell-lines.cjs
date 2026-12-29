"use strict";
// 由 .local/spell-lines/extract.py 读取原图依赖的 LightningData.slk 与 BLP。
const {readFileSync, writeFileSync, mkdirSync} = require("node:fs");
const {join} = require("node:path");
const {PNG} = require("pngjs");
const {decodeBLP, getBLPImageData} = require("war3-model");
const {kv, vpcf, vtex, literal, vector, curve} = require("./war-fx-particles.cjs");

const inputs = join(__dirname, "../../.local/spell-lines");
const dir = "particles/wtd_war3/spells/";
const types = {
  blade: "SPLK", lightning: "CLPB", beam: "AFOD", toxin: "DRAL", blessing: "HWPB", chain: "LEAS", chim: "CHIM"
};

function writeTexture(out, asset) {
  const circle = asset === "ring";
  const buffer = readFileSync(join(inputs, asset + ".blp"));
  const source = getBLPImageData(decodeBLP(new Uint8Array(buffer).buffer), 0);
  const {width, height, data} = source;
  // War3 横向平铺，Source 2 的绳索沿 V 方向延伸，转换时交换横纵采样轴。
  const image = new PNG({width: circle ? width : height, height: circle ? height : width});
  if (circle) image.data.set(data);
  else {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = 4 * (y * width + x);
        image.data.set(data.subarray(i, i + 4), 4 * (x * height + y));
      }
    }
  }
  const name = dir + "line_" + asset.toLowerCase();
  writeFileSync(join(out, name + ".png"), PNG.sync.write(image));
  const desc = {
    m_inputTextureArray: [{m_name: "0", m_fileName: name + ".png", m_colorSpace: "srgb", m_typeString: "2D"}],
    m_outputTypeString: "2D", m_outputFormat: circle ? "DXT5" : "DXT1",
    m_textureOutputChannelArray: [{
      m_srcChannels: "rgba", m_dstChannels: "rgba", m_outputColorSpace: "srgb",
      m_mipAlgorithm: {m_algorithm: "Box"}, m_inputTextureArray: ["0"]
    }],
    m_vClamp: [1, circle ? 1 : 0, 1]
  };
  writeFileSync(join(out, name + ".vtex"), vtex + kv(desc) + "\n");
  return name + ".vtex";
}

function connection(name, row, texture) {
  // J8635–8637 元素法师的暗系连线使用奇美拉闪电，绿色半透明，存活 0.20 秒。
  const chim = name === "chim";
  const color = chim ? [0,255,0,128] : ["R","G","B","A"].map(k => Number(row[k]));
  const width = Number(row.Width), scale = Number(row.TexCoordScale);
  const step = Number(row.AvgSegLen);
  const count = Math.ceil(900 / step) + 1;
  const path = {
    m_flNumToAssign: count, m_fMaxDistance: 0,
    m_PathParams: {m_nStartControlPointNumber: 0, m_nEndControlPointNumber: 1}
  };
  const keys = [0, .18, 1].map((time, index) => ({time, index}));
  return {
    _class: "CParticleSystemDefinition", m_nBehaviorVersion: 12, m_bShouldSort: false,
    m_nMaxParticles: count, m_flConstantLifespan: chim ? .2 : .28, m_flConstantRadius: width,
    m_ConstantColor: color,
    m_Emitters: [{_class: "C_OP_InstantaneousEmitter", m_nParticlesToEmit: literal(count)}],
    m_Initializers: [{_class: "C_INIT_CreateSequentialPathV2", ...path}],
    m_Operators: [
      {_class: "C_OP_MaintainSequentialPath", ...path, m_flCohesionStrength: 1},
      curve(7, keys, [color[3] / 255, color[3] / 255, 0]),
      {_class: "C_OP_Decay"}
    ],
    m_Renderers: [{
      _class: "C_OP_RenderRopes", m_vecTexturesInput: [{m_hTexture: texture}],
      m_nOutputBlendMode: "PARTICLE_OUTPUT_BLEND_MODE_ADD", m_flRadiusScale: .5,
      m_flTextureVWorldSize: scale ? step / Math.abs(scale) : 256,
      m_flTextureVScrollRate: Math.sign(scale) * 400,
      m_nMinTesselation: 1, m_nMaxTesselation: 1
    }]
  };
}

function marker(texture) {
  // 128 像素选取圈的线心半径为 61 像素。CP1.x 给的是命中半径，补偿图边留白。
  const control = {m_nType: "PT_TYPE_CONTROL_POINT", m_nControlPoint: 0};
  const radius = {
    m_nType: "PF_TYPE_CONTROL_POINT_COMPONENT", m_nControlPoint: 1, m_nVectorComponent: 0,
    m_nMapType: "PF_MAP_TYPE_REMAP", m_flInput0: 0, m_flInput1: 10000,
    m_flOutput0: 0, m_flOutput1: 10000 * 64 / 61
  };
  return {
    _class: "CParticleSystemDefinition", m_nBehaviorVersion: 12, m_nMaxParticles: 1,
    m_ConstantColor: [255, 78, 24, 255],
    m_Emitters: [{_class: "C_OP_InstantaneousEmitter", m_nParticlesToEmit: literal(1)}],
    m_Initializers: [
      {_class: "C_INIT_CreateWithinSphereTransform", m_TransformInput: control},
      {_class: "C_INIT_PositionOffset", m_TransformInput: control, m_bLocalCoords: false,
        m_OffsetMin: vector([0,0,6]), m_OffsetMax: vector([0,0,6])}
    ],
    m_Operators: [
      {_class: "C_OP_SetFloat", m_nOutputField: 3, m_nSetMethod: "PARTICLE_SET_REPLACE_VALUE", m_InputValue: radius},
      // 危险区的存在时间由施法逻辑掌握，只有 DestroyParticle 进入收尾阶段才回收。
      {_class: "C_OP_Decay", m_nOpEndCapState: "PARTICLE_ENDCAP_ENDCAP_ON"},
      {_class: "C_OP_EndCapTimedDecay", m_flDecayTime: .04}
    ],
    m_Renderers: [{
      _class: "C_OP_RenderSprites", m_vecTexturesInput: [{m_hTexture: texture}],
      m_nOutputBlendMode: "PARTICLE_OUTPUT_BLEND_MODE_ALPHA", m_bDisableZBuffering: true,
      m_nOrientationType: "PARTICLE_ORIENTATION_ALIGN_TO_PARTICLE_NORMAL"
    }]
  };
}

function writeLines(out) {
  mkdirSync(join(out, dir), {recursive: true});
  const origins = JSON.parse(readFileSync(join(inputs, "origins.json"), "utf8"));
  const files = {}, textures = new Map();
  function write(name, system) {
    files[name] = dir + "line_" + name + ".vpcf";
    writeFileSync(join(out, files[name]), vpcf + kv(system) + "\n");
  }
  for (const [name, id] of Object.entries(types)) {
    const {params, hash} = origins[id];
    if (!textures.has(hash)) textures.set(hash, writeTexture(out, id));
    write(name, connection(name, params, textures.get(hash)));
  }
  write("marker", marker(writeTexture(out, "ring")));
  files.bolt = files.lightning;
  return files;
}

module.exports = {writeLines};
