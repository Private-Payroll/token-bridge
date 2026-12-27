// Mutation testing: puts one fault at a time into a copy of a design's code, compiles it and runs the tests. The tests must detect every one.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const top = fileURLToPath(new URL('../..', import.meta.url));

// A mutant is a name, the file it changes ("*" for each chain), what is replaced, and by what. `script` is the test file to run.
export function mutate(design, mutants) {
  const [first, last] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? mutants.length)];
  let missed = 0;
  // The unchanged code has to pass first, or a mutant could be "detected" for another reason.
  const sound = new Set();
  const passes = (script, net) => {
    if (sound.has(script + net)) return;
    const r = spawnSync(process.execPath, [`${top}${design}/test/${script}.mjs`, net], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script} ${net} does not pass on the unchanged code`);
    sound.add(script + net);
  };
  for (const [name, where, from, to, script = 'e2e'] of mutants.slice(first - 1, last)) {
    const nets = where.startsWith('tron') ? ['tron'] : where.startsWith('ethereum') || where.startsWith('solidity') ? ['ethereum'] : ['ethereum', 'tron'];
    for (const net of nets) {
      passes(script, net);
      const dir = `${top}build/mutants`;
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(`${dir}/${design}`, { recursive: true });
      for (const d of ['shared', design]) cpSync(`${top}${d}`, `${dir}/source/${d}`, { recursive: true });
      const file = `${dir}/source/${design}/${where.replace('*', net)}`;
      const text = readFileSync(file, 'utf8');
      const broken = text.replace(from, () => (from instanceof RegExp ? text.match(from)[1] : '') + to);
      if (broken === text) throw new Error(`this mutant no longer fits the code: ${name}`);
      writeFileSync(file, broken);
      if (where.endsWith('.sol')) symlinkSync(`${top}build/${design}/${net}`, `${dir}/${design}/${net}`);
      else for (const c of ['requester', 'token']) {
        const r = spawnSync(`${process.env.COMPACT_TOOLS}/compactc`,
          ['--skip-zk', `${dir}/source/${design}/${net}/${c}.compact`, `${dir}/${design}/${net}/${c}`],
          { env: { ...process.env, COMPACT_PATH: `${top}build/lib` }, encoding: 'utf8' });
        if (r.status !== 0) throw new Error(`${name}: ${r.stderr}`);
      }
      for (const d of ['keys', 'shared']) symlinkSync(`${top}build/${d}`, `${dir}/${d}`);
      const run = spawnSync(process.execPath, [`${top}${design}/test/${script}.mjs`, net],
        { env: { ...process.env, BUILD: 'build/mutants', SOLIDITY: `${dir}/source/${design}/solidity/` }, encoding: 'utf8' });
      const how = run.stdout.split('\n').find((l) => l.startsWith('FAIL')) ?? run.stderr.split('\n').find((l) => /Error/.test(l));
      if (run.status === 0) missed++;
      console.log(`${net.padEnd(8)} ${name}: ${run.status === 0 ? 'SURVIVED' : `detected (${how})`}`);
    }
  }
  console.log(missed ? `${missed} survived` : 'every mutant was detected');
  process.exit(missed ? 1 : 0);
}
