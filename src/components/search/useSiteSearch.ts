'use client'

import { useEffect, useState } from 'react'

/**
 * Open state for the site search dialog, plus the Cmd-K / Ctrl-K shortcut that
 * toggles it. Call it once per page chrome: the console mounts it through
 * ConsoleSearch, the marketing pages through Nav.
 */
export function useSiteSearch() {
  const [open, setOpen] = useState(false)
  const [isMac, setIsMac] = useState(true)

  useEffect(() => {
    setIsMac(/mac/i.test(navigator.platform))
  }, [])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return { open, setOpen, isMac }
}
