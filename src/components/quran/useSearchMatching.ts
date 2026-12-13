'use client'
import { useEffect, useState } from 'react'
import { matchingFromLink, readMatching, saveMatching, type SearchMatching } from '@/lib/search-matching'
import type { SearchLinkState } from '@/lib/search-link'

// Both search surfaces can stay mounted in the desktop reader. Broadcast only
// user edits so opening a shared URL never changes the reader's defaults.
const listeners = new Set<(change: Partial<SearchMatching>) => void>()

export function useSearchMatching(restored?: SearchLinkState, quick = false) {
  const [matching, setMatching] = useState(() => restored ? matchingFromLink(restored) : readMatching(quick))
  useEffect(() => {
    const apply = (change: Partial<SearchMatching>) => setMatching(current => ({ ...current, ...change }))
    listeners.add(apply)
    return () => { listeners.delete(apply) }
  }, [])
  function updateMatching(change: Partial<SearchMatching>) {
    saveMatching(change)
    listeners.forEach(apply => apply(change))
  }
  return { matching, updateMatching, setMatching }
}
