'use client'

import { useCallback, useEffect, useState } from 'react'
import { useGameAuth } from '@/lib/useGameAuth'
import type { AccountRecap } from '@/lib/wrapped'

const GAME_SERVER = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'

interface MyRecap {
  wrapped: AccountRecap
  share_id: string
}

/** The signed-in account's own recap. `status` is the HTTP status, or 0 until the answer arrives. */
export function useWrapped() {
  const { authHeaders, isLoaded } = useGameAuth()
  const [recap, setRecap] = useState<MyRecap | null>(null)
  const [status, setStatus] = useState(0)

  useEffect(() => {
    if (!isLoaded) return
    authHeaders()
      .then((headers) => fetch(`${GAME_SERVER}/api/wrapped`, { headers }))
      .then(async (res) => {
        if (res.ok) setRecap(await res.json())
        setStatus(res.status)
      })
      .catch(() => setStatus(503))
  }, [authHeaders, isLoaded])

  const setShared = useCallback(async (share: boolean) => {
    const res = await fetch(`${GAME_SERVER}/api/wrapped`, {
      method: 'POST',
      headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ share }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    setRecap(await res.json())
  }, [authHeaders])

  return { recap, status, setShared }
}
