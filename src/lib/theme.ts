export type Theme = 'cream' | 'brown';

/** The Shop grid is the only brown page. */
export function themeForPath(pathname: string): Theme {
  return /\/shop\/?$/.test(pathname) ? 'brown' : 'cream';
}
