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
    // get blobSha from args
    const blobSha = args[2];

    if (!blobSha) {
      throw new Error("Blob SHA not found. Usage: cat-file <blob_sha>");
    }

    const firstShaPart = blobSha.slice(undefined, 2);
    const secondShaPart = blobSha.slice(2);
    // console.debug(firstShaPart, secondShaPart);

    // fetch corresponding file from .git/objects/{firstShaPart}/{secondShaPart}
    const buffer = fs.readFileSync(
      `${GIT_DIR}/objects/${firstShaPart}/${secondShaPart}`,
    );

    // decompress file content using Zlib
    const decompressedFile = zlib.inflateSync(buffer).toString();

    // extract 'content', since file is stored as 'blob <size>\0<content>'
    const sizeAndContent = consume(decompressedFile, "blob ");
    const [_sizeString, content] = sizeAndContent.split("\0", 2);
    // console.debug(sizeString, content);
    process.stdout.write(content);
    break;
  default:
    throw new Error(`Unknown command ${command}`);
}
