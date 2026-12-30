//! The main webview owns the journal and pending writes. The advisor webview
//! only owns a shaped, topmost window and a temporary selection surface.
use crate::storage::message;
use base64::{engine::general_purpose::STANDARD, Engine};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WebviewWindow,
};
use windows::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, WPARAM},
    Graphics::{Dwm::DwmFlush, Gdi::*},
    UI::{
        Shell::{
            DefSubclassProc, RemoveWindowSubclass, SHAppBarMessage, SetWindowSubclass, ABE_BOTTOM,
            ABE_LEFT, ABE_RIGHT, ABE_TOP, ABM_GETTASKBARPOS, APPBARDATA,
        },
        WindowsAndMessaging::{
            GetWindowLongW, SetWindowLongW, SetWindowPos, ShowWindow, GWL_EXSTYLE, GWL_STYLE,
            SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
            SW_SHOWNOACTIVATE, WM_NCACTIVATE, WM_NCDESTROY, WS_EX_WINDOWEDGE, WS_OVERLAPPEDWINDOW,
            WS_POPUP,
        },
    },
};

// Tao hides decorations via WM_NCCALCSIZE but keeps WS_CAPTION on a top-level
// window. Windows can paint that caption through the transparent menu on
// activation changes. Remove the frame itself, preserving visibility and focus.
fn overlay_styles(style: u32, extended: u32) -> (u32, u32) {
    (
        (style & !WS_OVERLAPPEDWINDOW.0) | WS_POPUP.0,
        extended & !WS_EX_WINDOWEDGE.0,
    )
}

// DefWindowProc can paint a caption-height band even on this frameless popup.
// WM_NCACTIVATE accepts -1 to skip only that repaint. Forward the message so
// Tao still sees focus changes and the Advisor panel can take keyboard input.
fn overlay_lparam(msg: u32, original: LPARAM) -> LPARAM {
    if msg == WM_NCACTIVATE {
        LPARAM(-1)
    } else {
        original
    }
}

unsafe extern "system" fn overlay_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    id: usize,
    _data: usize,
) -> LRESULT {
    // SAFETY: installed only on the Advisor HWND on its owning thread. The
    // callback carries no borrowed data and unhooks on final destruction.
    unsafe {
        if msg == WM_NCDESTROY {
            let _ = RemoveWindowSubclass(hwnd, Some(overlay_proc), id);
        }
        DefSubclassProc(hwnd, msg, wparam, overlay_lparam(msg, lparam))
    }
}

fn remove_overlay_frame(hwnd: HWND) -> windows::core::Result<()> {
    // SAFETY: this is the live Advisor HWND on its owning thread. Both style
    // fields are 32-bit values. Recalculate the client frame without activation.
    unsafe {
        SetWindowSubclass(hwnd, Some(overlay_proc), 1, 0).ok()?;
        let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
        let extended = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        let (popup, flat) = overlay_styles(style, extended);
        if (style, extended) == (popup, flat) {
            return Ok(());
        }
        if style != popup && SetWindowLongW(hwnd, GWL_STYLE, popup as i32) == 0 {
            return Err(windows::core::Error::from_thread());
        }
        if extended != flat && SetWindowLongW(hwnd, GWL_EXSTYLE, flat as i32) == 0 {
            return Err(windows::core::Error::from_thread());
        }
        SetWindowPos(
            hwnd,
            None,
            0,
            0,
            0,
            0,
            SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER,
        )
    }
}

fn reveal(app: &AppHandle) -> tauri::Result<()> {
    if let Some(main) = app.get_webview_window("main") {
        main.show()?;
        if main.is_minimized()? {
            main.unminimize()?;
        }
        main.set_focus()?;
    }
    Ok(())
}

// Order matches edgeMenu.ts (left, right, top, bottom), not Windows' ABE_* order.
fn blocked_edges(screen: [i32; 4], work: [i32; 4], taskbar: Option<u32>) -> Vec<usize> {
    [ABE_LEFT, ABE_RIGHT, ABE_TOP, ABE_BOTTOM]
        .into_iter()
        .enumerate()
        .filter_map(|(i, side)| (screen[i] != work[i] || taskbar == Some(side)).then_some(i))
        .collect()
}

fn position(win: &WebviewWindow) -> tauri::Result<Vec<usize>> {
    let Some(monitor) = win.primary_monitor()? else {
        return Ok(vec![0, 1, 2, 3]);
    };
    let bounds = monitor.work_area();
    if win.outer_position()? != bounds.position {
        win.set_position(bounds.position)?;
    }
    if win.inner_size()? != bounds.size {
        win.set_size(bounds.size)?;
    }
    let edges = |p: tauri::PhysicalPosition<i32>, s: tauri::PhysicalSize<u32>| {
        [p.x, p.x + s.width as i32, p.y, p.y + s.height as i32]
    };
    // An auto-hidden taskbar may reserve no work area at all.
    let mut bar = APPBARDATA {
        cbSize: std::mem::size_of::<APPBARDATA>() as u32,
        uEdge: u32::MAX,
        ..Default::default()
    };
    // SAFETY: Windows writes into the sized, stack-owned APPBARDATA for this call.
    let found = unsafe { SHAppBarMessage(ABM_GETTASKBARPOS, &mut bar) } != 0;
    Ok(blocked_edges(
        edges(*monitor.position(), *monitor.size()),
        edges(bounds.position, bounds.size),
        found.then_some(bar.uEdge),
    ))
}

#[tauri::command]
pub fn advisor_edges(window: WebviewWindow) -> Result<Vec<usize>, String> {
    if window.label() != "advisor" {
        return Err("Advisor 전용 명령입니다.".into());
    }
    position(&window).map_err(message)
}

pub fn setup_desktop(app: &tauri::App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "studio", "Studio 열기", true, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset", "Advisor 위치 초기화", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "완전히 종료", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &reset, &quit])?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("Q07K.dev Studio · Advisor")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                let _ = reveal(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "studio" => {
                let _ = reveal(app);
            }
            "reset" => {
                if let Some(win) = app.get_webview_window("advisor") {
                    if let Ok(blocked) = position(&win) {
                        let _ = app.emit_to("advisor", "advisor-reset", blocked);
                    }
                }
            }
            "quit" => {
                let _ = app.emit_to("main", "studio-quit", ());
            }
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    let win = tauri::WebviewWindowBuilder::new(
        app,
        "advisor",
        tauri::WebviewUrl::App("index.html?advisor".into()),
    )
    .title("Studio Advisor")
    .visible(false)
    .focused(false)
    .decorations(false)
    .shadow(false)
    .transparent(true)
    .resizable(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .disable_drag_drop_handler()
    .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
    .build()?;
    remove_overlay_frame(win.hwnd()?).map_err(std::io::Error::other)?;
    position(&win)?;
    let handle = app.handle().clone();
    win.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = handle.emit_to("advisor", "advisor-dismiss", ());
        }
    });
    Ok(())
}

#[tauri::command]
pub fn studio_visibility(app: AppHandle, visible: bool) -> Result<(), String> {
    if visible {
        return reveal(&app).map_err(message);
    }
    if !app
        .get_webview_window("advisor")
        .is_some_and(|w| w.is_visible().unwrap_or(false))
    {
        return Err(
            "Advisor를 열지 못했어요. 알림 영역에서 위치를 초기화하거나 완전히 종료해 주세요."
                .into(),
        );
    }
    app.get_webview_window("main")
        .ok_or("Studio 창을 찾지 못했어요.")?
        .hide()
        .map_err(message)
}

#[tauri::command]
pub fn advisor_focus(window: WebviewWindow) -> Result<(), String> {
    window.set_focus().map_err(message)
}

// Native clipping is also the input mask. Outside this union clicks, wheel
// events and drags go directly to the application under the overlay.
fn clip(hwnd: HWND, rects: &[[i32; 4]]) -> Result<(), String> {
    // SAFETY: all regions are owned here until SetWindowRgn succeeds. Only
    // the combined region is transferred to Windows, never a source region.
    unsafe {
        let union = CreateRectRgn(0, 0, 0, 0);
        if union.is_invalid() {
            return Err("창 영역을 만들 수 없어요.".into());
        }
        for &[l, t, r, b] in rects {
            let part = CreateRectRgn(l, t, r, b);
            let result = CombineRgn(Some(union), Some(union), Some(part), RGN_OR);
            let _ = DeleteObject(part.into());
            if result == RGN_ERROR {
                let _ = DeleteObject(union.into());
                return Err("창 영역을 합칠 수 없어요.".into());
            }
        }
        if SetWindowRgn(hwnd, Some(union), true) == 0 {
            let _ = DeleteObject(union.into());
            return Err("창 영역을 설정할 수 없어요.".into());
        }
    }
    Ok(())
}

#[tauri::command]
pub fn advisor_shape(window: WebviewWindow, rects: Vec<[i32; 4]>) -> Result<(), String> {
    // Folded scanlines, menu, or the moving grip plus two frames of ink.
    if rects.is_empty() || rects.len() > 64 {
        return Err("잘못된 창 영역".into());
    }
    let hwnd = window.hwnd().map_err(message)?;
    clip(hwnd, &rects)?;
    if !window.is_visible().map_err(message)? {
        // SAFETY: a live, initially hidden window. Don't take keyboard focus.
        unsafe {
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        }
    }
    Ok(())
}

fn selection(
    [left, top, right, bottom]: [i32; 4],
    width: u32,
    height: u32,
) -> Result<(i32, i32, i32, i32), String> {
    if left < 0
        || top < 0
        || right <= left
        || bottom <= top
        || right as u32 > width
        || bottom as u32 > height
    {
        return Err("화면 안에서 캡처할 영역을 선택해 주세요.".into());
    }
    let (w, h) = (right - left, bottom - top);
    if i64::from(w) * i64::from(h) > 16_000_000 {
        return Err("캡처 범위를 조금 줄여 주세요.".into());
    }
    Ok((left, top, w, h))
}

// Capture only after the user explicitly finishes a rectangular selection.
#[tauri::command]
pub async fn advisor_capture(window: WebviewWindow, rect: [i32; 4]) -> Result<String, String> {
    let size = window.inner_size().map_err(message)?;
    let origin = window.inner_position().map_err(message)?;
    let (x, y, w, h) = selection(rect, size.width, size.height)?;
    clip(window.hwnd().map_err(message)?, &[])?;
    tauri::async_runtime::spawn_blocking(move || {
        let pixels = screen_pixels(origin.x + x, origin.y + y, w, h)?;
        let mut bytes = Vec::new();
        let mut encoder = png::Encoder::new(&mut bytes, w as u32, h as u32);
        encoder.set_color(png::ColorType::Rgb);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        encoder
            .write_header()
            .map_err(message)?
            .write_image_data(&pixels)
            .map_err(message)?;
        Ok(format!("data:image/png;base64,{}", STANDARD.encode(bytes)))
    })
    .await
    .map_err(message)?
}

fn screen_pixels(x: i32, y: i32, w: i32, h: i32) -> Result<Vec<u8>, String> {
    let info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: w,
            biHeight: -h,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    // SAFETY: validated positive dimensions, top-down 32-bit DIB with no
    // row padding. Restore the old bitmap before freeing either DC.
    unsafe {
        DwmFlush().map_err(message)?;
        let src = GetDC(None);
        if src.is_invalid() {
            return Err("화면에 접근할 수 없어요.".into());
        }
        let dst = CreateCompatibleDC(Some(src));
        let mut bits = std::ptr::null_mut();
        let result = (|| {
            if dst.is_invalid() {
                return Err("캡처를 시작할 수 없어요.".into());
            }
            let bitmap = CreateDIBSection(Some(src), &info, DIB_RGB_COLORS, &mut bits, None, 0)
                .map_err(message)?;
            let old = SelectObject(dst, bitmap.into());
            let captured = if old.is_invalid() || bits.is_null() {
                Err("캡처 영역을 만들 수 없어요.".into())
            } else {
                BitBlt(dst, 0, 0, w, h, Some(src), x, y, SRCCOPY | CAPTUREBLT)
                    .map_err(message)
                    .map(|_| {
                        let _ = GdiFlush();
                        std::slice::from_raw_parts(bits.cast::<u8>(), (w * h * 4) as usize)
                            .chunks_exact(4)
                            .flat_map(|p| [p[2], p[1], p[0]])
                            .collect()
                    })
            };
            let _ = SelectObject(dst, old);
            let _ = DeleteObject(bitmap.into());
            captured
        })();
        let _ = DeleteDC(dst);
        let _ = ReleaseDC(None, src);
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_activation_skips_native_frame_paint() {
        use windows::Win32::UI::WindowsAndMessaging::{
            WM_ACTIVATE, WM_NCPAINT, WM_PAINT, WM_SETFOCUS,
        };
        for param in [LPARAM(0), LPARAM(0x1234), LPARAM(-1)] {
            assert_eq!(overlay_lparam(WM_NCACTIVATE, param), LPARAM(-1));
            for msg in [WM_ACTIVATE, WM_SETFOCUS, WM_NCPAINT, WM_PAINT, WM_NCDESTROY] {
                assert_eq!(overlay_lparam(msg, param), param);
            }
        }
    }
    #[test]
    fn advisor_has_no_native_caption_even_with_a_wide_menu_region() {
        use windows::Win32::UI::WindowsAndMessaging::{
            WS_CLIPSIBLINGS, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_VISIBLE,
        };
        let ex = (WS_EX_TOOLWINDOW | WS_EX_TOPMOST).0;
        for flags in [WS_CLIPSIBLINGS, WS_CLIPSIBLINGS | WS_VISIBLE] {
            let result = overlay_styles((flags | WS_OVERLAPPEDWINDOW).0, ex | WS_EX_WINDOWEDGE.0);
            assert_eq!(result, ((flags | WS_POPUP).0, ex));
            assert_eq!(overlay_styles(result.0, result.1), result);
        }
    }

    #[test]
    fn excludes_taskbar_and_any_inset_from_physical_edges() {
        let screen = [-1920, 0, -200, 880];
        for (i, side) in [ABE_LEFT, ABE_RIGHT, ABE_TOP, ABE_BOTTOM]
            .into_iter()
            .enumerate()
        {
            let mut work = screen;
            work[i] += if i % 2 == 0 { 48 } else { -48 };
            assert_eq!(blocked_edges(screen, work, None), [i]);
            assert_eq!(blocked_edges(screen, screen, Some(side)), [i]);
            assert_eq!(blocked_edges(screen, work, Some(side)), [i]);
        }
        assert_eq!(
            blocked_edges(screen, [-1880, 0, -200, 880], Some(ABE_BOTTOM)),
            [0, 3]
        );
        assert!(blocked_edges(screen, screen, None).is_empty());
    }

    #[test]
    fn bounds_capture_to_work_area() {
        assert_eq!(
            selection([2, 3, 1920, 1080], 1920, 1080).unwrap(),
            (2, 3, 1918, 1077)
        );
        for area in [
            [-1, 0, 10, 10],
            [0, 0, 0, 1],
            [0, 0, 1921, 1080],
            [1, 15, 5, 12],
        ] {
            assert!(selection(area, 1920, 1080).is_err());
        }
        assert!(selection([0, 0, 5000, 4000], 5000, 4000).is_err());
    }
}
