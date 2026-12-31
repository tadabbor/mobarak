# Study sync on beta

Register a GitHub App under tadabbor, installable by any account.
Use https://beta.mobarak.app as the homepage and
https://beta.mobarak.app/api/study/github as the user authorization callback.
Leave the setup URL blank, disable webhooks and leave authorization during installation off.
Keep expiring user tokens enabled. Request only Contents (read and write)
and mandatory Metadata (read). No organization, administration or account permissions.

Set MOBARAK_GITHUB_APP_CLIENT_ID, MOBARAK_GITHUB_APP_CLIENT_SECRET (server secret)
and MOBARAK_GITHUB_APP_SLUG (last segment of the public app URL) on beta and redeploy.
MOBARAK_GITHUB_ORIGIN defaults to https://beta.mobarak.app.
Remove obsolete OAuth app credentials and revoke any old broad grants.

Sign in from a study, create a dedicated private repository on GitHub if necessary,
then install on your personal account with Only select repositories.
Select just that repository. Return to the study and refresh the list.
GitHub grants contents access across each selected repository, so keep unrelated files elsewhere.
Choosing all repositories grants wider access on GitHub even though Mobarak blocks sync
until you narrow the grant. Disconnect clears the browser session. Uninstall in GitHub
settings to remove the grant. Sign in again when the session expires (at most eight hours).

Smoke test with two accounts and a test surah. Verify separate repository lists,
push and reload, review history, then remove repository access and confirm reads fail.
