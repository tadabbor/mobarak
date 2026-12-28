use serde_json::{json, Value};

#[cfg(windows)]
fn windows_source() -> &'static str {
    use windows::ApplicationModel::{Package, PackageSignatureKind};
    use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;

    // APPMODEL_ERROR_NO_PACKAGE identifies the unpackaged EXE / MSI builds.
    // Unknown packaged builds must not be sent to a different distributor.
    let mut length = 0;
    if unsafe { GetCurrentPackageFullName(&mut length, None) }.0 == 15700 {
        return "github";
    }
    match Package::Current().and_then(|package| package.SignatureKind()) {
        Ok(PackageSignatureKind::Store) => "microsoft",
        _ => "unknown",
    }
}

#[cfg(windows)]
async fn store_status() -> windows::core::Result<&'static str> {
    use windows::Services::Store::StoreContext;
    let query = StoreContext::GetDefault()?.GetAppAndOptionalStorePackageUpdatesAsync()?;
    let updates = query.await?;
    Ok(if updates.Size()? > 0 { "available" } else { "latest" })
}

// Accept only an installer from this repository, never a command or local path.
#[cfg(desktop)]
fn installer_url(url: &str) -> bool {
    let Some(path) = url.strip_prefix("https://github.com/tadabbor/mobarak/releases/download/") else { return false };
    let Some((tag, file)) = path.split_once('/') else { return false };
    [tag, file].iter().all(|part| {
        part.starts_with(|c: char| c.is_ascii_alphanumeric())
            && part.bytes().all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
    }) && [".exe", ".msi", ".deb", ".rpm", ".AppImage", ".dmg"].iter().any(|ext| file.ends_with(ext))
}

#[tauri::command]
pub async fn installer_update(op: String, url: Option<String>) -> Result<Value, String> {
    #[cfg(windows)]
    let source = windows_source();
    #[cfg(all(desktop, not(windows)))]
    let source = "github";
    #[cfg(mobile)]
    let source = "unknown";

    let mut status = "unknown";
    match op.as_str() {
        "check" => {
            #[cfg(windows)]
            if source == "microsoft" {
                status = store_status().await.unwrap_or("unknown");
            }
        }
        #[cfg(desktop)]
        "open" => {
            let target = match source {
                "microsoft" => "ms-windows-store://downloadsandupdates",
                "github" => url.as_deref().filter(|v| installer_url(v)).ok_or("invalid installer")?,
                _ => return Err("unknown installer".into()),
            };
            #[cfg(windows)]
            let mut opener = std::process::Command::new("explorer.exe");
            #[cfg(target_os = "macos")]
            let mut opener = std::process::Command::new("open");
            #[cfg(target_os = "linux")]
            let mut opener = std::process::Command::new("xdg-open");
            opener.arg(target).spawn().map_err(|e| e.to_string())?;
        }
        _ => return Err("invalid update action".into()),
    }
    Ok(json!({ "source": source, "status": status }))
}
