import { useCallback, useEffect, useRef, useState } from 'react'

async function call(wallet, body) {
  const r = await fetch('/api/sync', {
    method: body ? 'POST' : 'GET',
    headers: { 'X-MemeProof-Wallet': wallet, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const data = await r.json()
  if (!r.ok) throw Object.assign(Error(data.error || '云同步失败'), { status: r.status })
  return data
}
export function useProfile(wallet, guest, notify) {
  const [cloud, set] = useState(null)
  const [error, fail] = useState('')
  const lock = useRef(false)
  const generation = useRef(0)
  const invalidate = useCallback(() => {
    generation.current++
  }, [])
  const refresh = useCallback(async () => {
    if (!wallet || lock.current) return
    const turn = ++generation.current
    try {
      const data = await call(wallet)
      if (turn === generation.current) {
        set({ ...data, wallet })
        fail('')
      }
    } catch (e) {
      if (turn === generation.current) {
        if (e.status === 401) set(null)
        fail(e.status ? e.message : '同步失败，网络恢复后重试')
      }
    }
  }, [wallet])
  useEffect(() => {
    set(null)
    fail('')
    lock.current = false
    if (!wallet) return
    refresh()
    const timer = setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => {
      invalidate()
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [wallet, refresh, invalidate])
  const profile = wallet === null ? guest : wallet && cloud?.wallet === wallet ? cloud : null
  async function save(changes) {
    if (!profile || lock.current) {
      notify('同步中，请稍后再试')
      return false
    }
    if (!wallet) {
      const ok = changes.saved ? guest.save(changes.saved) : guest.write(changes.notes)
      if (!ok) notify('本机无法保存')
      return ok
    }
    const turn = ++generation.current
    lock.current = true
    try {
      const { saved, notes, revision } = { ...profile, ...changes }
      const data = await call(wallet, { saved, notes, revision })
      if (turn !== generation.current) return false
      set({ saved, notes, wallet, ...data })
      fail('')
      return true
    } catch (e) {
      if (turn === generation.current) {
        notify(e.status ? e.message : '无法确认保存结果，请稍后核对')
        lock.current = false
        refresh()
      }
      return false
    } finally {
      if (turn === generation.current) lock.current = false
    }
  }
  const saved = profile?.saved || [],
    notes = profile?.notes || []
  const extra = guest.saved.filter((p) => !saved.some((x) => x.id === p.id))
  const records = guest.notes.filter((n) => !notes.some((x) => x.at === n.at && x.id === n.id))
  const banner =
    wallet &&
    (error ? (
      <p role="alert">
        {error} <button onClick={refresh}>重新同步</button>
      </p>
    ) : !profile ? (
      <p>正在同步钱包记录…</p>
    ) : (
      <p>
        关注和个人记录已同步 · {notes.length} 条记录
        {extra.length + records.length > 0 && (
          <button
            onClick={async () => {
              if (
                confirm('将本机游客关注与个人记录复制到当前钱包？请确认这些记录属于你。') &&
                (await save({ saved: [...saved, ...extra], notes: [...notes, ...records] }))
              )
                notify('已导入钱包，保留本机副本')
            }}
          >
            导入本机关注 {extra.length} 项和记录 {records.length} 条
          </button>
        )}
      </p>
    ))
  return { saved, notes, save, banner }
}
