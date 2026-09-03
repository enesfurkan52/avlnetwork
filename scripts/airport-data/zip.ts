import { inflateRawSync } from "node:zlib";

const LOCAL_FILE_HEADER = 0x04034b50;
const CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const MAX_DAT_BYTES = 64 * 1024 * 1024;

function findEndOfCentralDirectory(archive: Buffer): number {
  const minimum = Math.max(0, archive.length - 65_557);
  for (let offset = archive.length - 22; offset >= minimum; offset -= 1) {
    if (archive.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY)
      return offset;
  }
  throw new Error("Gateway scenery ZIP has no central directory.");
}

export function extractAptDatFromZip(archive: Buffer): string {
  const endOffset = findEndOfCentralDirectory(archive);
  const entryCount = archive.readUInt16LE(endOffset + 10);
  let offset = archive.readUInt32LE(endOffset + 16);

  for (let index = 0; index < entryCount; index += 1) {
    if (archive.readUInt32LE(offset) !== CENTRAL_DIRECTORY_HEADER) {
      throw new Error("Gateway scenery ZIP central directory is malformed.");
    }
    const compressionMethod = archive.readUInt16LE(offset + 10);
    const compressedSize = archive.readUInt32LE(offset + 20);
    const uncompressedSize = archive.readUInt32LE(offset + 24);
    const fileNameLength = archive.readUInt16LE(offset + 28);
    const extraLength = archive.readUInt16LE(offset + 30);
    const commentLength = archive.readUInt16LE(offset + 32);
    const localOffset = archive.readUInt32LE(offset + 42);
    const fileName = archive
      .subarray(offset + 46, offset + 46 + fileNameLength)
      .toString("utf8");
    offset += 46 + fileNameLength + extraLength + commentLength;

    if (!/(?:^|\/)\w[^/]*\.dat$/i.test(fileName)) continue;
    if (uncompressedSize > MAX_DAT_BYTES) {
      throw new Error(`Gateway apt.dat exceeds ${MAX_DAT_BYTES} bytes.`);
    }
    if (archive.readUInt32LE(localOffset) !== LOCAL_FILE_HEADER) {
      throw new Error("Gateway scenery ZIP local file header is malformed.");
    }
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = archive.subarray(
      dataOffset,
      dataOffset + compressedSize,
    );
    const output =
      compressionMethod === 0
        ? compressed
        : compressionMethod === 8
          ? inflateRawSync(compressed, { maxOutputLength: MAX_DAT_BYTES })
          : null;
    if (!output) {
      throw new Error(
        `Unsupported Gateway ZIP compression: ${compressionMethod}.`,
      );
    }
    if (output.length !== uncompressedSize) {
      throw new Error("Gateway scenery ZIP apt.dat size mismatch.");
    }
    return output.toString("utf8");
  }
  throw new Error("Gateway scenery ZIP contains no apt .dat file.");
}
