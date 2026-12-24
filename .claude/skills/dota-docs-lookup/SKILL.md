---
name: dota-docs-lookup
description: 查找 Dota 2 VScript API、枚举、引擎事件字段以及 TypeScript 到 Lua 映射，核对版本和调用对象。适用于运行时报 nil、参数不对或回调字段不明。
---

# 查证 API 与事件

在仓库根目录使用本地依赖声明。缺少依赖时先执行 `npm ci --ignore-scripts`。按符号名精确查询，大小写敏感。

```powershell
npm run dota:api -- SetCustomGameTeamMaxPlayers
npm run dota:api -- DotaTeam
npm run dota:api -- entity_killed
```

查方法时核对所属类、参数、返回值和空值分支。查事件时同时检查事件名和载荷字段。例如 `entity_killed` 的 `entindex_killed` 是索引，使用前需要拿到有效的实体句柄。重名方法要结合接收者判断。

如无匹配，检索 `node_modules/@moddota/dota-lua-types/types` 和仓库调用点。查枚举时参考 `src/vscripts/tsconfig.json` 的 normalized 声明及转换插件，构建后只读检查生成的 Lua。涉及运行时差异时再核对 [Valve Workshop Tools 文档](https://developer.valvesoftware.com/wiki/Dota_2_Workshop_Tools) 和当前版本实测。

交付时附本地文件、行号和简短用例。明确哪些结论来自类型声明，哪些有实际日志支持。查不到声明时保留版本差异的可能。
