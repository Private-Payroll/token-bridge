// Puts one fault at a time into a copy of a design's code, compiles it and plays the run. The run must notice every one.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const top = fileURLToPath(new URL('../..', import.meta.url));

// A fault is a name, the file it goes into ("*" for each network), what is replaced, and by what. `script` is the run to play.
export function play(design, faults) {
  const [first, last] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? faults.length)];
  let missed = 0;
  // With no fault in it the run has to pass, or a fault could be "noticed" for another reason.
  const sound = new Set();
  const passes = (script, net) => {
    if (sound.has(script + net)) return;
    const r = spawnSync(process.execPath, [`${top}${design}/src/${script}.mjs`, net], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script} ${net} does not pass before any fault is put in`);
    sound.add(script + net);
  };
  for (const [name, where, from, to, script = 'run'] of faults.slice(first - 1, last)) {
    const nets = where.startsWith('tron') ? ['tron'] : where.startsWith('ethereum') || where.startsWith('outside') ? ['ethereum'] : ['ethereum', 'tron'];
    for (const net of nets) {
      passes(script, net);
      const dir = `${top}build/faults`;
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(`${dir}/${design}`, { recursive: true });
      for (const d of ['shared', design]) cpSync(`${top}${d}`, `${dir}/source/${d}`, { recursive: true });
      const file = `${dir}/source/${design}/${where.replace('*', net)}`;
      const text = readFileSync(file, 'utf8');
      const broken = text.replace(from, () => (from instanceof RegExp ? text.match(from)[1] : '') + to);
      if (broken === text) throw new Error(`this fault no longer fits the code: ${name}`);
      writeFileSync(file, broken);
      if (where.endsWith('.sol')) symlinkSync(`${top}build/${design}/${net}`, `${dir}/${design}/${net}`);
      else for (const c of ['asker', 'token']) {
        const r = spawnSync(`${process.env.COMPACT_TOOLS}/compactc`,
          ['--skip-zk', `${dir}/source/${design}/${net}/${c}.compact`, `${dir}/${design}/${net}/${c}`],
          { env: { ...process.env, COMPACT_PATH: `${top}build/lib` }, encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`${name}: ${r.stderr}`);
      }
      for (const d of ['keys', 'shared']) symlinkSync(`${top}build/${d}`, `${dir}/${d}`);
      const run = spawnSync(process.execPath, [`${top}${design}/src/${script}.mjs`, net],
        { env: { ...process.env, BUILD: 'build/faults', OUTSIDE: `${dir}/source/${design}/outside/` }, encoding: 'utf8' });
      const how = run.stdout.split('\n').find((l) => l.startsWith('FAIL')) ?? run.stderr.split('\n').find((l) => /Error/.test(l));
      if (run.status === 0) missed++;
      console.log(`${net.padEnd(8)} ${name}: ${run.status === 0 ? 'NOT NOTICED' : `noticed (${how})`}`);
    }
  }
  console.log(missed ? `${missed} not noticed` : 'every fault was noticed');
  process.exit(missed ? 1 : 0);
}
