use serde::{Deserialize, Serialize};
use std::{fs, mem::size_of, path::Path};
use tauri::Manager;
use windows::Win32::{
    Foundation::{POINT, RECT},
    UI::WindowsAndMessaging::{
        GetWindowPlacement, SetWindowPlacement, SW_SHOWMAXIMIZED, SW_SHOWMINIMIZED, SW_SHOWNORMAL,
        WINDOWPLACEMENT, WPF_RESTORETOMAXIMIZED,
    },
};

const FILE: &str = "main-window.json";

#[derive(Debug, Deserialize, Serialize, PartialEq)]
struct Placement {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    maximized: bool,
}

impl Placement {
    // Keep the native workspace coordinates together, including on monitors
    // to the left of the primary display. Never save the minimized rectangle.
    fn capture(raw: &WINDOWPLACEMENT) -> Self {
        let rect = raw.rcNormalPosition;
        Self {
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            maximized: raw.showCmd == SW_SHOWMAXIMIZED.0 as u32
                || (raw.showCmd == SW_SHOWMINIMIZED.0 as u32
                    && raw.flags.contains(WPF_RESTORETOMAXIMIZED)),
        }
    }

    fn native(&self) -> Option<WINDOWPLACEMENT> {
        if self.right.checked_sub(self.left)? < 760 || self.bottom.checked_sub(self.top)? < 550 {
            return None;
        }
        Some(WINDOWPLACEMENT {
            length: size_of::<WINDOWPLACEMENT>() as u32,
            showCmd: if self.maximized {
                SW_SHOWMAXIMIZED
            } else {
                SW_SHOWNORMAL
            }
            .0 as u32,
            ptMaxPosition: POINT { x: -1, y: -1 },
            rcNormalPosition: RECT {
                left: self.left,
                top: self.top,
                right: self.right,
                bottom: self.bottom,
            },
            ..Default::default()
        })
    }
}

pub fn save(window: &tauri::Window) {
    let (Ok(hwnd), Ok(data)) = (window.hwnd(), window.path().app_local_data_dir()) else {
        return;
    };
    let mut raw = WINDOWPLACEMENT {
        length: size_of::<WINDOWPLACEMENT>() as u32,
        ..Default::default()
    };
    // SAFETY: CloseRequested runs before destruction. The buffer is sized
    // and remains live throughout the synchronous call.
    if unsafe { GetWindowPlacement(hwnd, &mut raw) }.is_err() {
        return;
    }
    let placement = Placement::capture(&raw);
    if placement.native().is_some() {
        if let Ok(bytes) = serde_json::to_vec(&placement) {
            let _ = crate::storage::atomic(&data.join(FILE), &bytes);
        }
    }
}

pub fn restore(window: &tauri::WebviewWindow, data: &Path) {
    let (Ok(hwnd), Ok(bytes)) = (window.hwnd(), fs::read(data.join(FILE))) else {
        return;
    };
    let Ok(saved) = serde_json::from_slice::<Placement>(&bytes) else {
        return;
    };
    if let Some(raw) = saved.native() {
        // SAFETY: setup owns a live main window and raw is valid for this call.
        // Windows relocates fully off-screen placements if a display disappeared.
        let _ = unsafe { SetWindowPlacement(hwnd, &raw) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Placement {
        Placement {
            left: -1680,
            top: 40,
            right: -480,
            bottom: 840,
            maximized: false,
        }
    }

    #[test]
    fn round_trip_preserves_restore_bounds_and_maximization() {
        for maximized in [false, true] {
            let saved = Placement {
                maximized,
                ..sample()
            };
            let bytes = serde_json::to_vec(&saved).unwrap();
            let restored: Placement = serde_json::from_slice(&bytes).unwrap();
            assert_eq!(Placement::capture(&restored.native().unwrap()), saved);
        }
    }

    #[test]
    fn minimized_window_reopens_visible() {
        let mut raw = sample().native().unwrap();
        raw.showCmd = SW_SHOWMINIMIZED.0 as u32;
        let normal = Placement::capture(&raw).native().unwrap();
        assert_eq!(normal.showCmd, SW_SHOWNORMAL.0 as u32);
        assert_eq!(normal.rcNormalPosition, raw.rcNormalPosition);
        raw.flags = WPF_RESTORETOMAXIMIZED;
        assert!(Placement::capture(&raw).maximized);
    }

    #[test]
    fn invalid_bounds_leave_startup_defaults_intact() {
        let mut saved = sample();
        saved.bottom = saved.top;
        assert!(saved.native().is_none());
        saved = sample();
        saved.right = i32::MAX;
        assert!(saved.native().is_none());
        assert!(serde_json::from_slice::<Placement>(b"{}").is_err());
    }
}
