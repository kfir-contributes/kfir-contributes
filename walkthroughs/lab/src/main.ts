import chapters from "./cases.json";
import fieldLesson from "./field-case.json";
import tableLesson from "./table-case.json";
import { element, select } from "./controls.ts";
import { turf, leaflet, poly } from "./geometry.ts";
import { sql, ajv } from "./logic.ts";
import { flight } from "./flight.ts";
import { math } from "./comparison.ts";
import { beets, mido } from "./state.ts";
import { ranks } from "./rank-demo.ts";
import { lark } from "./parse-demo.ts";
import { readRoute } from "./route.ts";

const demos = { turf, ranks, sql, leaflet, flight, beets, ajv, math, mido, poly };
const profile = "https://github.com/kfir-contributes";
const run = profile + "/kfir-contributes#verification";
const ids = chapters.map((item) => item.id);
const menu = select("choose");
const navigation = element("index");
const button = (id: string) => element<HTMLButtonElement>(id);
const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const link = (url: string, text: string) =>
  `<a href="${url}" target="_blank" rel="noopener">${text}${icon("M6 18L18 6M6 6H18V18")}</a>`;

// All markup comes from the bundled case files. Fragments can select a
// known example or control value, never supply HTML or an external URL.
navigation.innerHTML = chapters
  .map(
    (item) =>
      `<a href="#${item.id}">${icon(item.icon)}<span>${item.name}<small>${item.theme}</small></span></a>`,
  )
  .join("");
for (const item of chapters) menu.add(new Option(item.name, item.id));
menu.onchange = () => (location.hash = menu.value);
button("print").onclick = () => window.print();

const copy = button("copy");
if (location.protocol === "https:" && navigator.clipboard) {
  copy.hidden = false;
  let feedback: number;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Use the address bar";
    }
    window.clearTimeout(feedback);
    feedback = window.setTimeout(() => {
      copy.textContent = "Copy link";
    }, 2000);
  };
}

const explanation = (title: string, copy: string) =>
  `<div><h2>${title}</h2><p>${copy}</p></div>`;
function describe(item: typeof fieldLesson) {
  element("title").textContent = item.title;
  element("lead").textContent = item.lead;
  element("try").innerHTML = `<strong>Try it</strong>${item.hint}`;
  element("explain").innerHTML =
    explanation("How it works", item.lesson) + explanation("What the tests show", item.proof);
  element("limit").innerHTML = "<b>Scope</b>" + item.limit;
  element("links").innerHTML =
    link(item.walk, "Walkthrough") +
    link(item.source, "Source") +
    link(item.issue, item.issue.includes("/pull/") ? "Live PR" : "Discussion") +
    link(item.checks, "Tests") +
    link(run, "Verification");
}

function show(focus: boolean) {
  const { index, params } = readRoute(location.hash, ids);
  const item = chapters[index];
  const neighbor = (n: number) => chapters[(index + n + chapters.length) % chapters.length];
  document.title = item.name + " | Kfir’s engineering walkthroughs";
  menu.value = item.id;
  for (const a of navigation.querySelectorAll("a")) {
    if (a.hash === "#" + item.id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  element("meta").innerHTML =
    `<strong>${item.name}</strong><span>${item.lang}</span><em>${item.status}</em>`;
  for (const [id, label, offset] of [
    ["prev", "Previous", -1],
    ["next", "Next", 1],
  ] as const) {
    const target = neighbor(offset);
    button(id).textContent = label + " · " + target.name;
    button(id).onclick = () => (location.hash = target.id);
  }
  if (item.id === "lark") {
    const lessons = { fields: fieldLesson, tables: tableLesson, trees: item };
    lark(params, (key) => describe(lessons[key]));
  } else {
    describe(item);
    demos[item.id as keyof typeof demos](params);
  }
  if (focus) {
    element("chapter").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

const printLink = (url: string, label: string) => `<a href="${url}">${label}</a>`;
const fieldLink = " &nbsp; " + printLink(fieldLesson.walk, "4,108 rules to 46");
element("printable").innerHTML =
  `<header><h1>Kfir · Open-source engineering</h1>
<p>Eleven reproducible examples in Python, C, TypeScript and JavaScript, checked December 13, 2026.</p>
<p>${printLink(profile, "github.com/kfir-contributes")} &nbsp; ${printLink(run, "Test evidence")}</p></header>` +
  chapters
    .map(
      (item) =>
        `<article><div><h2>${printLink(item.walk, item.name)}</h2><small>${item.lang}<br>${item.status}</small></div><div><p>${item.brief}</p><small>${printLink(item.source, "Code")} &nbsp; ${printLink(item.issue, "Upstream")} &nbsp; ${printLink(item.checks, "Tests")}${item.id === "lark" ? fieldLink : ""}</small></div></article>`,
    )
    .join("") +
  "<footer>Statuses reflect the linked evidence on the date above. Upstream review and merge decisions belong to the project maintainers.</footer>";
window.addEventListener("hashchange", () => show(true));
show(false);
