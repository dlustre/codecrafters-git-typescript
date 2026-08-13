import * as fs from "fs";
import * as zlib from "zlib";
import * as crypto from "crypto";
import path from "path";

const GIT_DIR = ".git";
const DELIMITER = "\0";
const SHA_BYTE_SIZE = 20;
const FILE_MODE = "100644";
const DIR_MODE = "40000";
const PERSON_NAME = "John Doe";
const PERSON_EMAIL = "john@example.com";
const TIMESTAMP_AND_OFFSET = "1234567890 +0000";
const [command, ...commandArgs] = process.argv.slice(2);

function objectPath(shaHash: string) {
  const firstShaPart = shaHash.slice(undefined, 2);
  const secondShaPart = shaHash.slice(2);
  return `${GIT_DIR}/objects/${firstShaPart}/${secondShaPart}`;
}

function writeBlobObject(blobContent: Buffer) {
  return writeObject(
    Buffer.concat([
      Buffer.from(`blob ${blobContent.length}${DELIMITER}`),
      blobContent,
    ]),
  );
}

function writeTreeObject(treeContent: Buffer) {
  return writeObject(
    Buffer.concat([
      Buffer.from(`tree ${treeContent.length}${DELIMITER}`),
      treeContent,
    ]),
  );
}

function writeCommitObject(commitContent: Buffer) {
  return writeObject(
    Buffer.concat([
      Buffer.from(`commit ${commitContent.length}${DELIMITER}`),
      commitContent,
    ]),
  );
}

function writeObject(object: Buffer) {
  const shaHash = crypto.hash("sha1", object);

  fs.mkdirSync(`${GIT_DIR}/objects/${shaHash.slice(undefined, 2)}`, {
    recursive: true,
  });
  fs.writeFileSync(objectPath(shaHash), zlib.deflateSync(object));

  return shaHash;
}

function writeTreeRecursively(dirPath: string): string {
  const entries = fs
    .readdirSync(dirPath, {
      withFileTypes: true,
    })
    .filter((entry) => entry.name !== GIT_DIR)
    .map((entry) => {
      const type = (() => {
        if (entry.isFile()) {
          return "file" as const;
        }

        if (entry.isDirectory()) {
          return "directory" as const;
        }

        throw new Error(`Read a file ${entry.name} with an unexpected type`);
      })();

      const mode = (() => {
        if (entry.isFile()) {
          return FILE_MODE;
        }

        if (entry.isDirectory()) {
          return DIR_MODE;
        }

        throw new Error(`Read a file ${entry.name} with an unexpected type`);
      })();

      return {
        type,
        mode,
        ...entry,
      };
    });

  const hashedEntries = entries
    .map((entry) => {
      const shaHash = (() => {
        if (entry.type === "file") {
          const fileContent = fs.readFileSync(
            path.join(entry.parentPath, entry.name),
          );

          return writeBlobObject(fileContent);
        }

        return writeTreeRecursively(path.join(entry.parentPath, entry.name));
      })();

      return {
        ...entry,
        shaHash,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const entriesBuffer = hashedEntries.map((entry) =>
    Buffer.concat([
      Buffer.from(`${entry.mode} ${entry.name}${DELIMITER}`),
      Buffer.from(entry.shaHash, "hex"),
    ]),
  );

  return writeTreeObject(Buffer.concat(entriesBuffer));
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
    const [_header, blobContent] = decompressedBlob.split(DELIMITER, 2);

    process.stdout.write(blobContent);
    break;
  }
  case "hash-object": {
    const [_flag, filePath] = commandArgs;

    if (!filePath) {
      throw new Error("File path not found. Usage: hash-object -w <file-path>");
    }

    const blobSha = writeBlobObject(fs.readFileSync(filePath));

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
  case "write-tree": {
    process.stdout.write(writeTreeRecursively(process.cwd()));
    break;
  }
  case "commit-tree": {
    const [treeSha, _parentFlag, parentSha, _msg, commitMsg] = commandArgs;

    // Create the commit object, which has the following format:
    //
    // commit <size>\0tree <tree_sha>
    // parent <parent_sha>
    // author <name> <<email>> <timestamp> <timezone>
    // committer <name> <<email>> <timestamp> <timezone>
    //
    // <commit message>
    //
    const commitContent = Buffer.from(
      [
        `tree ${treeSha}`,
        `parent ${parentSha}`,
        `author ${PERSON_NAME} <${PERSON_EMAIL}> ${TIMESTAMP_AND_OFFSET}`,
        `committer ${PERSON_NAME} <${PERSON_EMAIL}> ${TIMESTAMP_AND_OFFSET}`,
        `\n${commitMsg}\n`,
      ].join("\n"),
    );

    const commitSha = writeCommitObject(commitContent);

    process.stdout.write(commitSha);
    break;
  }
  default:
    throw new Error(`Unknown command ${command}`);
}
