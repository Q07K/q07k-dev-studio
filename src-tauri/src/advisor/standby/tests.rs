use super::*;
use crate::advisor::{chat_reply, AdvisorEvent, Server};
use serde_json::{json, Value};
use std::{
    io::BufRead,
    process::{Command, Stdio},
};

// Run this test in a child process to exercise the actual stdio protocol offline.
#[test]
fn stdio_peer() {
    if std::env::var_os("STUDIO_FAKE_ADVISOR").is_none() {
        return;
    }
    let stdin = std::io::stdin();
    let mut lines = stdin.lock().lines();
    let mut read = || serde_json::from_str::<Value>(&lines.next().unwrap().unwrap()).unwrap();
    assert_eq!(read()["method"], "initialize");
    println!("\n{}", json!({"id":1,"result":{}}));
    assert_eq!(read()["method"], "initialized");
    let start = read();
    assert_eq!(start["method"], "thread/start");
    assert_eq!(start["params"]["ephemeral"], true);
    assert!(!start.to_string().contains("private question"));
    println!("{}", json!({"id":2,"result":{"thread":{"id":"empty"}}}));
    let turn = read();
    assert_eq!(turn["method"], "turn/start");
    assert_eq!(turn["params"]["threadId"], "empty");
    assert_eq!(turn["params"]["effort"], "low");
    assert_eq!(turn["params"]["summary"], "auto");
    let input = turn["params"]["input"].as_array().unwrap();
    if input[0]["text"] == "question with figure" {
        assert_eq!(input.len(), 2);
        assert_eq!(input[1]["type"], "localImage");
        let path = Path::new(input[1]["path"].as_str().unwrap());
        assert_eq!(
            std::fs::read(path).unwrap(),
            include_bytes!("../../../../public/avatar.png").as_slice()
        );
    } else {
        assert_eq!(input, &[json!({"type":"text","text":"private question"})]);
    }
    println!(
        "{}",
        json!({"method":"item/agentMessage/delta","params":{"threadId":"empty","itemId":"a","delta":"answer"}})
    );
    println!(
        "{}",
        json!({"method":"turn/completed","params":{"threadId":"empty","turn":{"status":"completed"}}})
    );
}

fn session() -> Session {
    let dir = tempfile::tempdir().unwrap();
    let child = Command::new(std::env::current_exe().unwrap())
        .args([
            "--exact",
            "advisor::standby::tests::stdio_peer",
            "--nocapture",
        ])
        .env("STUDIO_FAKE_ADVISOR", "1")
        .current_dir(dir.path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    let server = Server::connect(child, dir).unwrap();
    Session::initialize(server, 3, || false, || {}).unwrap()
}

#[test]
fn pending_session_is_handed_off_once_and_streams() {
    let slot = Standby::default();
    let exe = Path::new("not-a-real-codex");
    let (allow, wait) = mpsc::channel();
    slot.start(exe.into(), IDLE, move |_, _| {
        wait.recv().unwrap();
        Some(session())
    });
    slot.start(exe.into(), IDLE, |_, _| panic!("duplicate preparation"));
    let mut events = Vec::new();
    allow.send(()).unwrap();
    let answer = chat_reply(
        exe,
        "private question",
        |_| Ok(vec![]),
        || false,
        |event| events.push(json!(event)),
        true,
        Some(&slot),
    )
    .unwrap();
    assert_eq!(answer, "answer");
    assert_eq!(
        events,
        [
            json!({"type":"prepared"}),
            json!({"type":"delta","text":"answer","reset":true})
        ]
    );
    assert!(slot.take(exe, || false).is_none());
}

#[test]
fn image_lives_only_for_the_claimed_turn() {
    let slot = Standby::default();
    let exe = Path::new("not-a-real-codex");
    slot.start(exe.into(), IDLE, |_, _| Some(session()));
    let mut staged = None;
    let answer = chat_reply(
        exe,
        "question with figure",
        |dir| {
            let path = dir.join("figure-1.png");
            std::fs::write(&path, include_bytes!("../../../../public/avatar.png")).unwrap();
            staged = Some(path.clone());
            Ok(vec![path])
        },
        || false,
        |_| {},
        true,
        Some(&slot),
    )
    .unwrap();
    assert_eq!(answer, "answer");
    assert!(!staged.unwrap().exists());
}

#[test]
fn idle_expiry_and_clear_release_unused_session() {
    for expire in [true, false] {
        let slot = Standby::default();
        let (ready, rx) = mpsc::channel();
        let ttl = if expire {
            Duration::from_millis(150)
        } else {
            IDLE
        };
        slot.start("fake".into(), ttl, move |_, _| {
            let session = session();
            ready.send(session.server.dir.path().to_owned()).unwrap();
            Some(session)
        });
        let path = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        if !expire {
            slot.clear();
        }
        let deadline = Instant::now() + Duration::from_secs(3);
        while path.exists() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(10));
        }
        assert!(!path.exists());
        assert!(slot.take(Path::new("fake"), || false).is_none());
    }
}

#[test]
fn failed_preparation_falls_back_and_cancellation_never_sends() {
    let slot = Standby::default();
    let exe = Path::new("missing-advisor-test.exe");
    slot.start(exe.into(), IDLE, |_, _| None);
    assert!(slot.take(exe, || false).is_none());
    slot.start(exe.into(), IDLE, |_, _| None);
    assert!(slot.take(Path::new("other.exe"), || false).is_none());
    let (stopped, check) = mpsc::channel();
    slot.start(exe.into(), IDLE, move |_, closed| {
        let deadline = Instant::now() + Duration::from_secs(2);
        while !closed.load(Ordering::Acquire) && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(5));
        }
        stopped.send(closed.load(Ordering::Acquire)).unwrap();
        None
    });
    let result = chat_reply(
        exe,
        "ignored",
        |_| panic!("cancelled before staging"),
        || true,
        |_: AdvisorEvent| panic!(),
        true,
        Some(&slot),
    );
    assert_eq!(result.unwrap_err(), "답변을 중지했어요.");
    assert!(check.recv_timeout(Duration::from_secs(3)).unwrap());
}

#[test]
fn requests_without_web_access_do_not_consume_the_prepared_session() {
    let slot = Standby::default();
    let dir = tempfile::tempdir().unwrap();
    let exe = dir.path().join("unavailable.exe");
    slot.start(exe.clone(), IDLE, |_, _| Some(session()));
    let review = chat_reply(
        &exe,
        "private question",
        |_| Ok(vec![]),
        || false,
        |_| {},
        false,
        Some(&slot),
    );
    assert!(review.is_err());
    let chat = chat_reply(
        &exe,
        "private question",
        |_| Ok(vec![]),
        || false,
        |_| {},
        true,
        Some(&slot),
    );
    assert_eq!(chat.unwrap(), "answer");
}
