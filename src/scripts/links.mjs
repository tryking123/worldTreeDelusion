import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const windows = process.platform === 'win32';
const addon = 'world_tree_delusion';

function directory(path) {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`需要存在的普通目录，已停止操作：${path}`);
  }
  return path;
}

function plan(source, destination) {
  directory(source);
  directory(dirname(destination));
  const entry = lstatSync(destination, { throwIfNoEntry: false });
  if (!entry) return { source, destination, linked: false };
  if (entry.isSymbolicLink() && existsSync(destination) &&
      relative(realpathSync(destination), realpathSync(source)) === '') {
    return { source, destination, linked: true };
  }
  throw new Error(`路径被占用或链接失效，已保留原内容：${destination}`);
}

function dotaRoot(input) {
  if (input || process.env.DOTA2_PATH) return resolve(input || process.env.DOTA2_PATH);
  if (windows) {
    try {
      const result = execFileSync('reg.exe', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      const steam = result.match(/REG_SZ\s+([^\r\n]+)/)?.[1].trim();
      if (steam) return resolve(steam, 'steamapps/common/dota 2 beta');
    } catch {
      // 其他 Steam 库或无注册表的安装可以手动指定。
    }
  }
  throw new Error('请将 DOTA2_PATH 设为 dota 2 beta 的完整路径。');
}

function run() {
  const [mode, ...args] = process.argv.slice(2);
  const apply = mode === 'skills' || args.includes('--link');
  let plans;
  if (mode === 'skills') {
    const agents = join(root, '.agents');
    directory(join(root, '.claude'));
    mkdirSync(agents, { recursive: true });
    plans = [plan(join(root, '.claude/skills'), join(agents, 'skills'))];
  } else if (mode === 'dota') {
    const base = dotaRoot(args.find(arg => !arg.startsWith('--')));
    if (!existsSync(join(base, 'game/dota/gameinfo.gi'))) {
      throw new Error(`未找到 Dota 2，请检查 DOTA2_PATH：${base}`);
    }
    // 先检查两端，避免因第二个目标已被占用而只挂载一半。
    plans = ['game', 'content'].map(part =>
      plan(join(root, part), join(base, part, 'dota_addons', addon)));
  } else {
    throw new Error('请选择 skills 或 dota。');
  }

  for (const { source, destination, linked } of plans) {
    if (!linked && apply) {
      const target = windows ? source : relative(dirname(destination), source);
      symlinkSync(target, destination, windows ? 'junction' : 'dir');
    }
    const status = linked ? '已链接' : apply ? '新建链接' : '可链接（只读检查）';
    console.log(`${status}  ${destination} -> ${source}`);
  }
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
