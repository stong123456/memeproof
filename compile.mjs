import solc from 'solc'
import fs from 'node:fs'
const source = fs.readFileSync('MemeProof.sol', 'utf8')
const output = JSON.parse(
  solc.compile(
    JSON.stringify({
      language: 'Solidity',
      sources: { 'MemeProof.sol': { content: source } },
      settings: {
        evmVersion: 'paris',
        optimizer: { enabled: true },
        outputSelection: { '*': { '*': ['evm.bytecode.object'] } },
      },
    }),
  ),
)
const errors = output.errors?.filter((x) => x.severity === 'error') || []
if (errors.length || !output.contracts) throw Error(JSON.stringify(errors))
const bundle = JSON.stringify({
  compiler: solc.version(),
  code: '0x' + output.contracts['MemeProof.sol'].MemeProof.evm.bytecode.object,
})
if (process.argv.includes('--check')) {
  if (fs.readFileSync('capsule.json', 'utf8') !== bundle)
    throw Error('合约字节码与已提交版本不符，请检查编译器和合约变更')
  console.log('合约字节码一致', solc.version())
} else fs.writeFileSync('capsule.json', bundle)
