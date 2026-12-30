use super::{hash, message, post_path, Change, Files, Published, Result};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::Path,
};

const DATA: &str = "src/_data/readingPaths.json";
type Edges = BTreeSet<(String, String)>;
type Index = BTreeMap<String, BTreeSet<String>>;

// Only publication receipts cross this boundary. Never serialize plans, excerpts or private IDs.
#[derive(Clone, Deserialize)]
pub struct Reading {
    incoming: Vec<Published>,
    outgoing: Vec<Published>,
}

#[derive(Default, Serialize)]
pub(super) struct Diff {
    added: Edges,
    removed: Edges,
    upgraded: Vec<String>,
}

// Upgrade only the exact pre-feature template and CSS, once, in the reviewed commit.
// Never copy arbitrary local site edits or replace a newer remote theme.
const THEME: [(&str, &str, &str); 2] = [
    (
        "src/_includes/article.njk",
        "f14eaaab61d514563640d737b24a590bd609ca5533ddff4ede47af8468ce59bf",
        "96583847242d908faf7bcad6e10598bd67073f388f1017dc9c9cf2806b4a1073",
    ),
    (
        "src/assets/style.css",
        "f9914c0d2dfb1e6ba046e1c2b7cc0843c56f3642c36afcfd578b48fda436f3a3",
        "bab7b3565f40a9226aac99e35d8ff17d955153ed98891bc00a44778e613f6734",
    ),
];

fn theme(
    dir: &Path,
    read: &impl Fn(&str) -> Result<(String, String)>,
    files: &mut Files,
) -> Result<Vec<String>> {
    let mut upgraded = vec![];
    for (name, old, new) in THEME {
        let remote = read(name)?.1.replace("\r\n", "\n");
        if remote.contains("reading-paths") {
            continue;
        }
        let error = format!(
            "블로그의 이어 읽기 화면을 먼저 업데이트하세요. {name} 파일이 기존 버전과 다릅니다."
        );
        if hash(remote.as_bytes()) != old {
            return Err(error);
        }
        let local = fs::read_to_string(dir.join(name))
            .map_err(message)?
            .replace("\r\n", "\n");
        if hash(local.as_bytes()) != new {
            return Err(error);
        }
        files.insert(name.into(), local.into_bytes());
        upgraded.push(name.into());
    }
    Ok(upgraded)
}

pub(super) fn stage(
    change: &Change,
    dir: &Path,
    remote: &BTreeSet<String>,
    read: &impl Fn(&str) -> Result<(String, String)>,
    files: &mut Files,
) -> Result<Diff> {
    let (slug, reading) = match change {
        Change::Create { post } | Change::Update { post, .. } => {
            (&post.slug, post.reading.as_ref())
        }
        Change::Paths { published, reading } => (&published.slug, Some(reading)),
        Change::Move { published, .. } | Change::Remove { published } => (&published.slug, None),
    };
    let exists = remote.contains(DATA);
    let mut before = Edges::new();
    if exists {
        let index: Index = serde_json::from_str(&read(DATA)?.1)
            .map_err(|_| "블로그의 이어 읽기 목록을 해석할 수 없습니다. 원본을 확인하세요.")?;
        for (from, targets) in index {
            post_path(&from)?;
            for to in targets {
                post_path(&to)?;
                before.insert((from.clone(), to));
            }
        }
    }
    let mut after = Edges::new();
    for (from, to) in &before {
        // Discard stale references before creating or reusing any address.
        if from == to || !remote.contains(&post_path(from)?) || !remote.contains(&post_path(to)?) {
            continue;
        }
        if from == slug || to == slug {
            if let Change::Move { slug: new, .. } = change {
                after.insert((
                    if from == slug { new } else { from }.clone(),
                    if to == slug { new } else { to }.clone(),
                ));
                continue;
            }
            if matches!(change, Change::Remove { .. }) || reading.is_some() {
                continue;
            }
        }
        after.insert((from.clone(), to.clone()));
    }
    if let Some(links) = reading {
        let mut verified = BTreeMap::new();
        for (incoming, peers) in [(true, &links.incoming), (false, &links.outgoing)] {
            for peer in peers {
                let other = &peer.slug;
                let path = post_path(other)?;
                if other == slug || !remote.contains(&path) {
                    continue;
                }
                // A slug may have been reused for a different article since the local receipt.
                if !verified.contains_key(other) {
                    verified.insert(other, read(&path)?.0);
                }
                if verified[other] != peer.sha || peer.sha.len() != 40 {
                    return Err(format!(
                        "이어 읽기 대상의 발행 기록을 확인하세요. /posts/{other}/"
                    ));
                }
                after.insert(if incoming {
                    (other.clone(), slug.clone())
                } else {
                    (slug.clone(), other.clone())
                });
            }
        }
    }
    if before == after {
        return Ok(Diff::default());
    }
    let upgraded = if !exists && !after.is_empty() {
        theme(dir, read, files)?
    } else {
        vec![]
    };
    let diff = Diff {
        added: after.difference(&before).cloned().collect(),
        removed: before.difference(&after).cloned().collect(),
        upgraded,
    };
    let mut index = Index::new();
    for (from, to) in after {
        index.entry(from).or_default().insert(to);
    }
    let mut bytes = serde_json::to_vec_pretty(&index).map_err(message)?;
    bytes.push(b'\n');
    files.insert(DATA.into(), bytes);
    Ok(diff)
}
