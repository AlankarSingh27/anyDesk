export function formatId(id: string | null): string {
  return id ? id.replace(/(\d{3})(?=\d)/g, '$1 ') : '··· ··· ···';
}
