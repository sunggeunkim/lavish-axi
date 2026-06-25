import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { tokenFile } from "./paths.js";

// Per-server control-channel secret. The server generates one at startup, embeds it in the
// chrome page so the legitimate browser can authenticate its requests, and writes it to an
// owner-only file so the separate CLI process can read it. A fresh token per server start means
// a stale or guessed value never works.
export function generateToken() {
  return randomBytes(32).toString("hex");
}

// Compare a presented token against the expected one in constant time so the gate can't leak
// the secret through response-timing differences. Non-string and length-mismatched inputs fail.
export function tokenMatches(provided, expected) {
  if (typeof provided !== "string") return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Persist the token beside the state file with owner-only permissions so only the user who runs
// the server can read it back.
export async function writeToken(stateFilePath, token) {
  const file = tokenFile(stateFilePath);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, token, { mode: 0o600 });
  // writeFile's mode only applies when creating the file, so pin it explicitly on overwrite.
  // Best-effort: platforms without POSIX permissions (Windows) simply ignore it.
  try {
    await chmod(file, 0o600);
  } catch {
    // No POSIX permissions to set - nothing to do.
  }
}

// Read the token a running server wrote. Returns null when no server has written one yet.
export async function readToken(stateFilePath) {
  try {
    const trimmed = (await readFile(tokenFile(stateFilePath), "utf8")).trim();
    return trimmed || null;
  } catch {
    return null;
  }
}
