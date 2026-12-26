import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

interface TextFile {
  path: string;
  text: string;
}

export interface PublicSafetyFinding {
  path: string;
  line: number;
  kind: "gmail-identity" | "machine-path" | "private-repository" | "turkish-text";
}

const MACHINE_PATH_FIXTURE = "experiments/harness-invocation/tests/fixtures/has-machine-path.txt";
// A user-profile path names an account. A `<user>` placeholder already fails the account character
// class; an account segment that is exactly `...` is the same kind of placeholder, so it names no
// machine either. `...x` is an account name like any other.
const MACHINE_PATHS = [
  /[A-Za-z]:[\\/](?:Users|Documents and Settings)[\\/](?!\.\.\.(?![^\\/\s"'`<>|]))[^\s"'`<>|]+/g,
  /[A-Za-z]:[\\/][^\r\n"'`<>|]*[\\/]my-projects[\\/][^\s"'`<>|]+/g,
  /[A-Za-z]:[\\/]harness-probe-lab\b/g,
  /\/(?:Users|home)\/(?!\.\.\.(?![A-Za-z0-9._-]))[A-Za-z0-9._-]+(?:\/[^\s"'`<>]+)*/g,
];
const GMAIL_IDENTITY = /[A-Za-z0-9._%+-]+@gmail\.com/gi;
// This repository is in English. These letters occur in Turkish and in no English text; the author's
// name is the one exception. Turkish without them passes.
const TURKISH_TEXT = /[\u011E\u011F\u0130\u0131\u015E\u015F]/;
const AUTHOR = /Deniz \u0130rgin/g;
const TURKISH_FIXTURE = "experiments/harness-invocation/fixtures/fence-repo/src/BadgeKit.Cli/Program.cs";
// Upstream examples use names such as `my-service`, which a private repository can have too, so the
// generated trees are not searched for repository names.
const GENERATED_TREES = /^(?:antigravity|codex|opencode|plugins|dist)\/|^docs\/(?:inventory\.md|ledger\.json)$/;

function lineNumber(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset; index += 1) {
    if (text.charCodeAt(index) === 10) {
      line += 1;
    }
  }
  return line;
}

/** Matches the full name of a private repository, or its short name when a hyphen makes it distinctive. */
function privateRepositoryPattern(fullNames: string[]): RegExp | undefined {
  const names = fullNames.flatMap((fullName) => {
    const name = fullName.slice(fullName.indexOf("/") + 1);
    return name.includes("-") ? [fullName, name] : [fullName];
  });
  return names.length > 0
    ? new RegExp(`(?<![\\w-])(?:${names.map((name) => name.replaceAll(".", "\\.")).join("|")})(?![\\w-])`, "i")
    : undefined;
}

export function findPublicContentFindings(
  files: TextFile[],
  privateRepositories: string[] = [],
): PublicSafetyFinding[] {
  const findings: PublicSafetyFinding[] = [];
  const privateRepository = privateRepositoryPattern(privateRepositories);
  for (const file of files) {
    const path = file.path.replaceAll("\\", "/");
    if (path !== MACHINE_PATH_FIXTURE) {
      const lines = new Set<number>();
      for (const pattern of MACHINE_PATHS) {
        pattern.lastIndex = 0;
        for (let match = pattern.exec(file.text); match !== null; match = pattern.exec(file.text)) {
          lines.add(lineNumber(file.text, match.index));
        }
      }
      for (const line of [...lines].sort((left, right) => left - right)) {
        findings.push({ path, line, kind: "machine-path" });
      }
    }
    GMAIL_IDENTITY.lastIndex = 0;
    for (let match = GMAIL_IDENTITY.exec(file.text); match !== null; match = GMAIL_IDENTITY.exec(file.text)) {
      findings.push({ path, line: lineNumber(file.text, match.index), kind: "gmail-identity" });
    }
    for (const [index, line] of file.text.split("\n").entries()) {
      if (path !== TURKISH_FIXTURE && TURKISH_TEXT.test(line.replace(AUTHOR, ""))) {
        findings.push({ path, line: index + 1, kind: "turkish-text" });
      }
      if (!GENERATED_TREES.test(path) && privateRepository?.test(line)) {
        findings.push({ path, line: index + 1, kind: "private-repository" });
      }
    }
  }
  return findings.sort(
    (left, right) =>
      left.path.localeCompare(right.path) || left.line - right.line || left.kind.localeCompare(right.kind),
  );
}

function trackedTextFiles(root: string): TextFile[] {
  const paths = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root })
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  const files: TextFile[] = [];
  for (const path of paths) {
    const absolute = join(root, path);
    if (!existsSync(absolute) || !statSync(absolute).isFile()) {
      continue;
    }
    const bytes = readFileSync(absolute);
    if (bytes.includes(0)) {
      continue;
    }
    files.push({ path, text: bytes.toString("utf8") });
  }
  return files;
}

export function findRepositoryCurrentFindings(root: string, privateRepositories?: string[]): PublicSafetyFinding[] {
  return findPublicContentFindings(trackedTextFiles(root), privateRepositories);
}

/** The private repositories that the signed-in GitHub CLI can see, or undefined when it cannot tell. */
function readPrivateRepositories(): string[] | undefined {
  try {
    const query = ["api", "user/repos?visibility=private&per_page=100", "--paginate", "--jq", ".[].full_name"];
    return execFileSync("gh", query, { stdio: ["ignore", "pipe", "ignore"] })
      .toString("utf8")
      .split("\n")
      .filter(Boolean);
  } catch {
    return undefined;
  }
}

const FIXES: Record<PublicSafetyFinding["kind"], string> = {
  "gmail-identity": "remove the address",
  "machine-path": "use a placeholder or a relative path",
  "private-repository": "this line names a private repository: describe it without its name",
  "turkish-text": "write it in English",
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // A pull request's title and body are public too. The workflow passes them; nothing else is read then.
  const pullRequest = process.env.PULL_REQUEST_TEXT;
  const privateRepositories = readPrivateRepositories();
  const currentFindings =
    pullRequest === undefined
      ? findRepositoryCurrentFindings(process.cwd(), privateRepositories)
      : findPublicContentFindings([{ path: "pull request", text: pullRequest }], privateRepositories);
  for (const finding of currentFindings) {
    console.error(`${finding.path}:${finding.line}: ${finding.kind}: ${FIXES[finding.kind]}`);
  }
  if (privateRepositories === undefined) {
    console.warn("Names of private repositories were not checked: the GitHub CLI is not signed in.");
  }
  if (currentFindings.length > 0) {
    process.exitCode = 1;
  } else {
    console.log("Public-safety current-tree scan passed.");
  }
}
