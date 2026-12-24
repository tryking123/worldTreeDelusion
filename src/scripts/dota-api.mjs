import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const query = process.argv[2]?.trim();
if (!query) {
  console.error('用法  npm run dota:api -- GetSpecialValueFor');
  process.exit(1);
}

const types = resolve(import.meta.dirname, '../../node_modules/@moddota/dota-lua-types/types');
const files = ['api', 'api-types', 'events', 'enums-normalized'];
let hits = 0;
for (const group of files) {
  const file = group + '.generated.d.ts';
  const text = readFileSync(join(types, file), 'utf8');
  if (!text.includes(query)) continue;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  const names = new Set([query]);
  function show(node, owner) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    console.log(`${file}:${line + 1}  ${owner || ''}\n${node.getText(source)}\n`);
    hits++;
  }
  for (const node of source.statements) {
    const owner = node.name?.text;
    if (names.has(owner)) show(node);
    if (ts.isVariableStatement(node)) {
      if (node.declarationList.declarations.some(d => d.name.text === query)) show(node);
      continue;
    }
    for (const member of node.members ?? []) {
      if (member.name?.text !== query) continue;
      show(member, owner);
      // 在事件索引后面同时展示该事件的数据字段。
      if (owner === 'GameEventDeclarations') names.add(member.type.getText(source));
    }
  }
}
if (!hits) {
  console.error(`本地声明中没有同名符号 ${query}，请检查拼写、大小写和 API 版本。`);
  process.exitCode = 1;
}
