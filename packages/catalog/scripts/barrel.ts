export function barrelMatches(current: string, generated: string): boolean {
  // Git may check out the LF-generated barrel as CRLF on Windows.
  return current.replaceAll('\r\n', '\n') === generated;
}
