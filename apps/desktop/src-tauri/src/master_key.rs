use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;

pub const MASTER_KEY_FILENAME: &str = "master.key";
const KEY_BYTES: usize = 32;
const KEY_HEX_LEN: usize = KEY_BYTES * 2;

/// Loads the vault master key from `<DATA_DIR>/master.key`, creating it with
/// 32 random bytes on first run. Existing keys are reused so encrypted API keys
/// stay decryptable across launches. The key is never logged.
pub fn load_or_create(data_dir: &Path) -> Result<String, String> {
    fs::create_dir_all(data_dir)
        .map_err(|error| format!("could not create the data directory: {error}"))?;
    let path = data_dir.join(MASTER_KEY_FILENAME);
    if path.exists() {
        return read_key(&path);
    }

    let mut bytes = [0u8; KEY_BYTES];
    getrandom::fill(&mut bytes)
        .map_err(|error| format!("could not read OS randomness: {error}"))?;
    let key: String = bytes.iter().map(|byte| format!("{byte:02x}")).collect();

    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }

    match options.open(&path) {
        Ok(mut file) => {
            file.write_all(key.as_bytes())
                .map_err(|error| format!("could not write master.key: {error}"))?;
            let _ = file.write_all(b"\n");
            let _ = file.sync_all();
        }
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
            // Another launch won the race; reuse its key.
            return read_key(&path);
        }
        Err(error) => return Err(format!("could not create master.key: {error}")),
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o600));
    }
    #[cfg(windows)]
    crate::win_acl::restrict_to_current_user(&path)
        .map_err(|error| format!("could not restrict master.key permissions: {error}"))?;

    Ok(key)
}

fn read_key(path: &Path) -> Result<String, String> {
    let raw = fs::read_to_string(path).map_err(|error| format!("could not read master.key: {error}"))?;
    let key = raw.trim();
    if key.len() != KEY_HEX_LEN || !key.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(
            "master.key is malformed; refusing to regenerate because existing encrypted keys would become unreadable"
                .to_string(),
        );
    }
    Ok(key.to_ascii_lowercase())
}
