import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { loadManifest } from "./lib/manifest.ts";
import {
  checkPatch,
  copyUpstream,
  cutPatch,
  cutResidue,
  driftedFiles,
  driftedMergeSources,
  ejectCommand,
  fileStamp,
  gitEnv,
  LOCK_FILE,
  listFiles,
  liveStampKeys,
  loadLock,
  lockKey,
  type LockEntry,
  PATCH_FILE,
  patchTargets,
  type ReplayResult,
  replayPatch,
  saveLock,
  stampFiles,
  stampMergeFiles,
  stampsFrontmatter,
} from "./lib/overlay.ts";
import { requireSubmodules } from "./lib/preflight.ts";
import { scanSubmodule } from "./lib/scan.ts";

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith("--")));
const [pluginArg, nameArg] = argv.filter((a) => !a.startsWith("--"));
if (!pluginArg || !nameArg) {
  console.error("Usage: npm run eject -- <plugin> <name> [--patch [--rebase]] [--bless [--yes]] [--force]");
  process.exit(1);
}
// Re-bound after the guard: a closure below cannot see flow narrowing on the destructured bindings.
const plugin: string = pluginArg;
const name: string = nameArg;
if (flags.has("--rebase") && !flags.has("--patch")) {
  console.error(`--rebase reopens an overlay.patch: ${ejectCommand(plugin, name, "rebase")}`);
  process.exit(1);
}
const root = process.cwd();
requireSubmodules(root);
const manifest = loadManifest(join(root, "curation", `${plugin}.yaml`));
// Output names must resolve exactly as build.ts resolves them (item.name ?? the scanner's
// frontmatter name), or the `npm run eject` command that build's missing-overlay error
// prints would not find its own item. The basename is the last resort for sources the
// scanner cannot see (a stale manifest entry, a source outside external/).
const components = readdirSync(join(root, "external"))
  .filter((s) => statSync(join(root, "external", s)).isDirectory())
  .flatMap((s) => scanSubmodule(join(root, "external"), s));
// An excluded copy can share the output name of the taken item (ponytail packages each skill twice).
const named = manifest.items.filter(
  (i) => (i.name ?? components.find((c) => c.sourcePath === i.source)?.name ?? basename(i.source, ".md")) === name,
);
const found = named.find((i) => !i.exclude) ?? named[0];
if (!found) {
  console.error(`No item with output name '${name}' in curation/${plugin}.yaml`);
  process.exit(1);
}
const item = found;
const comp = components.find((c) => c.sourcePath === item.source);
const src = join(root, "external", item.source);
const dest = join(root, "overlays", plugin, name);
const isDir = statSync(src).isDirectory();
// Names inside an overlay resolve against the source directory for a skill, and against the
// containing directory for a bare command/agent file — see build.ts upstreamBase.
const base = isDir ? src : dirname(src);
const patchFile = join(dest, PATCH_FILE);
// What the overlay was written against: the files a full-file overlay replaces, or the paths a
// patch touches. Both are recorded, so upstream can never move under either kind unnoticed.
const stampedNames = (): string[] =>
  existsSync(patchFile) ? patchTargets(readFileSync(patchFile, "utf8")) : listFiles(dest);

function stamp(): void {
  const lock = loadLock(root);
  const entry: LockEntry = { source: item.source, files: stampFiles(base, liveStampKeys(base, dest)) };
  // A merged body has ingredients the primary stamp cannot see, so each declared source is stamped
  // in the same act. The same-filename rule ADR-0001 gives is the default — what the source lacks
  // is recorded absent rather than left unguarded — and a declared `files` list replaces it, for the
  // merge whose ingredients live under names the overlay does not own.
  if (item.merged_from?.length) {
    entry.mergeSources = Object.fromEntries(
      item.merged_from.map((ms) => [
        ms.source,
        stampMergeFiles(join(root, "external", ms.source), ms.files ?? stampedNames()),
      ]),
    );
  }
  lock[lockKey(plugin, name)] = entry;
  saveLock(root, lock);
}

/** The stamp of a frontmatter override on an item that owns no body: its primary upstream document. */
function stampFrontmatter(): void {
  const lock = loadLock(root);
  const document = isDir ? "SKILL.md" : basename(src);
  lock[lockKey(plugin, name)] = { source: item.source, files: stampFiles(base, [document]), frontmatter: true };
  saveLock(root, lock);
}

/**
 * The content a stamp recorded, against what is on disk now. The stamp is a blob SHA, so only the
 * submodule owning the address can turn it back into text — a shallow clone or a rewritten history
 * may no longer hold the object, and losing the diff must not cost the bless.
 */
function showDrift(addr: string, file: string, sha: string): void {
  // Merge sources are addressed as directories; the primary may be a bare command or agent file,
  // whose own names resolve against the containing directory.
  const now = addr === item.source ? join(base, file) : join(root, "external", addr, file);
  if (fileStamp(now) === null) {
    console.log("  (gone upstream)");
    return;
  }
  const submodule = addr.split("/")[0] ?? addr;
  let recorded: string;
  try {
    recorded = execFileSync("git", ["-C", join(root, "external", submodule), "cat-file", "blob", sha], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: gitEnv(),
    });
  } catch {
    console.log(`  (blob ${sha.slice(0, 7)} is not in ${submodule} — the next stamp records this file unreviewed)`);
    return;
  }
  // Both sides land in one throwaway tree under the same name, so git's headers read `recorded/` and
  // `current/` instead of two absolute machine paths — the hunks are what this exists to show.
  const tmp = mkdtempSync(join(tmpdir(), "bless-"));
  let diff: string;
  try {
    const was = join(tmp, "recorded", file);
    const is = join(tmp, "current", file);
    mkdirSync(dirname(was), { recursive: true });
    mkdirSync(dirname(is), { recursive: true });
    writeFileSync(was, recorded);
    cpSync(now, is);
    try {
      // A review must show what upstream wrote, not what someone's difftool makes of it.
      const sides = [`recorded/${file}`, `current/${file}`];
      diff = execFileSync("git", ["diff", "--no-ext-diff", "--no-textconv", "--no-index", "--", ...sides], {
        cwd: tmp,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: gitEnv(),
      });
    } catch (e) {
      // --no-index exits 1 when the two sides differ, which is the only reason this is being shown.
      diff = (e as { stdout?: string }).stdout ?? "";
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(diff.trimEnd());
}

/**
 * Prints every recorded-versus-current upstream change since `prior`: one DRIFTED line per drifted
 * primary and merge-source file, each followed by its diff. Returns how many it printed.
 */
function printDrift(prior: LockEntry): number {
  const moved = [...driftedFiles(base, prior).map((f) => `${item.source}: ${f}`), ...driftedMergeSources(root, prior)];
  for (const line of moved) {
    console.log(`DRIFTED ${line}`);
    // The line reads "<address>: <file>", and an address is a directory path — so the first ": "
    // separates them. An exotic file name that also holds one costs the diff, never the report.
    const [addr = "", file = ""] = line.replace(" (appeared upstream)", "").split(": ");
    // A file that appeared over an absent stamp has no recorded content, and the line said so.
    const sha = addr === item.source ? prior.files[file] : prior.mergeSources?.[addr]?.[file];
    if (sha) {
      showDrift(addr, file, sha);
    }
  }
  return moved.length;
}

function replayLine(r: ReplayResult): string {
  switch (r.status) {
    case "applied":
      return `applied   ${r.file}`;
    case "merged":
      return `merged    ${r.file} (upstream moved inside the patched region — read the merge)`;
    case "conflict":
      return `CONFLICT  ${r.file} (${r.regions} region${r.regions === 1 ? "" : "s"})`;
    case "rejected":
      return `REJECTED  ${r.file} -> ${r.reject} (${r.detail})`;
    case "gone":
      return `GONE      ${r.file} -> ${r.reject} (upstream deleted the file)`;
  }
}

if (flags.has("--bless")) {
  // An item that owns no body but overrides frontmatter is blessed against the one upstream document
  // its override rewrites; there is no overlay directory to require.
  const frontmatterOnly = stampsFrontmatter(item);
  if (!frontmatterOnly && !existsSync(dest)) {
    console.error(`Nothing to bless: overlays/${plugin}/${name}/ does not exist`);
    process.exit(1);
  }
  // A stamp says "reviewed against this upstream". Recording it for a patch the build cannot apply
  // would bless a state the next build still refuses, so the rebase comes first.
  if (!frontmatterOnly && existsSync(patchFile)) {
    const bad = checkPatch(base, patchFile);
    if (bad) {
      console.error(
        `overlays/${plugin}/${name}/${PATCH_FILE} no longer applies to ${item.source} — blessing would record a patch the build cannot apply. Rebase it: ${ejectCommand(plugin, name, "rebase")}`,
      );
      console.error(bad);
      process.exit(1);
    }
  }
  // Re-blessing is the moment an upstream change enters the overlay unread, so everything this
  // would overwrite is shown first and only --yes accepts it (ADR-0001). A first blessing has
  // nothing recorded to compare against, and a confirmation with nothing above it is theatre.
  const prior = loadLock(root)[lockKey(plugin, name)];
  const moved = prior ? printDrift(prior) : 0;
  if (moved && !flags.has("--yes")) {
    console.error("Re-blessing records the content above as reviewed. Re-run with --yes to accept it.");
    process.exit(1);
  }
  if (frontmatterOnly) {
    stampFrontmatter();
    console.log(`Blessed the frontmatter override of ${plugin}/${name} against current upstream (${item.source}).`);
    process.exit(0);
  }
  stamp();
  const against = [item.source, ...(item.merged_from ?? []).map((ms) => ms.source)].join(", ");
  console.log(`Blessed overlays/${plugin}/${name}/ against current upstream (${against}).`);
  process.exit(0);
}

// npm eats `--`-prefixed arguments unless a `--` separator precedes them, so `npm run eject x y
// --patch` silently arrives here as a plain eject and would create the wrong kind of overlay.
if (item.body && !flags.has("--patch") && !existsSync(dest)) {
  const want = item.body === "patch" ? " --patch" : "";
  console.error(`curation/${plugin}.yaml says 'body: ${item.body}' for ${name}, but no flags reached this command.`);
  console.error(`npm strips them unless you separate them: npm run eject -- ${plugin} ${name}${want}`);
  process.exit(1);
}

if (flags.has("--patch")) {
  if ((item.as ?? comp?.type) !== "skill") {
    console.error(`${plugin}/${name}: --patch applies to skill output only — a conversion needs a full-file overlay.`);
    process.exit(1);
  }
  if (flags.has("--rebase")) {
    if (flags.has("--force")) {
      console.error("--rebase keeps the old edits and --force discards them — pass one");
      process.exit(1);
    }
    if (!existsSync(patchFile)) {
      console.error(
        item.body === "overlay"
          ? `overlays/${plugin}/${name}/ is a full-file overlay — review upstream with: ${ejectCommand(plugin, name, "bless")}`
          : `Nothing to rebase: overlays/${plugin}/${name}/${PATCH_FILE} does not exist — start a patch with: ${ejectCommand(plugin, name, "patch")}`,
      );
      process.exit(1);
    }
    if (listFiles(dest).length) {
      console.error(
        `overlays/${plugin}/${name}/ already holds a working copy — cut it with: ${ejectCommand(plugin, name, "patch")}, or delete its files (${PATCH_FILE} stays) to replay again`,
      );
      process.exit(1);
    }
    // The cut stamps everything, so the review comes first — the same show-then-record as --bless.
    const prior = loadLock(root)[lockKey(plugin, name)];
    if (prior) {
      printDrift(prior);
    }
    const tmp = mkdtempSync(join(tmpdir(), "rebase-"));
    let results: ReplayResult[];
    try {
      const work = join(tmp, "w");
      cpSync(src, work, { recursive: true, filter: copyUpstream(src) });
      results = replayPatch(work, base, readFileSync(patchFile, "utf8"));
      // The old patch stays: deleting the working-copy files abandons the rebase.
      cpSync(work, dest, { recursive: true });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    console.log(`Replayed overlays/${plugin}/${name}/${PATCH_FILE} onto ${item.source}:`);
    for (const r of results) {
      console.log(`  ${replayLine(r)}`);
    }
    const open = results.filter((r) => r.status !== "applied" && r.status !== "merged");
    if (open.some((r) => r.status === "conflict")) {
      console.log(
        "Markers: <<<<<<< ours = current upstream, ||||||| base = what the patch was cut against, >>>>>>> theirs = the old patch's result.",
      );
    }
    console.log(
      open.length
        ? `Next: resolve every conflict and .rej, delete each .rej, review, then: ${ejectCommand(plugin, name, "patch")}`
        : `Next: review the working copy, then: ${ejectCommand(plugin, name, "patch")}`,
    );
    process.exit(open.length ? 1 : 0);
  }
  if (flags.has("--force") && existsSync(patchFile)) {
    rmSync(dest, { recursive: true, force: true });
  }
  const working = listFiles(dest);
  if (!working.length) {
    // Phase 1: lay down a working copy to edit. The patch is cut from it on the second run.
    if (existsSync(join(dest, PATCH_FILE)) && !flags.has("--force")) {
      console.error(
        `overlays/${plugin}/${name}/${PATCH_FILE} already exists — reopen it on current upstream: ${ejectCommand(plugin, name, "rebase")}, or pass --force to discard it`,
      );
      process.exit(1);
    }
    mkdirSync(dest, { recursive: true });
    cpSync(src, dest, { recursive: true, filter: copyUpstream(src) });
    console.log(`Ejected ${item.source} -> overlays/${plugin}/${name}/ (working copy)`);
    console.log("Next: 1) edit the files there");
    console.log(`      2) npm run eject -- ${plugin} ${name} --patch   (turns your edits into ${PATCH_FILE})`);
    process.exit(0);
  }
  // Phase 2: cut the patch from the edited working copy.
  const patch = cutPatch(src, dest);
  if (!patch.trim()) {
    // With an old patch beside it, an unedited working copy means upstream already carries every
    // edit: the build would keep naming the rebase, which would only lead back here.
    console.error(
      existsSync(patchFile)
        ? `Upstream already carries every edit in overlays/${plugin}/${name}/${PATCH_FILE} — nothing is left to patch. Delete overlays/${plugin}/${name}/, its ${lockKey(plugin, name)} entry in overlays/${LOCK_FILE}, and body: patch on the item.`
        : `No edits found in overlays/${plugin}/${name}/ — nothing to turn into a patch.`,
    );
    process.exit(1);
  }
  const residue = cutResidue(patch);
  if (residue.length) {
    console.error(`overlays/${plugin}/${name}/ still holds replay residue — nothing was written:`);
    for (const r of residue) {
      console.error(`  ${r}`);
    }
    console.error(`Resolve each conflict, delete each .rej, then: ${ejectCommand(plugin, name, "patch")}`);
    process.exit(1);
  }
  // Verify before anything is replaced or destroyed: during a rebase overlay.patch still holds the
  // old edits, and a patch that does not apply to the very upstream it was cut from is a tooling
  // bug — losing either the old patch or the user's edits to it is unrecoverable.
  const tmp = mkdtempSync(join(tmpdir(), "cut-"));
  let bad: string | null;
  try {
    const candidate = join(tmp, PATCH_FILE);
    writeFileSync(candidate, patch);
    bad = checkPatch(base, candidate);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  if (bad) {
    console.error(
      `Cut a patch that does not apply back to ${item.source}. Your working copy and ${PATCH_FILE} are untouched.`,
    );
    console.error(bad);
    process.exit(1);
  }
  mkdirSync(dest, { recursive: true });
  writeFileSync(patchFile, patch);
  for (const f of listFiles(dest)) {
    rmSync(join(dest, f), { force: true });
  }
  for (const d of readdirSync(dest).filter((d) => d !== PATCH_FILE)) {
    rmSync(join(dest, d), { recursive: true, force: true });
  }
  stamp();
  console.log(`Cut ${patch.split("\n").length} patch lines -> overlays/${plugin}/${name}/${PATCH_FILE}`);
  // A recut, after a rebase or an edit, lands on an item that already uses the patch.
  if (item.body === "patch") {
    console.log("Next: npm run build");
  } else {
    console.log(`Next: 1) set 'body: patch' on that item in curation/${plugin}.yaml`);
    console.log("      2) npm run build");
  }
  process.exit(0);
}

if (existsSync(dest) && readdirSync(dest).length && !flags.has("--force")) {
  console.error(`overlays/${plugin}/${name}/ already exists — pass --force to overwrite your edits.`);
  process.exit(1);
}
if (isDir) {
  cpSync(src, dest, { recursive: true, filter: copyUpstream(src) });
} else {
  mkdirSync(dest, { recursive: true });
  cpSync(src, join(dest, basename(src)));
}
stamp();
// The build looks the overlay up by the SOURCE file name, not the output name, so the
// hint names the exact file to edit — renaming it there makes the build miss the overlay.
const target = isDir ? `overlays/${plugin}/${name}/` : `overlays/${plugin}/${name}/${basename(src)}`;
console.log(`Ejected ${item.source} -> ${target}`);
console.log(`Next: 1) add 'body: overlay' to that item in curation/${plugin}.yaml`);
console.log(`      2) edit ${target}  3) npm run build`);
console.log(
  `Note: a full-file overlay is hash-blessed. After an upstream change: npm run eject -- ${plugin} ${name} --bless`,
);
