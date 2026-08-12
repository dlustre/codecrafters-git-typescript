import * as fs from "fs";
import * as zlib from "zlib";
import * as crypto from "crypto";
import { consume } from "./lib";

const GIT_DIR = ".git";
const DELIMITER = "\0";
const SHA_BYTE_SIZE = 20;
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

    const fileBuffer = fs.readFileSync(objectPath(blobSha));
    const decompressedBlob = zlib.inflateSync(fileBuffer).toString();

    // Blob object is stored as 'blob <size>\0<content>'.
    const sizeAndBlobContent = consume(decompressedBlob, "blob ");
    const [_sizeString, blobContent] = sizeAndBlobContent.split(DELIMITER, 2);

    process.stdout.write(blobContent);
    break;
  }
  case "hash-object": {
    const [_flag, filePath] = commandArgs;

    if (!filePath) {
      throw new Error("File path not found. Usage: hash-object -w <file-path>");
    }

    // Format file content into a blob object: 'blob <size>\0<content>'.
    const fileContent = fs.readFileSync(filePath).toString();
    const blobObject = `blob ${fileContent.length}${DELIMITER}${fileContent}`;
    const blobSha = crypto.hash("sha1", blobObject);

    fs.mkdirSync(`${GIT_DIR}/objects/${blobSha.slice(undefined, 2)}`, {
      recursive: true,
    });
    fs.writeFileSync(objectPath(blobSha), zlib.deflateSync(blobObject));

    process.stdout.write(blobSha);
    break;
  }
  case "ls-tree": {
    const [_flag, treeSha] = commandArgs;

    if (!treeSha) {
      throw new Error(
        "Tree SHA not found. Usage: ls-tree --name-only <tree-sha>",
      );
    }

    const fileBuffer = fs.readFileSync(objectPath(treeSha));
    const decompressedTree = zlib.inflateSync(fileBuffer);

    // Parse tree object which has this format (linebreaks for readability):
    //
    //   tree <size>\0
    //   <mode> <name>\0<20_byte_sha>
    //   <mode> <name>\0<20_byte_sha>
    //
    let entriesBuffer = decompressedTree.subarray(
      decompressedTree.indexOf(DELIMITER) + 1,
    );

    const rawEntries = [];

    while (entriesBuffer.length) {
      const end = entriesBuffer.indexOf("\0") + SHA_BYTE_SIZE + 1;
      rawEntries.push(entriesBuffer.subarray(undefined, end).toString());
      entriesBuffer = entriesBuffer.subarray(end);
    }

    const parsedTreeEntries = rawEntries.map((entry) => {
      const [mode, nameAndSha] = entry.split(" ", 2);
      const [name, shaHash] = nameAndSha.split(DELIMITER, 2);
      return {
        mode,
        name,
        shaHash,
      };
    });

    console.log(parsedTreeEntries.map((entry) => entry.name).join("\n"));
    break;
  }
  default:
    throw new Error(`Unknown command ${command}`);
}
