use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tempfile::NamedTempFile;
use uuid::Uuid;
use walkdir::WalkDir;

type Result<T> = std::result::Result<T, String>;
pub(crate) struct Storage(pub PathBuf, pub Mutex<()>);

#[derive(Serialize)]
struct Document {
    name: String,
    text: String,
    revision: String,
}
#[derive(Serialize)]
struct Library {
    folder: PathBuf,
    notes: Vec<Document>,
    skipped: usize,
}
#[derive(Serialize)]
struct Workspace {
    path: PathBuf,
    documents: Vec<Document>,
    library: Library,
}

pub(crate) fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
pub(crate) fn message(error: impl std::fmt::Display) -> String {
    error.to_string()
}

pub(crate) fn atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut temp =
        NamedTempFile::new_in(path.parent().ok_or("저장 위치가 없습니다.")?).map_err(message)?;
    temp.write_all(bytes).map_err(message)?;
    temp.as_file().sync_all().map_err(message)?;
    temp.persist(path).map_err(message)?;
    Ok(())
}

fn draft_name(name: &str) -> bool {
    name.strip_suffix(".md")
        .is_some_and(|stem| Uuid::parse_str(stem).is_ok_and(|id| id.to_string() == stem))
}

fn allowed(name: &str) -> bool {
    name == "studio.json" || draft_name(name)
}

fn save(root: &Path, name: &str, revision: Option<&str>, text: &str) -> Result<String> {
    if !allowed(name) {
        return Err("잘못된 파일 이름입니다.".into());
    }
    let path = root.join(name);
    let old = match fs::read(&path) {
        Ok(raw) => Some(raw),
        Err(e) if e.kind() == io::ErrorKind::NotFound => None,
        Err(e) => return Err(message(e)),
    };
    if old.as_ref().map(|b| hash(b)).as_deref() != revision {
        return Err("다른 곳에서 파일이 변경됐습니다. 복구 사본으로 보관할 수 있습니다.".into());
    }
    if let Some(bytes) = old {
        let backup = root.join("previous");
        fs::create_dir_all(&backup).map_err(message)?;
        // Keep the last pre-topic journal beyond the normal rotating backup.
        if name == "studio.json" && text.contains("\"topics\"") {
            let snapshot = backup.join("studio-before-topics.json");
            if !snapshot.try_exists().map_err(message)?
                && serde_json::from_str::<serde_json::Value>(text)
                    .is_ok_and(|j| j["topics"].is_array())
            {
                atomic(&snapshot, &bytes)?;
            }
        }
        atomic(&backup.join(name), &bytes)?;
    }
    atomic(&path, text.as_bytes())?;
    Ok(hash(text.as_bytes()))
}

#[tauri::command]
fn save_document(
    storage: State<'_, Storage>,
    name: String,
    revision: Option<String>,
    text: String,
) -> Result<String> {
    let _guard = storage.1.lock().map_err(message)?;
    save(&storage.0, &name, revision.as_deref(), &text)
}

fn move_to_trash(root: &Path, name: &str, revision: &str) -> Result<()> {
    if !draft_name(name) {
        return Err("삭제할 원고를 확인하세요.".into());
    }
    let path = root.join(name);
    if !path.symlink_metadata().map_err(message)?.is_file() {
        return Err("일반 원고 파일만 삭제할 수 있습니다.".into());
    }
    if hash(&fs::read(&path).map_err(message)?) != revision {
        return Err("다른 곳에서 원고가 변경됐습니다. 앱을 다시 열어 내용을 확인해 주세요.".into());
    }
    let trash = root.join("trash");
    fs::create_dir_all(&trash).map_err(message)?;
    // Keep the original filename even if a restored draft is deleted again.
    let folder = trash.join(Uuid::new_v4().to_string());
    fs::create_dir(&folder).map_err(message)?;
    let stamp = folder.join("deleted-at");
    if let Err(error) = fs::write(&stamp, chrono::Utc::now().timestamp_millis().to_string()) {
        let _ = fs::remove_dir(folder);
        return Err(message(error));
    }
    if let Err(error) = fs::rename(path, folder.join(name)) {
        let _ = fs::remove_file(stamp);
        let _ = fs::remove_dir(folder);
        return Err(message(error));
    }
    Ok(())
}

#[tauri::command]
fn delete_draft(storage: State<'_, Storage>, name: String, revision: String) -> Result<()> {
    let _guard = storage.1.lock().map_err(message)?;
    move_to_trash(&storage.0, &name, &revision)
}

#[derive(Serialize)]
struct TrashEntry {
    folder: String,
    name: String,
    deleted: Option<i64>,
    header: Option<String>,
}

// Read only Studio's UUID folders and Markdown front matter on demand.
fn trash_entries(root: &Path) -> Result<Vec<TrashEntry>> {
    use std::io::{BufRead, Read};
    let trash = root.join("trash");
    if !trash.try_exists().map_err(message)? {
        return Ok(vec![]);
    }
    if !trash.symlink_metadata().map_err(message)?.is_dir() {
        return Err("휴지통 폴더를 확인해 주세요.".into());
    }
    let mut entries = vec![];
    for item in fs::read_dir(trash).map_err(message)? {
        let item = item.map_err(message)?;
        let folder = item.file_name().to_string_lossy().into_owned();
        if !item.file_type().map_err(message)?.is_dir() || Uuid::parse_str(&folder).is_err() {
            continue;
        }
        let stamp = item.path().join("deleted-at");
        let deleted = stamp
            .symlink_metadata()
            .ok()
            .filter(|m| m.is_file() && m.len() <= 20)
            .and_then(|_| fs::read_to_string(stamp).ok()?.parse::<i64>().ok());
        for file in fs::read_dir(item.path()).map_err(message)? {
            let file = file.map_err(message)?;
            let name = file.file_name().to_string_lossy().into_owned();
            if !draft_name(&name) || !file.file_type().map_err(message)?.is_file() {
                continue;
            }
            let header = fs::File::open(file.path()).ok().and_then(|f| {
                let mut lines = io::BufReader::new(f.take(256 * 1024)).lines();
                if lines
                    .next()?
                    .ok()?
                    .trim_start_matches('\u{feff}')
                    .trim_end()
                    != "---"
                {
                    return None;
                }
                let mut text = String::from("---\n");
                for line in lines {
                    let line = line.ok()?;
                    text.push_str(&line);
                    text.push('\n');
                    if line.trim_end() == "---" {
                        return Some(text);
                    }
                }
                None
            });
            entries.push(TrashEntry {
                folder: folder.clone(),
                name,
                deleted,
                header,
            });
        }
    }
    Ok(entries)
}

#[tauri::command]
fn list_trash(storage: State<'_, Storage>) -> Result<Vec<TrashEntry>> {
    let _guard = storage.1.lock().map_err(message)?;
    trash_entries(&storage.0)
}

fn recover(root: &Path, files: std::collections::BTreeMap<String, String>) -> Result<()> {
    if files.is_empty() || files.keys().any(|name| !allowed(name)) {
        return Err("복구할 파일을 확인하세요.".into());
    }
    let folder = root.join("recovery").join(Uuid::new_v4().to_string());
    fs::create_dir_all(&folder).map_err(message)?;
    for (name, text) in files {
        atomic(&folder.join(name), text.as_bytes())?;
    }
    Ok(())
}

#[tauri::command]
fn save_recovery(
    storage: State<'_, Storage>,
    files: std::collections::BTreeMap<String, String>,
) -> Result<()> {
    let _guard = storage.1.lock().map_err(message)?;
    recover(&storage.0, files)
}

// Project-specific examples, file names and links stay outside the webview.
fn keyword_card(text: &str) -> Option<String> {
    let normalized = text.trim_start_matches('\u{feff}').replace("\r\n", "\n");
    let (meta, body) = normalized.strip_prefix("---\n")?.split_once("\n---")?;
    let heading = body
        .lines()
        .find_map(|s| s.strip_prefix("# "))
        .unwrap_or("");
    let mut card = String::from("---\n");
    let mut list = false;
    for line in meta.lines() {
        let key = line.split_once(':').map(|(k, _)| k.trim());
        if list && line.trim_start().starts_with("- ") {
            card.push_str(line);
            card.push('\n');
            continue;
        }
        list = matches!(key, Some("tags" | "keywords"));
        if list || matches!(key, Some("type" | "status" | "created" | "meaning")) {
            card.push_str(line);
            card.push('\n');
        }
    }
    let concepts = [
        "FastAPI",
        "Python",
        "Rust",
        "React",
        "JavaScript",
        "TypeScript",
        "GitHub",
        "Git",
        "API",
        "AWS",
        "Docker",
        "Redis",
        "PostgreSQL",
        "SQL",
        "MSA",
        "RAG",
        "LLM",
        "GPU",
        "CPU",
        "DB",
        "HTTP",
        "SSR",
        "CSR",
        "GIL",
        "AI",
        "프롬프트",
        "임베딩",
        "벡터",
        "내적",
        "검색",
        "캐시",
        "타임아웃",
        "작업 큐",
        "워커",
        "배포",
        "로깅",
        "로그",
        "동시성",
        "비동기",
        "스레드",
        "프로세스",
        "메모리",
        "네트워크",
        "모델",
        "추론",
        "데이터베이스",
        "트랜잭션",
        "인증",
        "테스트",
        "마크다운",
    ];
    let mut found = Vec::new();
    let mut rest = heading.to_lowercase();
    let mut context = Vec::new();
    for concept in concepts {
        let term = concept.to_lowercase();
        let matches = if term.is_ascii() {
            rest.split(|c: char| !c.is_ascii_alphanumeric())
                .any(|w| w == term)
        } else {
            rest.contains(&term)
        };
        if matches {
            found.push(concept);
            rest = rest.replace(&term, " ");
        }
    }
    // Only controlled vocabulary is inferred. Never copy a sentence from a case study.
    if !meta.lines().any(|l| l.starts_with("meaning:")) {
        for (trigger, topic) in [
            ("타임아웃", "요청 시간 초과"),
            ("유실", "작업 유실"),
            ("재배포", "재배포 시 처리"),
            ("중복", "중복 처리"),
            ("공유", "자원 공유"),
            ("분리", "역할 분리"),
            ("나누기", "역할 분리"),
            ("무효화", "캐시 무효화"),
            ("추적", "흐름 추적"),
            ("병목", "병목 원인"),
            ("재시도", "재시도 조건"),
            ("오류", "오류 처리"),
            ("정확도", "정확도 평가"),
            ("지연", "지연 시간"),
            ("비교", "대안 비교"),
            ("차이", "차이점"),
            ("동시", "동시 처리"),
            ("성능", "성능 개선"),
            ("복구", "복구 방법"),
            ("연결", "연결 방식"),
        ] {
            if body.contains(trigger) && !context.contains(&topic) {
                context.push(topic);
            }
            if context.len() == 3 {
                break;
            }
        }
        if !context.is_empty() {
            card.push_str(&format!("meaning: 관련 쟁점 · {}\n", context.join(" · ")));
        }
    }
    card.push_str("---\n# ");
    card.push_str(&if found.is_empty() {
        "학습 키워드".to_string()
    } else {
        found.join(" · ")
    });
    Some(card)
}

fn scan(folder: PathBuf) -> Library {
    let mut notes = Vec::new();
    let mut skipped = 0;
    let mut remaining = 64 * 1024 * 1024;
    if folder.is_dir() {
        for entry in WalkDir::new(&folder)
            .follow_links(false)
            .into_iter()
            .filter_entry(|e| e.depth() == 0 || !e.file_name().to_string_lossy().starts_with('.'))
        {
            let Ok(file) = entry else {
                skipped += 1;
                continue;
            };
            let path = file.path();
            if !file.file_type().is_file()
                || !path
                    .extension()
                    .is_some_and(|v| v.eq_ignore_ascii_case("md"))
            {
                continue;
            }
            if fs::metadata(path).map_or(true, |info| info.len() > remaining.min(2 * 1024 * 1024)) {
                skipped += 1;
                continue;
            }
            let Ok(text) = fs::read_to_string(path) else {
                skipped += 1;
                continue;
            };
            if !text.trim_start_matches('\u{feff}').starts_with("---") {
                continue;
            }
            remaining = remaining.saturating_sub(text.len() as u64);
            let name = path
                .strip_prefix(&folder)
                .unwrap()
                .to_string_lossy()
                .replace('\\', "/");
            let Some(card) = keyword_card(&text) else {
                skipped += 1;
                continue;
            };
            notes.push(Document {
                name: hash(name.as_bytes()),
                text: card,
                revision: String::new(),
            });
        }
    }
    Library {
        folder,
        notes,
        skipped,
    }
}

fn resolve(app: &AppHandle, root: &Path) -> Result<PathBuf> {
    let config = root.join("library.json");
    if config.exists() {
        serde_json::from_slice(&fs::read(config).map_err(message)?).map_err(message)
    } else {
        Ok(app
            .path()
            .home_dir()
            .map_err(message)?
            .join("siloroot-home")
            .join("study"))
    }
}

#[tauri::command]
async fn load_workspace(app: AppHandle, storage: State<'_, Storage>) -> Result<Workspace> {
    let root = &storage.0;
    let mut documents = vec![];
    for entry in fs::read_dir(root).map_err(message)? {
        let file = entry.map_err(message)?;
        let name = file.file_name().to_string_lossy().into_owned();
        if allowed(&name) && file.file_type().map_err(message)?.is_file() {
            let text = fs::read_to_string(file.path()).map_err(message)?;
            documents.push(Document {
                name,
                revision: hash(text.as_bytes()),
                text,
            });
        }
    }
    Ok(Workspace {
        path: root.clone(),
        documents,
        library: scan(resolve(&app, root)?),
    })
}

#[tauri::command]
async fn read_library(
    app: AppHandle,
    storage: State<'_, Storage>,
    pick: bool,
) -> Result<Option<Library>> {
    let root = &storage.0;
    if !pick {
        return Ok(Some(scan(resolve(&app, root)?)));
    }
    let Some(selection) = app
        .dialog()
        .file()
        .set_title("SiloRoot 공부 폴더 선택")
        .blocking_pick_folder()
    else {
        return Ok(None);
    };
    let dir = selection.into_path().map_err(message)?;
    let folder = if dir.join("study").is_dir() {
        dir.join("study")
    } else {
        dir
    };
    if !folder.is_dir()
        || folder
            .canonicalize()
            .map_err(message)?
            .starts_with(root.canonicalize().map_err(message)?)
    {
        return Err("원고 저장소와 다른 공부 폴더를 선택하세요.".into());
    }
    let library = scan(folder);
    if library.notes.is_empty() {
        return Err("공부 노트가 있는 폴더를 선택하세요. 기존 연결은 유지됩니다.".into());
    }
    atomic(
        &root.join("library.json"),
        &serde_json::to_vec(&library.folder).map_err(message)?,
    )?;
    Ok(Some(library))
}

#[tauri::command]
fn open_folder(storage: State<'_, Storage>) -> Result<()> {
    #[cfg(windows)]
    let program = "explorer.exe";
    #[cfg(target_os = "macos")]
    let program = "open";
    #[cfg(target_os = "linux")]
    let program = "xdg-open";
    std::process::Command::new(program)
        .arg(&storage.0)
        .spawn()
        .map_err(message)?;
    Ok(())
}

fn source_url(url: &tauri::Url) -> bool {
    url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && url
            .domain()
            .is_some_and(|d| d.contains('.') && !d.trim_end_matches('.').ends_with(".localhost"))
}

#[tauri::command]
async fn open_source(app: AppHandle, url: String) -> Result<String> {
    let url = tauri::Url::parse(&url).map_err(message)?;
    if !source_url(&url) {
        return Err("공개 HTTPS 문서 주소를 확인하세요.".into());
    }
    let title = format!("Studio · 참고 자료 — {}", url.domain().unwrap());
    let label = format!("reader-{}", Uuid::new_v4());
    tauri::WebviewWindowBuilder::new(&app, label.clone(), tauri::WebviewUrl::External(url))
        .title(title)
        .inner_size(780., 810.)
        .incognito(true)
        .on_navigation(source_url)
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .build()
        .map_err(message)?;
    Ok(label)
}
#[tauri::command]
async fn source_location(app: AppHandle, label: String) -> Result<String> {
    let reader = app
        .get_webview_window(&label)
        .filter(|_| label.starts_with("reader-"))
        .ok_or("열려 있는 자료 창을 찾지 못했습니다.")?;
    let url = reader.url().map_err(message)?;
    if !source_url(&url) {
        return Err("원문 주소를 확인하세요.".into());
    }
    Ok(url.to_string())
}

pub fn run() {
    use crate::{integrations::*, publishing::*};
    #[cfg(windows)]
    use crate::desktop::*;
    tauri::Builder::default()
        .manage(Chats::default())
        .manage(crate::advisor::Standby::default())
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                #[cfg(windows)]
                tauri::WindowEvent::CloseRequested { .. } => crate::window_placement::save(window),
                tauri::WindowEvent::Destroyed => {
                    window.state::<crate::advisor::Standby>().clear();
                    #[cfg(windows)]
                    window.app_handle().exit(0);
                }
                _ => {}
            }
        })
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data = app.path().app_local_data_dir()?;
            let root = data.join("workspace");
            fs::create_dir_all(&root)?;
            app.manage(Storage(root, Mutex::new(())));
            // Building the Advisor webview can dispatch load_workspace from the main window.
            #[cfg(windows)]
            setup_desktop(app)?;
            if let Some(window) = app.get_webview_window("main") {
                #[cfg(windows)]
                crate::window_placement::restore(&window, &data);
                window.show()?;
            }
            Ok(())
        })
        .invoke_handler({
            fn from_main(
                handler: impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync + 'static,
            ) -> impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync + 'static
            {
                move |invoke| {
                    #[cfg(windows)]
                    if invoke.message.webview().label() == "advisor" {
                        return matches!(invoke.message.command(), "advisor_shape" | "advisor_capture" | "advisor_focus" | "advisor_edges")
                            && handler(invoke);
                    }
                    invoke.message.webview().label() == "main" && handler(invoke)
                }
            }
            from_main(tauri::generate_handler![
                #[cfg(windows)]
                advisor_shape,
                #[cfg(windows)]
                advisor_edges,
                #[cfg(windows)]
                advisor_capture,
                #[cfg(windows)]
                advisor_focus,
                #[cfg(windows)]
                studio_visibility,
                open_source,
                source_location,
                load_workspace,
                read_library,
                save_document,
                delete_draft,
                list_trash,
                save_recovery,
                open_folder,
                connections,
                choose_connection,
                check_codex,
                codex_limits,
                prepare_chat,
                discard_chat_session,
                ask_codex,
                stop_chat,
                generate_art,
                import_art,
                load_art,
                check_blog,
                request_workflow,
                enable_pages,
                review_post,
                publish_post,
                deployment_status
            ])
        })
        .run(tauri::generate_context!())
        .expect("Q07K.dev Studio 실행 실패");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn guard_and_recover() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path();
        for bad in ["../x.md", "C:/notes.md", "library.json", "abc.md"] {
            assert!(save(root, bad, None, "x").is_err());
        }
        let file = format!("{}.md", Uuid::new_v4());
        let rev = save(root, &file, None, "이전").unwrap();
        assert!(save(root, &file, None, "충돌").is_err());
        save(root, &file, Some(&rev), "수정").unwrap();
        assert!(save(root, &file, Some(&rev), "오래된 버전").is_err());
        assert_eq!(
            fs::read_to_string(root.join("previous").join(&file)).unwrap(),
            "이전"
        );
        assert_eq!(fs::read_to_string(root.join(&file)).unwrap(), "수정");
    }
    #[test]
    fn keeps_original_journal_when_topic_edits_rotate_the_previous_copy() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let old = r#"{"studies":{"a":{"goal":"보존"}}}"#;
        let one = r#"{"topics":[{"title":"하나"}]}"#;
        let rev = save(root, "studio.json", None, old).unwrap();
        let rev = save(root, "studio.json", Some(&rev), one).unwrap();
        save(root, "studio.json", Some(&rev), r#"{"topics":[]}"#).unwrap();
        let backup = root.join("previous");
        assert_eq!(
            fs::read_to_string(backup.join("studio-before-topics.json")).unwrap(),
            old
        );
        assert_eq!(fs::read_to_string(backup.join("studio.json")).unwrap(), one);
    }
    #[test]
    fn delete_only_moves_the_confirmed_draft_and_keeps_restored_versions() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let file = format!("{}.md", Uuid::new_v4());
        let other = format!("{}.md", Uuid::new_v4());
        let revision = save(root, &file, None, "원고").unwrap();
        save(root, &other, None, "다른 원고").unwrap();
        let journal = save(root, "studio.json", None, "기록").unwrap();
        for bad in ["studio.json", "library.json", "../x.md", "notes.md"] {
            assert!(move_to_trash(root, bad, &journal).is_err());
        }
        let latest = save(root, &file, Some(&revision), "최종 수정").unwrap();
        assert!(move_to_trash(root, &file, &revision).is_err());
        assert!(!root.join("trash").exists());
        move_to_trash(root, &file, &latest).unwrap();
        assert!(!root.join(&file).exists());
        assert!(move_to_trash(root, &file, &latest).is_err());
        assert!(save(root, &file, Some(&latest), "늦은 저장").is_err());
        let restored = save(root, &file, None, "복원 후 수정").unwrap();
        move_to_trash(root, &file, &restored).unwrap();
        let versions: Vec<_> = fs::read_dir(root.join("trash"))
            .unwrap()
            .map(|entry| fs::read_to_string(entry.unwrap().path().join(&file)).unwrap())
            .collect();
        assert_eq!(versions.len(), 2);
        let deleted = trash_entries(root).unwrap();
        assert_eq!(deleted.len(), 2);
        assert!(deleted.iter().all(|e| e.deleted.unwrap() > 0));
        assert!(versions.iter().any(|text| text == "최종 수정"));
        assert!(versions.iter().any(|text| text == "복원 후 수정"));
        assert_eq!(fs::read_to_string(root.join(other)).unwrap(), "다른 원고");
        assert_eq!(
            fs::read_to_string(root.join("studio.json")).unwrap(),
            "기록"
        );
    }
    #[test]
    fn old_trash_has_no_invented_date_and_excludes_markdown_body() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        assert!(trash_entries(root).unwrap().is_empty());
        let folder = root.join("trash").join(Uuid::new_v4().to_string());
        fs::create_dir_all(&folder).unwrap();
        let file = format!("{}.md", Uuid::new_v4());
        fs::write(
            folder.join(&file),
            "---\r\ntitle: old\r\n---\r\nprivate body",
        )
        .unwrap();
        fs::write(folder.join("other.md"), "not a draft").unwrap();
        let entries = trash_entries(root).unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].name, file);
        assert_eq!(entries[0].deleted, None);
        assert_eq!(entries[0].header.as_deref(), Some("---\ntitle: old\n---\n"));
    }

    #[test]
    fn recovery_never_replaces_a_modified_file() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        save(root, "studio.json", None, "existing").unwrap();
        recover(
            root,
            [("studio.json".to_owned(), "updated".to_owned())].into(),
        )
        .unwrap();
        let recovered = fs::read_dir(root.join("recovery"))
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path()
            .join("studio.json");
        assert_eq!(fs::read_to_string(recovered).unwrap(), "updated");
        assert_eq!(
            fs::read_to_string(root.join("studio.json")).unwrap(),
            "existing"
        );
        assert!(recover(
            root,
            [("../bad.md".to_owned(), "ignored".to_owned())].into()
        )
        .is_err());
    }
    #[test]
    fn source_window_limits_navigation() {
        for url in [
            "file:///C:/file.txt",
            "http://example.org",
            "https://tauri.localhost",
            "https://user:pass@example.org",
            "https://127.0.0.1",
        ] {
            assert!(!source_url(&tauri::Url::parse(url).unwrap()));
        }
        assert!(source_url(
            &tauri::Url::parse("https://example.org/docs").unwrap()
        ));
    }

    #[test]
    fn read_only_library() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("노트");
        fs::create_dir(&path).unwrap();
        let text = "\u{feff}---\ntype: study\n---\n# 노트";
        fs::write(path.join("a.md"), text).unwrap();
        fs::write(path.join("b.txt"), text).unwrap();
        fs::write(path.join("c.md"), "plain").unwrap();
        let lib = scan(tmp.path().to_owned());
        assert_eq!(lib.notes.len(), 1);
        assert!(!lib.notes[0].name.contains("노트"));
        let card=keyword_card("---\ntype: study\ntags: [백엔드]\nrelated: [private.md]\n---\n# 내부고객 API 작업 큐\n비공개 사례").unwrap();
        assert!(card.contains("API · 작업 큐") && card.contains("백엔드"));
        for private in ["내부고객", "비공개", "private.md"] {
            assert!(!card.contains(private));
        }
        assert_eq!(fs::read_to_string(path.join("a.md")).unwrap(), text);
    }
}
