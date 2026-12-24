const S = JSON.parse(document.getElementById("site").textContent);
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k != null && k !== false));
  return n;
};
const out = (href, text) => el("a", { href, target: "_blank", rel: "noopener", textContent: text });
const cat = Object.fromEntries(S.categories.map((c) => [c.id, c]));
const byName = Object.fromEntries(S.skills.map((s) => [s.name, s]));
const START = { auto: "Agent", both: "You or agent", manual: "You only", agent: "Subagent" };
const month = (d) => new Date(`${d}T12:00`).toLocaleDateString("en", { month: "short", year: "numeric" });
const day = (d) => new Date(`${d}T12:00`).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" });
const age = (d) => Math.max(0, Math.floor((Date.now() - new Date(`${d}T00:00`)) / 864e5));
const ago = (d) => {
  const n = age(d);
  return n === 0 ? "today" : n < 60 ? `${n}d ago` : `${Math.round(n / 30)}mo ago`;
};
const fresh = (s) =>
  el("span", {
    className: `pill ${age(s.updated) <= 30 ? "fresh" : ""}`,
    title: `Last change of four lines or more: ${day(s.updated)}`,
    textContent: `Updated ${ago(s.updated)}`,
  });
const tag = (c) => el("span", { className: "tag", textContent: `${c.icon} ${c.name}` });
const copyBtn = (get, label = "Copy") => {
  const b = el("button", { type: "button", className: "btn", textContent: label });
  b.onclick = async () => {
    try {
      await navigator.clipboard.writeText(get());
      b.textContent = "Copied";
    } catch {
      b.textContent = "Copy failed";
    }
    setTimeout(() => {
      b.textContent = label;
    }, 1500);
  };
  return b;
};
const inline = (t) => {
  const s = el("span");
  s.append(...t.split("`").map((p, i) => (i % 2 ? el("code", { textContent: p }) : p)));
  return s;
};

const state = { cat: "" };
const cards = S.skills.map((s) => ({
  s,
  hay: [
    s.name,
    s.name.replace(/-/g, " "),
    s.description,
    cat[s.category].name,
    s.source?.name ?? "",
    s.source?.was ?? "",
  ]
    .join(" ")
    .toLowerCase(),
  n: el(
    "a",
    { className: "card", href: `#${s.name}` },
    el(
      "div",
      { className: "meta" },
      tag(cat[s.category]),
      el(
        "span",
        { className: "end" },
        el("span", { className: "pill", title: "Who starts it", textContent: START[s.start] }),
        fresh(s),
      ),
    ),
    el("h2", { textContent: s.name }),
    el("p", { textContent: s.description }),
  ),
}));
const SORT = {
  name: (a, b) => a.s.name.localeCompare(b.s.name),
  new: (a, b) => b.s.updated.localeCompare(a.s.updated),
  long: (a, b) => b.s.lines - a.s.lines,
};

function show() {
  const words = $("#q").value.toLowerCase().split(/\s+/).filter(Boolean),
    who = $("#who").value;
  let list = cards.filter((c) => (!who || c.s.start === who) && words.every((w) => c.hay.includes(w)));
  const count = {};
  for (const c of list) {
    count[c.s.category] = (count[c.s.category] ?? 0) + 1;
  }
  for (const b of $("#cats").querySelectorAll("button")) {
    const id = b.dataset.id;
    b.textContent = id ? `${cat[id].icon} ${cat[id].name} (${count[id] ?? 0})` : `All (${list.length})`;
    b.setAttribute("aria-pressed", String(id === state.cat));
  }
  if (state.cat) {
    list = list.filter((c) => c.s.category === state.cat);
  }
  if (SORT[$("#sort").value]) {
    list = [...list].sort(SORT[$("#sort").value]);
  }
  // A name match comes first while searching.
  if (words.length && !$("#sort").value) {
    list = [...list].sort(
      (a, b) => words.every((w) => b.s.name.includes(w)) - words.every((w) => a.s.name.includes(w)),
    );
  }
  $("#cards").replaceChildren(...list.map((c) => c.n));
  const dead = words.length
    ? S.graves.filter((g) => words.every((w) => `${g.name} ${g.name.replace(/-/g, " ")}`.includes(w)))
    : [];
  $("#none").hidden = list.length > 0 && !dead.length;
  $("#none").replaceChildren(
    list.length ? "" : "No skill matches. Try a shorter word or clear a filter. ",
    dead.length ? "In the graveyard: " : "",
    ...dead.flatMap((g, i) => [i ? ", " : "", el("a", { href: "#graveyard", textContent: g.name })]),
  );
}
for (const id of ["", ...S.categories.map((c) => c.id)]) {
  const b = el("button", { type: "button", className: "chip" });
  b.dataset.id = id;
  b.onclick = () => {
    state.cat = id;
    show();
  };
  $("#cats").append(b);
}
$("#cats").append(
  el("a", { className: "chip stone", href: "#graveyard", textContent: `🪦 Graveyard (${S.graves.length})` }),
);

$("#graves").append(
  ...S.graves.map((g) => {
    const a = month(g.born),
      b = month(g.died);
    return el(
      "article",
      { className: "card grave" },
      el(
        "div",
        { className: "meta" },
        el("span", { className: "tag", textContent: a === b ? a : `${a} – ${b}` }),
        el("span", { className: "end" }, el("span", { className: "pill", textContent: "R.I.P." })),
      ),
      el("h2", { textContent: g.name }),
      el("div", { className: "cause", textContent: g.cause }),
      el("p", { textContent: g.epitaph }),
      el(
        "div",
        { className: "foot" },
        el(
          "span",
          {},
          el("span", { className: "soft", textContent: "Replaced by: " }),
          ...(g.to.length
            ? g.to.flatMap((t, i) => [i ? ", " : "", el("a", { href: `#${t}`, textContent: t })])
            : ["none"]),
        ),
        out(g.url, "Last text"),
      ),
    );
  }),
);

let texts;
const loadTexts = () =>
  (texts ??= fetch("texts.json")
    .then((r) => {
      if (!r.ok) {
        throw new Error(r.status);
      }
      return r.json();
    })
    .then((l) => Object.fromEntries(l.map((t) => [t.name, t.text])))
    .catch((e) => {
      texts = null;
      throw e;
    }));
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function render(s, md) {
  const box = el("article", { className: "text" });
  const r = new marked.Renderer();
  r.html = (h) => esc(typeof h === "string" ? h : h.text);
  box.innerHTML = marked.parse(md, { renderer: r, gfm: true });
  const base = `${S.github}/blob/${S.head}/${s.path}/`;
  for (const a of box.querySelectorAll("a")) {
    const h = a.getAttribute("href") ?? "";
    if (/^https?:/.test(h)) {
      a.href = h;
    } else if (/^[a-z]+:|^#/i.test(h)) {
      a.removeAttribute("href");
      continue;
    } else {
      a.href = base + h;
    }
    a.target = "_blank";
    a.rel = "noopener";
  }
  for (const i of box.querySelectorAll("img")) {
    i.replaceWith(i.alt);
  }
  for (const t of box.querySelectorAll("table")) {
    const w = el("div", { className: "table" });
    t.replaceWith(w);
    w.append(t);
  }
  return box;
}
function startBox(s) {
  const box = el("section", { className: "box" }, el("h3", { textContent: "Start it" }));
  if (s.start === "agent") {
    box.append(el("p", { textContent: "A specialist subagent. The main agent hands it a task." }));
    return box;
  }
  if (s.start === "auto") {
    box.append(
      el("p", { textContent: "The agent opens it when a request fits the description. Just say what you need." }),
    );
    return box;
  }
  const cmds = {
    Claude: `/${s.module}:${s.name}`,
    Codex: `$${s.module}:${s.name}`,
    OpenCode: `@${s.module}.${s.name}`,
    Antigravity: `/${s.module}:${s.name}`,
  };
  const code = el("code"),
    tabs = el("div", { className: "tabs" });
  const pick = (k) => {
    code.textContent = cmds[k];
    for (const b of tabs.children) {
      b.setAttribute("aria-pressed", String(b.textContent === k));
    }
  };
  for (const k of Object.keys(cmds)) {
    const b = el("button", { type: "button", textContent: k });
    b.onclick = () => pick(k);
    tabs.append(b);
  }
  box.append(
    tabs,
    el(
      "div",
      { className: "cmd" },
      code,
      copyBtn(() => code.textContent),
    ),
    el("p", {
      className: "soft",
      textContent:
        s.start === "manual"
          ? "Only you can start it. The agent does not see it."
          : "The agent may also open it on its own.",
    }),
  );
  pick("Claude");
  return box;
}
const kv = (k, ...v) =>
  el("div", { className: "kv" }, el("span", { className: "soft", textContent: k }), el("span", {}, ...v));
function open(s) {
  const url = `${S.github}/blob/${S.head}/${s.path}${s.start === "agent" ? "" : "/SKILL.md"}`;
  const text = el("div", {}, el("p", { className: "soft", textContent: "Loading the text…" }));
  const toc = el("ul", { className: "list toc" }),
    tocBox = el("section", { className: "box toc-box", hidden: true }, el("h3", { textContent: "On this page" }), toc);
  const act = el(
    "span",
    { className: "end" },
    el("span", { className: "pill", textContent: START[s.start] }),
    fresh(s),
  );
  const how = {
    own: "Written here",
    verbatim: "As upstream wrote it",
    patch: "Upstream text with our edits",
    overlay: "Rewritten here",
  }[s.closed ? "verbatim" : s.body];
  const rail = el(
    "aside",
    { className: "rail" },
    startBox(s),
    s.asked &&
      el(
        "section",
        { className: "box" },
        el("h3", { textContent: "Try saying" }),
        el("p", {}, "“", inline(s.asked), "”"),
        el("p", { className: "soft", textContent: "Three agents were asked, and all three named this skill." }),
      ),
    el(
      "section",
      { className: "box" },
      el("h3", { textContent: "Origin" }),
      kv(
        "Source",
        s.closed ? "Third party, no license stated" : s.source ? out(s.source.url, s.source.name) : "This repository",
      ),
      s.source?.was && kv("Name there", s.source.was),
      kv("Text", how),
      ...s.merged.map((m) => kv("Merged in", m)),
      kv("Module", `${s.module} ${s.version}`),
    ),
    el(
      "section",
      { className: "box" },
      el("h3", { textContent: "History" }),
      kv("Updated", out(`${S.github}/commit/${s.sha}`, day(s.updated))),
      kv("Changes", `${s.commits} since ${day(s.since)}`),
      kv("Length", `${s.lines} lines`),
    ),
    s.related.length > 0 &&
      el(
        "section",
        { className: "box" },
        el("h3", { textContent: "Works with" }),
        el(
          "ul",
          { className: "list" },
          ...s.related.map((n) => el("li", {}, byName[n] ? el("a", { href: `#${n}`, textContent: n }) : n)),
        ),
      ),
    s.files.length > 0 &&
      el(
        "section",
        { className: "box" },
        el("h3", { textContent: "Files" }),
        el(
          "ul",
          { className: "list toc" },
          ...s.files.map((f) => el("li", {}, out(`${S.github}/blob/${S.head}/${s.path}/${f}`, f))),
        ),
      ),
    tocBox,
  );
  $("#skill").replaceChildren(
    el(
      "p",
      { className: "crumb" },
      el("a", { href: "#home", textContent: "Agent Skills" }),
      ` / ${cat[s.category].name} / ${s.name}`,
    ),
    el(
      "header",
      { className: "lead" },
      el("div", { className: "meta" }, tag(cat[s.category]), act),
      el("h1", { textContent: s.name }),
      el("p", {}, inline(s.description)),
      el("div", { className: "meta" }, out(url, "View on GitHub")),
    ),
    el("div", { className: "two" }, text, rail),
  );
  if (s.closed) {
    text.replaceChildren(
      el(
        "p",
        {},
        "The author states no license for this text, so the catalog does not repeat it. ",
        out(url, "Read it in the repository"),
        ".",
      ),
    );
    return;
  }
  loadTexts()
    .then((all) => {
      if (!text.isConnected) {
        return;
      }
      const body = render(s, all[s.name]);
      text.replaceChildren(body);
      act.append(copyBtn(() => all[s.name], "Copy as Markdown"));
      const hs = [...body.querySelectorAll("h2,h3")];
      toc.append(
        ...hs.map((h) => {
          const b = el("button", { type: "button", textContent: h.textContent });
          b.onclick = () => h.scrollIntoView({ block: "start" });
          return el("li", { className: h.tagName === "H3" ? "d3" : "" }, b);
        }),
      );
      tocBox.hidden = hs.length < 2;
    })
    .catch(() => text.replaceChildren(el("p", {}, "The text did not load. ", out(url, "Read it on GitHub"), ".")));
}

let homeScroll = 0,
  at = "";
function route() {
  const id = location.hash.slice(1),
    s = byName[id],
    view = s ? "skill" : id === "graveyard" ? "graveyard" : "home";
  if (at === "home") {
    homeScroll = lastY;
  }
  for (const v of ["home", "skill", "graveyard"]) {
    $(`#${v}`).hidden = v !== view;
  }
  if (s) {
    open(s);
  }
  scrollTo(0, view === "home" ? homeScroll : 0);
  at = view;
}
let lastY = 0;
addEventListener(
  "scroll",
  () => {
    if (at === "home") {
      lastY = scrollY;
    }
  },
  { passive: true },
);
addEventListener("hashchange", route);
for (const id of ["#q", "#who", "#sort"]) {
  $(id).addEventListener("input", show);
}
addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) && !$("#home").hidden) {
    e.preventDefault();
    $("#q").focus();
  }
});
const agents = S.skills.filter((s) => s.start === "agent").length;
$("#tagline").textContent =
  `${S.skills.length - agents} curated skills and ${agents} subagents for Claude Code, Codex, OpenCode and Antigravity.`;
$("#made").append(
  "Generated from ",
  out(`${S.github}/tree/${S.head}`, S.head.slice(0, 8)),
  ` of ${day(S.date)}. `,
  out(`${S.github}/blob/${S.head}/THIRD_PARTY_NOTICES.md`, "Licenses and sources"),
  ".",
);
show();
route();
