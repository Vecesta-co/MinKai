#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod master_key;
mod sidecar;
#[cfg(windows)]
mod win_acl;
#[cfg(windows)]
mod win_job;

use std::sync::Mutex;

use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

use sidecar::SidecarState;

fn main() {
    tauri::Builder::default()
        // Registered first so a second launch focuses the existing window
        // instead of spawning a second sidecar.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            app.manage(SidecarState(Mutex::new(None)));

            let handle = app.handle().clone();
            let window = WebviewWindowBuilder::new(
                &handle,
                "main",
                WebviewUrl::App("index.html".into()),
            )
            .title("MinKai")
            .inner_size(1280.0, 860.0)
            .min_inner_size(960.0, 640.0)
            .visible(false)
            .build()?;

            let data_dir = handle.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let app_dir = sidecar::resolve_app_dir(&handle);

            // Spawn the sidecar off the UI thread; wait for MINKAI_READY before
            // navigating the webview.
            std::thread::spawn(move || {
                let result = app_dir.and_then(|dir| sidecar::launch(&handle, &dir, &data_dir));
                match result {
                    Ok(info) => {
                        let win = window.clone();
                        let handle_for_nav = handle.clone();
                        let _ = handle.run_on_main_thread(move || {
                            let _ = handle_for_nav;
                            if let Ok(url) = tauri::Url::parse(&info.url) {
                                let _ = win.navigate(url);
                            }
                            let _ = win.show();
                            let _ = win.set_focus();
                        });
                        // On Linux PR_SET_PDEATHSIG is tied to this thread: keep
                        // it alive for the process lifetime so a shell crash
                        // still signals the sidecar.
                        #[cfg(target_os = "linux")]
                        loop {
                            std::thread::park();
                        }
                    }
                    Err(message) => {
                        eprintln!("MinKai failed to start: {message}");
                        let win = window.clone();
                        let _ = handle.run_on_main_thread(move || {
                            let _ = win.set_title("MinKai - startup failed");
                            let _ = win.navigate(sidecar::error_url(&message));
                            let _ = win.show();
                        });
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building MinKai")
        .run(|app_handle, event| {
            if let RunEvent::Exit = event {
                if let Some(state) = app_handle.try_state::<SidecarState>() {
                    sidecar::shutdown(&state);
                    let _ = state;
                }
            }
        });
}
