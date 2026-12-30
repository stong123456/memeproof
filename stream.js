import { accountBytes, addressAt, derive, tokenPrograms, validAddress } from './solana.js'

// Standard Streamflow Solana layout only. Byte offsets from the 13.5.0
// SDK's streamLayout. Unrecognized layouts are never interpreted as locks.
export const stream = 'strmRqUCoQUgGUan5YhzUZa6KqdzwX5L6FpUxfmKg5m'
export const streamSize = 1104
export const mintOffset = 177
export function decodeStream(account) {
  const bytes = accountBytes(account, stream, streamSize)
  if (!bytes || [457, 458, 540, 671].some((offset) => bytes[offset] > 1)) return null
  const uint = (offset) => bytes.readBigUInt64LE(offset)
  const date = (offset) => (uint(offset) <= 8640000000000n ? Number(uint(offset)) * 1000 : null)
  return {
    sender: addressAt(bytes, 49),
    mint: addressAt(bytes, mintOffset),
    vault: addressAt(bytes, 209),
    withdrawn: uint(17),
    canceled: uint(25) !== 0n,
    end: date(33),
    deposit: uint(417),
    cliff: date(441),
    revocable: !!(bytes[457] || bytes[458]),
    variableRate: !!bytes[540],
    closed: !!bytes[671],
    cancelPending: uint(811) !== 0n,
  }
}

export async function assessLock({ address, s }, vault, creator, now) {
  const parsed = vault?.data?.parsed
  const info = parsed?.info
  const raw = info?.tokenAmount?.amount
  const valid =
    validAddress(address) &&
    validAddress(s.vault) &&
    s.vault === (await derive(stream, 'strm', address)) &&
    tokenPrograms.has(vault?.owner) &&
    !vault.executable &&
    parsed?.type === 'account' &&
    info?.mint === s.mint &&
    info.state === 'initialized' &&
    !info.delegate &&
    typeof raw === 'string' &&
    /^\d{1,20}$/.test(raw)
  const confirmed =
    valid &&
    s.deposit > 0n &&
    s.withdrawn === 0n &&
    BigInt(raw) >= s.deposit &&
    !s.revocable &&
    !s.closed &&
    !s.variableRate &&
    !s.cancelPending &&
    !s.canceled &&
    s.cliff > now &&
    s.end >= s.cliff
  return {
    address,
    fromCreator: s.sender === creator,
    cliff: s.cliff,
    end: s.end,
    revocable: s.revocable,
    canceled: s.canceled,
    amount: valid ? raw : null,
    deposit: String(s.deposit),
    vault: s.vault,
    confirmed,
  }
}
