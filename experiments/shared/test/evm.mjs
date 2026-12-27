// The external chain: a local EVM that runs signed transactions and plain calls. No network.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { Common, Hardfork, Mainnet } from '@ethereumjs/common';
import { createBlock } from '@ethereumjs/block';
import { createTxFromRLP } from '@ethereumjs/tx';
import { createAccount, createAddressFromString, hexToBytes } from '@ethereumjs/util';
import { createEVM, getActivePrecompiles } from '@ethereumjs/evm';
import { createVM, runTx } from '@ethereumjs/vm';
import { AbiCoder, Interface, hexlify } from 'ethers';

const require = createRequire(import.meta.url);
export const SOLC = { evmVersion: 'paris', optimizer: { enabled: true, runs: 200 } };

const tokens = new URL('../mocks/', import.meta.url).pathname;

// Compiles Solidity files from `folder`, and the mock tokens. Packages are read from node_modules.
export function compile(folder, files) {
  const solc = require('solc');
  const input = { language: 'Solidity', sources: Object.fromEntries([...files.map((f) => [f, { content: readFileSync(folder + f, 'utf8') }]),
    ['TestTokens.sol', { content: readFileSync(tokens + 'TestTokens.sol', 'utf8') }]]),
    settings: { ...SOLC, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode'] } } } };
  const find = (path) => {
    try { return { contents: readFileSync(path.startsWith('@') ? require.resolve(path) : folder + path, 'utf8') }; } catch { return { error: 'not found' }; }
  };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: find }));
  const errors = (out.errors ?? []).filter((e) => e.severity === 'error');
  if (errors.length) throw new Error(errors.map((e) => e.formattedMessage).join('\n'));
  return Object.fromEntries(Object.values(out.contracts).flatMap((c) => Object.entries(c)).map(([name, c]) =>
    [name, { abi: new Interface(c.abi), code: '0x' + c.evm.bytecode.object, runtime: '0x' + c.evm.deployedBytecode.object, immutables: c.evm.deployedBytecode.immutableReferences }]));
}

const address = (a) => createAddressFromString(a.startsWith('0x') ? a : '0x' + a);
const revertReason = (data) => {
  if (!data.startsWith('0x08c379a0')) return data === '0x' ? 'no reason' : data;
  return AbiCoder.defaultAbiCoder().decode(['string'], '0x' + data.slice(10))[0];
};

// With `tron`, ecrecover returns what Tron's does: the address with a byte 41 in front of its 20 bytes.
export async function localEvm(clock, { tron = false } = {}) {
  const common = new Common({ chain: Mainnet, hardfork: Hardfork.Prague });
  const recover = getActivePrecompiles(common).get('0'.repeat(39) + '1');
  const asTron = async (input) => {
    const r = await recover(input);
    if (r.returnValue.length === 32) { r.returnValue = Uint8Array.from(r.returnValue); r.returnValue[11] = 0x41; }
    return r;
  };
  const evm = await createEVM({ common, customPrecompiles: tron ? [{ address: address('0'.repeat(39) + '1'), function: asTron }] : [] });
  const vm = await createVM({ common, evm, stateManager: evm.stateManager });
  const block = () => createBlock({ header: { number: 30_000_000n, timestamp: BigInt(clock.now), gasLimit: 36_000_000n, baseFeePerGas: 1_000_000_000n } },
    { common, skipConsensusFormatValidation: true });
  const o = {
    async fund(account, amount) {
      const at = address(account);
      const state = (await vm.stateManager.getAccount(at)) ?? createAccount({});
      state.balance += BigInt(amount);
      await vm.stateManager.putAccount(at, state);
    },
    balance: async (account) => (await vm.stateManager.getAccount(address(account)))?.balance ?? 0n,
    codeAt: async (account) => hexlify(await vm.stateManager.getCode(address(account))),
    putCode: (account, code) => vm.stateManager.putCode(address(account), hexToBytes(code)),
    // A call from any address, with no signature and no fee. The tests use it for users, and for Tron.
    async call(from, to, data, value = 0n) {
      const before = (await vm.stateManager.getAccount(address(from)))?.nonce ?? 0n;
      const r = await vm.evm.runCall({ caller: address(from), origin: address(from), to: to && address(to), data: hexToBytes(data),
        value: BigInt(value), gasLimit: 30_000_000n, block: block() });
      await vm.evm.journal.cleanup();
      const after = await vm.stateManager.getAccount(address(from));
      if (to && after && after.nonce !== before) { // it was no transaction, so it uses no nonce
        after.nonce = before;
        await vm.stateManager.putAccount(address(from), after);
      }
      vm.stateManager.originalStorageCache.clear(); // or the next transaction would be charged as if it were part of this call
      const returnData = hexlify(r.execResult.returnValue);
      return { ok: !r.execResult.exceptionError, returnData, reason: r.execResult.exceptionError ? revertReason(returnData) : '', gas: r.execResult.executionGasUsed, created: r.createdAddress?.toString() };
    },
    // A whole signed Ethereum transaction, exactly as Sig Network signed it.
    async send(signed) {
      const tx = createTxFromRLP(hexToBytes('0x' + signed), { common });
      const r = await runTx(vm, { tx, block: block(), skipBlockGasLimitValidation: true });
      const returnData = hexlify(r.execResult.returnValue);
      return { ok: !r.execResult.exceptionError, returnData, reason: r.execResult.exceptionError ? revertReason(returnData) : '', gas: r.totalGasSpent, from: tx.getSenderAddress().toString() };
    },
  };
  return o;
}
