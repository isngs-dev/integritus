/** Where the login session is kept, and how to end it. */
export const AUTH_KEY = 'ig.auth'
export const signOut = () => { sessionStorage.removeItem(AUTH_KEY); localStorage.removeItem(AUTH_KEY); location.reload() }
