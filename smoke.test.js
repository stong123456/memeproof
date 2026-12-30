import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

test('all server and worker modules pass Node syntax checks', () => {
  for (const file of readdirSync('.').filter((name) => /\.m?js$/.test(name) && !name.includes('.test.'))) {
    const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' })
    assert.equal(r.status, 0, file + ' ' + r.stderr)
  }
})
