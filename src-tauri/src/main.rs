#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod integrations;
mod publishing;
mod storage;

fn main() {
    storage::run();
}
