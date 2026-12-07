import { useEffect, useMemo, useState } from 'react'
import type { Asset } from '@shared/types'
import { useApp } from '@/store/useApp'

/** Carga datos async y recarga cuando cambian deps o el contador global `version` */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[], initial: T): [T, (v: T | ((p: T) => T)) => void, boolean] {
  const version = useApp((s) => s.version)
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    setLoading(true)
    fn().then((d) => {
      if (alive) {
        setData(d)
        setLoading(false)
      }
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])
  return [data, setData, loading]
}

export function useAssetsMap(): Map<string, Asset> {
  const [assets] = useLoad(() => window.miau.assets.list(null), [], [] as Asset[])
  return useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])
}

export function useClientsMap() {
  const clients = useApp((s) => s.clients)
  return useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
}
