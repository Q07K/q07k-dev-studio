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

const REPO: &str = "Q07K/q07k-dev-blog";
const WORKFLOW: &str = ".github/workflows/pages.yml";
// First publication to the README-only repository. No directory traversal or git add.
const SITE: &[&str] = &[
    WORKFLOW,
    "eleventy.config.js",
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

#[derive(Deserialize)]
pub struct Post {
    id: String,
    slug: String,
    title: String,
    description: String,
    topics: Vec<String>,
    body: String,
    thumbnail: Option<String>,
}
type Files = BTreeMap<String, Vec<u8>>;

fn public_files(root: &Path, post: &Post, date: &str) -> Result<(String, Files)> {
    let mut files = Files::new();
    let slug = &post.slug;
    if slug.len() > 90
        || !Regex::new("^[a-z0-9]+(-[a-z0-9]+)*$")
            .unwrap()
            .is_match(slug)
    {
        return Err("글 주소에 영문 소문자, 숫자와 단어 사이의 하이픈만 사용하세요.".into());
    }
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
    files.insert(format!("src/posts/{slug}.md"), markdown.as_bytes().to_vec());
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
    markdown: String,
    files: Vec<String>,
    initial: bool,
    token: String,
}
fn prepare(root: &Path, gh: &Github, post: &Post) -> Result<(Review, Value)> {
    if gh.pages()? != "workflow" {
        return Err("설정 → GitHub CLI에서 GitHub Pages를 먼저 설정하세요.".into());
    }
    let (head, remote) = gh.tree()?;
    if bootstrap(&remote)? && gh.workflow_scope()? == Some(false) {
        return Err("설정 → GitHub CLI에서 첫 배포에 필요한 workflow 권한을 승인하세요.".into());
    }
    plan(root, &gh.dir, post, &head, &remote)
}

fn plan(
    root: &Path,
    dir: &Path,
    post: &Post,
    head: &str,
    remote: &BTreeSet<String>,
) -> Result<(Review, Value)> {
    let (markdown, mut files) = public_files(
        root,
        post,
        &chrono::Local::now().format("%Y-%m-%d").to_string(),
    )?;
    let initial = bootstrap(remote)?;
    if initial {
        add_site(dir, &mut files)?;
    }
    if remote.contains(&format!("src/posts/{}.md", post.slug)) {
        return Err("이미 발행한 주소입니다. 기존 글은 덮어쓰지 않습니다.".into());
    }
    files.retain(|name, _| !remote.contains(name));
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
            "expectedHeadOid":head,"message":{"headline":format!("Publish {}",post.slug)},
            "fileChanges":{"additions":additions}
        }}
    });
    let token = hash(&serde_json::to_vec(&request).map_err(message)?);
    Ok((
        Review {
            markdown,
            files: files.into_keys().collect(),
            initial,
            token,
        },
        request,
    ))
}

#[tauri::command]
pub async fn review_post(storage: State<'_, Storage>, post: Post) -> Result<Review> {
    let root = &storage.0;
    let gh = Github::connect(root)?;
    Ok(prepare(root, &gh, &post)?.0)
}

#[tauri::command]
pub async fn publish_post(
    storage: State<'_, Storage>,
    post: Post,
    token: String,
) -> Result<String> {
    let root = &storage.0;
    let gh = Github::connect(root)?;
    let (review, request) = prepare(root, &gh, &post)?;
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
            plan(tmp.path(), tmp.path(), p, head, files)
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
            &p,
            "head",
            &BTreeSet::from(["README.md".into()]),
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
