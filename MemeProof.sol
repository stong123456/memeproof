// SPDX-License-Identifier: MIT
pragma solidity ^0.9.0;
// Immutable evidence capsule. Runtime is STOP + domain tag + digest + signer key hash.
contract MemeProof {
 constructor(bytes memory proof) {
   require(block.chainid==196 && proof.length==5293);
   (bool ok,bytes memory result)=address(bytes20(hex"786c617965720000000000000000000000000100")).staticcall(proof);
   require(ok && result.length==32 && abi.decode(result,(uint256))==1);
   bytes32 digest;
   bytes32 signer;
   assembly {
     digest := mload(add(proof,5293))
     signer := keccak256(add(proof,32),1952)
   }
   bytes memory record=abi.encodePacked(hex"00","MemeProof:v1",digest,signer);
   assembly {return(add(record,32),mload(record))}
 }
}
