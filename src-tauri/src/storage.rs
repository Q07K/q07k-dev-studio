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
    if let Err(error) = fs::rename(path, folder.join(name)) {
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
            notes.push(Document {
                name,
                text,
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

pub fn run() {
    use crate::{integrations::*, publishing::*};
    tauri::Builder::default()
        .manage(Chats::default())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let root = app.path().app_local_data_dir()?.join("workspace");
            fs::create_dir_all(&root)?;
            app.manage(Storage(root, Mutex::new(())));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            read_library,
            save_document,
            delete_draft,
            save_recovery,
            open_folder,
            connections,
            choose_connection,
            check_codex,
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
        assert!(versions.iter().any(|text| text == "최종 수정"));
        assert!(versions.iter().any(|text| text == "복원 후 수정"));
        assert_eq!(fs::read_to_string(root.join(other)).unwrap(), "다른 원고");
        assert_eq!(
            fs::read_to_string(root.join("studio.json")).unwrap(),
            "기록"
        );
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
        assert_eq!(lib.notes[0].name, "노트/a.md");
        assert_eq!(fs::read_to_string(path.join("a.md")).unwrap(), text);
    }
}
