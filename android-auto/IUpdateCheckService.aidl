// Stable first two methods of the Cafe Bazaar updater service, in wire order.
// https://github.com/cafebazaar/BazaarUpdater/tree/main/updater/src/main/aidl
package com.farsitel.bazaar;
interface IUpdateCheckService {
    long getVersionCode(String packageName);
    long getRemoteVersionCode(String packageName);
}
