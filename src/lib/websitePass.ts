// The game server gives the live map and feed only to browsers that passed a
// Cloudflare Turnstile check. The check sets a short-lived pass cookie on the
// game server's domain, so every tab shares it. Most visitors never see it.

const GAMESERVER = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'
const PASS_URL = `${GAMESERVER}/api/website-pass`
const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const RETRY_AFTER_FAILURE_MS = 60_000
const BOX_STYLE = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:10001;'

interface Turnstile {
  render(container: HTMLElement, options: Record<string, unknown>): string
  remove(widgetId: string): void
}

function loadTurnstile(): Promise<Turnstile> {
  return new Promise((resolve, reject) => {
    const loaded = () => (window as unknown as { turnstile?: Turnstile }).turnstile
    const ready = loaded()
    if (ready) return resolve(ready)
    const script = document.createElement('script')
    script.src = TURNSTILE_SRC
    script.onload = () => {
      const turnstile = loaded()
      if (turnstile) resolve(turnstile)
      else reject(new Error('Turnstile did not start'))
    }
    script.onerror = () => {
      script.remove()
      reject(new Error('Turnstile did not load'))
    }
    document.head.append(script)
  })
}

async function solveCheck(siteKey: string): Promise<string> {
  const turnstile = await loadTurnstile()
  const box = document.createElement('div')
  // Empty unless Cloudflare wants the visitor to click.
  box.style.cssText = BOX_STYLE
  document.body.append(box)
  let widget: string | undefined
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error('Browser check failed'))
      widget = turnstile.render(box, {
        sitekey: siteKey,
        theme: 'dark',
        appearance: 'interaction-only',
        retry: 'never',
        callback: resolve,
        'error-callback': fail,
        'timeout-callback': fail,
        'unsupported-callback': fail,
      })
    })
  } finally {
    if (widget) turnstile.remove(widget)
    box.remove()
  }
}

async function passStatus(): Promise<{ valid: boolean; site_key: string } | null> {
  const res = await fetch(PASS_URL, { credentials: 'include' }).catch(() => null)
  return res?.ok ? res.json() : null
}

async function getPass(): Promise<void> {
  const status = await passStatus()
  // No answer means a restart or a game server without the check. The feed
  // request itself then succeeds or fails as usual.
  if (!status || status.valid) return
  const res = await fetch(PASS_URL, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: await solveCheck(status.site_key) }),
  })
  if (!res.ok) throw new Error(`website pass ${res.status}`)
  // A browser that blocks cookies passes the check but keeps no pass.
  if ((await passStatus())?.valid === false) throw new Error('website pass was not stored')
}

let pending: Promise<void> | null = null
let retryTimer: ReturnType<typeof setTimeout> | undefined
let retryButton: HTMLButtonElement | null = null

/**
 * Get a pass if this browser needs one. Callers share one check. After a
 * failure every call fails for a minute, or until the visitor tries again.
 */
export function ensureWebsitePass(): Promise<void> {
  if (!pending) {
    const check = getPass()
    pending = check
    check.then(
      () => {
        pending = null
        retryButton?.remove()
        retryButton = null
      },
      () => { retryTimer = setTimeout(() => { pending = null }, RETRY_AFTER_FAILURE_MS) },
    )
  }
  return pending
}

function offerRetry() {
  if (retryButton) return
  retryButton = document.createElement('button')
  retryButton.type = 'button'
  retryButton.textContent = 'Live data is paused because the browser check did not finish. Try again'
  retryButton.style.cssText = `${BOX_STYLE}max-width:90vw;padding:10px 16px;background:#0a0e17;color:#e8f4f8;border:1px solid #00d4ff;border-radius:4px;cursor:pointer`
  retryButton.onclick = () => {
    retryButton?.remove()
    retryButton = null
    clearTimeout(retryTimer)
    pending = null
    ensureWebsitePass().catch(offerRetry)
  }
  document.body.append(retryButton)
}

/** Fetch a game server path that needs a pass, and get the pass when it is missing. */
export async function fetchWithPass(path: string, init?: RequestInit): Promise<Response> {
  const send = () => fetch(`${GAMESERVER}${path}`, { ...init, credentials: 'include' })
  const res = await send()
  if (res.status !== 403) return res
  const pass = ensureWebsitePass()
  pass.catch(offerRetry)
  const signal = init?.signal
  await Promise.race([
    pass,
    // The check can wait for a click, so a caller's timeout must still end it.
    ...(signal ? [new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))] : []),
  ])
  return send()
}
