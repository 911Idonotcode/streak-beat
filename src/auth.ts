// Adapted from shipit. The sign-in library's storage names are changed in vite.config.ts,
// so signing in here does not disturb other apps on the same web address.
import { BrowserOAuthClient, TokenInvalidError, TokenRefreshError, TokenRevokedError, type OAuthSession } from '@atproto/oauth-client-browser'
import { Agent } from '@atproto/api'

export const SCOPE = 'atproto transition:generic'
const SIGNED_IN_KEY = 'streakbeat:signed-in'

const isLoopback = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)

function clientId(): string {
  if (isLoopback) {
    // Local development: atproto "loopback" client, no hosted metadata needed.
    const redirect = `http://127.0.0.1:${location.port}${location.pathname}`
    return `http://localhost?redirect_uri=${encodeURIComponent(redirect)}&scope=${encodeURIComponent(SCOPE)}`
  }
  // Production: metadata document published next to index.html at build time.
  return new URL('client-metadata.json', location.origin + import.meta.env.BASE_URL).href
}

let clientPromise: Promise<BrowserOAuthClient> | null = null
function getClient() {
  if (isLoopback && location.hostname !== '127.0.0.1') {
    // Loopback OAuth requires 127.0.0.1, not "localhost".
    location.replace(location.href.replace(location.hostname, '127.0.0.1'))
  }
  clientPromise ??= BrowserOAuthClient.load({ clientId: clientId(), handleResolver: 'https://bsky.social' }).catch((e) => {
    clientPromise = null // let the next try start fresh
    throw e
  })
  return clientPromise
}

export interface Session {
  did: string
  agent: Agent
  oauth: OAuthSession
}

/** The sign-in itself is no longer valid, as opposed to a bad connection. */
export function isSignInExpired(e: unknown): boolean {
  for (let x = e; x instanceof Error; x = x.cause) {
    if (x instanceof TokenRefreshError || x instanceof TokenInvalidError || x instanceof TokenRevokedError) return true
    if ((x as { status?: number }).status === 401) return true
  }
  return false
}

const toSession = (oauth: OAuthSession): Session => {
  localStorage.setItem(SIGNED_IN_KEY, oauth.sub)
  return { did: oauth.sub, agent: new Agent(oauth), oauth }
}

/** Finishes a sign-in, or restores the last one. Throws when offline, so the caller can offer a retry. */
export async function initSession(): Promise<Session | null> {
  const returning = /[#&]state=/.test(location.hash)
  if (returning) {
    const result = await (await getClient()).init()
    return result ? toSession(result.session) : null
  }
  // The library forgets who was signed in after any failed request, even a dropped
  // connection, so Streak Beat remembers it separately.
  const did = localStorage.getItem(SIGNED_IN_KEY)
  if (!did) return null
  const client = await getClient()
  try {
    return toSession(await client.restore(did))
  } catch (e) {
    if (!isSignInExpired(e)) throw e
    localStorage.removeItem(SIGNED_IN_KEY)
    return null
  }
}

export async function signIn(handle: string): Promise<void> {
  const client = await getClient()
  await client.signIn(handle.trim().replace(/^@/, ''), { scope: SCOPE })
}

export async function signOut(session: Session): Promise<void> {
  localStorage.removeItem(SIGNED_IN_KEY)
  try {
    await session.oauth.signOut()
  } catch {
    /* already gone */
  }
}
