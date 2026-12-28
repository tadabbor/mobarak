package app.quranmubarak.reader.auto;

import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import android.webkit.WebView;
import androidx.webkit.*;
import com.farsitel.bazaar.IUpdateCheckService;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.install.model.UpdateAvailability;
import java.util.*;
import org.json.*;

/** Only the local reader can check its own installer or open its update page. */
public final class QuranUpdateBridge {
  private static final String PLAY = "com.android.vending", BAZAAR = "com.farsitel.bazaar";

  private static String source(Activity activity) throws Exception {
    PackageManager pm = activity.getPackageManager();
    String app = activity.getPackageName();
    String owner = Build.VERSION.SDK_INT >= 30
      ? pm.getInstallSourceInfo(app).getInstallingPackageName() : pm.getInstallerPackageName(app);
    if (PLAY.equals(owner)) return "play";
    if (BAZAAR.equals(owner)) return "bazaar";
    // The signed direct APK is distributed through GitHub. Do not redirect other stores.
    if (owner == null || owner.equals("com.android.packageinstaller") || owner.equals("com.google.android.packageinstaller")
        || owner.equals("com.samsung.android.packageinstaller") || owner.equals("com.miui.packageinstaller")
        || owner.equals("com.android.shell")) return "github";
    return "unknown";
  }

  private static String abi() {
    boolean is64 = Build.VERSION.SDK_INT >= 23 ? android.os.Process.is64Bit() : Build.SUPPORTED_ABIS[0].contains("64");
    String[] supported = is64 ? Build.SUPPORTED_64_BIT_ABIS : Build.SUPPORTED_32_BIT_ABIS;
    String first = supported.length == 0 ? Build.SUPPORTED_ABIS[0] : supported[0];
    return first.equals("arm64-v8a") ? "arm64" : first.equals("armeabi-v7a") ? "arm" : first;
  }
  private static void reply(JavaScriptReplyProxy proxy, int id, String source, String status) {
    try {
      JSONObject result = new JSONObject().put("id",id).put("source",source).put("status",status).put("abi",abi());
      if ("error".equals(status)) result.put("error",true);
      proxy.postMessage(result.toString());
    } catch (Exception ignored) { /* Page already gone. */ }
  }

  public static void install(Activity activity, WebView web) {
    WebViewCompat.addWebMessageListener(web, "QuranNativeUpdates",
      new HashSet<>(Arrays.asList("https://tauri.localhost", "http://tauri.localhost")),
      (view,message,origin,main,proxy) -> {
        if (!main) return;
        JSONObject data;
        try { data = new JSONObject(message.getData()); } catch (Exception e) { return; }
        int id = data.optInt("id");
        String op = data.optString("op");
        try {
          String source = source(activity);
          if ("open".equals(op)) {
            String app = activity.getPackageName();
            Intent intent = new Intent(Intent.ACTION_VIEW);
            if ("play".equals(source)) intent.setPackage(PLAY).setData(Uri.parse("market://details?id=" + app));
            else if ("bazaar".equals(source)) intent.setPackage(BAZAAR).setData(Uri.parse("bazaar://details?id=" + app));
            else {
              String url = data.optString("url");
              if (!"github".equals(source) || !url.matches("https://github[.]com/tadabbor/mobarak/releases/download/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+[.]apk") || url.contains("/../"))
                throw new IllegalArgumentException();
              intent.setData(Uri.parse(url));
            }
            activity.startActivity(intent);
            reply(proxy,id,source,"unknown");
          } else if ("check".equals(op)) {
            if ("play".equals(source)) {
              AppUpdateManagerFactory.create(activity).getAppUpdateInfo().addOnCompleteListener(task -> {
                int state = task.isSuccessful() ? task.getResult().updateAvailability() : UpdateAvailability.UNKNOWN;
                reply(proxy,id,source,state == UpdateAvailability.UPDATE_AVAILABLE ||
                  state == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS ? "available" :
                  state == UpdateAvailability.UPDATE_NOT_AVAILABLE ? "latest" : "unknown");
              });
            } else if ("bazaar".equals(source)) {
              new BazaarCheck(activity.getApplicationContext(), proxy, id).start();
            } else reply(proxy,id,source,"unknown");
          }
        } catch (Exception e) { reply(proxy,id,"unknown","open".equals(op) ? "error" : "unknown"); }
      });
  }

  private static final class BazaarCheck implements ServiceConnection {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Context context;
    private final JavaScriptReplyProxy proxy;
    private final int id;
    private boolean bound;
    BazaarCheck(Context context, JavaScriptReplyProxy proxy, int id) {
      this.context = context;
      this.proxy = proxy;
      this.id = id;
    }
    void start() {
      Intent intent = new Intent("com.farsitel.bazaar.service.UpdateCheckService.BIND").setPackage(BAZAAR);
      bound = context.bindService(intent,this,Context.BIND_AUTO_CREATE);
      if (bound) handler.postDelayed(() -> finish("unknown"), 8000);
      else reply(proxy,id,"bazaar","unknown");
    }
    private void finish(String status) {
      if (!bound) return;
      bound = false;
      handler.removeCallbacksAndMessages(null);
      context.unbindService(this);
      reply(proxy,id,"bazaar",status);
    }
    public void onServiceDisconnected(ComponentName name) { finish("unknown"); }
    private long version(String app) throws Exception {
      PackageInfo info = context.getPackageManager().getPackageInfo(app,0);
      return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }
    public void onServiceConnected(ComponentName name, IBinder binder) {
      new Thread(() -> {
        try {
          IUpdateCheckService service = IUpdateCheckService.Stub.asInterface(binder);
          String app = context.getPackageName();
          long local = version(app);
          long remote = version(BAZAAR) >= 2400700 ? service.getRemoteVersionCode(app) : service.getVersionCode(app);
          handler.post(() -> finish(remote <= 0 ? "unknown" : remote > local ? "available" : "latest"));
        } catch (Exception e) { handler.post(() -> finish("unknown")); }
      }).start();
    }
  }
}
