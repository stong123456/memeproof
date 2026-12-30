import {test} from 'node:test'
import assert from 'node:assert/strict'
import {verdict} from './verdict.mjs'
for (const [input,expected] of [
  [{},'到期待核实'],[{confirmedMiss:true},'未达标'],[{now:8},'进行中'],
  [{metAt:10},'按期完成'],[{metAt:11},'逾期完成'],[{metAt:15},'待核实'],
  [{verifiedSource:false,metAt:8},'来源待核实'],[{disputed:true,metAt:9},'争议中']
]) test(expected,()=>assert.equal(verdict({verifiedSource:true,deadline:10,now:12,...input}),expected))
