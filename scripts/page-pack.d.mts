export function packPath(path: string): string
export const eventRoute: RegExp
export function unpack(
  pack: { shell: string[]; pages: Record<string, string[]> },
  path: string,
): string | null
