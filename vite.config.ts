import { defineConfig, type Plugin } from 'vite'

/**
 * Public URL of the deployed site (must end with "/").
 * Set automatically by the deploy workflow; the default is used for local builds.
 */
const SITE_URL = (process.env.SITE_URL || 'https://911idonotcode.github.io/streak-beat/').replace(/\/*$/, '/')

/** Publishes the Bluesky OAuth client metadata document next to index.html. */
function oauthClientMetadata(): Plugin {
  return {
    name: 'atproto-client-metadata',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'client-metadata.json',
        source: JSON.stringify(
          {
            client_id: `${SITE_URL}client-metadata.json`,
            client_name: 'Streak Beat',
            client_uri: SITE_URL,
            redirect_uris: [SITE_URL],
            scope: 'atproto transition:generic',
            grant_types: ['authorization_code', 'refresh_token'],
            response_types: ['code'],
            application_type: 'web',
            token_endpoint_auth_method: 'none',
            dpop_bound_access_tokens: true,
          },
          null,
          2,
        ),
      })
    },
  }
}

/**
 * All the owner's GitHub Pages apps share one web address, and the sign-in library uses fixed
 * storage names, so two apps would overwrite each other's sign-in. This gives Streak Beat its
 * own names. The build stops if a library update changes the text being replaced.
 */
const STORAGE_NAMES: Record<string, [string, string]> = {
  'browser-oauth-client.js': ['`@@atproto/oauth-client-browser`', '`streakbeat:oauth`'],
  'browser-oauth-database.js': ["'@atproto-oauth-client'", "'streakbeat-oauth'"],
}
function ownSignInStorage(): Plugin {
  const done = new Set<string>()
  return {
    name: 'own-sign-in-storage',
    transform(code, id) {
      const file = id.split('?')[0].match(/oauth-client-browser\/dist\/([\w-]+\.js)$/)?.[1]
      const names = file && STORAGE_NAMES[file]
      if (!names) return
      if (!code.includes(names[0])) this.error(`Sign-in storage name not found in ${file}. Check the library update.`)
      done.add(file)
      return { code: code.replaceAll(names[0], names[1]), map: null }
    },
    generateBundle() {
      if (this.meta.watchMode) return
      if (done.size !== Object.keys(STORAGE_NAMES).length) this.error('Sign-in storage was not renamed.')
    },
  }
}

export default defineConfig(({ command }) => ({
  base: command === 'build' ? new URL(SITE_URL).pathname : '/',
  plugins: [oauthClientMetadata(), ownSignInStorage()],
  optimizeDeps: { rolldownOptions: { plugins: [ownSignInStorage()] } },
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
}))
