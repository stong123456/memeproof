import { getAddressDecoder, getAddressEncoder, getProgramDerivedAddress, isAddress } from '@solana/addresses'
import { getBase58Encoder } from '@solana/codecs-strings'

export const tokenPrograms = new Set([
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
])
export const validAddress = (value) => typeof value === 'string' && value.length <= 44 && isAddress(value)
export function validSignature(value) {
  return (
    typeof value === 'string' &&
    /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(value) &&
    getBase58Encoder().encode(value).length === 64
  )
}
export async function derive(programAddress, label, account) {
  if (!validAddress(account)) throw Error('无效的 Solana 地址')
  const seeds = [Buffer.from(label), getAddressEncoder().encode(account)]
  const [address] = await getProgramDerivedAddress({ programAddress, seeds })
  return address
}
export function accountBytes(account, program, size) {
  if (account?.owner !== program || account.executable || account.data?.[1] !== 'base64') return null
  const encoded = account.data[0]
  if (typeof encoded !== 'string' || encoded.length > 8192) return null
  const bytes = Buffer.from(encoded, 'base64')
  if ((size !== undefined && size !== bytes.length) || bytes.toString('base64') !== encoded) return null
  return bytes
}
export const addressAt = (buffer, offset) => getAddressDecoder().decode(buffer.subarray(offset, offset + 32))
export function mintProof(result) {
  const account = result?.value,
    slot = result?.context?.slot,
    parsed = account?.data?.parsed
  const info = parsed?.info
  if (
    !Number.isSafeInteger(slot) ||
    slot <= 0 ||
    !tokenPrograms.has(account?.owner) ||
    account.executable ||
    parsed?.type !== 'mint' ||
    info?.isInitialized !== true ||
    ![info.mintAuthority, info.freezeAuthority].every((key) => key === null || validAddress(key))
  )
    throw Error('无已确认的代币权限记录')
  return { slot, mint: info.mintAuthority, freeze: info.freezeAuthority }
}

export function tokenUnits(value) {
  if (
    typeof value?.amount !== 'string' ||
    !/^\d{1,20}$/.test(value.amount) ||
    BigInt(value.amount) > 0xffffffffffffffffn ||
    !Number.isInteger(value.decimals) ||
    value.decimals < 0 ||
    value.decimals > 255
  )
    throw Error('代币数量或精度不可用')
  return value
}

export function tokenHoldings(response, mint, creator) {
  if (
    !Number.isSafeInteger(response.context?.slot) ||
    response.context.slot <= 0 ||
    !Array.isArray(response.value)
  )
    throw Error('余额采样缺失')
  const seen = new Set()
  let total = 0n,
    decimals
  for (const { pubkey, account } of response.value) {
    const parsed = account?.data?.parsed,
      info = parsed?.info
    if (
      !validAddress(pubkey) ||
      seen.has(pubkey) ||
      !tokenPrograms.has(account?.owner) ||
      parsed?.type !== 'account' ||
      info?.mint !== mint ||
      info?.owner !== creator
    )
      throw Error('无法核对代币账户')
    seen.add(pubkey)
    const units = tokenUnits(info.tokenAmount)
    if (decimals !== undefined && units.decimals !== decimals) throw Error('代币精度不一致')
    decimals = units.decimals
    total += BigInt(units.amount)
  }
  return { slot: response.context.slot, raw: String(total), decimals }
}
