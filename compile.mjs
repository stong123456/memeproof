import solc from 'solc'
import fs from 'node:fs'
const source=fs.readFileSync('MemeProof.sol','utf8')
const output=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources:{'MemeProof.sol':{content:source}},settings:{evmVersion:'paris',optimizer:{enabled:true},outputSelection:{'*':{'*':['evm.bytecode.object']}}}})))
if(!output.contracts)throw Error(JSON.stringify(output.errors))
fs.writeFileSync('capsule.json',JSON.stringify({compiler:solc.version(),code:'0x'+output.contracts['MemeProof.sol'].MemeProof.evm.bytecode.object}))
