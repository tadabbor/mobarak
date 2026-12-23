export function normalizeWord(text: string) {
  return text.normalize("NFD").replace(/[\p{M}ـ\s\u06d6-\u06ed]/gu,"")
    .replace(/ٱ/g,"ا").replace(/ی/g,"ي").replace(/ک/g,"ك")
}

export function phraseStarts(tokens: string[], start: number, length: number) {
  const pattern = tokens.slice(start,start+length)
  const hits: number[] = []
  if (!length || pattern.includes("") || pattern.length !== length) return hits
  for (let i=0; i<=tokens.length-length; i++)
    if (pattern.every((word,j)=>tokens[i+j]===word)) hits.push(i)
  return hits
}

// An empty paragraph left by Enter does not end a numbered sequence.
export function listStart(previous: number, kind: string, empty: boolean, explicit: number) {
  if (kind === "orderedList") return previous || explicit || 1
  return kind === "paragraph" && empty ? previous : 0
}

export function itemNumber(next:number, previous:number, mode:unknown) {
  if (mode === "restart") return 1
  if (mode === "continue" && previous) return previous + 1
  return next
}

export const studyColors = ["gold","mint","blue","rose"] as const
export type Shade = typeof studyColors[number]
