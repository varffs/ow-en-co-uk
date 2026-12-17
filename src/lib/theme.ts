export type Theme = 'cream' | 'brown';

/** The Items grid is the only brown page. */
export function themeForPath(pathname: string): Theme {
  return /\/items\/?$/.test(pathname) ? 'brown' : 'cream';
}
