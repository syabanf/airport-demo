/** Resolves a theme token, `--color-accent` or `var(--color-accent)`, to a colour three.js can use. */
export const cssColor = (token: string) => getComputedStyle(document.documentElement).getPropertyValue(token.replace(/^var\(|\)$/g, '')).trim() || '#888'
