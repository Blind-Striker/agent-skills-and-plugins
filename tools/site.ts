// Generates the public skill catalog site: npm run site [-- <out-dir>]
// Read from the repository: skills, texts, sources, start mode, files, history, retired skills.
// Written by hand in site/catalog.json: categories, epitaphs, sample requests. A gap there stops the run.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";

interface CatalogData {
  categories: { id: string; name: string; icon: string; skills: string[] }[];
  graveyard: Record<string, { cause: string; epitaph: string; to: string[] }>;
  asked: Record<string, string>;
}
interface LedgerEntry {
  source: string;
  original?: boolean;
  invocation?: string;
  description?: string;
  body?: string;
  mergedFrom?: string[];
  claude?: { edges?: { model?: string[]; pointer?: string[] } };
}

const GITHUB = "https://github.com/Blind-Striker/agent-skills-and-plugins";
const root = join(import.meta.dirname, "..");
const out = process.argv[2] ?? join(root, "_site");
const read = (...parts: string[]) => readFileSync(join(...parts), "utf8").replace(/\r\n/g, "\n");
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "ignore"] });
const last = (path: string) => path.split("/").at(-1) ?? path;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
const inCommit = (sha: string, path: string) => git("ls-tree", sha, "--", path) !== "";

const data = JSON.parse(read(import.meta.dirname, "site/catalog.json")) as CatalogData;
const ledger = JSON.parse(read(root, "docs/ledger.json")) as Record<string, LedgerEntry>;
const sources = JSON.parse(read(root, "curation/attribution.json")) as Record<
  string,
  { name: string; repository: string }
>;
const head = git("rev-parse", "HEAD").trim();
const problems: string[] = [];
const sourceOf = (path: string) => {
  const source = sources[path.split("/")[0] ?? ""];
  if (!source) {
    throw new Error(`no attribution for ${path}`);
  }
  return source;
};

const categoryOf = new Map<string, string>();
for (const category of data.categories) {
  for (const name of category.skills) {
    if (categoryOf.has(name)) {
      problems.push(`two categories: ${name}`);
    }
    categoryOf.set(name, category.id);
  }
}

// Commits that touched a skill's folder, newest first.
interface Change {
  sha: string;
  date: string;
  lines: number;
}
const changes = new Map<string, Change[]>();
let commit = { sha: "", date: "" };
for (const line of git("log", "--no-renames", "--numstat", "--format=@%h|%cs", "--", "plugins").split("\n")) {
  if (line.startsWith("@")) {
    const [sha = "", date = ""] = line.slice(1).split("|");
    commit = { sha, date };
    continue;
  }
  const match = line.match(/^(\d+)\t(\d+)\tplugins\/([^/]+)\/(?:skills|agents)\/([^/]+?)(?:\.md)?(?:\/|$)/);
  if (!match) {
    continue;
  }
  const key = `${match[3]}/${match[4]}`;
  const list = changes.get(key) ?? [];
  changes.set(key, list);
  let change = list.at(-1);
  if (change?.sha !== commit.sha) {
    change = { ...commit, lines: 0 };
    list.push(change);
  }
  change.lines += Number(match[1]) + Number(match[2]);
}

const versions = new Map<string, string>();
const texts: { name: string; text: string | null }[] = [];
const skills = Object.entries(ledger).map(([key, entry]) => {
  const [module = "", kind = "", name = ""] = key.split("/");
  if (!versions.has(module)) {
    versions.set(module, parse(read(root, `curation/${module}.yaml`)).plugin.version);
  }
  const isSkill = kind === "skill";
  const path = isSkill ? `plugins/${module}/skills/${name}` : `plugins/${module}/agents/${name}.md`;
  const page = read(root, isSkill ? `${path}/SKILL.md` : path).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const body = (page?.[2] ?? "").trim();
  const files = isSkill
    ? walk(join(root, path)).map((file) => relative(join(root, path), file).replaceAll("\\", "/"))
    : [];
  const notice = join(root, "skills", module, name, "NOTICE.md");
  const closed = existsSync(notice) && /^- License: none stated/m.test(read(notice));
  // A change under four lines is a version stamp or a link.
  const history = (changes.get(`${module}/${name}`) ?? []).filter((change) => change.lines >= 4);
  if (!categoryOf.has(name)) {
    problems.push(`no category: ${name}`);
  }
  if (!body || !history.length) {
    problems.push(`no text or no committed history: ${name}`);
  }
  const upstreamName = last(entry.source).replace(/\.md$/, "");
  const upstream = entry.original ? null : sourceOf(entry.source);
  const edges = [...(entry.claude?.edges?.model ?? []), ...(entry.claude?.edges?.pointer ?? [])];
  texts.push({ name, text: closed ? null : body });
  return {
    name,
    module,
    version: versions.get(module),
    category: categoryOf.get(name),
    start: isSkill ? entry.invocation : "agent",
    description: String(entry.description ?? parse(page?.[1] ?? "").description)
      .trim()
      .replace(/^\*\*[A-Z ]+\*\* *[-—] */, ""),
    source: upstream && {
      name: upstream.name,
      url: upstream.repository,
      was: upstreamName === name ? null : upstreamName,
    },
    body: entry.original ? "own" : (entry.body ?? "verbatim"),
    merged: (entry.mergedFrom ?? []).map((from) => `${last(from)} (${sourceOf(from).name})`),
    related: [...new Set(edges.map((edge) => edge.split(":").at(-1)))].filter((other) => other !== name),
    files: files.filter((file) => file !== "SKILL.md").sort(),
    lines: body.split("\n").length,
    path,
    updated: history[0]?.date,
    sha: history[0]?.sha,
    commits: history.length,
    since: history.at(-1)?.date,
    asked: data.asked[name] ?? null,
    closed,
  };
});
const live = new Set(skills.map((skill) => skill.name));
for (const name of [...categoryOf.keys(), ...Object.keys(data.asked)]) {
  if (!live.has(name)) {
    problems.push(`category or request for a missing skill: ${name}`);
  }
}

// Retired skills: names that were in the ledger once and are not there now.
const born = new Map<string, string>();
const gone = new Map<string, { date: string; sha: string; module: string }>();
let before = new Map<string, string>();
const ledgerLog = git("log", "--first-parent", "--reverse", "--format=%H|%cs", "--", "docs/ledger.json").trim();
for (const line of ledgerLog.split("\n")) {
  const [sha = "", date = ""] = line.split("|");
  const keys = Object.keys(JSON.parse(git("show", `${sha}:docs/ledger.json`)));
  const now = new Map(keys.map((key) => [last(key), key.split("/")[0] ?? ""]));
  for (const name of now.keys()) {
    born.set(name, born.get(name) ?? date);
  }
  for (const [name, module] of before) {
    if (!now.has(name)) {
      gone.set(name, { date, sha, module });
    }
  }
  before = now;
}
const graves = [...gone]
  .filter(([name]) => !live.has(name))
  .flatMap(([name, grave]) => {
    const text = data.graveyard[name];
    const parent = git("rev-parse", `${grave.sha}^`).trim();
    const path = ["plugins", "codex"]
      .map((tree) => `${tree}/${grave.module}/skills/${name}`)
      .find((candidate) => inCommit(parent, candidate));
    if (!text || !path) {
      problems.push(`no epitaph or no last text: ${name}`);
      return [];
    }
    problems.push(...text.to.filter((to) => !live.has(to)).map((to) => `${name}: successor ${to} is gone`));
    return [{ name, ...text, born: born.get(name), died: grave.date, url: `${GITHUB}/tree/${parent}/${path}` }];
  });
for (const name of Object.keys(data.graveyard)) {
  if (!gone.has(name) || live.has(name)) {
    problems.push(`epitaph for a living or unknown skill: ${name}`);
  }
}
if (problems.length) {
  console.error(`${problems.join("\n")}\nComplete tools/site/catalog.json.`);
  process.exit(1);
}

const order = [...categoryOf.keys()];
skills.sort((left, right) => order.indexOf(left.name) - order.indexOf(right.name));
graves.sort((left, right) => right.died.localeCompare(left.died) || left.name.localeCompare(right.name));
const site = {
  github: GITHUB,
  head,
  date: git("log", "-1", "--format=%cs").trim(),
  categories: data.categories.map(({ id, name, icon }) => ({ id, name, icon })),
  skills,
  graves,
};
mkdirSync(out, { recursive: true });
const page = read(import.meta.dirname, "site/index.html");
writeFileSync(
  join(out, "index.html"),
  page.replace(">{}<", () => `>${JSON.stringify(site).replace(/</g, "\\u003c")}<`),
);
for (const file of ["app.js", "style.css"]) {
  copyFileSync(join(import.meta.dirname, "site", file), join(out, file));
}
writeFileSync(join(out, "texts.json"), JSON.stringify(texts));
console.log(`${skills.length} pages, ${graves.length} graves, from ${head.slice(0, 8)}`);
