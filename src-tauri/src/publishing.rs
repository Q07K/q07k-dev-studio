use crate::integrations::{read_art, run, settings, Result};
use crate::storage::{hash, message, Storage};
use base64::{engine::general_purpose::STANDARD, Engine};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::{Path, PathBuf},
};
use tauri::State;
mod reading;
use reading::Reading;

const REPO: &str = "Q07K/q07k-dev-blog";
const WORKFLOW: &str = ".github/workflows/pages.yml";
// First publication to the README-only repository. No directory traversal or git add.
const SITE: &[&str] = &[
    WORKFLOW,
    "eleventy.config.js",
    "icons.js",
    "package.json",
    "package-lock.json",
    "test/blog.test.js",
    "src/404.njk",
    "src/about.njk",
    "src/feed.njk",
    "src/index.njk",
    "src/llms.njk",
    "src/sitemap.njk",
    "src/tags.njk",
    "src/posts/posts.json",
    "src/_data/site.js",
    "src/_includes/article.njk",
    "src/_includes/base.njk",
    "src/_includes/icons.njk",
    "src/_includes/taglinks.njk",
    "src/assets/avatar.png",
    "src/assets/blog.js",
    "src/assets/analytics.js",
    "src/assets/cover.webp",
    "src/assets/folder.webp",
    "src/assets/profile.webp",
    "src/assets/style.css",
];

fn check_remote(text: &str) -> Result<()> {
    let mut directions = BTreeSet::new();
    for line in text.lines() {
        let parts: Vec<_> = line.split_whitespace().collect();
        if parts.len() != 3
            || parts[0] != "origin"
            || !["(fetch)", "(push)"].contains(&parts[2])
            || ![
                "git@github.com:",
                "git@github.com-q07k:",
                "https://github.com/",
                "ssh://git@github.com/",
            ]
            .iter()
            .any(|prefix| {
                parts[1].strip_suffix(".git").unwrap_or(parts[1]) == format!("{prefix}{REPO}")
            })
        {
            return Err("Q07K/q07k-dev-blog 전용 저장소만 연결할 수 있습니다.".into());
        }
        directions.insert(parts[2]);
    }
    if directions.len() != 2 {
        return Err("Blog의 origin 주소를 확인하세요.".into());
    }
    Ok(())
}

pub fn verify_repo(path: &Path) -> Result<()> {
    if !path.join(".git").exists() {
        return Err("q07k-dev-blog 저장소 최상위 폴더를 선택하세요.".into());
    }
    check_remote(&run(
        path,
        Path::new("git.exe"),
        &["remote", "-v"],
        None,
        10,
    )?)
}

struct Github {
    dir: PathBuf,
    exe: PathBuf,
}
impl Github {
    fn connect(root: &Path) -> Result<Self> {
        let cfg = settings(root)?;
        let dir = cfg
            .blog
            .ok_or("설정 → GitHub CLI에서 Blog 폴더를 선택하세요.")?;
        let gh = Self {
            dir,
            exe: cfg.gh.unwrap_or_else(|| "gh.exe".into()),
        };
        gh.verify()?;
        Ok(gh)
    }
    fn verify(&self) -> Result<()> {
        verify_repo(&self.dir)?;
        let login = run(
            &self.dir,
            &self.exe,
            &["api", "--hostname", "github.com", "user", "--jq", ".login"],
            None,
            30,
        )?;
        if login != "Q07K" {
            return Err("개인 계정 Q07K 인증이 필요합니다. 계정 전환 없이 중단했습니다.".into());
        }
        Ok(())
    }
    fn api(&self, endpoint: &str, write: Option<(&str, Value)>) -> Result<Value> {
        let mut args = vec!["api", "--hostname", "github.com", endpoint];
        let mut payload = None;
        if let Some((method, body)) = write {
            self.verify()?;
            args.extend(["--method", method, "--input", "-"]);
            payload = Some(serde_json::to_vec(&body).map_err(message)?);
        }
        let output = run(&self.dir, &self.exe, &args, payload.as_deref(), 90)?;
        if output.is_empty() {
            Ok(Value::Null)
        } else {
            serde_json::from_str(&output).map_err(message)
        }
    }
    fn read(&self, suffix: &str) -> Result<Value> {
        self.api(&format!("repos/{REPO}{suffix}"), None)
    }
    fn workflow_scope(&self) -> Result<Option<bool>> {
        let headers = run(
            &self.dir,
            &self.exe,
            &[
                "api",
                "--hostname",
                "github.com",
                "user",
                "--include",
                "--silent",
            ],
            None,
            30,
        )?;
        Ok(headers
            .lines()
            .filter_map(|line| line.split_once(':'))
            .find(|(header, _)| header.eq_ignore_ascii_case("x-oauth-scopes"))
            .map(|(_, scopes)| scopes.split(',').any(|s| s.trim() == "workflow")))
    }
    fn pages(&self) -> Result<String> {
        let repo = self.read("")?;
        if repo["full_name"] != REPO || repo["default_branch"] != "main" {
            return Err("대상 저장소 또는 기본 브랜치가 다릅니다.".into());
        }
        if repo["has_pages"] == false {
            return Ok("off".into());
        }
        Ok(if self.read("/pages")?["build_type"] == "workflow" {
            "workflow"
        } else {
            "legacy"
        }
        .into())
    }
    fn tree(&self) -> Result<(String, BTreeSet<String>)> {
        let head = self.read("/git/ref/heads/main")?["object"]["sha"]
            .as_str()
            .ok_or("main 조회 실패")?
            .to_string();
        let tree = self.read(&format!("/git/trees/{head}?recursive=1"))?;
        if tree["truncated"] != false {
            return Err("전체 파일 목록을 확인할 수 없습니다.".into());
        }
        let files = tree["tree"]
            .as_array()
            .ok_or("파일 목록 조회 실패")?
            .iter()
            .filter_map(|f| f["path"].as_str().map(str::to_owned))
            .collect();
        Ok((head, files))
    }
}

#[derive(Serialize)]
pub struct BlogStatus {
    version: String,
    pages: String,
    initial: bool,
    workflow: Option<bool>,
}
#[tauri::command]
pub async fn check_blog(storage: State<'_, Storage>) -> Result<BlogStatus> {
    let gh = Github::connect(&storage.0)?;
    let version = run(&gh.dir, &gh.exe, &["--version"], None, 10)?
        .lines()
        .next()
        .unwrap_or("gh")
        .to_string();
    let pages = gh.pages()?;
    let (_, files) = gh.tree()?;
    Ok(BlogStatus {
        version,
        pages,
        initial: bootstrap(&files)?,
        workflow: gh.workflow_scope()?,
    })
}

#[tauri::command]
pub async fn request_workflow(storage: State<'_, Storage>) -> Result<()> {
    let gh = Github::connect(&storage.0)?;
    if gh.workflow_scope()? != Some(false) || !bootstrap(&gh.tree()?.1)? {
        return Err("현재 저장소에 추가 권한을 요청할 필요가 없습니다.".into());
    }
    // The interactive console keeps the one-time code entirely outside Studio.
    let mut command = std::process::Command::new(&gh.exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x00000010);
    }
    gh.verify()?;
    let status = command
        .current_dir(&gh.dir)
        .env_remove("GH_PROMPT_DISABLED")
        .env_remove("GH_DEBUG")
        .args([
            "auth",
            "refresh",
            "--hostname",
            "github.com",
            "--scopes",
            "workflow",
        ])
        .status()
        .map_err(message)?;
    if !status.success() {
        return Err("GitHub 권한 요청을 완료하지 못했습니다. 기존 연결을 확인하세요.".into());
    }
    gh.verify()
}

#[tauri::command]
pub async fn enable_pages(storage: State<'_, Storage>) -> Result<()> {
    let gh = Github::connect(&storage.0)?;
    let state = gh.pages()?;
    if state != "workflow" {
        let method = if state == "off" { "POST" } else { "PUT" };
        gh.api(
            &format!("repos/{REPO}/pages"),
            Some((method, json!({"build_type":"workflow"}))),
        )?;
    }
    Ok(())
}

#[derive(Clone, Deserialize)]
pub struct Post {
    id: String,
    slug: String,
    title: String,
    description: String,
    topics: Vec<String>,
    body: String,
    thumbnail: Option<String>,
    reading: Option<Reading>,
}
type Files = BTreeMap<String, Vec<u8>>;

#[derive(Clone, Deserialize)]
pub struct Published {
    slug: String,
    sha: String,
}

// A move or removal must never publish private edits to the local draft.
#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Change {
    Create {
        post: Post,
    },
    Update {
        published: Published,
        post: Post,
    },
    Paths {
        published: Published,
        reading: Reading,
    },
    Move {
        published: Published,
        slug: String,
    },
    Remove {
        published: Published,
    },
}

fn post_path(slug: &str) -> Result<String> {
    if slug.len() > 90
        || !Regex::new("^[a-z0-9]+(-[a-z0-9]+)*$")
            .unwrap()
            .is_match(slug)
    {
        return Err("글 주소에 영문 소문자, 숫자와 단어 사이의 하이픈만 사용하세요.".into());
    }
    Ok(format!("src/posts/{slug}.md"))
}

fn public_files(root: &Path, post: &Post, date: &str) -> Result<(String, Files)> {
    let mut files = Files::new();
    let path = post_path(&post.slug)?;
    if post.title.trim().is_empty()
        || post.description.trim().is_empty()
        || post.body.trim().is_empty()
        || post.topics.is_empty()
        || post.topics.iter().any(|s| s.trim().is_empty())
    {
        return Err("제목, 요약, 본문, 태그를 모두 작성하세요.".into());
    }
    let local_path =
        Regex::new(r"(?i)file://|[a-z]:[\\/]Users[\\/]|/(?:Users|home)/[^/\s]+/|\.siloroot[\\/]")
            .unwrap();
    if [&post.title, &post.description, &post.body]
        .into_iter()
        .chain(post.topics.iter())
        .any(|v| local_path.is_match(v))
    {
        return Err("공개할 글에서 개인 폴더 경로를 지워 주세요.".into());
    }
    let mut markdown = format!(
        "---\ntitle: {}\ndescription: {}\ndate: {date}\ntopics: {}\n",
        json!(post.title.trim()),
        json!(post.description.trim()),
        json!(post.topics)
    );
    let mut names = BTreeSet::new();
    if let Some(name) = post.thumbnail.as_ref() {
        names.insert(name.as_str());
        markdown.push_str(&format!("image: {name}\n"));
    }
    let images = Regex::new(r"!\[[^\]\n]*\]\(/assets/(studio-[a-f0-9]{64}\.png)\)").unwrap();
    for m in images.captures_iter(&post.body) {
        names.insert(m.get(1).unwrap().as_str());
    }
    if images
        .replace_all(&post.body, "")
        .contains("/assets/studio-")
    {
        return Err(
            "본문 이미지 주소가 올바르지 않습니다. 이미지 도구에서 다시 삽입하세요.".into(),
        );
    }
    for name in names {
        files.insert(
            format!("src/assets/{name}"),
            read_art(root, &post.id, name)?,
        );
    }
    markdown.push_str("---\n");
    markdown.push_str(&post.body);
    files.insert(path, markdown.as_bytes().to_vec());
    Ok((markdown, files))
}

fn bootstrap(remote: &BTreeSet<String>) -> Result<bool> {
    if remote.len() == 1 && remote.contains("README.md") {
        return Ok(true);
    }
    if !SITE.iter().all(|file| remote.contains(*file)) {
        return Err("원격 Blog 구성이 불완전합니다. 사이트 파일과 pages.yml을 확인하세요.".into());
    }
    Ok(false)
}
fn add_site(dir: &Path, files: &mut Files) -> Result<()> {
    let base = dir.canonicalize().map_err(message)?;
    for name in SITE {
        let path = dir.join(name);
        if !path
            .canonicalize()
            .map_err(|_| format!("첫 발행 파일이 없습니다. {name}"))?
            .starts_with(&base)
            || !path.symlink_metadata().map_err(message)?.is_file()
        {
            return Err(format!("첫 발행 파일 경로를 확인하세요. {name}"));
        }
        files.insert(name.to_string(), fs::read(&path).map_err(message)?);
    }
    Ok(())
}
#[derive(Serialize)]
pub struct Review {
    reading: reading::Diff,
    markdown: String,
    files: Vec<String>,
    deleted: Vec<String>,
    initial: bool,
    token: String,
}

fn current_post(gh: &Github, head: &str, path: &str) -> Result<(String, String)> {
    // Pin both reads to the reviewed tree. Other posts can change independently.
    let latest = if path.starts_with("src/posts/") {
        let commits = gh.read(&format!("/commits?sha={head}&path={path}&per_page=1"))?;
        commits[0]["sha"]
            .as_str()
            .ok_or("글의 마지막 커밋을 찾지 못했습니다.")?
            .to_owned()
    } else {
        String::new()
    };
    let file = gh.read(&format!("/contents/{path}?ref={head}"))?;
    if file["type"] != "file" || file["encoding"] != "base64" {
        return Err("공개 원문을 읽을 수 없습니다. 파일 형식과 크기를 확인하세요.".into());
    }
    let encoded = file["content"].as_str().ok_or("공개 원문이 없습니다.")?;
    let bytes = STANDARD
        .decode(encoded.replace(['\r', '\n'], ""))
        .map_err(message)?;
    Ok((latest, String::from_utf8(bytes).map_err(message)?))
}

fn prepare(root: &Path, gh: &Github, change: &Change) -> Result<(Review, Value)> {
    if gh.pages()? != "workflow" {
        return Err("설정 → GitHub CLI에서 GitHub Pages를 먼저 설정하세요.".into());
    }
    let (head, remote) = gh.tree()?;
    if bootstrap(&remote)? && gh.workflow_scope()? == Some(false) {
        return Err("설정 → GitHub CLI에서 첫 배포에 필요한 workflow 권한을 승인하세요.".into());
    }
    plan(root, &gh.dir, change, &head, &remote, |path| {
        current_post(gh, &head, path)
    })
}

fn plan(
    root: &Path,
    dir: &Path,
    change: &Change,
    head: &str,
    remote: &BTreeSet<String>,
    read: impl Fn(&str) -> Result<(String, String)>,
) -> Result<(Review, Value)> {
    let initial = bootstrap(remote)?;
    let today = chrono::Local::now().date_naive();
    let new_path = |slug: &str| -> Result<String> {
        let path = post_path(slug)?;
        // Both names would generate posts/index.html instead of a post subdirectory.
        if matches!(slug, "index" | "posts") {
            return Err("index와 posts는 글 주소로 사용할 수 없습니다.".into());
        }
        if remote.contains(&path) || remote.contains(&format!("src/posts/{slug}")) {
            return Err("이미 사용 중인 글 주소입니다. 다른 주소를 입력하세요.".into());
        }
        Ok(path)
    };
    let existing = |published: &Published| -> Result<(String, String)> {
        let path = post_path(&published.slug)?;
        if !remote.contains(&path)
            || !Regex::new("^[0-9a-f]{40}$")
                .unwrap()
                .is_match(&published.sha)
        {
            return Err("발행 기록과 일치하는 글이 없습니다. 저장소를 확인하세요.".into());
        }
        let (latest, markdown) = read(&path)?;
        if latest != published.sha {
            return Err(
                "마지막 발행 이후 GitHub에서 이 글이 바뀌었습니다. 원문과 발행 기록을 확인하세요."
                    .into(),
            );
        }
        Ok((path, markdown))
    };
    let mut deleted = vec![];
    let (headline, markdown, mut files) = match change {
        Change::Create { post } => {
            new_path(&post.slug)?;
            let (md, mut files) = public_files(root, post, &today.to_string())?;
            if initial {
                add_site(dir, &mut files)?;
            }
            (format!("Publish {}", post.slug), md, files)
        }
        Change::Update { published, post } => {
            if published.slug != post.slug {
                return Err("주소 변경은 발행 관리에서 따로 진행하세요.".into());
            }
            let (path, original) = existing(published)?;
            let mut lines = original.lines();
            if lines.next() != Some("---") {
                return Err("공개 글의 머리말을 확인하세요.".into());
            }
            let date = lines
                .take_while(|line| *line != "---")
                .find_map(|line| line.strip_prefix("date: "))
                .and_then(|s| s.parse::<chrono::NaiveDate>().ok())
                .ok_or("기존 발행일을 확인할 수 없습니다.")?;
            if date > today {
                return Err("컴퓨터의 날짜가 발행일보다 이릅니다.".into());
            }
            let (md, mut files) = public_files(root, post, &date.to_string())?;
            let updated = md.replacen("\ntopics:", &format!("\nupdated: {today}\ntopics:"), 1);
            let previous = original
                .split_once("\n---\n")
                .and_then(|(header, _)| header.lines().find(|line| line.starts_with("updated: ")));
            let unchanged = previous.map_or_else(
                || original == md,
                |line| original.replacen(&format!("\n{line}\n"), "\n", 1) == md,
            );
            if unchanged {
                return Err("이미 공개한 내용과 같습니다.".into());
            }
            files.insert(path, updated.as_bytes().to_vec());
            (format!("Update {}", post.slug), updated, files)
        }
        Change::Paths { published, .. } => {
            let (_, md) = existing(published)?;
            (
                format!("Update reading paths for {}", published.slug),
                md,
                Files::new(),
            )
        }
        Change::Move { published, slug } => {
            let target = new_path(slug)?;
            let (path, md) = existing(published)?;
            deleted.push(path);
            let files = Files::from([(target, md.as_bytes().to_vec())]);
            (format!("Move {} to {slug}", published.slug), md, files)
        }
        Change::Remove { published } => {
            let (path, md) = existing(published)?;
            deleted.push(path);
            (format!("Unpublish {}", published.slug), md, Files::new())
        }
    };
    files.retain(|name, _| name.starts_with("src/posts/") || !remote.contains(name));
    let reading = reading::stage(change, dir, remote, &read, &mut files)?;
    if matches!(change, Change::Paths { .. }) && files.is_empty() {
        return Err("공개된 이어 읽기 연결과 같습니다. 두 글이 모두 발행되면 연결됩니다.".into());
    }
    if files.values().map(Vec::len).sum::<usize>() > 24 * 1024 * 1024 {
        return Err("첨부 파일을 포함해 24MB 이하로 줄여 주세요.".into());
    }
    let additions: Vec<_> = files
        .iter()
        .map(|(path, bytes)| json!({"path":path,"contents":STANDARD.encode(bytes)}))
        .collect();
    let request = json!({
        "query":"mutation Publish($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input:$input) { commit { oid } } }",
        "variables":{"input":{
            "branch":{"repositoryNameWithOwner":REPO,"branchName":"main"},
            "expectedHeadOid":head,"message":{"headline":headline},
            "fileChanges":{"additions":additions,
                "deletions":deleted.iter().map(|path|json!({"path":path})).collect::<Vec<_>>()}
        }}
    });
    let token = hash(&serde_json::to_vec(&request).map_err(message)?);
    Ok((
        Review {
            reading,
            markdown,
            files: files.into_keys().collect(),
            deleted,
            initial,
            token,
        },
        request,
    ))
}

#[tauri::command]
pub async fn review_post(storage: State<'_, Storage>, change: Change) -> Result<Review> {
    let root = &storage.0;
    let gh = Github::connect(root)?;
    Ok(prepare(root, &gh, &change)?.0)
}

#[tauri::command]
pub async fn publish_post(
    storage: State<'_, Storage>,
    change: Change,
    token: String,
) -> Result<String> {
    let root = &storage.0;
    let gh = Github::connect(root)?;
    let (review, request) = prepare(root, &gh, &change)?;
    if token != review.token {
        return Err("검토 이후 글이나 원격 파일이 바뀌었습니다. 다시 검토하세요.".into());
    }
    let result = gh.api("graphql", Some(("POST", request)))?;
    result["data"]["createCommitOnBranch"]["commit"]["oid"]
        .as_str()
        .map(str::to_owned)
        .ok_or("커밋 결과를 확인할 수 없습니다. GitHub에서 확인하세요.".into())
}

#[tauri::command]
pub async fn deployment_status(storage: State<'_, Storage>, sha: String) -> Result<String> {
    if !Regex::new("^[0-9a-f]{40}$").unwrap().is_match(&sha) {
        return Err("커밋 번호 오류".into());
    }
    let gh = Github::connect(&storage.0)?;
    let result = gh.read(&format!("/actions/workflows/pages.yml/runs?head_sha={sha}"))?;
    let run = &result["workflow_runs"][0];
    Ok(match (run["status"].as_str(), run["conclusion"].as_str()) {
        (Some("completed"), Some("success")) => "배포 완료".into(),
        (Some("completed"), _) => format!(
            "배포 실패 또는 취소 · {}",
            run["html_url"].as_str().unwrap_or("GitHub Actions 확인")
        ),
        (Some("in_progress"), _) => "빌드 및 배포 중".into(),
        _ => "GitHub Actions 대기 중".into(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample() -> Post {
        Post {
            id: uuid::Uuid::new_v4().to_string(),
            slug: "cache-keys".into(),
            title: "캐시 키는 어떻게 정할까?".into(),
            description: "언어에 따라 키를 나눕니다.".into(),
            topics: vec!["HTTP".into(), "캐시".into()],
            body: "## 요청 예시\n\n설명입니다.".into(),
            thumbnail: None,
            reading: None,
        }
    }
    #[test]
    fn require_personal_origin_in_both_directions() {
        let valid="origin\tgit@github.com-q07k:Q07K/q07k-dev-blog.git (fetch)\norigin\thttps://github.com/Q07K/q07k-dev-blog.git (push)";
        assert!(check_remote(valid).is_ok());
        for bad in [
            "",
            valid.lines().next().unwrap(),
            &valid.replacen("Q07K/", "company/", 1),
            &valid.replace(".com/", ".com.other/"),
            &valid.replace("dev-blog", "dev-blog-other"),
            &valid.replace(".git ", ".git.git "),
        ] {
            assert!(check_remote(bad).is_err(), "{bad}");
        }
    }
    #[test]
    fn review_bound_to_post_and_head_and_no_overwrites() {
        let tmp = tempfile::tempdir().unwrap();
        let mut remote: BTreeSet<_> = SITE.iter().map(|s| s.to_string()).collect();
        let mut post = sample();
        let make = |p: &Post, head: &str, files: &BTreeSet<String>| {
            plan(
                tmp.path(),
                tmp.path(),
                &Change::Create { post: p.clone() },
                head,
                files,
                |_| unreachable!(),
            )
        };
        let (review, request) = make(&post, "a", &remote).unwrap();
        assert_eq!(review.files, ["src/posts/cache-keys.md"]);
        assert_eq!(request["variables"]["input"]["expectedHeadOid"], "a");
        assert_eq!(review.token, make(&post, "a", &remote).unwrap().0.token);
        assert_ne!(review.token, make(&post, "b", &remote).unwrap().0.token);
        post.body.push('!');
        assert_ne!(review.token, make(&post, "a", &remote).unwrap().0.token);
        remote.insert(review.files[0].clone());
        assert!(make(&post, "a", &remote).is_err());
        assert!(bootstrap(&BTreeSet::from(["other.md".to_owned()])).is_err());
    }
    #[test]
    fn change_only_the_reviewed_post_and_preserve_the_public_version_on_move() {
        let tmp = tempfile::tempdir().unwrap();
        let mut remote: BTreeSet<_> = SITE.iter().map(|s| s.to_string()).collect();
        let old = "src/posts/cache-keys.md";
        remote.insert(old.into());
        remote.insert("src/posts/occupied.md".into());
        let mut post = sample();
        let published = Published {
            slug: post.slug.clone(),
            sha: "a".repeat(40),
        };
        let original = public_files(tmp.path(), &post, "2024-01-02").unwrap().0;
        let make = |change: &Change, head: &str| {
            plan(tmp.path(), tmp.path(), change, head, &remote, |path| {
                assert_eq!(path, old);
                Ok((published.sha.clone(), original.clone()))
            })
        };
        let update = |post: &Post| Change::Update {
            published: published.clone(),
            post: post.clone(),
        };
        assert!(make(&update(&post), "a").is_err());
        post.body.push_str("\n수정한 본문");
        let (review, request) = make(&update(&post), "a").unwrap();
        assert!(review.markdown.contains("date: 2024-01-02\nupdated: "));
        assert!(review.markdown.ends_with(&post.body));
        assert_eq!(review.files, [old]);
        let changes = &request["variables"]["input"]["fileChanges"];
        assert_eq!(changes["deletions"], json!([]));
        assert_eq!(
            changes["additions"][0]["contents"],
            STANDARD.encode(&review.markdown)
        );
        post.slug = "other".into();
        assert!(make(&update(&post), "a").is_err());
        let moving = |slug: &str| Change::Move {
            published: published.clone(),
            slug: slug.into(),
        };
        for slug in ["occupied", "cache-keys", "../bad", "index", "posts", ""] {
            assert!(make(&moving(slug), "a").is_err());
        }
        let (moved, request) = make(&moving("new"), "a").unwrap();
        assert_eq!(moved.markdown, original);
        assert_eq!(moved.deleted, [old]);
        assert_eq!(moved.files, ["src/posts/new.md"]);
        let changes = &request["variables"]["input"]["fileChanges"];
        assert_eq!(changes["deletions"], json!([{"path":old}]));
        assert_eq!(
            changes["additions"],
            json!([{"path":"src/posts/new.md","contents":STANDARD.encode(&original)}])
        );
        let remove = Change::Remove {
            published: published.clone(),
        };
        let (removed, request) = make(&remove, "a").unwrap();
        assert_ne!(removed.token, moved.token);
        assert_ne!(removed.token, make(&remove, "b").unwrap().0.token);
        assert_eq!(removed.markdown, original);
        assert_eq!(
            request["variables"]["input"]["fileChanges"],
            json!({"deletions":[{"path":old}],"additions":[]})
        );
        for (slug, sha) in [
            ("../bad", published.sha.clone()),
            ("missing", published.sha.clone()),
            ("cache-keys", "b".repeat(40)),
            ("cache-keys", "".into()),
        ] {
            let invalid = Change::Remove {
                published: Published {
                    slug: slug.into(),
                    sha,
                },
            };
            assert!(make(&invalid, "a").is_err());
        }
    }

    #[test]
    fn reading_paths_follow_both_publication_orders_and_do_not_rewrite_earlier_posts() {
        let temp = tempfile::tempdir().unwrap();
        let mut remote: BTreeSet<_> = SITE.iter().map(|s| s.to_string()).collect();
        let receipt = |slug: &str| json!({"slug":slug,"sha":"a".repeat(40)});
        let peer = receipt("agent");
        let mut post = sample();
        post.reading = Some(
            serde_json::from_value(json!({
                "incoming":[peer,peer],"outgoing":[receipt("missing"),peer]
            }))
            .unwrap(),
        );
        let create = Change::Create { post };
        let make = |tree: &BTreeSet<String>, version: &str| {
            plan(
                temp.path(),
                temp.path(),
                &create,
                "head",
                tree,
                |path| match path {
                    "src/posts/agent.md" => Ok((version.to_owned(), "public".into())),
                    "src/_includes/article.njk" | "src/assets/style.css" => {
                        Ok((String::new(), "reading-paths".into()))
                    }
                    _ => panic!("unexpected read {path}"),
                },
            )
        };
        let (first, _) = make(&remote, "").unwrap();
        assert_eq!(first.files, ["src/posts/cache-keys.md"]);
        remote.insert("src/posts/agent.md".into());
        assert!(make(&remote, &"b".repeat(40)).is_err());
        let (review, request) = make(&remote, &"a".repeat(40)).unwrap();
        assert_ne!(review.token, first.token);
        assert_eq!(
            review.files,
            ["src/_data/readingPaths.json", "src/posts/cache-keys.md"]
        );
        let data = &request["variables"]["input"]["fileChanges"]["additions"][0]["contents"];
        let paths: Value =
            serde_json::from_slice(&STANDARD.decode(data.as_str().unwrap()).unwrap()).unwrap();
        assert_eq!(
            paths,
            json!({"agent":["cache-keys"],"cache-keys":["agent"]})
        );
    }

    #[test]
    fn path_only_move_and_removal_preserve_unrelated_edges_and_public_body() {
        let tmp = tempfile::tempdir().unwrap();
        let mut remote: BTreeSet<_> = SITE.iter().map(|s| s.to_string()).collect();
        let index = "src/_data/readingPaths.json";
        remote.extend(
            [index, "src/posts/a.md", "src/posts/b.md", "src/posts/c.md"].map(str::to_string),
        );
        let published = Published {
            slug: "b".into(),
            sha: "a".repeat(40),
        };
        let original = json!({"a":["b","c"],"b":["c"],"c":["b"]});
        let make = |change: &Change, data: &Value| {
            plan(tmp.path(), tmp.path(), change, "head", &remote, |path| {
                Ok((
                    published.sha.clone(),
                    if path == index {
                        data.to_string()
                    } else {
                        "public version".into()
                    },
                ))
            })
        };
        let check = |change: Change, expected: Value| {
            let (review, request) = make(&change, &original).unwrap();
            assert_eq!(review.markdown, "public version");
            let data = &request["variables"]["input"]["fileChanges"]["additions"][0];
            assert_eq!(data["path"], index);
            let actual: Value = serde_json::from_slice(
                &STANDARD.decode(data["contents"].as_str().unwrap()).unwrap(),
            )
            .unwrap();
            assert_eq!(actual, expected);
            review
        };
        let remove = Change::Remove {
            published: published.clone(),
        };
        check(remove, json!({"a":["c"]}));
        check(
            Change::Move {
                published: published.clone(),
                slug: "new".into(),
            },
            json!({"a":["c","new"],"new":["c"],"c":["new"]}),
        );
        let paths = Change::Paths {
            published: published.clone(),
            reading: serde_json::from_value(json!({"incoming":[],"outgoing":[]})).unwrap(),
        };
        assert!(make(&paths, &json!({"a":["c"]})).is_err());
        assert!(make(&paths, &json!({"a":["../bad"]})).is_err());
        let review = check(paths, json!({"a":["c"]}));
        assert_eq!(review.files, [index]);
        assert!(review.deleted.is_empty());
    }

    #[test]
    fn block_invalid_paths_and_escape_front_matter() {
        let mut p = sample();
        let tmp = tempfile::tempdir().unwrap();
        let build = |p: &Post| public_files(tmp.path(), p, "2026-12-13");
        p.title = "한글\npermalink: /other".into();
        assert!(!build(&p).unwrap().0.contains("\npermalink:"));
        p.thumbnail = Some("../studio.json".into());
        assert!(build(&p).is_err());
        p.thumbnail = None;
        p.slug = "../other".into();
        assert!(build(&p).is_err());
        p.slug = "ok".into();
        p.body = "file:///private.txt".into();
        assert!(build(&p).is_err());
    }
    #[test]
    fn include_only_selected_and_embedded_png() {
        let tmp = tempfile::tempdir().unwrap();
        let mut p = sample();
        let dir = tmp.path().join("media").join(&p.id);
        fs::create_dir_all(&dir).unwrap();
        let name = format!("studio-{}.png", hash(b"test"));
        fs::write(dir.join(&name), b"test").unwrap();
        fs::write(dir.join("private.png"), b"extra").unwrap();
        p.thumbnail = Some(name.clone());
        p.body = format!("본문\n\n![그림](/assets/{name})");
        let (md, files) = public_files(tmp.path(), &p, "2026-12-13").unwrap();
        assert_eq!(files.len(), 2);
        assert!(!md.contains(&p.id));
        fs::write(dir.join(&name), b"changed").unwrap();
        assert!(public_files(tmp.path(), &p, "2026-12-13").is_err());
    }
    #[test]
    #[ignore = "requires a local copy of Q07K/q07k-dev-blog"]
    fn stage_first_post_fixture() {
        let dir = PathBuf::from(std::env::var("STUDIO_TEST_BLOG").unwrap());
        verify_repo(&dir).unwrap();
        let dest = PathBuf::from(std::env::var("STUDIO_TEST_OUTPUT").unwrap());
        fs::create_dir(&dest).unwrap();
        let tmp = tempfile::tempdir().unwrap();
        let mut p = sample();
        let bytes = fs::read(dir.join("src/assets/avatar.png")).unwrap();
        let name = format!("studio-{}.png", hash(&bytes));
        let assets = tmp.path().join("media").join(&p.id);
        fs::create_dir_all(&assets).unwrap();
        fs::write(assets.join(&name), bytes).unwrap();
        p.thumbnail = Some(name.clone());
        p.body.push_str(&format!("\n\n![그림](/assets/{name})"));
        let (review, request) = plan(
            tmp.path(),
            &dir,
            &Change::Create { post: p },
            "head",
            &BTreeSet::from(["README.md".into()]),
            |_| unreachable!(),
        )
        .unwrap();
        assert!(review.initial);
        for f in request["variables"]["input"]["fileChanges"]["additions"]
            .as_array()
            .unwrap()
        {
            let path = dest.join(f["path"].as_str().unwrap());
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(
                path,
                STANDARD.decode(f["contents"].as_str().unwrap()).unwrap(),
            )
            .unwrap();
        }
    }
    #[test]
    #[ignore = "opt-in read-only test for the personal Blog repository"]
    fn live_read_only() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = std::env::var("STUDIO_TEST_BLOG").unwrap();
        fs::write(
            tmp.path().join("connections.json"),
            json!({"blog":dir}).to_string(),
        )
        .unwrap();
        let gh = Github::connect(tmp.path()).unwrap();
        println!("Pages: {}", gh.pages().unwrap());
        println!("Workflow scope: {:?}", gh.workflow_scope().unwrap());
        let (_, files) = gh.tree().unwrap();
        println!("Initial: {}", bootstrap(&files).unwrap());
    }
}
