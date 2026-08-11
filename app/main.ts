import * as fs from "fs";
import * as zlib from "zlib";
import { consume } from "./lib";

const GIT_DIR = ".git";
const args = process.argv.slice(2);
const command = args[0];

switch (command) {
  case "init":
    fs.mkdirSync(GIT_DIR, { recursive: true });
    fs.mkdirSync(`${GIT_DIR}/objects`, { recursive: true });
    fs.mkdirSync(`${GIT_DIR}/refs`, { recursive: true });
    fs.writeFileSync(`${GIT_DIR}/HEAD`, "ref: refs/heads/main\n");
    console.log("Initialized git directory");
    break;
  case "cat-file":
    const blobSha = args[2];

    if (!blobSha) {
      throw new Error("Blob SHA not found. Usage: cat-file <blob_sha>");
    }

    const firstShaPart = blobSha.slice(undefined, 2);
    const secondShaPart = blobSha.slice(2);

    // Fetch corresponding file from .git/objects/{firstShaPart}/{secondShaPart}.
    const buffer = fs.readFileSync(
      `${GIT_DIR}/objects/${firstShaPart}/${secondShaPart}`,
    );

    const decompressedBlob = zlib.inflateSync(buffer).toString();

    // Blob object is stored as 'blob <size>\0<content>'.
    const sizeAndBlobContent = consume(decompressedBlob, "blob ");
    const [_sizeString, blobContent] = sizeAndBlobContent.split("\0", 2);

    process.stdout.write(blobContent);
    break;
  default:
    throw new Error(`Unknown command ${command}`);
}
