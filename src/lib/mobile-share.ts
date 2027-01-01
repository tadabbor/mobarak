/** iPadOS can request desktop pages and identify itself as a touch-capable Mac. */
export function isMobileDevice(device: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator) {
  return (
    /Android|iPhone|iPad|iPod/i.test(device.userAgent) ||
    (/Macintosh/i.test(device.userAgent) && device.maxTouchPoints > 1)
  )
}

export function canShareOnMobile(device: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & { share?: Navigator['share'] } = navigator) {
  return typeof device.share === 'function' && isMobileDevice(device)
}
