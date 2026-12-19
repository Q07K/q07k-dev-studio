use super::Session;
#[cfg(test)]
mod tests;
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

const IDLE: Duration = Duration::from_secs(60);
const MAX_WAIT: Duration = Duration::from_secs(3);

#[derive(Default)]
pub struct Standby(Mutex<Option<Ticket>>);

// No prompt, history, draft, or answer channel enters this worker. It hands off
// ownership of a blank session once, or drops it when the ticket is revoked.
struct Ticket {
    exe: PathBuf,
    expires: Instant,
    closed: Arc<AtomicBool>,
    claim: mpsc::Sender<mpsc::Sender<Session>>,
}

impl Drop for Ticket {
    fn drop(&mut self) {
        self.closed.store(true, Ordering::Release);
    }
}

impl Ticket {
    fn valid(&self, exe: &Path) -> bool {
        self.exe == exe && Instant::now() < self.expires && !self.closed.load(Ordering::Acquire)
    }
}

impl Standby {
    pub fn clear(&self) {
        if let Ok(mut slot) = self.0.lock() {
            slot.take();
        }
    }

    pub fn prepare(&self, exe: PathBuf) {
        self.start(exe, IDLE, |path, closed| {
            Session::open(path, true, 10, || closed.load(Ordering::Acquire), || {}).ok()
        });
    }

    fn start(
        &self,
        exe: PathBuf,
        ttl: Duration,
        open: impl FnOnce(&Path, &AtomicBool) -> Option<Session> + Send + 'static,
    ) {
        let Ok(mut slot) = self.0.lock() else { return };
        if slot.as_ref().is_some_and(|t| t.valid(&exe)) {
            return;
        }
        let expires = Instant::now() + ttl;
        let closed = Arc::new(AtomicBool::new(false));
        let (claim, request) = mpsc::channel::<mpsc::Sender<Session>>();
        *slot = Some(Ticket {
            exe: exe.clone(),
            expires,
            closed: closed.clone(),
            claim,
        });
        let worker = thread::Builder::new()
            .name("advisor-standby".into())
            .spawn(move || {
                if let Some(session) = open(&exe, &closed) {
                    if let Ok(tx) =
                        request.recv_timeout(expires.saturating_duration_since(Instant::now()))
                    {
                        let _ = tx.send(session);
                    }
                }
                closed.store(true, Ordering::Release);
            });
        if worker.is_err() {
            slot.take();
        }
    }

    pub(super) fn take(&self, exe: &Path, cancelled: impl Fn() -> bool) -> Option<Session> {
        let ticket = self.0.lock().ok()?.take()?;
        if !ticket.valid(exe) || cancelled() {
            return None;
        }
        let (tx, rx) = mpsc::channel();
        ticket.claim.send(tx).ok()?;
        let deadline = Instant::now() + MAX_WAIT;
        while !cancelled() && Instant::now() < deadline {
            match rx.recv_timeout(Duration::from_millis(50)) {
                Ok(mut session) => {
                    return match session.server.child.try_wait() {
                        Ok(None) => Some(session),
                        _ => None,
                    };
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
                Err(mpsc::RecvTimeoutError::Timeout) => {}
            }
        }
        None
    }
}
