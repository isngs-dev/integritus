/** Where the login session is kept, and how to end it. */
export const AUTH_KEY = 'ig.auth'
export const signOut = () => { sessionStorage.removeItem(AUTH_KEY); localStorage.removeItem(AUTH_KEY); location.reload() }
/** the server's sign-in token (used by the AI assistant), stored with the session */
export const getToken = (): string | null => {
  for (const s of [sessionStorage, localStorage]) {
    try { const v = JSON.parse(s.getItem(AUTH_KEY) ?? 'null'); if (v?.tok && v.exp > Date.now()) return v.tok as string } catch { /* ignore */ }
  }
  return null
}
