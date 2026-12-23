import { describe, it, expect } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { requireOwned } from "@/core/draft";
import { acquireLock, releaseLock } from "@/core/draft/lock";
import { createDraft } from "@/core/draft/manager";
import { getFilePathHash, getLocksDir } from "@/core/storage/paths";

import { setupHermeticDirs } from "../../plugin/tools/harness";

// Every message keeps the caller-supplied prefix so existing
// /no active draft to <action>/ assertions stay valid; the hedge is
// appended so the agent learns why it failed and what to call instead.
const stale = 48 * 60 * 60 * 1000;
const message = "no active draft to edit";

const seedLock = (file: string, sessionID: string, ageMs = 0): void => {
  mkdirSync(getLocksDir(), { recursive: true });
  writeFileSync(
    path.join(getLocksDir(), `${getFilePathHash(file)}.json`),
    JSON.stringify({
      owner: "agent",
      sessionID,
      status: "acquired",
      touchedAt: Date.now() - ageMs,
    })
  );
};

describe("requireOwned diagnostics", () => {
  setupHermeticDirs();

  it("no draft at all names create and clone", () => {
    const file = "/tmp/require-owned-none.docx";
    expect(() => requireOwned(file, "test-session", message)).toThrow(
      /no active draft to edit \(no draft is open for this session/u
    );
    expect(() => requireOwned(file, "test-session", message)).toThrow(
      /call create .* or clone /u
    );
    expect(() => requireOwned(file, "test-session", message)).toThrow(
      /edit never opens one/u
    );
  });

  it("foreign fresh lock names the holding session", () => {
    const file = "/tmp/require-owned-fresh.docx";
    seedLock(file, "session-a");
    expect(() => requireOwned(file, "test-session", message)).toThrow(
      /lock held by session session-a; that session must accept or undo/u
    );
  });

  it("foreign stale lock points at lock-status and force-release", () => {
    const file = "/tmp/require-owned-stale.docx";
    seedLock(file, "session-a", stale);
    expect(() => requireOwned(file, "test-session", message)).toThrow(
      /it is stale — call lock-status then force-release/u
    );
  });

  it("draft without a lock tells the caller to reopen it", () => {
    const file = "/tmp/require-owned-orphan.docx";
    createDraft(file, "test-session", "content");
    expect(() => requireOwned(file, "test-session", message)).toThrow(
      /a draft exists but its lock is gone/u
    );
  });

  it("own lock passes silently", () => {
    const file = "/tmp/require-owned-mine.docx";
    acquireLock(getFilePathHash(file), "test-session", "agent");
    expect(() => requireOwned(file, "test-session", message)).not.toThrow();
    releaseLock(getFilePathHash(file));
  });
});
