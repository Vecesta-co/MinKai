use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::{AppHandle, Manager};

const READY_PREFIX: &str = "MINKAI_READY ";
const READY_TIMEOUT: Duration = Duration::from_secs(30);
const STDERR_TAIL_LINES: usize = 20;

pub struct SidecarState(pub Mutex<Option<Sidecar>>);

pub struct Sidecar {
    child: Child,
    #[cfg(windows)]
    job: crate::win_job::JobHandle,
    terminated: bool,
}

pub struct ReadyInfo {
    pub url: String,
}

#[derive(Deserialize)]
struct ReadyPayload {
    host: String,
    port: u16,
}

#[cfg(windows)]
fn node_binary(app_dir: &Path) -> PathBuf {
    app_dir.join("node.exe")
}

#[cfg(unix)]
fn node_binary(app_dir: &Path) -> PathBuf {
    app_dir.join("bin").join("node")
}

/// Resolves the bundled server runtime directory. Release builds use the
/// resource directory (`resources/app`); debug builds use
/// `MINKAI_DESKTOP_APP_DIR` or `src-tauri/resources/app` staged by
/// `pnpm desktop:dev`.
pub fn resolve_app_dir(handle: &AppHandle) -> Result<PathBuf, String> {
    let dir = if cfg!(debug_assertions) {
        match std::env::var_os("MINKAI_DESKTOP_APP_DIR") {
            Some(value) => PathBuf::from(value),
            None => PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("resources")
                .join("app"),
        }
    } else {
        handle
            .path()
            .resource_dir()
            .map_err(|error| format!("could not resolve the resource directory: {error}"))?
            .join("app")
    };
    let entry = dir.join("apps").join("server").join("dist").join("main.js");
    if !entry.is_file() {
        return Err(format!("server bundle not found at {}", entry.display()));
    }
    Ok(dir)
}

pub fn launch(handle: &AppHandle, app_dir: &Path, data_dir: &Path) -> Result<ReadyInfo, String> {
    let master_key = crate::master_key::load_or_create(data_dir)?;
    let node = node_binary(app_dir);
    if !node.is_file() {
        return Err(format!(
            "bundled Node runtime not found at {}",
            node.display()
        ));
    }

    let mut command = Command::new(&node);
    command
        .arg("apps/server/dist/main.js")
        .current_dir(app_dir)
        .env("HOST", "127.0.0.1")
        .env("PORT", "0")
        .env("SERVE_WEB", "1")
        .env("DATA_DIR", data_dir)
        .env("MINKAI_MASTER_KEY", &master_key)
        .env("WEB_ORIGIN", "auto")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        unsafe {
            command.pre_exec(|| {
                // Own session + process group so the shell can kill the whole
                // sidecar tree with kill(-pgid, SIGKILL).
                if libc::setsid() == -1 {
                    return Err(std::io::Error::last_os_error());
                }
                #[cfg(target_os = "linux")]
                {
                    // Kill the sidecar when the spawning thread (kept alive for
                    // the process lifetime) dies, including on a shell crash.
                    libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL);
                }
                Ok(())
            });
        }
    }

    let mut child = command
        .spawn()
        .map_err(|error| format!("could not start the MinKai server: {error}"))?;

    #[cfg(windows)]
    let job = match crate::win_job::create_for(&child) {
        Ok(job) => job,
        Err(error) => {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!(
                "could not attach the server to a Job Object: {error}"
            ));
        }
    };

    let stderr_tail = Arc::new(Mutex::new(VecDeque::<String>::new()));
    if let Some(stderr) = child.stderr.take() {
        let tail = Arc::clone(&stderr_tail);
        thread::spawn(move || {
            use std::io::{BufRead, BufReader};
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                if let Ok(mut guard) = tail.lock() {
                    if guard.len() == STDERR_TAIL_LINES {
                        guard.pop_front();
                    }
                    guard.push_back(line);
                }
            }
        });
    }

    let (tx, rx) = mpsc::channel::<String>();
    if let Some(stdout) = child.stdout.take() {
        thread::spawn(move || {
            use std::io::{BufRead, BufReader};
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                // Keep draining after READY so a chatty server never blocks on
                // a full stdout pipe.
                let _ = tx.send(line);
            }
        });
    }

    let mut sidecar = Sidecar {
        child,
        #[cfg(windows)]
        job,
        terminated: false,
    };

    let deadline = Instant::now() + READY_TIMEOUT;
    loop {
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return Err(abort(
                &mut sidecar,
                "timed out waiting 30 s for MINKAI_READY",
                &stderr_tail,
            ));
        }
        match rx.recv_timeout(remaining) {
            Ok(line) => {
                let Some(payload) = line.strip_prefix(READY_PREFIX) else {
                    continue;
                };
                let ready: ReadyPayload = match serde_json::from_str(payload) {
                    Ok(ready) => ready,
                    Err(error) => {
                        return Err(abort(
                            &mut sidecar,
                            &format!("invalid MINKAI_READY payload: {error}"),
                            &stderr_tail,
                        ));
                    }
                };
                if ready.host != "127.0.0.1" || ready.port == 0 {
                    return Err(abort(
                        &mut sidecar,
                        "MINKAI_READY reported a non-loopback host or zero port",
                        &stderr_tail,
                    ));
                }
                let url = format!("http://{}:{}/", ready.host, ready.port);
                let Some(state) = handle.try_state::<SidecarState>() else {
                    return Err(abort(
                        &mut sidecar,
                        "sidecar state was not registered",
                        &stderr_tail,
                    ));
                };
                match state.0.lock() {
                    Ok(mut guard) => {
                        *guard = Some(sidecar);
                        return Ok(ReadyInfo { url });
                    }
                    Err(_) => {
                        return Err(abort(
                            &mut sidecar,
                            "sidecar state lock was poisoned",
                            &stderr_tail,
                        ));
                    }
                };
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                return Err(abort(
                    &mut sidecar,
                    "timed out waiting 30 s for MINKAI_READY",
                    &stderr_tail,
                ));
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => {
                let status = sidecar
                    .child
                    .try_wait()
                    .ok()
                    .flatten()
                    .map(|exit| exit.to_string())
                    .unwrap_or_else(|| "unknown".to_string());
                return Err(abort(
                    &mut sidecar,
                    &format!("server exited before MINKAI_READY (status {status})"),
                    &stderr_tail,
                ));
            }
        }
    }
}

pub fn shutdown(state: &SidecarState) {
    if let Ok(mut guard) = state.0.lock() {
        // Dropping the Sidecar kills the sidecar tree (Job Object / process group).
        let _ = guard.take();
    }
}

impl Sidecar {
    fn kill(&mut self) {
        if self.terminated {
            return;
        }
        self.terminated = true;
        #[cfg(windows)]
        self.job.terminate();
        #[cfg(unix)]
        {
            let pid = self.child.id() as i32;
            unsafe {
                libc::kill(-pid, libc::SIGKILL);
            }
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Drop for Sidecar {
    fn drop(&mut self) {
        self.kill();
    }
}

fn abort(sidecar: &mut Sidecar, message: &str, stderr_tail: &Arc<Mutex<VecDeque<String>>>) -> String {
    sidecar.kill();
    let tail = stderr_tail
        .lock()
        .map(|guard| guard.iter().cloned().collect::<Vec<_>>().join(" | "))
        .unwrap_or_default();
    if tail.is_empty() {
        message.to_string()
    } else {
        format!("{message}; server stderr: {tail}")
    }
}

/// Builds a self-contained data: URL shown in the shell when the sidecar fails
/// to become ready, so the launch failure is visible without needing any web
/// assets or IPC.
pub fn error_url(message: &str) -> tauri::Url {
    let escaped = escape_html(message);
    let html = format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>MinKai - startup failed</title>\
         <style>html,body{{margin:0;height:100%;background:#0e1116;color:#e6edf3;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}}\
         main{{display:grid;place-content:center;min-height:100%;padding:2rem;text-align:center;gap:.5rem}}\
         p{{color:#9aa7b4;font-size:.9rem;max-width:40rem;word-break:break-word}}</style></head>\
         <body><main><h1>MinKai could not start</h1><p>The local MinKai server did not become ready.</p><p>{escaped}</p>\
         <p>Close this window and launch MinKai again.</p></main></body></html>"
    );
    let encoded = percent_encode(&html);
    tauri::Url::parse(&format!("data:text/html;charset=utf-8,{encoded}"))
        .unwrap_or_else(|_| tauri::Url::parse("about:blank").expect("about:blank is a valid URL"))
}

fn escape_html(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

fn percent_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.bytes() {
        let keep = byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~');
        if keep {
            out.push(byte as char);
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}
