import { APP_RELEASES,CURRENT_RELEASE } from '@/lib/app-releases'
export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  // Older readers ignore four-part versions. Do not let them announce the
  // previous release instead of their generic “new version” message.
  const legacy = CURRENT_RELEASE.split('.').length === 4 && !request.headers.has('X-Reader-Release')
  const releases = legacy ? APP_RELEASES.slice(0, 1) : APP_RELEASES
  const beta = process.env.VERCEL_GIT_COMMIT_REF === 'beta'
  const betaNote = process.env.VERCEL_GIT_COMMIT_MESSAGE?.match(/^Beta-Note: ([^\r\n]+)$/m)?.[1]
  const payload = beta ? { channel: 'beta', betaNote } : { release: CURRENT_RELEASE, releases }
  return Response.json({ ...payload, version: process.env.NEXT_PUBLIC_APP_VERSION }, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}
