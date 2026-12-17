/** Turns "/story/" into a link that works under the site's base path. */
export const url = (path: string) => import.meta.env.BASE_URL.replace(/\/$/, '') + path;
