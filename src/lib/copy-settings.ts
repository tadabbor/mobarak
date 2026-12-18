'use client'

import { useEffect, useState } from 'react'

export const COPY_SETTINGS_KEY = 'mubarak.copy-format.v1'
export type CopyFormat = 'full' | 'compact' | 'custom'
export const DEFAULT_SHARE_TEMPLATE = '{basmala}\n{text} {translation}\n[{surah} {verses}]'
export type CopySettings = {
  format: CopyFormat
  shareTemplate?: string
}

export const DEFAULT_COPY_SETTINGS: CopySettings = {format:'full'}

export function parseCopySettings(value: unknown): CopySettings {
  if (!value || typeof value !== 'object') return DEFAULT_COPY_SETTINGS
  const saved = value as Partial<CopySettings>
  return {
    format: saved.format === 'compact' || saved.format === 'custom' ? saved.format : 'full',
    shareTemplate: typeof saved.shareTemplate === 'string' ? saved.shareTemplate.replace(/[ \t]*\{link\}/g, '') : undefined,
  }
}

export function needsTranslation(settings: CopySettings) {
  return settings.format === 'custom' && /\{(translation|inline)\}/.test(settings.shareTemplate ?? DEFAULT_SHARE_TEMPLATE)
}

export function readCopySettings(): CopySettings {
  if (typeof window === 'undefined') return DEFAULT_COPY_SETTINGS
  try {
    const raw = localStorage.getItem(COPY_SETTINGS_KEY)
    return raw ? parseCopySettings(JSON.parse(raw)) : DEFAULT_COPY_SETTINGS
  } catch { return DEFAULT_COPY_SETTINGS }
}

export function saveCopySettings(settings: CopySettings) {
  try { localStorage.setItem(COPY_SETTINGS_KEY, JSON.stringify(settings)); window.dispatchEvent(new Event('mobarak-copy-settings')) } catch {}
}

export function useCopySettings() {
  const [settings, setSettings] = useState(DEFAULT_COPY_SETTINGS)
  useEffect(() => {
    const restore = () => setSettings(readCopySettings())
    restore()
    window.addEventListener('storage', restore)
    window.addEventListener('mobarak-copy-settings', restore)
    return () => { window.removeEventListener('storage', restore); window.removeEventListener('mobarak-copy-settings', restore) }
  }, [])
  return settings
}
