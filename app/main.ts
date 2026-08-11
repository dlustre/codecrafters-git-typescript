import * as fs from "fs";
import * as zlib from "zlib";
import * as crypto from "crypto";
import { consume } from "./lib";

const GIT_DIR = ".git";
const [command, ...commandArgs] = process.argv.slice(2);

function objectPath(shaHash: string) {
  const firstShaPart = shaHash.slice(undefined, 2);
  const secondShaPart = shaHash.slice(2);
  return `${GIT_DIR}/objects/${firstShaPart}/${secondShaPart}`;
}

switch (command) {
  case "init":
    fs.mkdirSync(GIT_DIR, { recursive: true });
    fs.mkdirSync(`${GIT_DIR}/objects`, { recursive: true });
    fs.mkdirSync(`${GIT_DIR}/refs`, { recursive: true });
    fs.writeFileSync(`${GIT_DIR}/HEAD`, "ref: refs/heads/main\n");
    console.log("Initialized git directory");
    break;
  case "cat-file": {
    const [_flag, blobSha] = commandArgs;

    if (!blobSha) {
      throw new Error("Blob SHA not found. Usage: cat-file -p <blob-sha>");
    }

    // Fetch corresponding file from GIT_DIR/objects/{firstShaPart}/{secondShaPart}.
    const buffer = fs.readFileSync(objectPath(blobSha));

    const decompressedBlob = zlib.inflateSync(buffer).toString();

    // Blob object is stored as 'blob <size>\0<content>'.
    const sizeAndBlobContent = consume(decompressedBlob, "blob ");
    const [_sizeString, blobContent] = sizeAndBlobContent.split("\0", 2);

    process.stdout.write(blobContent);
    break;
  }
  case "hash-object": {
    // get file name from commandArgs
    const [_flag, filePath] = commandArgs;

    if (!filePath) {
      throw new Error("File path not found. Usage: hash-object -w <file-path>");
    }

    // read file contents and format it into a string: 'blob <size>\0<content>'
    const fileContent = fs.readFileSync(filePath).toString();
    const blobObject = `blob ${fileContent.length}\0${fileContent}`;

    // compute the SHA-1 hash for the formatted string
    const blobSha = crypto.hash("sha1", blobObject);

    fs.mkdirSync(`${GIT_DIR}/objects/${blobSha.slice(undefined, 2)}`, {
      recursive: true,
    });
    fs.writeFileSync(objectPath(blobSha), zlib.deflateSync(blobObject));

    // print SHA-1 to stdout
    process.stdout.write(blobSha);

    break;
  }
  default:
    throw new Error(`Unknown command ${command}`);
}
