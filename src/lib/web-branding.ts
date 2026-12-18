import { APP_NAME } from './branding'

export function webAppName(branch?: string) {
  if (branch === 'alpha') return `${APP_NAME} آلفا`
  if (branch === 'beta') return `${APP_NAME} بتا`
  return APP_NAME
}

export const WEB_APP_NAME = webAppName(process.env.VERCEL_GIT_COMMIT_REF)
