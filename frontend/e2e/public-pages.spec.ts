import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import story from "../src/features/demo/story.json";
import { site } from "../src/lib/site";

/** Offline by construction: anything that is not the local server fails fast instead of hanging. */
async function goOffline(page: Page) {
  await page.route("**/*", (route) => {
    const host = new URL(route.request().url()).hostname;
    return host === "127.0.0.1" || host === "localhost" ? route.continue() : route.abort();
  });
}

/**
 * A Clerk development instance answers the first document request of a cookie-less browser with a 307 to
 * its Frontend API (the "dev browser" handshake), which an offline run cannot follow. Any value of the
 * dev-browser cookie skips it; the visitor stays anonymous, which is exactly what these tests want.
 */
async function skipClerkHandshake(context: BrowserContext, baseURL: string) {
  await context.addCookies([{ name: "__clerk_db_jwt", value: "e2e_stub", url: baseURL }]);
}

test.beforeEach(async ({ page, context, baseURL }) => {
  await skipClerkHandshake(context, baseURL!);
  await goOffline(page);
});

const PUBLIC_PAGES = [
  { path: "/?preview=1", name: "landing" },
  { path: "/securite", name: "security" },
  { path: "/design-partner", name: "design partner one-pager" },
  { path: "/demo", name: "demo" },
  { path: "/essayer", name: "trial" },
  { path: "/surestaries", name: "demurrage calculator" },
];

for (const { path, name } of PUBLIC_PAGES) {
  test(`${name} renders without a session`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page).toHaveTitle(/FreightSight/);
    // A booking link is the point of every public page.
    await expect(page.locator('a[href*="cal.com"], a[href*="calendly"], a[href^="mailto:"]').first()).toHaveCount(1);
  });

  test(`${name} has an Open Graph image (a shared link used to show nothing)`, async ({ page }) => {
    await page.goto(path);
    const ogImage = page.locator('meta[property="og:image"]');
    await expect(ogImage).toHaveCount(1);
    expect(await ogImage.getAttribute("content")).toMatch(/^https?:\/\/.+\/(?:[\w-]+\/)*opengraph-image/);
    // Twitter card inherits the same image from Open Graph (no twitter.images set) — see ogImage.tsx.
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  });
}

test("the privacy policy renders without a session, names who answers and links the CNIL", async ({ page }) => {
  const response = await page.goto("/confidentialite");
  expect(response?.status()).toBe(200);
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page).toHaveTitle(/Politique de confidentialité · FreightSight/);
  await expect(page.locator(`main a[href="mailto:${site.contactEmail}"]`).first()).toBeVisible();
  await expect(page.locator('main a[href="https://www.cnil.fr/fr/plaintes"]')).toHaveCount(1);
  // The same promise as the demo's last screen makes to someone about to send an invoice.
  await expect(page.locator("main")).toContainText("supprimés sept jours après");
  // The sub-processors come from the same list as /securite, transfers included.
  await expect(page.getByRole("cell", { name: "Clerk", exact: true })).toBeVisible();
  await expect(page.getByText("Anthropic", { exact: false }).first()).toBeVisible();
});

test("the sign-up page says how the data is processed and links the privacy policy", async ({ page }) => {
  // GDPR art. 13: the information is given where the data is collected. Rendered on the server, so it
  // shows even though Clerk's form cannot load offline.
  await page.goto("/sign-up");
  await expect(page.locator('a[href="/confidentialite"]')).toBeVisible();
});

test("the legal notice and the terms exist only once their identity fields are filled, and the footer links only what exists", async ({ page }) => {
  const legal = page.getByRole("navigation", { name: "Informations légales" });
  await page.goto("/?preview=1");
  await expect(legal.getByRole("link", { name: "Confidentialité" })).toHaveAttribute("href", "/confidentialite");
  await expect(legal.getByRole("link", { name: "Mentions légales" })).toHaveCount(site.legalNoticePublished ? 1 : 0);
  await expect(legal.getByRole("link", { name: "CGV" })).toHaveCount(site.termsPublished ? 1 : 0);

  for (const [path, published] of [["/mentions-legales", site.legalNoticePublished], ["/cgv", site.termsPublished]] as const) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(published ? 200 : 404);
  }
});

test("the demurrage calculator computes and reads its state from the URL", async ({ page }) => {
  await page.goto("/surestaries");
  const total = page.getByTestId("demurrage-total");
  await expect(page.locator("#dd-port")).toHaveValue("ANR");

  // Le Havre, 2 containers, 8 days: 5 x 55 + 3 x 85 = 530 each, 1060 in total.
  // The calculator was a section of the home page: a link shared then still opens on its figures.
  await page.goto("/?port=LEH&c=2&d=8");
  await expect(page).toHaveURL(/\/surestaries\?port=LEH&c=2&d=8$/);
  await expect(page.locator("#dd-port")).toHaveValue("LEH");
  await expect(page.locator("#dd-c")).toHaveValue("2");
  await expect(total).toHaveText(/1\D?060/);

  // One calculator, no id twice. The calculator's own Suspense boundary left a hidden copy with the
  // same ids after </main> when the page loaded in a background tab: React 19.2 reveals a streamed
  // segment on an animation frame, which a hidden tab never gets. This run's page is visible, so it
  // guards the invariant rather than replays that case; the calculator has no Suspense boundary now.
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
  const repeated = await page.evaluate(() => {
    const seen = new Map<string, number>();
    document.querySelectorAll("[id]").forEach((e) => seen.set(e.id, (seen.get(e.id) ?? 0) + 1));
    return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
  });
  expect(repeated).toEqual([]);

  // Three more days, one of them at Le Havre's third tier: 275 + 425 + 130 = 830 each, 1660 in total.
  await page.locator("#dd-d").fill("11");
  await expect(total).toHaveText(/1\D?660/);
});

test("the home page opens on the gain, and its calculator gives the engine's own coefficient", async ({ page }) => {
  await page.goto("/");
  // The same chair on the usual coefficient, then on its real cost with the margin its owner had in mind.
  const { sale_price, unit_fob, unit_landed } = story.tour.chair;
  const kept = Number(sale_price) - Number(unit_landed);
  const hoped = Number(sale_price) - Number(unit_fob) * Number(story.tour.assumed_coefficient);
  const fr = (n: number) => new RegExp(n.toFixed(2).replace(".", ","));
  await expect(page.getByTestId("margin-Avant")).toHaveText(fr(kept));
  await expect(page.getByTestId("margin-Après")).toHaveText(fr(hoped));

  const { chairs, tables } = story.tour.boxes;
  const result = page.getByTestId("calculation");
  const typeIn = async (box: typeof chairs) => {
    await page.getByLabel("Prix d'achat").fill(String(Number(box.fob) / Number(box.quantity)));
    await page.getByLabel("Pièces par conteneur").fill(String(Number(box.quantity)));
    await page.getByLabel("Frais du conteneur").fill(box.fees.replace(".", ","));
  };
  await expect(result).toContainText(fr(Number(chairs.coefficient))); // already there, before anything is typed
  await expect(result).toContainText("oubliés");
  await typeIn(tables);
  await expect(result).toContainText(fr(Number(tables.coefficient)));
  await page.getByLabel("Votre coefficient").fill("2.1"); // a dot is read like a comma
  await expect(result).toContainText("comptés en trop");

  const pieces = page.getByLabel("Pièces par conteneur");
  await pieces.fill("");
  await expect(result).toContainText("Complétez le champ en rouge");
  await expect(pieces).toHaveAttribute("aria-invalid", "true");
  await pieces.fill("12 000");
  await expect(result).toContainText("comptés en trop");
});

test("the sign-in page renders and the app board redirects to it", async ({ page }) => {
  const signIn = await page.goto("/sign-in");
  expect(signIn?.status()).toBe(200);
  await expect(page).toHaveURL(/\/sign-in$/); // no handshake redirect away from the page
  expect(await page.locator('[href*="clerk"], [src*="clerk"]').count()).toBeGreaterThan(0);

  await page.goto("/containers");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("robots.txt keeps the application out of search engines", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toContain("Disallow: /containers");
  expect(body).toContain("Allow: /securite");
  expect(body).toContain("Allow: /demo");
  expect(body).toContain("Allow: /essayer");
  expect(body).toContain("Allow: /surestaries");
});

test("sitemap.xml lists the public pages (it used to 307 to /sign-in)", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toContain("<loc>");
  expect(body).toContain("/securite</loc>");
  expect(body).toContain("/design-partner</loc>");
  expect(body).toContain("/demo</loc>");
  expect(body).toContain("/essayer</loc>");
  expect(body).toContain("/surestaries</loc>");
  expect(body).toContain("/confidentialite</loc>");
  expect(body.includes("/mentions-legales</loc>")).toBe(site.legalNoticePublished);
  expect(body.includes("/cgv</loc>")).toBe(site.termsPublished);
});

test("an unknown URL renders a real 404, not a sign-in redirect", async ({ page }) => {
  const response = await page.goto("/this-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page).toHaveURL(/\/this-does-not-exist$/);
  await expect(page.locator("h1").first()).toHaveText(/introuvable/i);
});

test("a shared report link that does not exist answers a real 404, out of search engines, without a session", async ({ page }) => {
  // No API runs here, which is also what an unknown, expired or withdrawn token looks like from the
  // page's side: one answer for all of them, and nothing that says which.
  const response = await page.goto(`/r/${"x".repeat(43)}`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/plus valable|no longer valid/);
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
});

test("the public pages answer without the Clerk middleware, so a cookie-less client is never sent to a handshake", async ({ request }) => {
  // On a Clerk development instance the middleware answers a request that asks for HTML without a
  // Clerk cookie with a redirect to Clerk's handshake, and a client that keeps no cookies looped on
  // it forever: a search engine on the pages and on robots.txt, a link preview on the page it
  // previews (seen on production, 18 Sept 2026). The middleware marks every response it handles with
  // x-clerk-auth-status. Asked the way a crawler asks: a browser's Accept, no cookie.
  const asCrawler = { headers: { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, maxRedirects: 0 };
  const pages = ["/", "/demo", "/essayer", "/surestaries", "/securite", "/design-partner"];
  const images: string[] = [];
  for (const path of pages) {
    const html = await (await request.get(path, asCrawler)).text();
    const og = html.match(/property="og:image" content="([^"]+)"/)?.[1];
    expect(og, `${path} has an og:image`).toBeTruthy();
    const url = new URL(og!);
    images.push(url.pathname + url.search);
  }
  for (const path of [...pages, ...images, "/demo/audit", "/confidentialite", "/mentions-legales", "/cgv", "/robots.txt", "/sitemap.xml", `/r/${"x".repeat(43)}`]) {
    const response = await request.get(path, asCrawler);
    expect(response.headers()["x-clerk-auth-status"], path).toBeUndefined();
    expect(response.status(), path).not.toBe(307);
  }
  // What the check relies on: on an application page, the middleware does run.
  const signIn = await request.get("/sign-in", asCrawler);
  expect(signIn.headers()["x-clerk-auth-status"]).toBeDefined();
});

test("the demo goes from the hook to the next step with the one button, and never skips a reveal", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Voir la démo" }).click();
  await expect(page).toHaveURL(/\/demo$/);
  const next = page.getByRole("button", { name: "Suivant" });
  const screen = page.locator("main section:not([hidden])");

  // What a 1.12 coefficient lets the owner believe — not the margin on the bare purchase price (45,7 %).
  await expect(screen).toContainText(/39,2\s%/);
  await next.click();
  await expect(screen).toContainText(/20,6\s%/);
  await expect(page).toHaveURL(/\/demo$/); // revealed first, left second

  await next.click();
  await expect(page).toHaveURL(/#place$/);
  await expect(screen).toContainText("1,44");
  await next.click();
  await expect(page).toHaveURL(/#facture$/);
  await next.click();
  await expect(screen).toContainText(/47,91\s€/);
  await next.click();
  await expect(page).toHaveURL(/#gains$/);
  await expect(screen).toContainText(/23\s057\s€/);
  await next.click();
  await expect(page).toHaveURL(/#vous$/);
  await expect(next).toHaveCount(0);
  await expect(screen.locator('a[href^="mailto:"]').first()).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/#gains$/);
});

test("the demo can be left from any screen, on a phone too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const step of ["", "#place", "#facture", "#gains", "#vous"]) {
    await page.goto(`/demo${step}`);
    // No link to the page one is on: it changed the address and left the screen as it was.
    await expect(page.locator('header a[href="/demo"]')).toHaveCount(0);
    await page.getByRole("link", { name: "Quitter" }).click();
    await expect(page, step).toHaveURL(/\/$/);
  }
  await page.goto("/demo#vous");
  await page.getByRole("navigation", { name: "Étapes de la démo" }).getByRole("link", { name: "Accueil" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Retrouvez votre marge");
});

test("the demo is driven from the keyboard on a call", async ({ page }) => {
  // A link opens on the screen that was talked about. The server only knows the first one: seeing this
  // one is also the sign that the page listens to the keyboard.
  await page.goto("/demo#place");
  const screen = page.locator("main section:not([hidden])");
  await expect(screen).toContainText("520 chaises");
  await page.keyboard.press("ArrowLeft");
  await expect(screen).toContainText(/39,2\s%/);
  await page.keyboard.press("ArrowRight");
  await expect(screen).toContainText(/20,6\s%/);
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/#place$/);
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/#facture$/);
});

test("coming back from the audit lands on the demo's own screen", async ({ page }) => {
  await page.goto("/demo#facture");
  await expect(page.locator("main section:not([hidden])")).toContainText("Lire la facture");
  await page.getByRole("link", { name: "Les gains" }).click(); // the step is reached inside the page
  await page.getByRole("link", { name: "Voir le rapport" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Audit");
  await page.goBack();
  await expect(page).toHaveURL(/#gains$/);
  await expect(page.locator("main section:not([hidden])")).toContainText("facturés deux fois");
  await page.goBack();
  await expect(page.locator("main section:not([hidden])")).toContainText("Lire la facture");
});

test("the visitor's purchases are read as typed, edited anywhere, or pasted with cents", async ({ page }) => {
  await page.goto("/demo#vous");
  const field = page.locator("#demo-purchases");
  const result = page.locator("main section:not([hidden]) strong").first();
  await expect(field).toBeVisible();
  await expect(result).toHaveText(/^50\s000\s€$/);
  await field.press("ArrowLeft"); // in a field the arrows move the caret, not the demo
  await expect(page).toHaveURL(/#vous$/);
  await field.press("Home");
  await field.press("Delete"); // "1 000 000" without its first digit, then a 2 in its place
  await field.press("2");
  await expect(result).toHaveText(/^100\s000\s€$/);
  await field.fill("1000000,50");
  await expect(result).toHaveText(/^50\s000\s€$/);
  await field.blur();
  await expect(field).toHaveValue(/^1\s000\s000$/);
});

test("the demo's audit is the customer's own document, and leads back to a next step", async ({ page }) => {
  const response = await page.goto("/demo/audit");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Audit");
  await expect(page.getByText(/23\s056,93\s€/).first()).toBeVisible();
  await page.getByRole("link", { name: "Le même sur vos factures" }).click();
  await expect(page).toHaveURL(/\/demo#vous$/);
  await expect(page.getByRole("link", { name: "Déposer une facture" })).toBeVisible();
});

// 320 px is below any phone it must fit: fonts are a few pixels wider on some systems than on others.
for (const width of [320, 360, 390, 768, 1024]) {
  test(`no public page scrolls sideways at ${width} px`, async ({ page }) => {
    // The landing page was 84 px wider than a phone, and 94 px wider than a tablet, until 23 December 2026.
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/", "/demo", "/demo#place", "/demo#facture", "/demo/audit", "/essayer", "/surestaries", "/design-partner", "/securite", "/confidentialite"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}
