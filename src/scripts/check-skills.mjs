import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

const root = resolve(import.meta.dirname, '../..');
const base = join(root, '.claude/skills');
const index = readFileSync(join(root, 'AGENTS.md'), 'utf8');
const names = readdirSync(base, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
  .map(entry => entry.name);
const problems = [];
if (!names.length) problems.push('未找到项目技能');

for (const name of names) {
  try {
    const text = readFileSync(join(base, name, 'SKILL.md'), 'utf8').replaceAll('\r\n', '\n');
    const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
    if (!match || !match[2].trim()) throw new Error('需要 YAML 文件头和技能正文');
    const meta = parse(match[1], { maxAliasCount: 0 });
    if (meta?.name !== name || name.length > 64 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
      throw new Error('name 必须与目录同名，使用小写短横线命名，最长 64 个字符');
    }
    const desc = meta.description;
    if (typeof desc !== 'string' || !desc.trim() || desc.length > 1024 || /[<>]/.test(desc)) {
      throw new Error('description 必须为 1 到 1024 个字符的文本，不含尖括号');
    }
    if (!index.includes(`(.claude/skills/${name}/SKILL.md)`)) {
      throw new Error('缺少 AGENTS.md 中的技能链接');
    }
  } catch (error) {
    problems.push(`${name} — ${error.message}`);
  }
}

for (const [, name] of index.matchAll(/\(\.claude\/skills\/([^/)]+)\/SKILL\.md\)/g)) {
  if (!names.includes(name)) problems.push(`AGENTS.md 指向不存在的技能 ${name}`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`通过 ${names.length} 项技能和索引检查  ${names.join(', ')}`);
}
