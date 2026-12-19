#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod advisor;
mod integrations;
mod limits;
mod publishing;
mod storage;
#[cfg(windows)]
mod window_placement;

fn main() {
    storage::run();
}
