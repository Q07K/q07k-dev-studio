import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, mkdir, readFile, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

if (process.platform === "win32") {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const source = join(
    root,
    "src-tauri",
    "target",
    "release",
    "tech-studio.exe",
  );
  const folder = join(root, "release");
  const destination = join(folder, "Q07K.dev Studio.exe");
  const temp = join(folder, ".studio-" + randomUUID() + ".tmp");
  await mkdir(folder, { recursive: true });
  // Replace only after copying the entire build. Never truncate a running app.
  await copyFile(source, temp, constants.COPYFILE_EXCL);
  try {
    if (!(await readFile(temp)).equals(await readFile(source))) {
      throw Error("복사한 파일이 빌드 결과와 일치하지 않습니다.");
    }
    await rename(temp, destination);
  } catch (error) {
    await unlink(temp);
    if (["EACCES", "EPERM", "EBUSY"].includes(error.code)) {
      console.error(
        "Studio를 종료한 뒤 npm run postpackage로 다시 시도하세요.",
      );
    }
    throw error;
  }
  console.log(destination);
}
