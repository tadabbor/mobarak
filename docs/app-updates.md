# Versioned app updates

`src/lib/app-releases.ts` is the append-only user-facing release catalogue, newest
first. Add a new semantic version, date, short title and plain-language changes
for every user-facing release. Retain older entries. Do not invent past versions.
The initial catalogue starts at 0.3.0; earlier builds did not record a versioned
history, so exact historical notes cannot be reconstructed automatically.

The installed release number comes from the bundled catalogue, not the latest
server response. Merely opening or dismissing notes never marks a release installed.
`/api/version` keeps its existing `version` build identifier for old clients and
adds the public release number and catalogue. Build IDs still detect a changed
deployment; public release numbers group changes for users. Installer package/build
numbers are currently separate from this content release version.

The slim top banner reserves measured space, rather than covering reading controls.
Only “version X” is styled as a link; “arrived” is plain text. The left update button
is always available, with a close icon. Small screens ellipsize text, not the action.
Updating directly does not require opening notes. The version link opens a dialog
showing every recorded release newer than the bundled installed version, newest
first, with Later and Update now actions. Same-release technical builds remain
available through manual checks without repeating the automatic release banner.
A known older server release is not offered as an upgrade.

The menu footer pairs About with support via the Mobarak bot on Bale. The
next row pairs offline release history with installation options. The latter
shows the current runtime in an installed web app or native app.
The public release identifies the web/PWA content. In a packaged build the
menu shows the installer version injected by the packaging workflow, while
the notes still describe the bundled reader release.

Verification: numeric version sorting, six skipped releases, legacy API compatibility,
malformed/duplicate history, mobile banner geometry, popup contents and actions,
dismissal and manual access from the main menu. Synthetic future versions are test fixtures,
not entries in the published catalogue. Web updates continue to verify a fresh HTML
document before navigating; offline/data preservation behavior is unchanged.

## UI references

The following public source references were inspected for placement, not current
App Store ratings or pixel-identical designs:
- Firefox iOS groups Version in Settings → About:
  https://github.com/mozilla-mobile/firefox-ios/blob/main/firefox-ios/Client/Frontend/Settings/Main/AppSettingsTableViewController.swift
- Telegram Desktop's Advanced settings has a Version/Update section:
  https://github.com/telegramdesktop/tdesktop/blob/dev/Telegram/SourceFiles/settings/sections/settings_advanced.cpp
- VS Code offers update release notes inside its update commands, separately from updating:
  https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/update/browser/update.ts

History is available from the main-menu version footer, alongside the installed
version. The top strip is a shortcut when an update is available. At widths below 300px the optional
version text hides, while Update and Close remain. Otherwise the text may ellipsize.

Release rows keep the backward-compatible `changes: string[]` payload and may
supply parallel `changeKinds` values (feature, improvement, fix, security, removed).
Unknown/legacy kinds default to improvement. The dialog shows a distinct icon and
localized accessible label instead of a bullet. Public notes describe user
behavior, not internal implementation. History opens with five complete entries in a
bounded scrolling area. Another five appear within 180 pixels of the bottom.
A manual button is available when IntersectionObserver is unavailable.
Choosing any version works offline. Selecting All or reopening history
resets the list. The API still sends the full catalogue.

## Main menu and native downloads

The history dialog owns the manual check, retry, new notes and update actions.
A small dot next to the version remains available after the top strip is
dismissed. A new public release or beta note can be previewed from history.
Closing the preview returns to history. Closing history restores menu focus.

`AppUpdates` lives at the layout level, so opening the menu does not start
another check. The web checks on load, focus, reconnection and every visible
minute. Native checks run on startup, reconnection, foregrounding (five-minute
cooldown) and every visible hour. Native results come from the installer alone.
The slim banner is in-app and requires an open session. It does not subscribe
the device to notifications or install code without user confirmation.

### Installation guide

One dialog shows the current runtime and separates web installation from
the device download. A user click invokes the captured beforeinstallprompt
once, or navigator.install() when supported. Cancellation and unsupported
browsers have browser-specific instructions. Only appinstalled or a successful
Web Install API result confirms installation. Installing does not change the current tab into a standalone
window. Standalone display mode or the iOS standalone flag suppresses the web
installation offer.

When a browser prompt is unavailable, the illustrated guide opens
inline. When the browser and app languages differ, it also shows the menu
names in the supported browser language. It follows Chrome, Edge, Android, iOS
or Safari menus. The Chrome guide simulates the toolbar, menus and pointer
on desktop and the home-screen flow on Android over a screenshot of the
reader. The iPhone Safari guide shows Share, the scrolling share sheet,
Add to Home Screen and the final Add action. On iPhone Safari 26 and later
it starts with the compact toolbar’s More menu and shows Open as Web App
enabled in the confirmation sheet. Users with a visible Share button can
skip the first step. Numbered controls select a step and stop playback. With reduced
motion, the steps advance manually. Other browsers show an illustrated list.
The guide follows the device-specific pattern used
by [PWA Install](https://github.com/khmyznikov/pwa-install).

Only embedded browsers and desktop Firefox show a copy link to switch
browsers. Copying retains the origin and reader path and omits query
parameters and fragments. The browser description explains that installing
the app allows offline reading. Web [offline preparation](offline-data.md)
remains automatic and independent of installation.

On supported web and standalone devices, the same dialog offers a direct link to
the recommended native file. Other packages expand in place. On devices without
a supported platform and in native apps, GitHub catalogue loading waits for the
explicit expansion. Store update checks stay independent of this catalogue.

Optional public
store entries are enabled at build time with `NEXT_PUBLIC_PLAY_PACKAGE`,
`NEXT_PUBLIC_BAZAAR_PACKAGE` (published Android app IDs) and
`NEXT_PUBLIC_MICROSOFT_PRODUCT` (Store product ID). Leave these unset until
the corresponding app is published. Store-owned installation updates do not
depend on these public links. See [native release channels](native-releases.md).

Design references reviewed for this change

- [Firefox](https://github.com/mozilla-firefox/firefox/blob/main/browser/base/content/aboutDialog.xhtml)
  pairs the version and release notes and reserves a place for update states.
- [GitHub Desktop](https://github.com/desktop/desktop/blob/development/app/src/ui/about/about.tsx)
  separates the installed version, update feedback and manual action.
- [VS Code](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/update/browser/update.ts)
  changes its update command with availability and offers notes before installation.
  Its [Linux guidance](https://github.com/microsoft/vscode-docs/blob/main/docs/setup/linux.md)
  distinguishes distribution-specific packages.

The installer picker reads the public
[latest release](https://github.com/tadabbor/mobarak/releases/latest) on demand.
The web reader makes no installer request when the menu opens. Direct installs
use the same endpoint for their automatic installer version check.
Only published APK, EXE, MSI, DMG, DEB, RPM and AppImage assets appear, grouped
by platform. Localized package descriptions come first, with technical format,
architecture and size in smaller type where available. Downloads use the
specific tag and filename under the official repository. GitHub links to the
latest release and the archive remain available on API failure. No binary is
fetched until a user chooses one. Installer version numbers are independent
of the bundled reading app's release notes.

When the picker opens, it ranks published files locally using the browser's
platform and available CPU hints. It shows a matching download first, then
the remaining files for that platform and all other platforms, without
duplicates. When CPU data is absent it assumes ARM64 on Android and x64
on desktop. On Linux it prefers DEB or RPM for recognized distributions,
otherwise AppImage. When the platform is unsupported or no suitable file
is found, the full list remains available without a recommendation.
