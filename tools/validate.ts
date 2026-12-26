import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parse as parseYaml } from "yaml";
import {
  adaptAntigravityDocument,
  ANTIGRAVITY_CONTINUATION,
  ANTIGRAVITY_CONTINUATION_LINK,
  antigravityArtifactPath,
  antigravityDisablesModel,
  ANTIGRAVITY_SKILL_KEYS,
  collectAntigravityPathProblems,
  createAntigravityPluginManifest,
  isAntigravityHttpsUrl,
  MAX_ANTIGRAVITY_SKILL_BODY_BYTES,
} from "./lib/antigravity-plugin.ts";
import { assembleItem } from "./lib/assemble.ts";
import { loadAttributions, manifestAttributions, renderDistributionNotices } from "./lib/attribution.ts";
import { CLAUDE_INVOCATION_KEYS } from "./lib/claude-target.ts";
import {
  CODEX_SKILL_KEYS,
  createCodexMarketplace,
  createCodexPluginManifest,
  createCodexSkillAgentManifest,
  loadCodexPublisherMetadata,
  resolveCodexRepositoryPath,
} from "./lib/codex-plugin.ts";
import { parseDoc, type ParsedDoc } from "./lib/frontmatter.ts";
import { indexModes } from "./lib/git.ts";
import { everListedNames } from "./lib/ledger.ts";
import {
  type ComponentType,
  type CurationManifest,
  emitsTo,
  type Harness,
  HARNESSES,
  loadManifest,
  type SkillIntent,
  UNKNOWN_SOURCE_RULE,
} from "./lib/manifest.ts";
import { mappedSources, treeMarkdown } from "./lib/harness-files.ts";
import {
  collectOptionalReferenceProblems,
  collectRenderedOptionalGuardProblems,
  type ReferenceFile,
} from "./lib/optional-refs.ts";
import {
  findMissingModuleRequirements,
  loadModuleManifest,
  verifyModuleManifest,
  type ModuleManifest,
} from "./lib/opencode-bundle.ts";
import {
  OPENCODE_AGENT_COLOR,
  OPENCODE_AGENT_KEYS,
  OPENCODE_HIDE_KEY,
  openCodeBundlePath,
  openCodeId,
  splitOpenCodeId,
} from "./lib/opencode-target.ts";
import { collectOriginalSkillProblems, ownSkillIdentities } from "./lib/own-skills.ts";
import { LOCK_FILE, listFiles, loadLock, PATCH_FILE, stampsFrontmatter } from "./lib/overlay.ts";
import { requireSubmodules } from "./lib/preflight.ts";
import {
  extractRefs,
  scanHandoffs,
  scanPathClaims,
  scanRefs,
  scanSkillToolCalls,
  straySkillToolMentions,
} from "./lib/refs.ts";
import {
  collectIdentityProblems,
  type DeclaredItem,
  declaredItems,
  deriveModuleRequirements,
  isOmitted,
  itemRelative,
  PORTABLE_NAME,
  resolveItem,
  upstreamBase,
} from "./lib/resolve.ts";
import {
  addressOf,
  ANTIGRAVITY_TODO_NOTES,
  buildRewriteMap,
  harnessOnlyVocabulary,
  isBundledText,
  OPENCODE_TODO_NOTES,
  openCodeTodoWords,
  rewriteRefs,
  sharedVocabularyViolations,
} from "./lib/rewrite.ts";
import {
  type BundledScript,
  type Interpreter,
  scriptInterpreter,
  scriptInvocationProblems,
} from "./lib/script-invocation.ts";
import { type ComponentInfo, scanSubmodule } from "./lib/scan.ts";
import { descriptionLengthProblem, MAX_LISTED_DESCRIPTION_LENGTH } from "./lib/skill-description.ts";

export interface Finding {
  level: "error" | "warn";
  message: string;
}

const TREE_HARNESS = { plugins: "claude", opencode: "opencode", codex: "codex", antigravity: "antigravity" } as const;
const OUTPUT_TREES = Object.keys(TREE_HARNESS) as (keyof typeof TREE_HARNESS)[];

function readAntigravityDocument(file: string): ParsedDoc | undefined {
  try {
    const doc = parseDoc(readFileSync(file, "utf8"), { strict: true });
    return typeof doc.frontmatter === "object" && !Array.isArray(doc.frontmatter) ? doc : undefined;
  } catch {
    return undefined; // The integrity check names the invalid file.
  }
}

/** Markdown link targets, minus anchors and anything with a scheme (http:, mailto:, file:). */
const MD_LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;
// Exact-address only: these final-tree spellings are CSS declarations, host/file placeholders,
// CLI query fields, search qualifiers, image tags, script/module names, tracker labels, or Akka
// topic/path examples — not references to agent artifacts. Never suppress their whole namespace:
// a different address under one of these namespaces must still warn.
const NON_SYMBOL_REF_ADDRESSES = new Set([
  "a:hover",
  "active:properties",
  "align-items:center",
  "android:min",
  "app:app",
  "app:main",
  "aspire:build",
  "aspire:dev",
  "aspire:lint",
  "aspire:start",
  "azurite:latest",
  "bind:after",
  "bl:build",
  "bl:cold-build",
  "bl:first",
  "bl:graph",
  "bl:graph-build",
  "bl:noop-build",
  "bl:perf",
  "bl:second",
  "bl:warm-build",
  "bug:triage",
  "button:disabled",
  "display:flex",
  "file:example",
  "file:line",
  "for:timeout",
  "fqdn:fqdn",
  "fqdn:properties",
  "go:build",
  "h1:has-text",
  "host:port",
  "id:id",
  "is:issue",
  "justify-content:center",
  "key:value",
  "location:location",
  "mailcatcher:latest",
  "main:app",
  "monitor:latest",
  "my-app:latest",
  "my-service:latest",
  "myapp:latest",
  "name:name",
  "node:test",
  "path:line",
  "postgres:alpine",
  "postgres:latest",
  "pp:preprocess",
  "rabbitmq:management-alpine",
  "redis:alpine",
  "repo:obra",
  "resource:api",
  "severity:debug",
  "severity:error",
  "start:dev",
  "state:properties",
  "state:provisioning",
  "state:state",
  "status:error",
  "system:announcements",
  "system:redis",
  "timestamp:properties",
  "type:type",
  "validation-message:not",
  "warnaserror:nullable",
  "wayfinder:map",
  "workers:rss-poller",
]);
function linkTargets(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(MD_LINK)) {
    const raw = (m[1] as string).split("#")[0];
    if (raw && !/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
      out.push(raw);
    }
  }
  return out;
}

function* walk(dir: string, includeDirectories = false): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".git") {
      continue;
    }
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (includeDirectories) {
        yield p;
      }
      yield* walk(p, includeDirectories);
    } else {
      yield p;
    }
  }
}

// walk() cannot see links: a symlinked directory fails isDirectory() and a symlinked file is
// dropped by every caller's .md filter, so the portability check needs its own pass.
function* walkSymlinks(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".git") {
      continue;
    }
    const p = join(dir, e.name);
    if (e.isSymbolicLink()) {
      yield p;
    } else if (e.isDirectory()) {
      yield* walkSymlinks(p);
    }
  }
}

function openCodeModuleRoot(root: string, module: string): string {
  return join(root, "opencode", module);
}

function openCodeArtifact(root: string, module: string, kind: "skills" | "commands" | "agents", name: string): string {
  return join(
    openCodeModuleRoot(root, module),
    openCodeBundlePath(kind === "skills" ? "skill" : kind === "commands" ? "command" : "agent", module, name),
  );
}

interface OpenCodeIndexEntry {
  plugin: string;
  name: string;
  kind: ComponentType;
  hidden: boolean;
}

/**
 * Every emitted OpenCode artifact, keyed by its `<plugin>.<name>` ID: curated items at their resolved
 * kind, plus original skills. `hidden` reads the emitted SKILL.md, so it reflects the hide key as
 * shipped rather than as curation intends it.
 */
function openCodeIndex(
  root: string,
  manifests: CurationManifest[],
  components: ComponentInfo[],
): Map<string, OpenCodeIndexEntry> {
  const index = new Map<string, OpenCodeIndexEntry>();
  const add = (plugin: string, name: string, kind: ComponentType): void => {
    const artifact = openCodeArtifact(root, plugin, `${kind}s`, name);
    const file = kind === "skill" ? join(artifact, "SKILL.md") : artifact;
    if (!existsSync(file)) {
      return;
    }
    const metadata = kind === "skill" ? parseDoc(readFileSync(file, "utf8")).frontmatter.metadata : undefined;
    const hidden =
      typeof metadata === "object" &&
      metadata !== null &&
      !Array.isArray(metadata) &&
      (metadata as Record<string, unknown>)[OPENCODE_HIDE_KEY] === false;
    index.set(openCodeId(plugin, name), { plugin, name, kind, hidden });
  };
  for (const m of manifests) {
    for (const item of m.items) {
      if (item.exclude) {
        continue;
      }
      const { outName, outType } = resolveItem(root, m.plugin.name, item, components);
      add(m.plugin.name, outName, outType);
    }
  }
  for (const own of ownSkillIdentities(root, manifests)) {
    add(own.plugin, own.name, "skill");
  }
  return index;
}

export interface OpenCodeIdToken {
  prefix: "" | "@" | "/";
  id: string;
  line: number;
}

// The characters that make a candidate token part of a larger word or path rather than a rendered
// ID: a "/" prefix only counts after a non-path character, and an unprefixed or "@" token must not
// continue a word, a path, or a mention.
const BEFORE_SLASH_PATH = /[A-Za-z0-9._/-]/;
const BEFORE_TOKEN = /[A-Za-z0-9._/@-]/;

/**
 * Rendered OpenCode IDs (`<plugin>.<name>`, optionally `@`- or `/`-prefixed) in `text`. A token that
 * continues into `/` is a path segment and is left to the path rules; so is one preceded by a path
 * character. A trailing `.` does not end the token's eligibility, so a standalone
 * `deniz-process.yaml` in prose is a token on purpose.
 */
export function scanOpenCodeIds(text: string, plugins: string[]): OpenCodeIdToken[] {
  if (plugins.length === 0) {
    return [];
  }
  const alternation = plugins.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const token = new RegExp(`([@/]?)((?:${alternation})\\.[a-z0-9]+(?:-[a-z0-9]+)*)(?![A-Za-z0-9_/-])`, "g");
  const out: OpenCodeIdToken[] = [];
  for (const m of text.matchAll(token)) {
    const prefix = (m[1] ?? "") as OpenCodeIdToken["prefix"];
    const id = m[2] as string;
    const before = m.index > 0 ? (text[m.index - 1] as string) : "";
    if (before && (prefix === "/" ? BEFORE_SLASH_PATH : BEFORE_TOKEN).test(before)) {
      continue;
    }
    out.push({ prefix, id, line: text.slice(0, m.index).split("\n").length });
  }
  return out;
}

const lineOf = (text: string, index: number): number => text.slice(0, index).split("\n").length;

export function validateRepo(root: string): Finding[] {
  requireSubmodules(root);
  const findings: Finding[] = [];
  const manifests = readdirSync(join(root, "curation"))
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => loadManifest(join(root, "curation", f)));
  const components = readdirSync(join(root, "external"))
    .filter((s) => statSync(join(root, "external", s)).isDirectory())
    .flatMap((s) => scanSubmodule(join(root, "external"), s));
  findings.push(
    ...collectIdentityProblems(root, manifests, components).map((message) => ({ level: "error" as const, message })),
  );
  findings.push(
    ...collectOriginalSkillProblems(root, manifests).map((message) => ({ level: "error" as const, message })),
  );
  // validate records the preflight's problems and continues, so its loops read only the originals
  // that have a SKILL.md: a declaration without one is already reported above.
  const pairedItems = (m: CurationManifest): DeclaredItem[] =>
    declaredItems(root, m, components).filter(
      (declared) => declared.item || existsSync(join(root, declared.source, "SKILL.md")),
    );
  const ownSkills = ownSkillIdentities(root, manifests);
  let expectedRequirements: Map<string, string[]> | undefined;
  try {
    expectedRequirements = deriveModuleRequirements(root, manifests, components, ownSkills);
  } catch (error) {
    findings.push({
      level: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
  const firstUse = new Map<string, string>();

  // 1. manifest sources exist, plus the two curation footguns the build resolves silently
  for (const m of manifests) {
    const own = ownSkills.filter((skill) => skill.plugin === m.plugin.name).map((skill) => skill.name);
    for (const item of m.items) {
      const { comp, outName, outType } = resolveItem(root, m.plugin.name, item, components);
      if (!comp) {
        findings.push({
          level: "error",
          message: `${m.plugin.name}: unknown source ${item.source} — ${UNKNOWN_SOURCE_RULE}`,
        });
      }
      if (item.exclude) {
        continue;
      }
      const ref = `${m.plugin.name}:${outName}`;
      // 1a. same source curated twice: buildRewriteMap keys on the source, so the last item wins
      // and upstream references to the earlier one silently resolve to the later name.
      const earlier = firstUse.get(item.source);
      if (earlier === undefined) {
        firstUse.set(item.source, ref);
      } else {
        findings.push({
          level: "warn",
          message: `${item.source} is curated twice (as ${earlier} and ${ref}) — the rewrite map is last-write-wins, so upstream references to it all resolve to ${ref}; exclude one item if that is not intended`,
        });
      }
      // 1b. dead frontmatter name: the build forces the output name for skills and agents,
      // and a command is addressed by its file name, so this key never takes effect.
      const declared = item.frontmatter?.name;
      if (typeof declared === "string" && declared !== outName) {
        const fate =
          outType === "command"
            ? `a command is addressed by its file name (${outName}.md), so it is dead metadata`
            : `the build forces name: ${outName} on the output, so it is discarded`;
        findings.push({
          level: "warn",
          message: `${m.plugin.name}/${outName}: item frontmatter.name is "${declared}" but ${fate} — use the item's own name: field to rename it`,
        });
      }
      // 1c. The manifest's own key beats a hand-written frontmatter override of the same thing,
      // silently, so the override is dead weight rather than a second opinion.
      for (const k of CLAUDE_INVOCATION_KEYS) {
        if (item.invocation && item.frontmatter && k in item.frontmatter) {
          findings.push({
            level: "warn",
            message: `${m.plugin.name}/${outName}: frontmatter.${k} is overwritten by invocation: ${item.invocation} — drop one`,
          });
        }
      }
      // merged_from is a claim about the BODY, and the build reads merge stamps only for an item
      // that declares one — so a declaration without `body:` ships pristine upstream while reading
      // as a guarded merge, which is the overlay-wiring bypass below spelled a second way.
      if (item.merged_from?.length && !item.body) {
        findings.push({
          level: "error",
          message: `${m.plugin.name}/${outName}: merged_from without body: — a merge is a body edit; declare body: overlay|patch or drop merged_from`,
        });
      }
      // An address that is in no submodule has nothing to stamp, so it is a guard over nothing —
      // and the build cannot say so: an unstampable source is simply absent from the lock, which
      // reads exactly like a source nobody declared.
      for (const ms of item.merged_from ?? []) {
        if (!components.some((c) => c.sourcePath === ms.source)) {
          findings.push({
            level: "error",
            message: `${m.plugin.name}/${outName}: merged_from source not found in external/: ${ms.source}`,
          });
          continue;
        }
        // Absence means two different things either side of the filename rule. Under the rule the
        // file list comes from the overlay, so a source that lacks one is recorded absent on
        // purpose and its later appearance is drift. A file a HUMAN named is a claim about where
        // the merge drew from — misspell it and the stamp is null, guarding nothing, with the
        // all-null check silent because the other names stamped fine.
        for (const f of ms.files ?? []) {
          if (!existsSync(join(root, "external", ms.source, f))) {
            findings.push({
              level: "warn",
              message: `${m.plugin.name}/${outName}: merged_from ${ms.source} declares ${f}, which is not there — a stamp over a missing file guards nothing; check the spelling`,
            });
          }
        }
      }
      // L7. own skills are copied last and into the same directory, so one of the same name
      // overwrites the curated item at emit time — and the cross-plugin duplicate check below sees
      // the single surviving directory, never the collision.
      if (own.includes(outName)) {
        findings.push({
          level: "error",
          message: `${m.plugin.name}/${outName}: own skill skills/${m.plugin.name}/${outName}/ silently overwrites this curated item — rename one`,
        });
      }
    }
  }

  // 1c. overlay wiring. The build consults an overlay ONLY when its item says `body:`, so an
  // overlay no item claims is skipped in silence and pristine upstream ships in its place — every
  // hash and patch guard ADR-0001 specifies bypassed by simply never being consulted. That is the
  // one overlay failure the build cannot report, because from its side nothing happened.
  const claimed = new Map<
    string,
    { body: "overlay" | "patch" | undefined; exclude: boolean; overlayDir: string; frontmatterStamp: boolean }
  >();
  for (const m of manifests) {
    for (const item of m.items) {
      const { id, overlayDir } = resolveItem(root, m.plugin.name, item, components);
      claimed.set(id, {
        body: item.body,
        exclude: item.exclude === true,
        overlayDir,
        frontmatterStamp: stampsFrontmatter(item),
      });
    }
  }
  const overlaysDir = join(root, "overlays");
  for (const plugin of existsSync(overlaysDir) ? readdirSync(overlaysDir) : []) {
    const pluginDir = join(overlaysDir, plugin);
    if (!statSync(pluginDir).isDirectory()) {
      continue; // overlays.lock.json lives beside the plugin directories
    }
    for (const name of readdirSync(pluginDir)) {
      if (!statSync(join(pluginDir, name)).isDirectory()) {
        continue;
      }
      const id = `${plugin}/${name}`;
      const entry = claimed.get(id);
      if (!entry) {
        findings.push({
          level: "error",
          message: `overlays/${id}/ matches no curated item — the build never reads it; delete it, or fix the item's name in curation/${plugin}.yaml`,
        });
      } else if (!entry.body && !entry.exclude) {
        // An excluded item is exempt: nothing is emitted for it, so nothing can silently ship.
        findings.push({
          level: "error",
          message: `overlays/${id}/ exists but its item declares no body: — the build ships pristine upstream and every overlay guard is bypassed; add body: overlay or body: patch in curation/${plugin}.yaml`,
        });
      }
    }
  }
  // A lock entry claims a guard over an overlay that is not there. Nothing ships wrong, so this is
  // rot rather than a bypass — but a lock nobody can trace back to a directory is how the next
  // stale entry hides.
  const lock = loadLock(root);
  for (const key of Object.keys(lock)) {
    // A frontmatter stamp guards an override, not an overlay directory, so it is rot only once its
    // item no longer has an override without a body.
    if (lock[key]?.frontmatter === true) {
      if (!claimed.get(key)?.frontmatterStamp) {
        findings.push({
          level: "warn",
          message: `overlays/${LOCK_FILE} records a frontmatter stamp for ${key}, but that item has no frontmatter override without a body: — drop the entry`,
        });
      }
      continue;
    }
    if (!existsSync(join(overlaysDir, ...key.split("/")))) {
      findings.push({
        level: "warn",
        message: `overlays/${LOCK_FILE} records ${key} but overlays/${key}/ does not exist — drop the entry`,
      });
    }
  }
  // `eject --patch` cuts the patch and then deletes the working copy it came from. Anything left
  // beside overlay.patch is read by nothing, and the next person to edit it is not told so. A
  // warning rather than an error: `--force` re-cutting passes through this state legitimately.
  for (const [id, entry] of claimed) {
    if (entry.body !== "patch" || !existsSync(join(entry.overlayDir, PATCH_FILE))) {
      continue;
    }
    const stranded = listFiles(entry.overlayDir);
    if (stranded.length) {
      findings.push({
        level: "warn",
        message: `overlays/${id}/ holds ${stranded.join(", ")} beside ${PATCH_FILE} — a cut patch leaves no working copy, and the build reads only the patch`,
      });
    }
  }

  const pluginsDir = join(root, "plugins");

  // 1d. omit lists. A conversion reads one file and drops the rest by construction, and a pattern
  // that matches nothing removes nothing — silently, so the file you meant to drop still ships.
  for (const m of manifests) {
    for (const item of m.items) {
      if (item.exclude || !item.omit?.length) {
        continue;
      }
      const { comp, outName, outType, id } = resolveItem(root, m.plugin.name, item, components);
      if (outType !== "skill") {
        findings.push({
          level: "warn",
          message: `${id}: omit has no effect on a ${outType} — the conversion already keeps only the body of ${outName}`,
        });
        continue;
      }
      if (!comp) {
        continue; // already reported as an unknown source
      }
      const base = upstreamBase(root, item, comp);
      const upstream = existsSync(base) ? [...walk(base)].map((f) => itemRelative(base, f)) : [];
      for (const pattern of item.omit) {
        if (!upstream.some((rel) => isOmitted(rel, [pattern]))) {
          findings.push({
            level: "warn",
            message: `${id}: omit pattern ${pattern} matches nothing under ${item.source} — check the spelling, it is dropping no file`,
          });
        }
      }
    }
  }

  // 1f. harness files (curation/SCHEMA.md `harness_files`): each tree holds its own harness's file at
  // the output path, nothing there when its harness maps null, and no mapped source under its own name.
  for (const m of manifests) {
    for (const { outName, outType, intent } of pairedItems(m)) {
      const files = intent.harness_files;
      if (!files) {
        continue;
      }
      if (outType !== "skill") {
        continue; // the build refuses it before emitting anything
      }
      const folders: [Harness, string][] = [
        ["claude", `plugins/${m.plugin.name}/skills/${outName}`],
        ["opencode", `opencode/${m.plugin.name}/skills/${openCodeId(m.plugin.name, outName)}`],
        ["codex", `codex/${m.plugin.name}/skills/${outName}`],
        ["antigravity", `antigravity/${m.plugin.name}/skills/${outName}`],
      ];
      for (const [harness, folder] of folders) {
        if (!existsSync(join(root, folder))) {
          continue;
        }
        for (const [output, byHarness] of Object.entries(files)) {
          const source = byHarness[harness];
          const placed = existsSync(join(root, folder, output));
          if (source !== null && !placed) {
            findings.push({
              level: "error",
              message: `${folder}/${output}: harness_files places ${source} here, but the file is missing`,
            });
          } else if (source === null && placed) {
            findings.push({
              level: "error",
              message: `${folder}/${output}: harness_files maps no ${harness} source here, but the file exists`,
            });
          }
        }
        for (const source of mappedSources(files)) {
          if (existsSync(join(root, folder, source))) {
            findings.push({
              level: "error",
              message: `${folder}/${source}: a harness_files source ships under its own name — each tree gets it only at its output path`,
            });
          }
        }
      }
    }
  }

  // 1g. harnesses (ADR-0010): a tree the item leaves out holds no artifact of it.
  for (const m of manifests) {
    for (const { outName, outType, intent } of pairedItems(m)) {
      if (intent.harnesses === undefined) {
        continue;
      }
      const artifacts: Record<Harness, string> = {
        claude: `plugins/${m.plugin.name}/${outType}s/${outType === "skill" ? outName : `${outName}.md`}`,
        opencode: `opencode/${m.plugin.name}/${openCodeBundlePath(outType, m.plugin.name, outName)}`,
        codex: `codex/${m.plugin.name}/skills/${outName}`,
        antigravity: `antigravity/${m.plugin.name}/${antigravityArtifactPath(outType, outName)}`,
      };
      for (const harness of HARNESSES) {
        if (!emitsTo(intent, harness) && existsSync(join(root, artifacts[harness]))) {
          findings.push({
            level: "error",
            message: `${artifacts[harness]}: ${m.plugin.name}/${outName} names harnesses ${[...intent.harnesses].sort().join(", ")}, but the ${harness} tree ships it — rebuild`,
          });
        }
      }
    }
  }

  // 1e. executable bit. A Windows checkout cannot see it, so a script curated there is committed
  // 100644 while a Linux rebuild produces 0755: CI's freshness gate fails on the mode diff, and the
  // shipped script is not executable for anyone who installs the plugin. git's index is the only
  // place the bit survives such a checkout, so both sides are read from there: a curated item's
  // source from its submodule's index, an original skill's from this repository's. Untracked output
  // is skipped — it cannot be wrong yet, and it becomes visible the moment it is staged.
  const ourModes = indexModes(root, OUTPUT_TREES);
  const subModes = new Map<string, Map<string, string>>();
  let originalModes: Map<string, string> | undefined;
  for (const m of manifests) {
    for (const { item, outName, outType, source, intent } of pairedItems(m)) {
      /** The source of one built item-relative path, and its index mode. */
      let sourceOf: (rel: string) => { label: string; mode: string | undefined };
      if (item) {
        const { comp } = resolveItem(root, m.plugin.name, item, components);
        const [sub, ...rest] = item.source.split("/");
        if (!comp || !sub) {
          continue;
        }
        if (!subModes.has(sub)) {
          subModes.set(sub, indexModes(join(root, "external", sub), []));
        }
        const upstream = subModes.get(sub) ?? new Map();
        sourceOf = (rel) => ({ label: "upstream", mode: upstream.get([...rest, rel].join("/")) });
      } else {
        originalModes ??= indexModes(root, ["skills"]);
        const own = originalModes;
        sourceOf = (rel) => ({ label: `the original ${source}/${rel}`, mode: own.get(`${source}/${rel}`) });
      }
      // Each skill folder can carry different executable files through harness_files.
      const copies: (readonly [Harness, string])[] = [
        ["codex", `codex/${m.plugin.name}/skills/${outName}`],
        ...(outType !== "agent" ? [["antigravity", `antigravity/${m.plugin.name}/skills/${outName}`] as const] : []),
        ...(outType === "skill"
          ? ([
              ["claude", `plugins/${m.plugin.name}/skills/${outName}`],
              ["opencode", `opencode/${m.plugin.name}/skills/${openCodeId(m.plugin.name, outName)}`],
            ] as [Harness, string][])
          : []),
      ];
      for (const [harness, copy] of copies) {
        const builtDir = join(root, copy);
        if (!emitsTo(intent, harness) || !existsSync(builtDir)) {
          continue;
        }
        for (const file of walk(builtDir)) {
          const rel = itemRelative(builtDir, file);
          const { label, mode } = sourceOf(intent.harness_files?.[rel]?.[harness] ?? rel);
          const out = `${copy}/${rel}`;
          if (mode === "100755" && ourModes.has(out) && ourModes.get(out) !== "100755") {
            findings.push({
              level: "error",
              message: `${out}: ${label} is executable but this copy is recorded ${ourModes.get(out)} — run: git update-index --chmod=+x ${out}`,
            });
          }
        }
      }
    }
  }

  const outputNames = new Map<string, string>();
  const ownNs = new Set(manifests.map((m) => m.plugin.name));
  const upstreamNs = new Set(components.map((c) => c.namespace));
  for (const m of manifests) {
    upstreamNs.delete(m.plugin.name);
  }

  for (const dir of existsSync(pluginsDir) ? readdirSync(pluginsDir) : []) {
    for (const file of walk(join(pluginsDir, dir))) {
      const rel = relative(root, file).replaceAll("\\", "/");
      // 6. windows-hostile names / length
      if (/[<>:"|?*]/.test(basename(file))) {
        findings.push({ level: "error", message: `${rel}: invalid character for Windows` });
      }
      if (rel.length > 200) {
        findings.push({ level: "warn", message: `${rel}: path longer than 200 chars` });
      }
      if (!file.endsWith(".md")) {
        continue;
      }
      const doc = parseDoc(readFileSync(file, "utf8"));
      // 2. required frontmatter
      if (basename(file) === "SKILL.md") {
        if (!doc.frontmatter.name || !doc.frontmatter.description) {
          findings.push({ level: "error", message: `${rel}: SKILL.md missing name or description` });
        }
        const key = `skill:${String(doc.frontmatter.name)}`;
        if (outputNames.has(key) && outputNames.get(key) !== dir) {
          findings.push({
            level: "error",
            message: `duplicate skill name across plugins: ${String(doc.frontmatter.name)} (${outputNames.get(key)} and ${dir})`,
          });
        }
        outputNames.set(key, dir);
      } else if (/\/(commands|agents)\//.test(rel)) {
        if (!doc.frontmatter.description) {
          findings.push({ level: "error", message: `${rel}: missing description` });
        }
        const kind = rel.includes("/commands/") ? "command" : "agent";
        const key = `${kind}:${basename(file, ".md")}`;
        if (outputNames.has(key) && outputNames.get(key) !== dir) {
          findings.push({
            level: "error",
            message: `duplicate ${kind} name across plugins: ${basename(file, ".md")} (${outputNames.get(key)} and ${dir})`,
          });
        }
        outputNames.set(key, dir);
      }
    }
  }

  // 3. portability: a copied symlink carries an absolute local target, so it dangles in every
  // other clone. Both trees, because both are committed.
  for (const outDir of OUTPUT_TREES) {
    const dir = join(root, outDir);
    if (!existsSync(dir)) {
      continue;
    }
    for (const link of walkSymlinks(dir)) {
      findings.push({
        level: "error",
        message: `committed build output must not contain symlinks: ${relative(root, link).replaceAll("\\", "/")}`,
      });
    }
  }

  // 4. leftover upstream references — plugins/ only. opencode/ is rendered from the same bodies, so
  // scanning both reported every leftover twice; the OpenCode tree speaks dotted `<plugin>.<name>`
  // IDs, so a surviving `namespace:name` there is a leak the linker reports (L4), not a missing
  // rewrite. The scan is
  // the shared one: a leftover is by definition something the rewrite did not take, so the two must
  // agree on what a reference is, or this reports text no rewrite could ever have touched.
  const unknownRefs = new Map<string, { count: number; files: Set<string> }>();
  for (const file of existsSync(pluginsDir) ? walk(pluginsDir) : []) {
    if (!file.endsWith(".md")) {
      continue;
    }
    const rel = relative(root, file).replaceAll("\\", "/");
    for (const ref of extractRefs(readFileSync(file, "utf8"))) {
      if (NON_SYMBOL_REF_ADDRESSES.has(ref.address)) {
        continue;
      }
      if (upstreamNs.has(ref.ns)) {
        findings.push({
          level: "warn",
          message: `${rel}: unrewritten upstream reference ${ref.address} — include it in a manifest or eject and edit the reference out`,
        });
      } else if (!ownNs.has(ref.ns)) {
        const unknown = unknownRefs.get(ref.ns) ?? { count: 0, files: new Set<string>() };
        unknown.count += 1;
        unknown.files.add(rel);
        unknownRefs.set(ref.ns, unknown);
      }
    }
  }
  for (const [ns, { count, files }] of [...unknownRefs].sort(([a], [b]) => a.localeCompare(b))) {
    const examples = [...files].sort().slice(0, 3);
    findings.push({
      level: "warn",
      message: `unknown reference namespace ${ns}: ${count} occurrence${count === 1 ? "" : "s"}; examples: ${examples.join(", ")} — curate the namespace, edit the reference, or allowlist an exact prose address`,
    });
  }

  // Module bundle integrity — before linker analysis so a broken file set is named first.
  const moduleNames = manifests.map((m) => m.plugin.name);
  const expectedModules = new Set(moduleNames);
  const ocDir = join(root, "opencode");
  const actualModules = existsSync(ocDir)
    ? readdirSync(ocDir, { withFileTypes: true })
        .filter((entry) => !entry.isSymbolicLink() && entry.isDirectory())
        .map((entry) => entry.name)
    : [];
  const foldedExpected = new Map<string, string[]>();
  for (const name of moduleNames) {
    const key = name.toLocaleLowerCase("en-US");
    const group = foldedExpected.get(key);
    if (group) {
      group.push(name);
    } else {
      foldedExpected.set(key, [name]);
    }
  }
  for (const group of foldedExpected.values()) {
    if (group.length < 2) {
      continue;
    }
    const sorted = [...group].sort((a, b) => a.localeCompare(b));
    const first = sorted[0];
    if (!first) {
      continue;
    }
    for (const alias of sorted.slice(1)) {
      findings.push({
        level: "error",
        message: `opencode/${alias}: case alias: ${alias} aliases ${first} on a case-insensitive filesystem`,
      });
    }
  }
  for (const dir of actualModules) {
    if (!expectedModules.has(dir)) {
      findings.push({
        level: "error",
        message: `unexpected directory under opencode/: ${dir}`,
      });
    }
  }
  for (const name of moduleNames) {
    if (!actualModules.includes(name)) {
      findings.push({
        level: "error",
        message: `missing Module root opencode/${name}`,
      });
    }
  }
  const loadedModules = Object.create(null) as Record<string, { requiredModules: readonly string[] }>;
  for (const m of manifests) {
    const moduleRoot = openCodeModuleRoot(root, m.plugin.name);
    let rootStat: ReturnType<typeof lstatSync> | undefined;
    try {
      rootStat = lstatSync(moduleRoot);
    } catch {
      continue;
    }
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      continue;
    }
    const manifestPath = join(moduleRoot, "manifest.json");
    if (!existsSync(manifestPath)) {
      findings.push({
        level: "error",
        message: `opencode/${m.plugin.name}/manifest.json is missing`,
      });
      continue;
    }
    let manifest: ModuleManifest;
    try {
      manifest = loadModuleManifest(manifestPath);
    } catch (error) {
      findings.push({
        level: "error",
        message: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    if (manifest.module !== m.plugin.name) {
      findings.push({
        level: "error",
        message: `opencode/${m.plugin.name}: Module name ${manifest.module} does not match ${m.plugin.name}`,
      });
    }
    if (manifest.version !== m.plugin.version) {
      findings.push({
        level: "error",
        message: `opencode/${m.plugin.name}: Module version ${manifest.version} does not match ${m.plugin.version}`,
      });
    }
    loadedModules[manifest.module] = { requiredModules: manifest.requiredModules };
    const expected = expectedRequirements?.get(m.plugin.name);
    if (
      expected !== undefined &&
      (manifest.requiredModules.length !== expected.length ||
        manifest.requiredModules.some((name, index) => name !== expected[index]))
    ) {
      findings.push({
        level: "error",
        message: `opencode/${m.plugin.name}: required Modules do not match curation`,
      });
    }
    for (const finding of verifyModuleManifest(moduleRoot, manifest, { caseInsensitive: true })) {
      findings.push({
        level: "error",
        message: `opencode/${m.plugin.name}/${finding.path}: ${finding.code.replaceAll("_", " ")}: ${finding.message}`,
      });
    }
  }
  for (const missing of findMissingModuleRequirements(loadedModules)) {
    findings.push({
      level: "error",
      message: `${missing.module} requires ${missing.requiredModule}`,
    });
  }

  // 4b. reference linking (ADR-0008). Facts are read in the Claude tree's spelling, before rendering.
  // Every tree ships an item's Markdown except its harness_files outputs, so a fact in a shared file
  // is checked against every harness's reach, and a fact in a harness's own file against that
  // harness's alone. OpenCode 2 gives every item one artifact at its ID whatever its invocation: the
  // model reaches a skill unless it carries the hide key, and a user can attach any skill or agent or
  // run a command. Codex emits every item as a skill: the model reaches it unless its policy turns
  // implicit invocation off, and the user can always invoke it.
  const ocIndex = openCodeIndex(root, manifests, components);
  interface TargetState {
    plugin: string;
    modelReachClaude: boolean;
    userReachClaude: boolean;
    ocModel: boolean;
    ocUser: boolean;
    ocKind?: ComponentType;
    codexModel: boolean;
    codexUser: boolean;
    antigravityModel: boolean;
    antigravityUser: boolean;
    /** The trees the target ships to, when `harnesses` narrows it (ADR-0010). */
    harnesses?: readonly Harness[] | undefined;
  }
  const ocState = (plugin: string, name: string): Pick<TargetState, "ocModel" | "ocUser" | "ocKind"> => {
    const entry = ocIndex.get(openCodeId(plugin, name));
    return entry
      ? { ocModel: entry.kind === "skill" && !entry.hidden, ocUser: true, ocKind: entry.kind }
      : { ocModel: false, ocUser: false };
  };
  const codexState = (plugin: string, name: string): Pick<TargetState, "codexModel" | "codexUser"> => {
    const skill = join(root, "codex", plugin, "skills", name);
    if (!existsSync(join(skill, "SKILL.md"))) {
      return { codexModel: false, codexUser: false };
    }
    const policyFile = join(skill, "agents", "openai.yaml");
    let implicit = true;
    if (existsSync(policyFile)) {
      try {
        const policy = parseYaml(readFileSync(policyFile, "utf8")) as {
          policy?: { allow_implicit_invocation?: unknown };
        };
        implicit = policy?.policy?.allow_implicit_invocation !== false;
      } catch {
        // The Codex policy check reports an unreadable file.
      }
    }
    return { codexModel: implicit, codexUser: true };
  };
  const antigravityState = (
    plugin: string,
    name: string,
  ): Pick<TargetState, "antigravityModel" | "antigravityUser"> => {
    const path = join(root, "antigravity", plugin, antigravityArtifactPath("skill", name));
    const skill = existsSync(path) && lstatSync(path).isFile();
    const doc = skill ? readAntigravityDocument(path) : undefined;
    return {
      antigravityUser: skill,
      antigravityModel: doc !== undefined && doc.frontmatter["disable-model-invocation"] !== true,
    };
  };
  const targetState = new Map<string, TargetState>();
  for (const plugin of existsSync(pluginsDir) ? readdirSync(pluginsDir) : []) {
    const skillsDir = join(pluginsDir, plugin, "skills");
    for (const name of existsSync(skillsDir) ? readdirSync(skillsDir) : []) {
      const doc = parseDoc(readFileSync(join(skillsDir, name, "SKILL.md"), "utf8"));
      targetState.set(name, {
        plugin,
        modelReachClaude: doc.frontmatter["disable-model-invocation"] !== true,
        userReachClaude: doc.frontmatter["user-invocable"] !== false,
        ...ocState(plugin, name),
        ...codexState(plugin, name),
        ...antigravityState(plugin, name),
      });
    }
    for (const kind of ["commands", "agents"] as const) {
      const dir = join(pluginsDir, plugin, kind);
      for (const f of existsSync(dir) ? readdirSync(dir) : []) {
        const name = basename(f, ".md");
        targetState.set(name, {
          plugin,
          modelReachClaude: kind === "commands", // agents are dispatched, not skill-invoked
          userReachClaude: true,
          ...ocState(plugin, name),
          ...codexState(plugin, name),
          ...antigravityState(plugin, name),
        });
      }
    }
  }
  // The Claude tree states reach for every item it ships; an item it does not ship (harnesses) is a
  // target through the other trees alone, and every narrowed target carries its tree list.
  for (const manifest of manifests) {
    for (const declared of declaredItems(root, manifest, components)) {
      const state = targetState.get(declared.outName);
      if (state?.plugin === manifest.plugin.name) {
        state.harnesses = declared.intent.harnesses;
      } else if (!state && !emitsTo(declared.intent, "claude")) {
        targetState.set(declared.outName, {
          plugin: manifest.plugin.name,
          modelReachClaude: false,
          userReachClaude: false,
          ...ocState(manifest.plugin.name, declared.outName),
          ...codexState(manifest.plugin.name, declared.outName),
          ...antigravityState(manifest.plugin.name, declared.outName),
          harnesses: declared.intent.harnesses,
        });
      }
    }
  }
  const optionalOwners = new Map(
    manifests.flatMap((manifest) =>
      declaredItems(root, manifest, components)
        .filter((item) => targetState.get(item.outName)?.plugin === item.plugin)
        .map((item): [string, string] => [item.outName, item.plugin]),
    ),
  );
  // The handoff universe (references-and-linking.md "Handoff templates"): every scanned upstream
  // address and frontmatter name, every manifest output name (excluded included), every original skill,
  // and every output name a committed ledger has listed.
  const estateNames = new Set<string>();
  for (const c of components) {
    estateNames.add(addressOf(c));
    estateNames.add(c.name);
  }
  for (const m of manifests) {
    for (const item of m.items) {
      estateNames.add(resolveItem(root, m.plugin.name, item, components).outName);
    }
  }
  for (const own of ownSkills) {
    estateNames.add(own.name);
  }
  for (const n of everListedNames(root)) {
    estateNames.add(n);
  }
  const ocModelCause = (t: TargetState): string =>
    !t.ocUser
      ? "no OpenCode artifact"
      : t.ocKind === "skill"
        ? `hidden from the OpenCode model (${OPENCODE_HIDE_KEY})`
        : `an OpenCode ${t.ocKind ?? "artifact"}, not a skill`;
  /** Why the model cannot reach `t` in one harness's tree, or undefined when it can. */
  const modelMiss = (t: TargetState, harness: Harness): string | undefined => {
    switch (harness) {
      case "claude":
        return t.modelReachClaude ? undefined : "disable-model-invocation in the Claude tree";
      case "opencode":
        return t.ocModel ? undefined : ocModelCause(t);
      case "codex":
        return t.codexModel
          ? undefined
          : t.codexUser
            ? "allow_implicit_invocation: false in the Codex tree"
            : "no Codex skill";
      case "antigravity":
        return t.antigravityModel
          ? undefined
          : t.antigravityUser
            ? "disable-model-invocation in the Antigravity tree"
            : "no Antigravity skill";
    }
  };
  /** Why the user cannot reach `t` in one harness's tree, or undefined when they can. */
  const userMiss = (t: TargetState, harness: Harness): string | undefined => {
    switch (harness) {
      case "claude":
        return t.userReachClaude ? undefined : "user-invocable: false in the Claude tree";
      case "opencode":
        return t.ocUser ? undefined : "no OpenCode artifact";
      case "codex":
        return t.codexUser ? undefined : "no Codex skill";
      case "antigravity":
        return t.antigravityUser ? undefined : "no Antigravity skill";
    }
  };
  /**
   * Links every own fact of one shipped file against the harnesses whose trees ship it. A model fact
   * naming the item itself (`self`, as in "Part of ns:name") is no dependency and no model-edge: it
   * only sets `selfNamed`, which keeps a declared self-entry from reading as stale.
   */
  const linkFacts = (
    rel: string,
    text: string,
    harnesses: readonly Harness[],
    derived: Set<string>,
    optional: Set<string>,
    self: { plugin: string; name: string; named: boolean },
  ): void => {
    for (const ref of extractRefs(text)) {
      if (!ownNs.has(ref.ns)) {
        continue; // upstream-namespace leftovers stay section 4's warning, not the linker's
      }
      const t = targetState.get(ref.name);
      if (!t || t.plugin !== ref.ns) {
        findings.push({
          level: "error",
          message: `${rel}: dangling reference ${ref.address} — no built output has that name`,
        });
        continue;
      }
      if (ref.kind === "model" && ref.ns === self.plugin && ref.name === self.name) {
        self.named = true;
        continue;
      }
      if (ref.kind === "model" && !optional.has(ref.name)) {
        derived.add(ref.name);
      }
      // A tree that does not ship the target (harnesses) has nothing to reach (ADR-0010): the fact
      // belongs in a file only the target's trees ship.
      const absent = harnesses.filter((harness) => t.harnesses !== undefined && !t.harnesses.includes(harness));
      if (absent.length) {
        findings.push({
          level: "error",
          message: `${rel}: ${ref.kind === "model" ? "model-edge" : "pointer"} to ${ref.name}: the ${absent.join(" and ")} ${absent.length > 1 ? "trees do" : "tree does"} not ship it (harnesses in curation/${t.plugin}.yaml) — name it only from files those trees do not ship`,
        });
      }
      const present = harnesses.filter((harness) => !absent.includes(harness));
      if (ref.kind === "model") {
        const cause = present.map((harness) => modelMiss(t, harness)).find((miss) => miss !== undefined);
        if (cause) {
          findings.push({
            level: "error",
            message: `${rel}: model-edge to a target the model cannot reach: ${ref.name} (${cause}) — make the target auto/both, or spell the reference /${ref.address} if the human is the audience`,
          });
        }
      } else {
        const cause = present.map((harness) => userMiss(t, harness)).find((miss) => miss !== undefined);
        if (cause) {
          findings.push({
            level: "error",
            message: `${rel}: pointer to a target the user cannot reach: ${ref.name} (${cause}) — make the target manual/both, or drop the slash if the model is the audience`,
          });
        }
      }
    }
  };
  // A non-Claude harness_files source ships in no tree in the Claude spelling facts are read in, so
  // a curated item is assembled again, as the build assembles it, to read the source itself. An
  // original skill's source is read from its directory, which assembly copies unchanged.
  const rewriteMap = buildRewriteMap(manifests, components, ownSkills);
  let staging: string | undefined;
  /** The neutral item folder: an original skill's own directory, or a curated item assembled again. */
  const neutralDirs = new Map<string, string | undefined>();
  const neutralDir = (m: CurationManifest, declared: DeclaredItem, id: string): string | undefined => {
    const { item } = declared;
    if (!item) {
      return join(root, declared.source);
    }
    if (neutralDirs.has(id)) {
      return neutralDirs.get(id);
    }
    let dir: string | undefined;
    try {
      staging ??= mkdtempSync(join(tmpdir(), "validate-harness-files-"));
      dir = assembleItem(root, staging, m, item, components)?.dir;
    } catch (error) {
      findings.push({
        level: "error",
        message: `${id}: cannot assemble the item to read its harness_files sources — ${error instanceof Error ? error.message : String(error)}`,
      });
    }
    neutralDirs.set(id, dir);
    return dir;
  };
  const harnessSourceReader = (m: CurationManifest, declared: DeclaredItem, id: string) => {
    const dir = neutralDir(m, declared, id);
    return dir === undefined ? undefined : (source: string) => readFileSync(join(dir, ...source.split("/")), "utf8");
  };
  /** Folders outside the Claude tree whose Markdown the interpreter check reads (harnesses). */
  const neutralSkillFolders: string[] = [];
  const antigravityUpstreamPolicy = new Map<string, unknown>();
  /**
   * Each non-Claude harness's own harness_files sources, in the Claude spelling, for the text checks
   * below that read the Claude tree: `claudeAbs` is the same path in the Claude skill folder.
   */
  const harnessOwnFiles: { rel: string; text: string; claudeAbs: string; skillFolder: string }[] = [];

  try {
    for (const m of manifests) {
      for (const declared of pairedItems(m)) {
        const { outName, outType, intent } = declared;
        const id = `${m.plugin.name}/${outName}`;
        const built = join(
          pluginsDir,
          m.plugin.name,
          outType === "skill" ? join("skills", outName) : join(`${outType}s`, `${outName}.md`),
        );
        // The Claude tree is the canonical spelling; an item it does not ship (harnesses) is read from
        // its neutral folder in that spelling, and its first own tree labels the shared files.
        const inClaude = emitsTo(intent, "claude");
        const emitting = (["claude", "opencode", "codex", "antigravity"] as const).filter((harness) =>
          emitsTo(intent, harness),
        );
        const primary: Harness = emitting[0] ?? "claude";
        if (inClaude && !existsSync(built)) {
          continue;
        }
        const files = intent.harness_files;
        const neutral = inClaude ? undefined : neutralDir(m, declared, id);
        if (!inClaude && neutral === undefined) {
          continue;
        }
        const mapped = new Set(files ? mappedSources(files) : []);
        const shipped = neutral
          ? listFiles(neutral)
              .filter((f) => f.endsWith(".md") && !mapped.has(f) && (outType === "skill" || f === "SKILL.md"))
              .map((f) => ({
                path: outType === "skill" ? f : "",
                text: rewriteRefs(readFileSync(join(neutral, f), "utf8"), rewriteMap, "claude"),
              }))
          : outType === "skill"
            ? [...walk(built)]
                .filter((f) => f.endsWith(".md"))
                .map((f) => ({ path: relative(built, f).replaceAll("\\", "/"), text: readFileSync(f, "utf8") }))
            : [{ path: "", text: readFileSync(built, "utf8") }];
        if (neutral && outType === "skill") {
          neutralSkillFolders.push(neutral);
        }
        const folder: Record<Harness, string> = {
          claude: relative(root, built).replaceAll("\\", "/"),
          opencode: `opencode/${m.plugin.name}/skills/${openCodeId(m.plugin.name, outName)}`,
          codex: `codex/${m.plugin.name}/skills/${outName}`,
          antigravity: `antigravity/${m.plugin.name}/${outType === "agent" ? antigravityArtifactPath(outType, outName) : `skills/${outName}`}`,
        };
        const relIn = (harness: Harness, path: string): string =>
          path === "" ? folder[harness] : `${folder[harness]}/${path}`;
        const derived = new Set<string>();
        const optional = new Set(intent.optional_refs ?? []);
        const self = { plugin: m.plugin.name, name: outName, named: false };
        const referenceFiles: ReferenceFile[] = [];
        const readSource = files || outType !== "skill" ? harnessSourceReader(m, declared, id) : undefined;
        if (outType === "skill" && intent.invocation === undefined && emitsTo(intent, "antigravity")) {
          const source = neutral ?? neutralDir(m, declared, id);
          if (source) {
            const doc = parseDoc(readFileSync(join(source, "SKILL.md"), "utf8"));
            antigravityUpstreamPolicy.set(id, doc.frontmatter["disable-model-invocation"]);
          }
        }
        for (const file of treeMarkdown(
          shipped,
          files,
          primary,
          inClaude ? () => "" : (readSource ?? (() => "")),
          rewriteMap,
        )) {
          const reach = file.own ? [primary] : emitting;
          referenceFiles.push({ path: relIn(primary, file.path), text: file.text, harnesses: reach });
          linkFacts(relIn(primary, file.path), file.text, reach, derived, optional, self);
          if (neutral) {
            // Read by the Claude-tree text checks below as if it sat in the Claude folder.
            harnessOwnFiles.push({
              rel: relIn(primary, file.path),
              text: file.text,
              claudeAbs: join(neutral, ...file.path.split("/")),
              skillFolder: neutral,
            });
          }
        }
        for (const harness of ["opencode", "codex", "antigravity"] as const) {
          if (!files || !readSource || harness === primary || !emitsTo(intent, harness)) {
            continue;
          }
          for (const file of treeMarkdown(shipped, files, harness, readSource, rewriteMap)) {
            if (file.own) {
              referenceFiles.push({ path: relIn(harness, file.path), text: file.text, harnesses: [harness] });
              linkFacts(relIn(harness, file.path), file.text, [harness], derived, optional, self);
              harnessOwnFiles.push({
                rel: relIn(harness, file.path),
                text: file.text,
                claudeAbs: join(built, ...file.path.split("/")),
                skillFolder: built,
              });
            }
          }
        }
        const bundledHarnesses = outType === "command" ? (["codex", "antigravity"] as const) : (["codex"] as const);
        for (const harness of outType !== "skill" && readSource ? bundledHarnesses : []) {
          if (!emitsTo(intent, harness) || !readSource) {
            continue;
          }
          const skillDir = join(root, folder[harness]);
          for (const path of existsSync(skillDir) ? walk(skillDir) : []) {
            const bundled = relative(skillDir, path).replaceAll("\\", "/");
            if (!bundled.endsWith(".md") || bundled === "SKILL.md") {
              continue;
            }
            try {
              const text = rewriteRefs(readSource(bundled), rewriteMap, "claude");
              referenceFiles.push({ path: relIn(harness, bundled), text, harnesses: [harness] });
              linkFacts(relIn(harness, bundled), text, [harness], derived, optional, self);
            } catch (error) {
              findings.push({
                level: "error",
                message: `${id}: cannot read canonical ${harness} bundled Markdown ${bundled} — ${error instanceof Error ? error.message : String(error)}`,
              });
            }
          }
        }
        for (const message of collectOptionalReferenceProblems(
          id,
          intent,
          referenceFiles,
          optionalOwners,
          expectedRequirements?.get(m.plugin.name),
        )) {
          findings.push({ level: "error", message });
        }
        for (const harness of ["opencode", "codex", "antigravity"] as const) {
          const native =
            harness === "opencode"
              ? join(root, "opencode", m.plugin.name, openCodeBundlePath(outType, m.plugin.name, outName))
              : join(root, folder[harness]);
          const paths = !existsSync(native)
            ? []
            : harness === "codex" || outType === "skill" || (harness === "antigravity" && outType === "command")
              ? [...walk(native)].filter((path) => path.endsWith(".md"))
              : [native];
          for (const path of paths) {
            for (const message of collectRenderedOptionalGuardProblems(
              { path: relative(root, path).replaceAll("\\", "/"), text: readFileSync(path, "utf8") },
              harness,
              intent,
              optionalOwners,
            )) {
              findings.push({ level: "error", message });
            }
          }
        }
        const dependsOn = new Set(intent.depends_on ?? []);
        const dependsOnKey = declared.item ? "depends_on" : `original_skills.${outName}.depends_on`;
        for (const d of derived) {
          if (!dependsOn.has(d)) {
            findings.push({
              level: "error",
              message: `${id}: undeclared dependency: ${d} — add it to ${dependsOnKey} in curation/${m.plugin.name}.yaml`,
            });
          }
        }
        for (const d of dependsOn) {
          // A declared self-entry stays legal while the body names itself, and is stale once it does not.
          if (!derived.has(d) && !(d === outName && self.named)) {
            findings.push({
              level: "error",
              message: `${id}: stale depends_on: ${d} — no model-edge in any tree's shipped body references it`,
            });
          }
        }
      }
    }
  } finally {
    if (staging) {
      rmSync(staging, { recursive: true, force: true });
    }
  }

  // H1: the skill-tool call is a handoff template (references-and-linking.md). Checked on the
  // canonical tree, where a handle still carries its namespace, and on every other harness's own
  // harness_files source in that spelling; the linker and O1 then check the target.
  const checkHandoffs = (rel: string, text: string): void => {
    for (const call of scanSkillToolCalls(text)) {
      for (const payload of call.payloads) {
        const refs = scanRefs(payload.text);
        const ref = refs[0];
        const fact = refs.length === 1 && ref?.kind === "model" && ref.address === payload.text && ownNs.has(ref.ns);
        if (!fact) {
          findings.push({
            level: "error",
            message: `${rel}:${lineOf(text, payload.index)}: skill-tool handle "${payload.text}" is not a namespaced fact — author it as "ns:${payload.text}" with a matching depends_on`,
          });
        }
      }
    }
    for (const index of straySkillToolMentions(text)) {
      findings.push({
        level: "error",
        message: `${rel}:${lineOf(text, index)}: "skill tool" outside a recognized skill-tool call — reword it into a form in curation/SCHEMA.md Dependencies`,
      });
    }
    // H2–H4: the imperative, direct-load, and route templates. A name outside the estate is silent.
    for (const hit of scanHandoffs(text)) {
      if (!estateNames.has(hit.name)) {
        continue;
      }
      const at = `${rel}:${lineOf(text, hit.index)}`;
      findings.push({
        level: "error",
        message: targetState.has(hit.name)
          ? `${at}: load-bearing handoff names \`${hit.name}\` bare — author it as ns:${hit.name} with depends_on, or /ns:${hit.name} if the human is the audience`
          : `${at}: load-bearing handoff names \`${hit.name}\`, which this estate does not emit — reroute or remove it`,
      });
    }
  };
  for (const file of existsSync(pluginsDir) ? [...walk(pluginsDir)].filter((f) => f.endsWith(".md")) : []) {
    checkHandoffs(relative(root, file).replaceAll("\\", "/"), readFileSync(file, "utf8"));
  }
  for (const own of harnessOwnFiles) {
    checkHandoffs(own.rel, own.text);
  }

  // L4: output namespaces must never reach the OpenCode tree — it addresses items by dotted ID.
  for (const file of existsSync(ocDir) ? [...walk(ocDir)].filter((f) => f.endsWith(".md")) : []) {
    for (const ref of extractRefs(readFileSync(file, "utf8"))) {
      if (ownNs.has(ref.ns)) {
        findings.push({
          level: "error",
          message: `${relative(root, file).replaceAll("\\", "/")}: output namespace leaked into opencode/: ${ref.address}`,
        });
      }
    }
  }

  // I: a body that runs a bundled script names its interpreter (curation/SCHEMA.md "Bundled scripts").
  // Read on the Claude tree, whose prose the other trees share with OpenCode's folders respelled, and
  // on each other harness's own harness_files source, resolved as if it sat in the Claude folder.
  const pluginsSkillDirs = existsSync(pluginsDir)
    ? readdirSync(pluginsDir).map((plugin) => join(pluginsDir, plugin, "skills"))
    : [];
  const insideSkills = (abs: string): boolean =>
    [...pluginsSkillDirs, ...neutralSkillFolders].some((dir) => {
      const rel = relative(dir, abs);
      return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
    });
  const scriptAt = new Map<string, Interpreter | undefined>();
  const interpreterOf = (abs: string): Interpreter | undefined => {
    if (!scriptAt.has(abs)) {
      let found: Interpreter | undefined;
      if (insideSkills(abs) && existsSync(abs) && statSync(abs).isFile()) {
        const firstLine = readFileSync(abs, "utf8").split("\n", 1)[0] ?? "";
        found = scriptInterpreter(basename(abs), firstLine);
      }
      scriptAt.set(abs, found);
    }
    return scriptAt.get(abs);
  };
  const checkInterpreters = (rel: string, text: string, abs: string, skillFolder: string): void => {
    const resolveScript = (token: string): BundledScript | undefined => {
      // A `<skill-directory>/`-style placeholder and a leading `./` are spelling, not path.
      const spelled = token.replace(/^<[^>/\s]+>\//, "").replace(/^\.\//, "");
      for (const base of [dirname(abs), skillFolder]) {
        const interpreter = interpreterOf(resolve(base, spelled));
        if (interpreter) {
          return { path: spelled, interpreter };
        }
      }
      return undefined;
    };
    for (const problem of scriptInvocationProblems(text, resolveScript)) {
      findings.push({ level: "error", message: `${rel}:${lineOf(text, problem.index)}: ${problem.message}` });
    }
  };
  for (const skillsDir of pluginsSkillDirs) {
    for (const folder of existsSync(skillsDir) ? readdirSync(skillsDir) : []) {
      const skillFolder = join(skillsDir, folder);
      if (!statSync(skillFolder).isDirectory()) {
        continue;
      }
      for (const file of listFiles(skillFolder).filter((f) => f.endsWith(".md"))) {
        const abs = join(skillFolder, file);
        checkInterpreters(relative(root, abs).replaceAll("\\", "/"), readFileSync(abs, "utf8"), abs, skillFolder);
      }
    }
  }
  for (const own of harnessOwnFiles) {
    checkInterpreters(own.rel, own.text, own.claudeAbs, own.skillFolder);
  }

  // V: each harness's tool words must not reach another harness's tree, which has no such tool.
  // Phrasing renders Claude Code's dispatch words; the others live only in harness_files notes.
  const vocabularyLabel: Record<Harness, string> = {
    claude: "Claude",
    opencode: "OpenCode",
    codex: "Codex",
    antigravity: "Antigravity",
  };
  for (const tree of OUTPUT_TREES) {
    const dir = join(root, tree);
    for (const file of existsSync(dir) ? [...walk(dir)].filter((f) => f.endsWith(".md")) : []) {
      const rel = relative(root, file).replaceAll("\\", "/");
      const text = readFileSync(file, "utf8");
      for (const harness of HARNESSES.filter((h) => h !== TREE_HARNESS[tree])) {
        const label = vocabularyLabel[harness];
        const remedy =
          harness === "claude"
            ? "reword it into a form the harness phrasing renders (curation/SCHEMA.md Dependencies)"
            : `move it into the item's harness_files notes for ${label} (curation/SCHEMA.md harness_files)`;
        for (const hit of harnessOnlyVocabulary(text, harness)) {
          findings.push({
            level: "error",
            message: `${rel}:${lineOf(text, hit.index)}: ${label}-only vocabulary "${hit.match}" in ${tree}/ — ${remedy}`,
          });
        }
      }
      for (const hit of sharedVocabularyViolations(text, TREE_HARNESS[tree])) {
        findings.push({
          level: "error",
          message: `${rel}:${lineOf(text, hit.index)}: Codex and Antigravity vocabulary "${hit.match}" in ${tree}/ — move it into the item's harness_files notes for those harnesses`,
        });
      }
      // Check prose in harnesses without a native checklist tool, except their tool notes.
      const todoChecked =
        (tree === "opencode" && rel !== `opencode/${OPENCODE_TODO_NOTES}`) ||
        (tree === "antigravity" && rel !== `antigravity/${ANTIGRAVITY_TODO_NOTES}`);
      for (const hit of todoChecked ? openCodeTodoWords(text) : []) {
        const label = tree === "opencode" ? "OpenCode 2" : "Antigravity";
        findings.push({
          level: "error",
          message: `${rel}:${lineOf(text, hit.index)}: todo word "${hit.match}" outside code in ${tree}/ — ${label} has no todo tool: reword it, write a code marker as code, or add a row to the todo table (references-and-linking.md Harness phrasing)`,
        });
      }
    }
  }

  // D: the shared skill description limit (transformation-and-emission.md) on the text each tree
  // ships. Rendering lengthens a namespaced fact by its plugin prefix, by a different amount per
  // harness, so every emitted skill in every tree is read rather than the neutral source.
  for (const tree of OUTPUT_TREES) {
    const treeDir = join(root, tree);
    for (const module of existsSync(treeDir) ? readdirSync(treeDir, { withFileTypes: true }) : []) {
      const skillsDir = join(treeDir, module.name, "skills");
      if (!module.isDirectory() || !existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) {
        continue;
      }
      for (const skill of readdirSync(skillsDir, { withFileTypes: true })) {
        const file = join(skillsDir, skill.name, "SKILL.md");
        if (!skill.isDirectory() || !existsSync(file)) {
          continue;
        }
        const doc = tree === "antigravity" ? readAntigravityDocument(file) : parseDoc(readFileSync(file, "utf8"));
        const description = doc?.frontmatter.description;
        const problem =
          typeof description === "string"
            ? descriptionLengthProblem(`${tree}/${module.name}/skills/${skill.name}/SKILL.md`, description)
            : undefined;
        if (problem) {
          findings.push({ level: "error", message: problem });
        }
        if (
          tree === "plugins" &&
          typeof description === "string" &&
          description.length > MAX_LISTED_DESCRIPTION_LENGTH &&
          doc?.frontmatter["disable-model-invocation"] !== true
        ) {
          findings.push({
            level: "error",
            message: `plugins/${module.name}/skills/${skill.name}/SKILL.md: description is ${description.length} characters; harnesses cut the skill list, so shorten it to ${MAX_LISTED_DESCRIPTION_LENGTH} in the item's \`frontmatter:\`, triggers and exclusions first`,
          });
        }
      }
    }
  }

  // O1, O4–O6: the OpenCode tree addresses items by dotted ID, so every rendered ID and every
  // artifact's shape is checked against what was actually emitted.
  const kindLabel = { "": "item", "@": "skill or agent", "/": "command" } as const;
  const prefixFits = (prefix: OpenCodeIdToken["prefix"], kind: ComponentType): boolean =>
    prefix === "" || (prefix === "@" ? kind === "skill" || kind === "agent" : kind === "command");
  for (const file of existsSync(ocDir) ? [...walk(ocDir)].filter((f) => f.endsWith(".md")) : []) {
    const rel = relative(root, file).replaceAll("\\", "/");
    const text = readFileSync(file, "utf8");
    // O1: every rendered ID names an emitted artifact whose kind its prefix can address.
    for (const token of scanOpenCodeIds(text, moduleNames)) {
      const entry = ocIndex.get(token.id);
      if (!entry || !prefixFits(token.prefix, entry.kind)) {
        findings.push({
          level: "error",
          message: `${rel}:${token.line}: rendered OpenCode ID ${token.prefix}${token.id} does not name an emitted ${kindLabel[token.prefix]}`,
        });
      }
    }
  }
  for (const module of moduleNames) {
    const skillsDir = join(openCodeModuleRoot(root, module), "skills");
    if (existsSync(skillsDir) && statSync(skillsDir).isDirectory()) {
      for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
        const at = `opencode/${module}/skills/${entry.name}`;
        // O4: OpenCode discovers skills/*.md and every nested SKILL.md, so either is a phantom skill.
        if (!entry.isDirectory()) {
          if (entry.name.endsWith(".md")) {
            findings.push({
              level: "error",
              message: `${at}: phantom OpenCode skill: a Markdown file directly under skills/`,
            });
          }
          continue;
        }
        const folder = join(skillsDir, entry.name);
        for (const nested of walk(folder)) {
          const within = relative(folder, nested).replaceAll("\\", "/");
          if (basename(nested) === "SKILL.md" && within !== "SKILL.md") {
            findings.push({
              level: "error",
              message: `${at}/${within}: phantom OpenCode skill: a SKILL.md below the skill folder`,
            });
          }
        }
        // O5: the folder is an ID of its own Module, and the skill's name is that ID.
        const bare = entry.name.startsWith(`${module}.`) ? entry.name.slice(module.length + 1) : undefined;
        if (bare === undefined || !PORTABLE_NAME.test(bare)) {
          findings.push({
            level: "error",
            message: `${at}: skill folder ${entry.name} is not an OpenCode ID of Module ${module}`,
          });
        }
        const skillFile = join(folder, "SKILL.md");
        if (existsSync(skillFile)) {
          const name = parseDoc(readFileSync(skillFile, "utf8")).frontmatter.name;
          if (name !== entry.name) {
            findings.push({
              level: "error",
              message: `${at}/SKILL.md: skill name ${String(name)} does not equal its ID ${entry.name}`,
            });
          }
        }
      }
    }
    // O6: agents carry only native OpenCode 2 keys; any other key routes the file through the
    // OpenCode 1 migrator, and a non-hex color is rejected outright.
    const agentsDir = join(openCodeModuleRoot(root, module), "agents");
    for (const f of existsSync(agentsDir) ? readdirSync(agentsDir).filter((n) => n.endsWith(".md")) : []) {
      const at = `opencode/${module}/agents/${f}`;
      const frontmatter = parseDoc(readFileSync(join(agentsDir, f), "utf8")).frontmatter;
      for (const key of Object.keys(frontmatter)) {
        if (!OPENCODE_AGENT_KEYS.has(key)) {
          findings.push({ level: "error", message: `${at}: non-native OpenCode agent key ${key}` });
        }
      }
      const color = frontmatter.color;
      if (color !== undefined && (typeof color !== "string" || !OPENCODE_AGENT_COLOR.test(color))) {
        findings.push({ level: "error", message: `${at}: OpenCode agent color ${String(color)} is not #rrggbb` });
      }
    }
  }

  // L8: the third reference spelling — relative paths (upstream-repo-layouts.md). A namespaced
  // reference is a fact the linker resolves; a bare name is irreducibly heuristic and stays a
  // candidate. A path is neither: resolving it is deterministic. What is NOT deterministic is
  // whether a broken one is our fault — upstream bodies are full of illustrative paths
  // (`./src/ordering/GLOSSARY.md`, `FORMS.md`) that never resolved anywhere and never will, and
  // reporting those is the green-build warning nobody reads. So both rules below ask the same
  // narrowing question: could OUR transformation have broken this?
  interface EmittedItem {
    /** The item's upstream directory; undefined for an original skill, which has no upstream. */
    upstream?: string;
  }
  const emitted = new Map<string, EmittedItem>();
  for (const m of manifests) {
    for (const { outName, item } of pairedItems(m)) {
      if (!item) {
        emitted.set(outName, {});
        continue;
      }
      const { comp } = resolveItem(root, m.plugin.name, item, components);
      if (comp) {
        emitted.set(outName, { upstream: upstreamBase(root, item, comp) });
      }
    }
  }
  // A skill is a directory and owns everything under it; a command or an agent is one file and
  // owns nothing, so it has no same-directory files for a link to name. OpenCode spells each folder
  // and file as `<plugin>.<name>`; the owner is always reported by its bare name.
  const bareName = (tree: string, segment: string): string =>
    tree === "opencode" ? (splitOpenCodeId(segment, moduleNames)?.name ?? segment) : segment;
  const owningItem = (tree: string, file: string): { name: string; dir: string | null } | null => {
    const p = relative(root, file).replaceAll("\\", "/").split("/");
    if (p[2] === "skills" && p[3]) {
      return { name: bareName(tree, p[3]), dir: join(root, ...p.slice(0, 4)) };
    }
    const leaf = p.at(-1);
    return leaf?.endsWith(".md") ? { name: bareName(tree, basename(leaf, ".md")), dir: null } : null;
  };
  // The installed OpenCode layout shares one skills/ directory across Modules, so a climb out of
  // opencode/<m>/skills/<id>/ into <m2>.<x>/ lands in Module m2's folder, not in m's.
  const reRootOpenCode = (abs: string): string => {
    const [module, skills, folder, ...rest] = relative(join(root, "opencode"), abs).replaceAll("\\", "/").split("/");
    if (!module || skills !== "skills" || !folder) {
      return abs;
    }
    const owner = splitOpenCodeId(folder, moduleNames)?.plugin;
    return owner && owner !== module ? join(openCodeModuleRoot(root, owner), "skills", folder, ...rest) : abs;
  };
  const ownerModule = new Map<string, string>();
  for (const m of manifests) {
    for (const { outName } of pairedItems(m)) {
      ownerModule.set(outName, m.plugin.name);
    }
  }
  const inside = (parent: string, child: string): boolean =>
    child === parent || !relative(parent, child).startsWith("..");
  // A Claude skill with disable-model-invocation. An agent is also unreachable by the Claude model,
  // but it owns no folder in Claude Code or OpenCode, and Codex emits it as an ordinary skill folder.
  const manualItem = (name: string, tree: keyof typeof TREE_HARNESS): boolean => {
    const t = targetState.get(name);
    return (
      t !== undefined &&
      (tree === "antigravity" ? t.antigravityUser && !t.antigravityModel : !t.modelReachClaude && t.ocKind === "skill")
    );
  };
  const manualMessage = (at: string, path: string, name: string, tree: keyof typeof TREE_HARNESS): string =>
    `${at}: path ${path} reaches manual item ${name}'s body — reading its SKILL.md bypasses ${tree === "antigravity" ? "Antigravity" : "Claude"}'s model-invocation block; point the human with /ns:${name} instead`;
  // A manual item's body is its SKILL.md, and a path to the folder itself leads there. Its other
  // bundled files are plain reads: reading one does not invoke the skill.
  const reachesBody = (folder: string, abs: string): boolean => abs === folder || abs === join(folder, "SKILL.md");
  const landed = (abs: string, path: string): boolean =>
    existsSync(abs) && (!path.endsWith("/") || statSync(abs).isDirectory());
  // A harness_files output that one harness maps null is absent from that tree alone, so a path
  // that resolves there is dead in that tree, and the fix is the mapping, not the target item.
  const nullOutputs = new Map<string, { output: string; harness: Harness; mapping: string }>();
  for (const m of manifests) {
    for (const { outName, outType, intent, item } of pairedItems(m)) {
      if (outType !== "skill") {
        continue;
      }
      const owner = item ? `harness_files of ${m.plugin.name}/${outName}` : `original_skills.${outName}.harness_files`;
      const mapping = `${owner} in curation/${m.plugin.name}.yaml`;
      const folders: Record<Harness, string> = {
        claude: join(pluginsDir, m.plugin.name, "skills", outName),
        opencode: openCodeArtifact(root, m.plugin.name, "skills", outName),
        codex: join(root, "codex", m.plugin.name, "skills", outName),
        antigravity: join(root, "antigravity", m.plugin.name, "skills", outName),
      };
      for (const [output, byHarness] of Object.entries(intent.harness_files ?? {})) {
        for (const harness of HARNESSES) {
          if (byHarness[harness] === null) {
            nullOutputs.set(join(folders[harness], ...output.split("/")), { output, harness, mapping });
          }
        }
      }
    }
  }
  const nullOutputMessage = (at: string, path: string, abs: string, tree: string): string | undefined => {
    const hit = nullOutputs.get(abs);
    return (
      hit &&
      `${at}: ${path} resolves to ${hit.output}, which ${hit.mapping} maps to null for ${hit.harness} — ${tree}/ ships no file there; give ${hit.harness} a source, or link it only from files ${hit.harness} does not ship`
    );
  };

  for (const tree of OUTPUT_TREES) {
    const treeRoot = join(root, tree);
    if (!existsSync(treeRoot)) {
      continue;
    }
    const skillsOf = (name: string): string[] => {
      if (tree === "plugins") {
        return readdirSync(join(root, "plugins")).map((p) => join(root, "plugins", p, "skills", name));
      }
      if (tree === "opencode") {
        const owner = ownerModule.get(name);
        return owner ? [openCodeArtifact(root, owner, "skills", name)] : [];
      }
      return moduleNames.map((plugin) => join(root, tree, plugin, "skills", name));
    };
    // P — path claims (references-and-linking.md "Paths"), read from every bundled text file in a
    // skill folder, scripts included. A landing climb fails closed: a climb onto the shared skills
    // directory has no illustrative reading. An item-root path is judged only when it names an
    // estate item. Neither may reach another manual item's body.
    for (const unit of readdirSync(treeRoot)) {
      const skillsRoot = join(treeRoot, unit, "skills");
      for (const folder of existsSync(skillsRoot) ? readdirSync(skillsRoot) : []) {
        const skillFolder = join(skillsRoot, folder);
        if (!statSync(skillFolder).isDirectory()) {
          continue;
        }
        const ownName = bareName(tree, folder);
        for (const file of listFiles(skillFolder).map((f) => join(skillFolder, f))) {
          const bytes = readFileSync(file);
          if (!isBundledText(bytes)) {
            continue;
          }
          const text = bytes.toString("utf8");
          const depth = relative(skillFolder, dirname(file)).split(sep).filter(Boolean).length;
          const rel = relative(root, file).replaceAll("\\", "/");
          for (const claim of scanPathClaims(text, depth)) {
            const at = `${rel}:${text.slice(0, claim.index).split("\n").length}`;
            const name = bareName(tree, claim.segment);
            const from = claim.kind === "climb" ? dirname(file) : join(treeRoot, unit);
            const placed = (path: string): string => {
              const base = resolve(from, path);
              return tree === "opencode" ? reRootOpenCode(base) : base;
            };
            const abs = placed(claim.path);
            const folder = placed(claim.path.slice(0, claim.segmentIndex - claim.index + claim.segment.length));
            if (name !== ownName && manualItem(name, tree) && reachesBody(folder, abs)) {
              findings.push({ level: "error", message: manualMessage(at, claim.path, name, tree) });
            }
            const nullOutput = landed(abs, claim.path) ? undefined : nullOutputMessage(at, claim.path, abs, tree);
            if (nullOutput) {
              findings.push({ level: "error", message: nullOutput });
            } else if (claim.kind === "climb" && !landed(abs, claim.path)) {
              findings.push({
                level: "error",
                message: `${at}: sibling path ${claim.path} does not resolve in ${tree}/ — the target item was renamed, excluded, omitted, or never existed`,
              });
            } else if (claim.kind === "item-root" && estateNames.has(name) && !landed(abs, claim.path)) {
              findings.push({ level: "error", message: `${at}: item path ${claim.path} does not resolve in ${tree}/` });
            }
          }
        }
      }
    }
    for (const file of [...walk(treeRoot)].filter((f) => f.endsWith(".md"))) {
      const own = owningItem(tree, file);
      if (!own) {
        continue;
      }
      const rel = relative(root, file).replaceAll("\\", "/");
      const depth = own.dir ? relative(own.dir, dirname(file)).split(sep).filter(Boolean).length : 0;
      for (const link of linkTargets(readFileSync(file, "utf8"))) {
        // A landing climb is a path claim, and P above already judged it.
        if (own.dir && scanPathClaims(link, depth).some((c) => c.kind === "climb" && c.index === 0)) {
          continue;
        }
        const resolved = resolve(dirname(file), link);
        const abs = tree === "opencode" ? reRootOpenCode(resolved) : resolved;
        const manual = [...emitted.keys()].find(
          (n) => n !== own.name && manualItem(n, tree) && skillsOf(n).some((d) => existsSync(d) && reachesBody(d, abs)),
        );
        if (manual) {
          findings.push({ level: "error", message: manualMessage(rel, link, manual, tree) });
        }
        if (existsSync(abs)) {
          continue;
        }
        const nullOutput = nullOutputMessage(rel, link, abs, tree);
        if (nullOutput) {
          findings.push({ level: "error", message: nullOutput });
          continue;
        }
        // R1 — a link that CLAIMS another shipped item: it either resolves into that item's
        // directory, or names it in a segment and lands nowhere (a conversion moved the body out
        // of the skill tree, so `../other/` no longer points at anything). Renaming, excluding or
        // omitting the target breaks these silently, and a merge does all three.
        // `../<item>/` is structurally "climb out of my directory into a sibling item's" — the
        // layout every tree has. Requiring the climb is what keeps ordinary words out: an item
        // called `research` matches `../research/x.md` and never `docs/research/x.md`. The target
        // is NOT required to exist first; a target that vanished entirely (excluded, or omitted)
        // is the loudest version of this failure, not an exemption from it. An OpenCode climb names
        // the ID folder, so its segment is read back to the bare name.
        const climbSegment = /^(?:\.\.\/)+([^/]+)\//.exec(link)?.[1];
        const climb = climbSegment === undefined ? undefined : bareName(tree, climbSegment);
        const claimed = climb && climb !== own.name && emitted.has(climb) ? climb : undefined;
        const landsInOther = [...emitted.keys()]
          .filter((n) => n !== own.name)
          .some((n) => skillsOf(n).some((d) => existsSync(d) && inside(d, abs)));
        if (claimed || landsInOther) {
          findings.push({
            level: "error",
            message: `${rel}: relative reference ${link} does not resolve in ${tree}/ — the target item was renamed, excluded, omitted, or is unreachable from this artifact's location`,
          });
          continue;
        }
        // R2 — a link into the item's OWN directory that upstream can still satisfy. If the same
        // path is absent upstream too, it is upstream's illustrative prose and none of our
        // business; if upstream has it, we are the ones who removed it. An original skill has no
        // upstream, so R2 never judges it.
        if (!own.dir || !inside(own.dir, abs)) {
          continue;
        }
        const upstream = emitted.get(own.name)?.upstream;
        const within = relative(own.dir, abs).replaceAll("\\", "/");
        if (!upstream || !existsSync(join(upstream, within))) {
          continue;
        }
        // Every tree ships each skill's own SKILL.md (OpenCode 2 hides a manual skill through
        // frontmatter rather than withholding the file), so a dead own-folder link is always ours.
        findings.push({
          level: "error",
          message: `${rel}: links to ${link}, which this build dropped from the item though ${own.name} still ships it upstream — an omit or a conversion took a file the body names`,
        });
      }
    }
  }

  // Codex Plugin integrity. Unlike Claude's permissive marketplace projection, this is an owned
  // generated contract: curation, plugin roots, manifests, skills, policies, and marketplace must
  // agree exactly in both directions.
  const codexRoot = join(root, "codex");
  const expectedPlugins = new Set(moduleNames);
  const actualCodexPlugins = existsSync(codexRoot)
    ? readdirSync(codexRoot, { withFileTypes: true })
        .filter((entry) => !entry.isSymbolicLink() && entry.isDirectory())
        .map((entry) => entry.name)
    : [];
  for (const plugin of actualCodexPlugins) {
    if (!expectedPlugins.has(plugin)) {
      findings.push({ level: "error", message: `unexpected directory under codex/: ${plugin}` });
    }
  }
  for (const plugin of moduleNames) {
    if (!actualCodexPlugins.includes(plugin)) {
      findings.push({ level: "error", message: `missing Codex Plugin root codex/${plugin}` });
    }
  }

  let publisher: ReturnType<typeof loadCodexPublisherMetadata> | undefined;
  try {
    publisher = loadCodexPublisherMetadata(root);
  } catch (error) {
    findings.push({ level: "error", message: error instanceof Error ? error.message : String(error) });
  }
  findings.push(
    ...collectAntigravityIntegrityFindings(
      root,
      manifests,
      pairedItems,
      publisher,
      antigravityUpstreamPolicy,
      upstreamNs,
    ),
  );
  const qualifiedCodexSkills = new Set<string>();
  for (const m of manifests) {
    const pluginRoot = join(codexRoot, m.plugin.name);
    if (!existsSync(pluginRoot)) {
      continue;
    }
    const pluginManifestPath = join(pluginRoot, ".codex-plugin", "plugin.json");
    if (!existsSync(pluginManifestPath)) {
      findings.push({ level: "error", message: `codex/${m.plugin.name}/.codex-plugin/plugin.json is missing` });
    } else {
      try {
        const actual = JSON.parse(readFileSync(pluginManifestPath, "utf8")) as unknown;
        if (publisher && !isDeepStrictEqual(actual, createCodexPluginManifest(m, publisher))) {
          findings.push({
            level: "error",
            message: `codex/${m.plugin.name}/.codex-plugin/plugin.json does not match curation and repository metadata`,
          });
        }
      } catch (error) {
        findings.push({
          level: "error",
          message: `codex/${m.plugin.name}/.codex-plugin/plugin.json is invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }

    const expectedSkills = new Map<string, { invocation: SkillIntent["invocation"] }>();
    // An item the Codex tree leaves out (harnesses) is neither expected nor, as a stray, unexpected:
    // 1g names that copy.
    const narrowedOut = new Set(
      pairedItems(m)
        .filter((declared) => !emitsTo(declared.intent, "codex"))
        .map((declared) => declared.outName.toLowerCase()),
    );
    for (const declared of pairedItems(m).filter((candidate) => emitsTo(candidate.intent, "codex"))) {
      const folded = declared.outName.toLowerCase();
      if (expectedSkills.has(folded)) {
        findings.push({
          level: "error",
          message: `${m.plugin.name}: duplicate or case-colliding flattened Codex skill ${declared.outName}`,
        });
      } else {
        expectedSkills.set(folded, { invocation: declared.intent.invocation });
      }
    }

    const skillsRoot = join(pluginRoot, "skills");
    const actualSkills = existsSync(skillsRoot)
      ? readdirSync(skillsRoot, { withFileTypes: true })
          .filter((entry) => !entry.isSymbolicLink() && entry.isDirectory())
          .map((entry) => entry.name)
      : [];
    const actualFolded = new Map<string, string>();
    for (const name of actualSkills) {
      const folded = name.toLowerCase();
      const alias = actualFolded.get(folded);
      if (alias) {
        findings.push({
          level: "error",
          message: `codex/${m.plugin.name}/skills: case alias ${name} aliases ${alias}`,
        });
      } else {
        actualFolded.set(folded, name);
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) {
        findings.push({ level: "error", message: `codex/${m.plugin.name}/skills/${name}: invalid Codex skill name` });
      }
      if (!expectedSkills.has(folded) && !narrowedOut.has(folded)) {
        findings.push({ level: "error", message: `unexpected Codex skill codex/${m.plugin.name}/skills/${name}` });
      }
    }
    for (const [folded] of expectedSkills) {
      if (!actualFolded.has(folded)) {
        findings.push({ level: "error", message: `missing Codex skill codex/${m.plugin.name}/skills/${folded}` });
      }
    }

    for (const [folded, expected] of expectedSkills) {
      const name = actualFolded.get(folded);
      if (!name) {
        continue;
      }
      qualifiedCodexSkills.add(`${m.plugin.name}:${name}`);
      const skillRoot = join(skillsRoot, name);
      const skillPath = join(skillRoot, "SKILL.md");
      if (!existsSync(skillPath)) {
        findings.push({ level: "error", message: `codex/${m.plugin.name}/skills/${name}/SKILL.md is missing` });
        continue;
      }
      const doc = parseDoc(readFileSync(skillPath, "utf8"));
      if (
        doc.frontmatter.name !== name ||
        typeof doc.frontmatter.description !== "string" ||
        !doc.frontmatter.description
      ) {
        findings.push({
          level: "error",
          message: `codex/${m.plugin.name}/skills/${name}/SKILL.md must have matching name and non-empty description`,
        });
      }
      const unsupported = Object.keys(doc.frontmatter)
        .filter((key) => !CODEX_SKILL_KEYS.has(key))
        .sort();
      if (unsupported.length) {
        findings.push({
          level: "error",
          message: `codex/${m.plugin.name}/skills/${name}/SKILL.md has unsupported frontmatter: ${unsupported.join(", ")}`,
        });
      }

      const policyPath = join(skillRoot, "agents", "openai.yaml");
      const expectedPolicy = createCodexSkillAgentManifest(
        m.plugin.name,
        name,
        String(doc.frontmatter.description ?? ""),
        expected.invocation,
      );
      if (!expectedPolicy && existsSync(policyPath)) {
        findings.push({
          level: "error",
          message: `codex/${m.plugin.name}/skills/${name}/agents/openai.yaml must be absent for ${expected.invocation ?? "target-default"} invocation`,
        });
      } else if (expectedPolicy && !existsSync(policyPath)) {
        findings.push({
          level: "error",
          message: `codex/${m.plugin.name}/skills/${name}/agents/openai.yaml is required for manual invocation`,
        });
      } else if (expectedPolicy) {
        try {
          const actualPolicy = parseYaml(readFileSync(policyPath, "utf8")) as unknown;
          if (!isDeepStrictEqual(actualPolicy, expectedPolicy)) {
            findings.push({
              level: "error",
              message: `codex/${m.plugin.name}/skills/${name}/agents/openai.yaml does not match manual invocation policy`,
            });
          }
        } catch (error) {
          findings.push({
            level: "error",
            message: `codex/${m.plugin.name}/skills/${name}/agents/openai.yaml is invalid YAML: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }
    }
  }

  // Codex reference validation happens on native `$` tokens. Semantic model/pointer kinds remain
  // owned by the neutral scan and ledger; both intentionally render to the same Codex spelling.
  const codexRef = /\$([a-z][a-z0-9-]*):([a-z][a-z0-9-]*)/g;
  for (const file of existsSync(codexRoot) ? [...walk(codexRoot)].filter((path) => path.endsWith(".md")) : []) {
    const content = readFileSync(file, "utf8");
    const rel = relative(root, file).replaceAll("\\", "/");
    if (/\/\$[a-z][a-z0-9-]*:[a-z][a-z0-9-]*/.test(content)) {
      findings.push({ level: "error", message: `${rel}: invalid Codex pointer spelling /$` });
    }
    for (const match of content.matchAll(codexRef)) {
      const address = `${match[1]}:${match[2]}`;
      if (!qualifiedCodexSkills.has(address)) {
        findings.push({ level: "error", message: `${rel}: dangling Codex reference $${address}` });
      }
    }
    for (const ref of scanRefs(content)) {
      if (NON_SYMBOL_REF_ADDRESSES.has(ref.address)) {
        continue;
      }
      if ((ownNs.has(ref.ns) || upstreamNs.has(ref.ns)) && content[ref.index - 1] !== "$") {
        findings.push({ level: "error", message: `${rel}: unrendered Codex reference ${ref.address}` });
      }
    }
  }

  for (const file of existsSync(codexRoot) ? walk(codexRoot) : []) {
    const rel = relative(root, file).replaceAll("\\", "/");
    if (/[<>:"|?*]/.test(basename(file))) {
      findings.push({ level: "error", message: `${rel}: invalid character for Windows` });
    }
    if (rel.length > 200) {
      findings.push({ level: "warn", message: `${rel}: path longer than 200 chars` });
    }
  }

  const codexMarketplacePath = join(root, ".agents", "plugins", "marketplace.json");
  if (!existsSync(codexMarketplacePath)) {
    findings.push({ level: "error", message: ".agents/plugins/marketplace.json missing — run npm run build" });
  } else {
    try {
      const marketplace = JSON.parse(readFileSync(codexMarketplacePath, "utf8")) as {
        plugins?: Array<{ name?: string; source?: { path?: string } }>;
      };
      if (!isDeepStrictEqual(marketplace, createCodexMarketplace(manifests))) {
        findings.push({
          level: "error",
          message: ".agents/plugins/marketplace.json does not match curation and Codex plugin roots",
        });
      }
      for (const entry of marketplace.plugins ?? []) {
        if (typeof entry.source?.path !== "string") {
          findings.push({
            level: "error",
            message: `Codex marketplace entry ${entry.name ?? "<unnamed>"} has no source.path`,
          });
          continue;
        }
        try {
          const destination = resolveCodexRepositoryPath(root, entry.source.path);
          if (!existsSync(destination)) {
            findings.push({
              level: "error",
              message: `Codex marketplace lists ${entry.name ?? "<unnamed>"} but ${entry.source.path} does not exist`,
            });
          }
        } catch (error) {
          findings.push({ level: "error", message: error instanceof Error ? error.message : String(error) });
        }
      }
    } catch (error) {
      findings.push({
        level: "error",
        message: `.agents/plugins/marketplace.json is invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  // 5. marketplace consistency
  const mpPath = join(root, ".claude-plugin", "marketplace.json");
  if (!existsSync(mpPath)) {
    findings.push({ level: "error", message: ".claude-plugin/marketplace.json missing — run npm run build" });
  } else {
    const mp = JSON.parse(readFileSync(mpPath, "utf8")) as { plugins: { name: string }[] };
    const listed = new Set(mp.plugins.map((p) => p.name));
    const built = new Set(existsSync(pluginsDir) ? readdirSync(pluginsDir) : []);
    for (const p of listed) {
      if (!built.has(p)) {
        findings.push({ level: "error", message: `marketplace lists ${p} but plugins/${p} does not exist` });
      }
    }
    for (const p of built) {
      if (!listed.has(p)) {
        findings.push({ level: "error", message: `plugins/${p} exists but is not in marketplace.json` });
      }
    }
  }

  // 7. provenance: the curation layer stamps no names, no dates — git carries who and when.
  // Scope is the authored layer only: yaml COMMENT segments (values keep their branding),
  // overlay bodies, a patch's added lines (context lines are upstream's), own skills.
  const BANNED = [/\bDeniz\b/, /\bIrgin\b/, /\b20\d{2}-\d{2}-\d{2}\b/];
  const provenance = (text: string, where: string): void => {
    for (const re of BANNED) {
      const m = re.exec(text);
      if (m) {
        findings.push({
          level: "error",
          message: `${where}: the curation layer stamps no names or dates — git carries provenance (found "${m[0]}")`,
        });
      }
    }
  };
  for (const f of readdirSync(join(root, "curation")).filter((n) => n.endsWith(".yaml"))) {
    readFileSync(join(root, "curation", f), "utf8")
      .split("\n")
      .forEach((line, i) => {
        const hash = line.indexOf("#");
        if (hash >= 0) {
          provenance(line.slice(hash), `curation/${f}:${i + 1}`);
        }
      });
  }
  for (const base of ["overlays", "skills"]) {
    const dir = join(root, base);
    if (!existsSync(dir)) {
      continue;
    }
    for (const file of walk(dir)) {
      // A link is never read through: the build copies no link, and one standing in for an original
      // skill is the preflight's error above. Its target may be a directory or missing.
      if (lstatSync(file).isSymbolicLink()) {
        continue;
      }
      const rel = relative(root, file).replaceAll("\\", "/");
      if (rel.endsWith(LOCK_FILE)) {
        continue;
      }
      const text = readFileSync(file, "utf8");
      if (rel.endsWith(".patch")) {
        text.split("\n").forEach((line, i) => {
          if (line.startsWith("+") && !line.startsWith("+++")) {
            provenance(line, `${rel}:${i + 1}`);
          }
        });
      } else {
        provenance(text, rel);
      }
    }
  }

  return findings;
}

function collectAntigravityIntegrityFindings(
  root: string,
  manifests: CurationManifest[],
  pairedItems: (manifest: CurationManifest) => DeclaredItem[],
  publisher: ReturnType<typeof loadCodexPublisherMetadata> | undefined,
  upstreamPolicy: ReadonlyMap<string, unknown>,
  upstreamNamespaces: ReadonlySet<string>,
): Finding[] {
  const findings: Finding[] = [];
  const error = (message: string): void => {
    findings.push({ level: "error", message });
  };
  const directory = (path: string): boolean => existsSync(path) && lstatSync(path).isDirectory();
  const ordinaryFile = (path: string): boolean => existsSync(path) && lstatSync(path).isFile();
  const rootPath = join(root, "antigravity");
  const plugins = new Set(manifests.map((manifest) => manifest.plugin.name));
  const actual = directory(rootPath) ? readdirSync(rootPath, { withFileTypes: true }) : [];
  for (const entry of actual) {
    if (!entry.isDirectory() || !plugins.has(entry.name)) {
      error(`unexpected entry under antigravity/: ${entry.name}`);
    }
  }
  for (const problem of collectAntigravityPathProblems(
    "antigravity",
    actual.map((entry) => entry.name),
  )) {
    error(problem);
  }
  let attributions: ReturnType<typeof loadAttributions> | undefined;
  try {
    attributions = loadAttributions(root);
  } catch (cause) {
    error(cause instanceof Error ? cause.message : String(cause));
  }
  if (publisher?.repository && !isAntigravityHttpsUrl(publisher.repository)) {
    error("package.json: Antigravity plugin repository must be an HTTPS URL");
  }
  const qualifiedArtifacts = new Set<string>();
  for (const manifest of manifests) {
    const plugin = manifest.plugin.name;
    const at = `antigravity/${plugin}`;
    const pluginRoot = join(root, at);
    if (!directory(pluginRoot)) {
      error(`missing Antigravity Plugin root ${at}`);
      continue;
    }
    const manifestPath = join(pluginRoot, "plugin.json");
    if (!ordinaryFile(manifestPath)) {
      error(`${at}/plugin.json is missing`);
    } else {
      try {
        const value: unknown = JSON.parse(readFileSync(manifestPath, "utf8"));
        if (publisher && !isDeepStrictEqual(value, createAntigravityPluginManifest(manifest, publisher))) {
          error(`${at}/plugin.json does not match the Antigravity manifest schema and repository metadata`);
        }
      } catch (cause) {
        error(`${at}/plugin.json is invalid JSON: ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    }
    if (existsSync(join(pluginRoot, "commands"))) {
      error(`${at}/commands is deprecated — emit commands as manual skills`);
    }

    const expected = new Map<string, DeclaredItem>();
    for (const item of pairedItems(manifest).filter((candidate) => emitsTo(candidate.intent, "antigravity"))) {
      const path = antigravityArtifactPath(item.outType, item.outName);
      if (expected.has(path)) {
        error(`${at}/${path}: duplicate Antigravity artifact`);
      }
      expected.set(path, item);
    }
    const paths = [...walk(pluginRoot, true)].map((file) => itemRelative(pluginRoot, file));
    for (const problem of collectAntigravityPathProblems(at, paths)) {
      error(problem);
    }
    for (const [folder, artifact] of [
      ["skills", "skill"],
      ["agents", "agent"],
    ] as const) {
      const path = join(pluginRoot, folder);
      if (existsSync(path) && !directory(path)) {
        error(`${at}/${folder} must be a directory`);
      }
      for (const entry of directory(path) ? readdirSync(path, { withFileTypes: true }) : []) {
        const primary = artifact === "skill" ? `skills/${entry.name}/SKILL.md` : `agents/${entry.name}`;
        if (!expected.has(primary) || (artifact === "skill" ? !entry.isDirectory() : !entry.isFile())) {
          error(`${at}/${folder}/${entry.name}: unexpected Antigravity ${artifact}`);
        }
      }
    }
    for (const file of paths.filter((path) => path.startsWith("skills/") && path.endsWith("/SKILL.md"))) {
      if (file.split("/").length !== 3) {
        error(`${at}/${file}: nested Antigravity SKILL.md`);
      }
    }
    for (const [path, { outName, outType, intent }] of expected) {
      const file = join(pluginRoot, path);
      const label = `${at}/${path}`;
      if (!ordinaryFile(file)) {
        error(`${label} is missing`);
        continue;
      }
      const doc = readAntigravityDocument(file);
      if (!doc) {
        error(`${label} has invalid frontmatter YAML`);
        continue;
      }
      const { name, description } = doc.frontmatter;
      if (!PORTABLE_NAME.test(outName) || name !== outName || typeof description !== "string" || !description.trim()) {
        error(`${label} must have a matching portable name and non-empty description`);
      }
      qualifiedArtifacts.add(`${plugin}:${outName}`);
      if (outType === "agent") {
        const { document } = adaptAntigravityDocument(outType, outName, doc, intent.invocation);
        if (!isDeepStrictEqual(doc.frontmatter, document.frontmatter)) {
          error(`${label} must use exactly name, description, mainAgent: false, subagent: true, and model: inherit`);
        }
        continue;
      }
      if (Buffer.byteLength(doc.body) > MAX_ANTIGRAVITY_SKILL_BODY_BYTES) {
        error(`${label} body exceeds ${MAX_ANTIGRAVITY_SKILL_BODY_BYTES} bytes`);
      }
      if (
        doc.body.endsWith(ANTIGRAVITY_CONTINUATION_LINK) &&
        !ordinaryFile(join(dirname(file), ANTIGRAVITY_CONTINUATION))
      ) {
        error(`${label} links to missing ${ANTIGRAVITY_CONTINUATION}`);
      }
      const unsupported = Object.keys(doc.frontmatter).filter((key) => !ANTIGRAVITY_SKILL_KEYS.has(key));
      if (unsupported.length) {
        error(`${label} has unsupported frontmatter: ${unsupported.sort().join(", ")}`);
      }
      const disabled = antigravityDisablesModel(outType, intent.invocation, upstreamPolicy.get(`${plugin}/${outName}`));
      if (
        disabled ? doc.frontmatter["disable-model-invocation"] !== true : "disable-model-invocation" in doc.frontmatter
      ) {
        error(`${label}: disable-model-invocation ${disabled ? "must be true" : "must be omitted"}`);
      }
    }
    if (!attributions) {
      continue;
    }
    try {
      const entries = manifestAttributions(manifest, attributions);
      const notices = join(pluginRoot, "THIRD_PARTY_NOTICES.md");
      if (!ordinaryFile(notices) || readFileSync(notices, "utf8") !== renderDistributionNotices(entries)) {
        error(`${at}/THIRD_PARTY_NOTICES.md is missing or does not match curation attribution`);
      }
      const licenses = [
        ["LICENSE", join(root, "LICENSE")],
        ...entries.map(
          ([source, meta]) =>
            [`third_party/${source}/LICENSE`, join(root, "external", source, meta.licenseFile)] as const,
        ),
      ] as const;
      for (const [path, source] of licenses) {
        const file = join(pluginRoot, path);
        if (!ordinaryFile(file) || !readFileSync(file).equals(readFileSync(source))) {
          error(`${at}/${path} is missing or differs from its source license`);
        }
      }
    } catch (cause) {
      error(`${at}: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }

  for (const file of directory(rootPath)
    ? [...walk(rootPath)].filter((path) => path.endsWith(".md") && ordinaryFile(path))
    : []) {
    const text = readFileSync(file, "utf8");
    const rel = itemRelative(root, file);
    for (const ref of scanRefs(text)) {
      if (plugins.has(ref.ns) && (text[ref.index - 1] === "$" || !qualifiedArtifacts.has(ref.address))) {
        error(`${rel}: invalid or dangling Antigravity reference ${ref.address}`);
      } else if (upstreamNamespaces.has(ref.ns) && !NON_SYMBOL_REF_ADDRESSES.has(ref.address)) {
        error(`${rel}: unrendered Antigravity reference ${ref.address}`);
      }
    }
  }
  return findings;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const findings = validateRepo(process.cwd());
  for (const f of findings) {
    console.log(`${f.level.toUpperCase()}: ${f.message}`);
  }
  const errors = findings.filter((f) => f.level === "error").length;
  console.log(`${errors} error(s), ${findings.length - errors} warning(s)`);
  if (errors) {
    process.exit(1);
  }
}
