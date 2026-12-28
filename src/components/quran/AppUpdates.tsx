'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { appUpdateStatus, checkAppUpdate, type AppUpdate } from '@/lib/app-releases'
import { nativeUpdate, openNativeUpdate, type NativeInfo } from '@/lib/native-updates'

export const native = process.env.NEXT_PUBLIC_DESKTOP === '1'
export const build = process.env.NEXT_PUBLIC_APP_VERSION
export const nativeVersion = process.env.NEXT_PUBLIC_NATIVE_VERSION
type Status = 'idle' | 'checking' | 'latest' | 'available' | 'unknown' | 'error' | 'offline'
type Result = { status: Status; web?: AppUpdate; installer?: NativeInfo }
type InstallPrompt = Event & { prompt: () => Promise<unknown> }
const Updates = createContext<ReturnType<typeof useUpdates> | null>(null)

function useUpdates() {
  const [result, setResult] = useState<Result>({status: 'idle'})
  const [prompt, setPrompt] = useState<InstallPrompt>()
  const [installed, setInstalled] = useState(false)
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)

  const confirmInstall = useCallback(() => { setInstalled(true); setPrompt(undefined) }, [])

  // Capture the one-shot event before the drawer mounts. An installed app can
  // still be visited in a normal tab, so keep this separate from display-mode.
  useEffect(() => {
    if (native) return
    const capture = (event: Event) => {
      event.preventDefault()
      setInstalled(false)
      setPrompt(event as InstallPrompt)
    }
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', confirmInstall)
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', confirmInstall)
    }
  }, [confirmInstall])

  const check = useCallback(async (manual = false) => {
    if (request.current && !manual && navigator.onLine) return
    request.current?.abort()
    request.current = null
    if (!navigator.onLine) {
      setResult(prev => ({ ...prev, status: 'offline' }))
      return
    }
    const controller = new AbortController()
    request.current = controller
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])
    if (manual) {
      setFailed(false)
      setResult(prev => ({ ...prev, status: 'checking' }))
    }
    try {
      if (native) {
        const installer = await nativeUpdate(nativeVersion ?? '', signal)
        if (!controller.signal.aborted) setResult({ status: installer.status, installer })
      } else {
        const web = await checkAppUpdate(signal)
        if (!controller.signal.aborted) setResult({status: appUpdateStatus(web, build), web})
      }
    } catch {
      if (!controller.signal.aborted) setResult(prev => ({...prev, status: navigator.onLine ? 'error' : 'offline'}))
    } finally {
      if (request.current === controller) request.current = null
    }
  }, [])
  useEffect(() => {
    let last = 0
    const auto = () => {
      if (document.visibilityState === 'hidden') return
      if (native && Date.now() - last < 5 * 60_000) return
      last = Date.now()
      void check()
    }
    const network = () => { last = Date.now(); void check() }
    auto()
    const timer = setInterval(auto, native ? 60 * 60_000 : 60_000)
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    window.addEventListener('focus', auto)
    document.addEventListener('visibilitychange', auto)
    return () => {
      request.current?.abort()
      request.current = null
      clearInterval(timer)
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
      window.removeEventListener('focus', auto)
      document.removeEventListener('visibilitychange', auto)
    }
  }, [check])
  const openInstaller = async () => {
    if (!result.installer || opening) return
    setOpening(true)
    setFailed(false)
    try { await openNativeUpdate(result.installer) }
    catch { setFailed(true) }
    finally { setOpening(false) }
  }
  return { ...result, check, prompt, installed, confirmInstall, clearPrompt: () => setPrompt(undefined), opening, failed, openInstaller }
}

export function AppUpdates({ children }: { children: React.ReactNode }) {
  const value = useUpdates()
  return <Updates.Provider value={value}>{children}</Updates.Provider>
}
export function useAppUpdates() {
  const value = useContext(Updates)
  if (!value) throw new Error('Missing AppUpdates')
  return value
}
