export type Details = Partial<
  Record<'eventDate' | 'eventStart' | 'eventEnd' | 'sites' | 'participants', string>
>
export function detailRows(details: Details | undefined, t: Record<keyof Details, string>) {
  return Object.entries(details || {}).map(([field, value]) => [t[field as keyof Details], value])
}
