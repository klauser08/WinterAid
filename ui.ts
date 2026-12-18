import type { View, Change } from "./api.ts";
import { UserManager, WebStorageStateStore } from "oidc-client-ts";
import { people, sites, volunteers } from "./core.ts";
declare const LOCAL: boolean, CONFIG: Record<string, string>;
const root = document.querySelector<HTMLElement>("#app")!,
  msg = document.querySelector<HTMLElement>("#message")!,
  tab = sessionStorage;
const network = tab.network || "story",
  sku = tab.sku || "blankets";
let user = LOCAL ? tab.who || "lead" : "",
  view = "",
  filter = "",
  metric = "",
  token = "",
  s: View,
  events: Change["event"][] = [],
  cursor = "",
  last = "",
  busy = false,
  failures = 0,
  serial = 0,
  actions: (() => void)[] = [],
  stamp = "";
const site = (k: string) => sites[k][0],
  short = (x: string) => x.slice(0, 8);
const esc = (x: string) =>
  x
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const date = (x: string) =>
  new Date(x).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }) + " IST";
const options = (keys: string[], v = "", label = (x: string) => x) =>
  keys
    .map(
      (x) =>
        '<option value="' +
        x +
        '" ' +
        (v === x ? "selected" : "") +
        ">" +
        label(x) +
        "</option>",
    )
    .join("");
function button(label: string, fn: () => void, cls = "") {
  return (
    '<button type="button" class="' +
    cls +
    '" data-i="' +
    (actions.push(fn) - 1) +
    '">' +
    label +
    "</button>"
  );
}
function go(name: string, id = "") {
  note("");
  filter = id;
  metric = "";
  view = name;
  events = [];
  cursor = "";
  stamp = "";
  render();
  window.scrollTo(0, 0);
  void refresh();
}
let dismiss: ReturnType<typeof setTimeout>;
function note(x: string, bad = false) {
  clearTimeout(dismiss);
  if (!bad && x.startsWith("Saved")) dismiss = setTimeout(() => note(""), 6000);
  msg.textContent = x;
  msg.className = bad ? "bad" : "";
}
msg.onclick = () => note("");
async function auth() {
  if (LOCAL) {
    const res = await fetch("/api/v1/session", {
      method: "POST",
      body: network + "/" + user,
    });
    if (!res.ok) throw Error("Session denied");
    token = (await res.json()).token;
  } else {
    if (!CONFIG.Endpoint) throw Error("Hosting configuration missing");
    const manager = new UserManager({
      authority: CONFIG.Authority,
      client_id: CONFIG.ClientId,
      response_type: "code",
      scope: "openid",
      redirect_uri: location.origin + "/",
      automaticSilentRenew: false,
      loadUserInfo: false,
      userStore: new WebStorageStateStore({ store: tab }),
      metadata: {
        issuer: CONFIG.Authority,
        authorization_endpoint: CONFIG.Hosted + "/oauth2/authorize",
        token_endpoint: CONFIG.Hosted + "/oauth2/token",
        jwks_uri: CONFIG.Authority + "/.well-known/jwks.json",
      },
    });
    const account = location.search
      ? await manager.signinRedirectCallback()
      : await manager.getUser();
    history.replaceState({}, "", "/");
    if (!account || account.expired) {
      await manager.signinRedirect();
      return;
    }
    token = account.access_token;
  }
  await refresh();
}
async function http(path: string, body?: string, key = "") {
  const res = await fetch(
    (LOCAL ? "" : CONFIG.Endpoint) + "/api/v1/items/" + sku + "/" + path,
    {
      headers: {
        Authorization: "Bearer " + token,
        ...(body
          ? { "Idempotency-Key": key, "Content-Type": "application/json" }
          : {}),
      },
      method: body ? "POST" : "GET",
      body,
      signal: AbortSignal.timeout(10000),
    },
  );
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(Error(data.error || "Sign in again"), {
      status: res.status,
    });
  return data;
}
async function refresh(more = false) {
  const seq = ++serial;
  try {
    const next: View = await http("state");
    const page =
      view === "Activity"
        ? await http("events?id=" + filter + "&cursor=" + (more ? cursor : ""))
        : null;
    if (seq !== serial) return;
    if (s && s.version !== next.version && !busy && !msg.className) note("");
    user = next.user;
    s = next;
    if (page && (more || stamp !== sku + view + s.version)) {
      events = more ? [...events, ...page.data] : page.data;
      cursor = page.cursor;
    }
    last = date(new Date().toISOString());
    const sync = document.querySelector("#sync");
    if (failures) note("Connection restored");
    failures = 0;
    const key = sku + view + s.version;
    if (stamp !== key || more || !sync) {
      render();
      stamp = sku + view + s.version;
    } else sync.textContent = "Synced " + last;
  } catch (e) {
    if (seq !== serial) return;
    failures++;
    const el = document.querySelector("#sync");
    if (el) el.textContent = "Offline · stale since " + last;
    else
      root.innerHTML =
        "<main><h1>Board unavailable</h1>" +
        button("Retry", () => location.reload()) +
        "</main>";
    note(
      e instanceof TypeError
        ? "Offline · check connection and refresh"
        : (e as Error).message,
      true,
    );
    if ((e as { status?: number }).status === 401) {
      token = "";
      if (LOCAL) void auth();
      else {
        tab.clear();
        location.replace("/");
      }
    }
  }
}
async function send(a: string, payload: object) {
  if (busy) return;
  busy = true;
  serial++;
  root.inert = true;
  note("Saving…");
  const body = JSON.stringify(payload),
    intent = [network, user, sku, a, body].join("|"),
    key = tab[intent] || crypto.randomUUID();
  tab[intent] = key;
  try {
    const r = await http(a, body, key);
    delete tab[intent];
    note(
      "Saved · " + a + " · " + r.qty + " " + sku + " · " + short(r.correlation),
    );
    stamp = "";
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status && status < 500) delete tab[intent];
    note(
      status
        ? (e as Error).message
        : "Outcome unknown. Refresh or retry the same inputs.",
      true,
    );
  } finally {
    await refresh();
    busy = false;
    root.inert = false;
  }
}
function act(label: string, a: string, p: object, cls = "") {
  return button(label, () => void send(a, p), cls);
}
function form(
  fields: string,
  label: string,
  fn: (d: Record<string, string>) => void,
) {
  const i = actions.length;
  actions.push(() => {
    const f = document.querySelector<HTMLFormElement>(
      'form[data-form="' + i + '"]',
    )!;
    fn(Object.fromEntries(new FormData(f)) as Record<string, string>);
  });
  return (
    '<form data-form="' +
    i +
    '">' +
    fields +
    "<button>" +
    label +
    "</button></form>"
  );
}
const num = (v: number, max = 10000, min = 1, label = "Quantity") =>
  "<label>" +
  label +
  '<input required name="qty" type="number" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  v +
  '"></label>';
const reason =
  '<label>Reason<input name="reason" required maxlength="240" pattern=".*\\S.*"></label>';
const urgent = (v = "normal") =>
  '<label>Urgency<select name="urgency">' +
  options(["normal", "high", "critical"], v) +
  "</select></label>";
const card = (x: string, cls = "") =>
  '<article class="' + cls + '">' + x + "</article>";
const tag = (x: string) => '<span class="tag">' + x + "</span>";
const empty = (x: string) => '<p class="empty">' + x + "</p>";
const historyLink = (id: string) =>
  user === "lead" ? button("History", () => go("Activity", id), "link") : "";
function donations() {
  return (
    (user === "donor"
      ? card(
          "<h2>Offer supplies</h2><p>Stock changes only after the hub counts the goods.</p>" +
            form(
              '<label>Collection centre<select name="hub">' +
                options(s.hubs, "", site) +
                "</select></label>" +
                num(100),
              "Pledge " + sku,
              (d) => void send("pledge", { hub: d.hub, qty: +d.qty }),
            ),
        )
      : inventory()) +
    "<h2>Donation receipts</h2>" +
    (s.donations
      .slice()
      .reverse()
      .map((d) =>
        card(
          tag(d.status) +
            "<b>" +
            d.qty +
            " " +
            sku +
            " · " +
            site(d.hub) +
            "</b><small>Receipt " +
            short(d.id) +
            "</small>" +
            (d.status === "Pledged"
              ? user === "donor"
                ? act("Withdraw", "withdraw", { id: d.id, rev: d.rev }, "sub")
                : button("Receive " + d.qty, () => {
                    if (
                      confirm(
                        "Physically counted " +
                          d.qty +
                          " " +
                          sku +
                          " at " +
                          site(d.hub) +
                          "?",
                      )
                    )
                      void send("receive", { id: d.id, rev: d.rev });
                  })
              : "") +
            historyLink(d.id),
        ),
      )
      .join("") || empty("No pledges for this item."))
  );
}
const fields = {
  available: "Available",
  reserved: "Reserved",
  transit: "In transit",
  delivered: "Delivered",
};
function inventory() {
  return (
    "<h2>Collection centres</h2>" +
    s.stock
      .filter((h) => !metric || h[metric as keyof typeof fields] > 0)
      .map((h) =>
        card(
          "<b>" +
            site(h.hub) +
            "</b><small>" +
            h.received +
            ' received</small><div class="counts">' +
            Object.entries(fields)
              .map(
                ([k, v]) =>
                  "<span>" +
                  v +
                  " <strong>" +
                  h[k as keyof typeof fields] +
                  "</strong></span>",
              )
              .join("") +
            "</div>",
        ),
      )
      .join("") +
    (metric
      ? button(
          "Clear filter",
          () => {
            metric = "";
            render();
          },
          "link",
        )
      : "")
  );
}
function needs() {
  const manager = user !== "lead";
  return (
    (manager
      ? "<h2>Incoming deliveries</h2>" +
        (s.incoming
          .map((t) =>
            card(
              tag(t.status) +
                "<b>" +
                t.qty +
                " from " +
                site(t.hub) +
                "</b>" +
                (t.status === "Arrived"
                  ? act("Confirm " + t.qty, "confirm", {
                      id: t.run,
                      rev: t.rev,
                      stop: t.id,
                      qty: t.qty,
                    })
                  : "Awaiting arrival"),
            ),
          )
          .join("") || empty("No deliveries on the road."))
      : "") +
    "<h2>Shelter requests</h2><p>Outstanding includes reserved and travelling goods. Unassigned still needs a pickup.</p>" +
    s.needs
      .map((n) =>
        card(
          tag(n.urgency) +
            "<b>" +
            site(n.site) +
            " · " +
            n.target +
            " " +
            sku +
            "</b>" +
            esc(n.note) +
            "<p>" +
            n.outstanding +
            " outstanding · " +
            n.reserved +
            " reserved · " +
            n.transit +
            " in transit · " +
            n.delivered +
            " received</p><strong>" +
            n.gap +
            " unassigned</strong> " +
            (n.outstanding ? (n.gap ? "" : "Covered") : "Fulfilled") +
            historyLink(n.id) +
            (manager
              ? "<details><summary>Edit target</summary>" +
                form(
                  num(n.target, 10000, n.delivered, "Target") +
                    urgent(n.urgency) +
                    reason +
                    '<output data-total="' +
                    (n.target - n.gap) +
                    '" data-res="' +
                    n.reserved +
                    '">No custody change</output>',
                  "Save target",
                  (d) =>
                    void send("edit", {
                      id: n.id,
                      rev: n.rev,
                      target: +d.qty,
                      reason: d.reason,
                      urgency: d.urgency,
                    }),
                ) +
                "</details>"
              : ""),
        ),
      )
      .join("") +
    (manager
      ? card(
          "<h2>New request</h2>" +
            form(
              num(10) +
                urgent() +
                '<label>Note<input maxlength="240" name="note"></label>',
              "Request " + sku,
              (d) =>
                void send("request", {
                  site: user,
                  target: +d.qty,
                  urgency: d.urgency,
                  ...(d.note ? { note: d.note } : {}),
                }),
            ),
        )
      : "")
  );
}
function recommendations() {
  return (
    "<h2>Recommended pickups</h2>" +
    (s.matches
      .map((m) =>
        card(
          tag("Score " + m.score.toFixed(1)) +
            "<b>" +
            site(m.hub) +
            " → " +
            site(m.site) +
            "</b><p>" +
            s.needs.find((n) => n.id === m.need)!.urgency +
            " priority · " +
            m.gap +
            " still needed · " +
            m.available +
            " available · ≈ " +
            m.km.toFixed(1) +
            " km straight line</p><details><summary>Why this match?</summary>Urgency " +
            m.urgency +
            " × 35% + shortage " +
            m.shortage.toFixed(1) +
            " × 25% + proximity " +
            m.proximity.toFixed(1) +
            " × 10%. Divided by 70% without weather.</details>" +
            (s.offers.some((o) => o.need === m.need && o.hub === m.hub)
              ? "Already published"
              : form(
                  num(m.qty, m.qty),
                  "Publish offer",
                  (d) =>
                    void send("publish", {
                      hub: m.hub,
                      need: m.need,
                      rev: m.rev,
                      qty: +d.qty,
                    }),
                )),
        ),
      )
      .join("") || empty("Receive supplies or add demand to see matches."))
  );
}
function offers() {
  return (
    "<h2>Open pickups</h2>" +
    (s.offers
      .map((o) =>
        card(
          tag("≈ " + o.km.toFixed(1) + " km") +
            "<b>" +
            o.qty +
            " " +
            sku +
            "</b><p>" +
            site(o.hub) +
            " → " +
            site(o.site) +
            " · straight line</p>" +
            (user === "lead"
              ? act("Revoke", "revoke", { id: o.id, rev: o.rev }, "sub")
              : act("Claim " + o.qty, "claim", { id: o.id, rev: o.rev })),
        ),
      )
      .join("") ||
      empty("No open pickups. Refresh after dispatch publishes an offer."))
  );
}
function runs(exceptions = false) {
  const lead = user === "lead";
  return (
    s.runs
      .filter((r) => !exceptions || r.loose)
      .slice()
      .reverse()
      .map((r) => {
        const p = { id: r.id, rev: r.rev };
        return card(
          tag(r.status) +
            "<b>" +
            site(r.hub) +
            " → " +
            site(r.site) +
            "</b><small>Run " +
            short(r.id) +
            " · " +
            r.alias +
            " · originally " +
            r.qty +
            "</small>" +
            historyLink(r.id) +
            (r.change ? "<p>" + esc(r.change) + "</p>" : "") +
            (r.reserved
              ? "<p>" +
                r.reserved +
                " reserved</p>" +
                (lead
                  ? ""
                  : act("Pick up " + r.reserved, "pickup", p) +
                    act("Cancel run", "cancel", p, "sub"))
              : "") +
            r.stops
              .map(
                (t) =>
                  '<div class="stop">' +
                  site(t.site) +
                  " · " +
                  t.qty +
                  " · " +
                  t.status +
                  (!lead && t.status === "En route"
                    ? act("Arrive at " + site(t.site), "arrive", {
                        ...p,
                        stop: t.id,
                        qty: t.qty,
                      })
                    : "") +
                  "</div>",
              )
              .join("") +
            (r.returned ? "<p>" + r.returned + " returned</p>" : "") +
            (r.loose
              ? "<h3>" +
                r.loose +
                " in custody · awaiting instructions</h3>" +
                (r.plan
                  ? "<p>Proposed → " +
                    site(r.plan.site) +
                    " · " +
                    r.plan.qty +
                    " · " +
                    esc(r.plan.reason) +
                    "</p>" +
                    (lead
                      ? "Awaiting volunteer"
                      : (r.plan.gap >= r.plan.qty
                          ? act("Accept route", "accept", p)
                          : "Destination changed. Decline for a new route.") +
                        act("Decline", "decline", p, "sub"))
                  : lead
                    ? s.needs
                        .filter((n) => n.gap)
                        .map((n) =>
                          form(
                            num(
                              Math.min(n.gap, r.loose),
                              Math.min(n.gap, r.loose),
                            ) + reason,
                            "Suggest " + site(n.site),
                            (d) =>
                              void send("propose", {
                                ...p,
                                qty: +d.qty,
                                need: n.id,
                                reason: d.reason,
                              }),
                          ),
                        )
                        .join("")
                    : "Wait for dispatch before handing off these goods.") +
                (lead
                  ? "<details><summary>Physical return to " +
                    site(r.hub) +
                    "</summary>" +
                    form(
                      num(r.loose, r.loose) + reason,
                      "Confirm returned stock",
                      (d) =>
                        void send("return", {
                          ...p,
                          qty: +d.qty,
                          reason: d.reason,
                        }),
                    ) +
                    "</details>"
                  : "")
              : ""),
          r.loose ? "attention" : "",
        );
      })
      .join("") || (!exceptions ? empty("No runs yet.") : "")
  );
}
function reconcile() {
  const t = s.total!;
  return (
    "<h2>Inventory reconciliation</h2>" +
    card(
      "<b>" +
        t.received +
        " received = " +
        t.available +
        " available + " +
        t.reserved +
        " reserved + " +
        t.transit +
        " travelling + " +
        t.delivered +
        " delivered</b>",
    )
  );
}
function activity() {
  const ids = [...s.runs, ...s.needs, ...s.donations];
  return (
    reconcile() +
    '<label>Filter history<select id="filter">' +
    options(["", ...ids.map((x) => x.id)], filter, (x) =>
      !x
        ? "All activity"
        : (s.runs.some((r) => r.id === x)
            ? "Run "
            : s.needs.some((n) => n.id === x)
              ? "Request "
              : "Donation ") + short(x),
    ) +
    "</select></label>" +
    events
      .map((e) =>
        card(
          tag(e.qty + " units") +
            "<b>" +
            e.actor +
            " · " +
            e.action +
            "</b><small>" +
            date(e.time) +
            " · " +
            e.correlation +
            "</small>" +
            esc(e.reason + " " + e.detail) +
            "<p>" +
            Object.keys(e.before)
              .map((k) => {
                const i = k as keyof typeof e.before;
                return k + " " + e.before[i] + " → " + e.after[i];
              })
              .join(" · ") +
            "</p>",
        ),
      )
      .join("") +
    (cursor ? button("Load older", () => void refresh(true)) : "") +
    (!events.length ? empty("No matching events on this page.") : "")
  );
}
function overview() {
  const t = s.total!,
    gap = s.needs.reduce((v, n) => v + n.gap, 0),
    max = Math.max(1, gap, t.available);
  return (
    runs(true) +
    '<div class="metrics">' +
    Object.entries(fields)
      .map(([k, v]) =>
        button(
          v + "<strong>" + t[k as keyof typeof fields] + "</strong>",
          () => {
            metric = k;
            render();
            document.querySelector("#detail")?.scrollIntoView();
          },
          metric === k ? "active" : "",
        ),
      )
      .join("") +
    button("Unassigned<strong>" + gap + "</strong>", () => go("Needs"), "gap") +
    '</div><div class="grid"><section><h2>Supply vs need</h2>' +
    card(
      ["Available", "Unassigned"]
        .map(
          (v, i) =>
            '<div class="bar">' +
            v +
            " <strong>" +
            (i ? gap : t.available) +
            '</strong><div><i style="width:' +
            (100 * (i ? gap : t.available)) / max +
            '%"></i></div></div>',
        )
        .join("") +
        "<p>Offers reserve stock only when claimed.</p>" +
        button("Open dispatch →", () => go("Dispatch")),
    ) +
    '<div id="detail">' +
    inventory() +
    "</div></section><section><h2>Demand by shelter</h2>" +
    s.needs
      .map((n) =>
        card(
          tag(n.urgency) +
            "<b>" +
            site(n.site) +
            "</b><p>" +
            n.gap +
            " unassigned of " +
            n.target +
            " · " +
            n.delivered +
            " received</p>",
        ),
      )
      .join("") +
    button("Review needs →", () => go("Needs"), "link") +
    "</section></div>" +
    reconcile()
  );
}
function render() {
  actions = [];
  const pages: Record<string, () => string> =
    user === "lead"
      ? {
          Overview: overview,
          Centres: donations,
          Needs: needs,
          Dispatch: () =>
            recommendations() + offers() + "<h2>All runs</h2>" + runs(),
          Activity: activity,
        }
      : user === "donor"
        ? { Donate: donations }
        : volunteers.includes(user)
          ? { Pickups: offers, "My runs": () => runs() }
          : { Needs: needs };
  if (!pages[view]) view = Object.keys(pages)[0];
  root.innerHTML =
    '<aside><div class="brand"><svg viewBox="0 0 40 40" width="36" aria-hidden="true"><path d="M20 2v36M4 11l32 18M4 29l32-18M14 6l6 6 6-6M14 34l6-6 6 6M5 18l8-2-2-8M35 22l-8 2 2 8M5 22l8 2-2 8M35 18l-8-2 2-8" stroke="currentColor" stroke-width="2.6" fill="none"/></svg>WinterAid</div><nav>' +
    Object.keys(pages)
      .map((v) => button(v, () => go(v), v === view ? "active" : ""))
      .join("") +
    "</nav><footer>Varanasi · India<br>Relief prototype</footer></aside><main><header>" +
    tag("Demo data") +
    (LOCAL
      ? '<select aria-label="Scenario" id="network">' +
        options(["story", "city"], network, (k) =>
          k === "story" ? "The last 100 blankets" : "City network",
        ) +
        '</select><select aria-label="Identity" id="who">' +
        options(
          Object.keys(people).filter((x) => x !== "hill" || network === "city"),
          user,
          (k) => people[k],
        ) +
        "</select>"
      : s.alias +
        button(
          "Sign out",
          () => {
            tab.clear();
            location.href =
              CONFIG.Hosted +
              "/logout?client_id=" +
              CONFIG.ClientId +
              "&logout_uri=" +
              encodeURIComponent(location.origin + "/");
          },
          "sub",
        )) +
    '</header><div class="title"><h1>' +
    view +
    '</h1><select aria-label="Item" id="sku">' +
    options(["blankets", "jackets"], sku, (x) =>
      x === "blankets" ? "Blankets" : "Jackets",
    ) +
    '</select><small id="sync">Synced ' +
    last +
    "</small>" +
    button("Refresh", () => void refresh(), "sub") +
    "</div>" +
    pages[view]() +
    "</main>";
}
root.onclick = (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
  if (b && !busy) actions[Number(b.dataset.i)]();
};
root.onsubmit = (e) => {
  e.preventDefault();
  actions[Number((e.target as HTMLElement).dataset.form)]();
};
root.oninput = (e) => {
  const f = (e.target as HTMLInputElement).form,
    o = f?.querySelector("output");
  if (o && f) {
    const q = Math.max(
        0,
        Number(o.dataset.total) -
          Number(
            f.elements.namedItem("qty") instanceof HTMLInputElement
              ? (f.elements.namedItem("qty") as HTMLInputElement).value
              : 0,
          ),
      ),
      r = Math.min(q, Number(o.dataset.res));
    o.textContent = r + " released · " + (q - r) + " need instructions";
  }
};
root.onchange = (e) => {
  const { id, value } = e.target as HTMLSelectElement;
  if (id === "filter") go("Activity", value);
  else if (id) {
    tab[id] = value;
    if (id === "network") tab.who = "lead";
    location.reload();
  }
};
window.onfocus = () => {
  if (token && !busy) void refresh();
};
async function poll() {
  if (
    token &&
    !document.hidden &&
    !busy &&
    !document.activeElement?.closest("form")
  )
    await refresh();
  setTimeout(poll, Math.min(60000, 7000 * 2 ** failures));
}
setTimeout(poll, 7000);
auth().catch((e) => {
  root.innerHTML =
    "<main>Sign-in unavailable. " +
    button("Retry", () => location.replace("/")) +
    "</main>";
  note(e.message, true);
});
