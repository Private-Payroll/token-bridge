// Puts one fault at a time into a copy of the contracts. The run must notice every one. Needs COMPACT_TOOLS, as build.sh does.
// Usage: node src/faults.mjs [first] [last], to play only some of the numbered faults.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const top = fileURLToPath(new URL('..', import.meta.url));
const T = 'common/token.compact';
const faults = [
  ['sendOut takes a ticket for another destination', T, 'const domain = ticketDomain(path, d, end)', 'const domain = ticketDomain(path, default<Bytes<20>>, end)'],
  ['count orders a transfer to another address', T, '[evmAddressAbiWord(mainAddress), numericAbiWord(amount)', '[evmAddressAbiWord(asset), numericAbiWord(amount)'],
  ['a payment goes to another address', T, 'evmAddressAbiWord(w.dest)', 'evmAddressAbiWord(w.asset)'],
  ['a payment comes from the lane and not the main address', T, '[evmAddressAbiWord(mainAddress), evmAddressAbiWord(w.dest)', '[evmAddressAbiWord(w.asset), evmAddressAbiWord(w.dest)'],
  ['mint creates one unit too many', T, 'mintUnshieldedToken(tokenDomain(t), m,', 'mintUnshieldedToken(tokenDomain(t), (m + 1) as Uint<64>,'],
  ['mint forgets the deposit', T, '  created.insert(a.requestId);\n', ''],
  ['mint accepts any outcome', T, '  assert(a.outputKind == OutputKind.executed, "the transfer did not happen");\n', ''],
  ['the same ticket can be made twice', T, '  assert(!tickets.member(domain), "this ticket was already made");\n', ''],
  ['a ticket may never end', T, '  assert(blockTimeGte((t.until - 86400) as Uint<64>), "ends more than a day ahead");\n', ''],
  ['a ticket that can still be used is dropped', T, '  assert(blockTimeGte(tickets.lookup(d).until), "the ticket has not ended");\n', ''],
  ['withdraw takes in a worthless kind', '*/token.compact', 'receiveUnshielded(tokenType(tokenDomain(a)', 'receiveUnshielded(tokenType(pad(32, "worthless")'],
  ['finish gives the token to somebody else', '*/token.compact', 'right<ContractAddress, UserAddress>(w.back)', 'right<ContractAddress, UserAddress>(UserAddress { bytes: w.lane })'],
  ['finish returns nothing after a failed payment', '*/token.compact', 'if (a.outputKind != OutputKind.executed)', 'if (a.outputKind == OutputKind.unviable)'],
  ['finish does not look at the signature', '*/token.compact', '  assert(verifyRespondBidirectionalAttestationV1(a, answerKey), "answer not signed by the signers");\n', ''],
  ['the constructor accepts a token twice', 'ethereum/token.compact', ' && !listed.member(a)', ''],
  ['two withdrawals may share a number', 'ethereum/token.compact', 'laneMark.insert(lane, (g.nonce + 1) as Uint<64>)', 'laneMark.insert(lane, g.nonce)'],
  ['finish does not compare the number', 'ethereum/token.compact', /(const g = disclose\(f\);\n  assert\(withdrawals[^\n]*\n[^\n]*\n)  assert\(g\.nonce[^\n]*\n/, '$1'],
  ['two withdrawals may share an expiry', 'tron/token.compact', 'laneMark.insert(lane, g.ends)', 'laneMark.insert(lane, 0)'],
  ['the Tron fields are not kept', 'tron/token.compact', 'lane: lane, f: g }', 'lane: lane, f: default<Fees> }'],
  ['clear removes a fresh request', '*/asker.compact', ' && blockTimeGte((asked.lookup(id).at + 3600) as Uint<64>)', ''],
];
const [first, last] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? faults.length)];
let missed = 0;
for (const [name, where, from, to] of faults.slice(first - 1, last)) {
  for (const net of where.startsWith('tron') ? ['tron'] : where.startsWith('ethereum') ? ['ethereum'] : ['ethereum', 'tron']) {
    const dir = `${top}build/faults`;
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const d of ['common', net]) cpSync(`${top}${d}`, `${dir}/src/${d}`, { recursive: true });
    const file = `${dir}/src/${where.replace('*', net)}`;
    const text = readFileSync(file, 'utf8');
    const broken = text.replace(from, to);
    if (broken === text) throw new Error(`this fault no longer fits the code: ${name}`);
    writeFileSync(file, broken);
    for (const c of ['asker', 'token']) {
      const r = spawnSync(`${process.env.COMPACT_TOOLS}/compactc`, ['--skip-zk', `${dir}/src/${net}/${c}.compact`, `${dir}/${net}/${c}`],
        { env: { ...process.env, COMPACT_PATH: `${top}build/lib` }, encoding: 'utf8' });
      if (r.status !== 0) throw new Error(`${name}: ${r.stderr}`);
    }
    for (const d of ['keys', 'stand-in']) symlinkSync(`${top}build/${d}`, `${dir}/${d}`);
    const run = spawnSync(process.execPath, [`${top}src/run.mjs`, net], { env: { ...process.env, BUILD: 'build/faults' }, encoding: 'utf8' });
    const how = run.stdout.split('\n').find((l) => l.startsWith('FAIL')) ?? run.stderr.split('\n').find((l) => /Error/.test(l));
    if (run.status === 0) missed++;
    console.log(`${net.padEnd(8)} ${name}: ${run.status === 0 ? 'NOT NOTICED' : `noticed (${how})`}`);
  }
}
console.log(missed ? `${missed} not noticed` : 'every fault was noticed');
process.exit(missed ? 1 : 0);
