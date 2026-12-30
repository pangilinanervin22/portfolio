import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/** Collects console errors, uncaught exceptions and failed requests for the page. */
function watchForProblems(page: Page): string[] {
	const problems: string[] = [];
	page.on("console", (m) => {
		if (m.type() === "error") problems.push(`console error: ${m.text()}`);
	});
	page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
	page.on("response", (r) => {
		if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
	});
	return problems;
}

/** Pixel size from a PNG's IHDR chunk. */
function pngSize(png: Buffer): [number, number] {
	return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

/** Frame widths listed in an .ico directory (a stored 0 means 256). */
function icoSizes(ico: Buffer): number[] {
	const count = ico.readUInt16LE(4);
	return Array.from({ length: count }, (_, i) => ico[6 + 16 * i] || 256);
}

/** The theme toggle and nav links live inside the hamburger sheet on small screens. */
async function openMenuIfMobile(page: Page, isMobile: boolean) {
	if (isMobile) await page.getByRole("button", { name: "Menu" }).click();
}

test("loads with no console errors, page errors, or failed requests", async ({ page }) => {
	const problems = watchForProblems(page);
	await page.goto("./");
	await expect(page.getByRole("heading", { level: 1 })).toContainText("Ervin");
	await page.waitForLoadState("networkidle");
	expect(problems).toEqual([]);
});

test("highlighted terms in the hero keep their surrounding spaces", async ({ page }) => {
	// Astro trims whitespace around line breaks that touch a tag, which silently
	// glues words together ("andNestJS"). Check every highlight's neighbours.
	await page.goto("./");
	const glued = await page.locator(".tagline-mark").evaluateAll((marks) =>
		marks
			.filter((el) => {
				const prev = el.previousSibling;
				const next = el.nextSibling;
				const before = prev?.nodeType === Node.TEXT_NODE ? (prev.textContent ?? "").slice(-1) : " ";
				const after = next?.nodeType === Node.TEXT_NODE ? (next.textContent ?? "").charAt(0) : " ";
				return /\w/.test(before) || /\w/.test(after);
			})
			.map((el) => el.textContent),
	);
	expect(glued).toEqual([]);
});

test("nav links scroll within the page instead of reloading it", async ({ page, isMobile }) => {
	await page.goto("./");
	await page.evaluate(() => {
		(window as Window & { __sameDocument?: boolean }).__sameDocument = true;
	});
	await openMenuIfMobile(page, isMobile);
	await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "About" }).click();
	await expect(page).toHaveURL(/#introduction$/);
	await expect(page.locator("#introduction")).toBeInViewport();
	// A full navigation would have thrown the marker away.
	expect(
		await page.evaluate(() => (window as Window & { __sameDocument?: boolean }).__sameDocument),
	).toBe(true);
});

test("the nav stays stuck to the top while the page scrolls", async ({ page }) => {
	// `overflow: hidden` on body turns it into a scroll container that never scrolls,
	// and the sticky nav then rides away with the page without any error to notice.
	await page.goto("./");
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect
		.poll(() => page.locator(".navbar").evaluate((el) => Math.round(el.getBoundingClientRect().top)))
		.toBe(0);
});

test("the sticky nav keeps its backdrop blur in the production CSS", async ({ page }) => {
	// The minifier reduces `backdrop-filter` + `-webkit-backdrop-filter` to the
	// prefixed form alone when the unprefixed one comes first, and Chromium and
	// Firefox ignore that. Only a production build shows it, which is what runs here.
	await page.goto("./");
	const blur = await page.locator(".navbar").evaluate((el) => getComputedStyle(el).backdropFilter);
	expect(blur).toContain("blur");
});

test("mobile menu is keyboard-operable and closes after choosing a link", async ({ page, isMobile }) => {
	test.skip(!isMobile, "the hamburger only exists on small screens");
	await page.goto("./");
	const button = page.getByRole("button", { name: "Menu" });
	await expect(button).toHaveAttribute("aria-expanded", "false");

	await button.focus();
	await page.keyboard.press("Enter");
	await expect(button).toHaveAttribute("aria-expanded", "true");
	await page.keyboard.press("Escape");
	await expect(button).toHaveAttribute("aria-expanded", "false");

	await button.click();
	await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Experience" }).click();
	await expect(button).toHaveAttribute("aria-expanded", "false");
	await expect(page.locator("#experience")).toBeInViewport();
});

test("theme toggle flips the theme, persists it, and keeps theme-color in sync", async ({ page, isMobile }) => {
	const problems = watchForProblems(page);
	await page.goto("./");
	const html = page.locator("html");
	const before = await html.getAttribute("data-theme");
	const after = before === "dark" ? "light" : "dark";

	await openMenuIfMobile(page, isMobile);
	const toggle = page.getByRole("button", { name: /switch to .* theme/i });
	// Both icons are in the DOM; exactly one may be visible for the active theme.
	await expect(toggle.locator("svg:visible")).toHaveCount(1);
	await toggle.click();
	await expect(html).toHaveAttribute("data-theme", after);
	await expect(toggle.locator("svg:visible")).toHaveCount(1);
	expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(after);
	const themeColor = await page.locator('meta[name="theme-color"]').getAttribute("content");
	expect(themeColor).toBe(after === "dark" ? "#111110" : "#faf8f6");

	await page.reload();
	await expect(html).toHaveAttribute("data-theme", after);
	expect(problems).toEqual([]);
});

test("the theme switch draws the new sheet across the old one, behind a line", async ({ page }) => {
	const problems = watchForProblems(page);
	await page.goto("./");
	const html = page.locator("html");
	const before = await html.getAttribute("data-theme");
	const after = before === "dark" ? "light" : "dark";
	const click = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-theme-toggle]")!.click());

	await click();
	await expect
		.poll(() =>
			page.evaluate(() =>
				document
					.getAnimations()
					.map((a) => (a as CSSAnimation).animationName)
					.filter((name) => name?.startsWith("wipe-"))
					.sort(),
			),
		)
		.toEqual(["wipe-line", "wipe-sheet"]);
	await expect(html).toHaveAttribute("data-theme", after);
	// Nothing is left behind once the line has crossed.
	await expect(html).not.toHaveClass(/is-wiping/);
	await expect(page.locator(".wipe-line")).toBeHidden();

	// Two quick clicks cancel out, and the saved choice agrees with the page.
	await page.evaluate(() => {
		const toggle = document.querySelector<HTMLElement>("[data-theme-toggle]")!;
		toggle.click();
		toggle.click();
	});
	await expect(html).not.toHaveClass(/is-wiping/);
	await expect(html).toHaveAttribute("data-theme", after);
	expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(after);

	// Reduced motion: the theme changes at once, with no wipe.
	await page.emulateMedia({ reducedMotion: "reduce" });
	const state = await page.evaluate(() => {
		document.querySelector<HTMLElement>("[data-theme-toggle]")!.click();
		const root = document.documentElement;
		return { theme: root.dataset.theme, wiping: root.classList.contains("is-wiping") };
	});
	expect(state).toEqual({ theme: before, wiping: false });
	expect(problems).toEqual([]);
});

test("the tab icon follows the site's theme", async ({ page, isMobile }) => {
	// Light sheet: the ink stamp. Dark sheet: the inverse, so it stays visible on a
	// dark tab strip. It is picked before paint and swapped by the toggle.
	await page.goto("./");
	const html = page.locator("html");
	const icon = page.locator('link[rel="icon"][type="image/svg+xml"]');
	const theme = (await html.getAttribute("data-theme")) as "light" | "dark";
	await expect(icon).toHaveAttribute("href", new RegExp(`/favicon-${theme}\\.svg$`));

	await openMenuIfMobile(page, isMobile);
	await page.getByRole("button", { name: /switch to .* theme/i }).click();
	const other = theme === "dark" ? "light" : "dark";
	await expect(icon).toHaveAttribute("href", new RegExp(`/favicon-${other}\\.svg$`));

	// Both variants exist; the dark one is the paper-coloured tile.
	for (const t of ["light", "dark"] as const) {
		const href = (await icon.getAttribute("href"))!.replace(/favicon-(light|dark)\.svg$/, `favicon-${t}.svg`);
		const response = await page.request.get(href);
		expect(response.status(), href).toBe(200);
		expect(response.headers()["content-type"]).toContain("image/svg+xml");
		const svg = await response.text();
		// ImgBot shortens these files: #111111 may be #111, and spaces go.
		expect(svg).toMatch(t === "dark" ? /fill="#f5f4f0"/ : /fill="#111(111)?"/);
	}
	// Without script the plain favicon.svg follows the browser's dark mode itself.
	const fallback = await page.request.get(
		(await icon.getAttribute("href"))!.replace(/favicon-(light|dark)\.svg$/, "favicon.svg"),
	);
	expect(await fallback.text()).toMatch(/prefers-color-scheme: ?dark/);
});

test("a first visit paints a theme but never persists one", async ({ page, isMobile }) => {
	// Writing the system-derived theme on load would freeze every first-time visitor on
	// whatever their OS happened to be, and the site could never follow it again.
	await page.goto("./");
	await expect(page.locator("html")).toHaveAttribute("data-theme", /^(light|dark)$/);
	expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull();

	// Only an actual click is a choice worth remembering.
	await openMenuIfMobile(page, isMobile);
	await page.getByRole("button", { name: /switch to .* theme/i }).click();
	expect(await page.evaluate(() => localStorage.getItem("theme"))).not.toBeNull();
});

test("project screenshots are letterboxed, never stretched", async ({ page }) => {
	await page.goto("./#projects");
	const images = page.locator("#projects .media img");
	await expect(images.first()).toBeVisible();
	const fits = await images.evaluateAll((els) => els.map((el) => getComputedStyle(el).objectFit));
	expect(fits.length).toBeGreaterThan(0);
	for (const fit of fits) expect(fit).toBe("contain");
});

test("side by side plates line up their tools and buttons", async ({ page, isMobile }) => {
	test.skip(isMobile, "sets its own screen sizes");
	await page.goto("./");
	for (const width of [768, 900, 1024, 1280, 1440]) {
		await page.setViewportSize({ width, height: 900 });
		const rows = await page.locator("#projects .plate:not(.plate--featured)").evaluateAll((plates) => {
			const top = (el: Element, sel: string) => {
				const part = el.querySelector(sel);
				return part ? Math.round(part.getBoundingClientRect().top + scrollY) : null;
			};
			const bottom = (el: Element) => el.getBoundingClientRect().bottom + scrollY;
			return plates.map((p) => ({
				picture: top(p, ".media"),
				title: top(p, ".plate-title"),
				notes: top(p, ".plate-desc"),
				tools: top(p, ".stack-line"),
				links: top(p, ".links"),
				gap: p.querySelector(".links") && parseFloat(getComputedStyle(p.querySelector(".links")!).marginTop),
				overlap: Array.from(p.querySelectorAll(".body > *")).some((el, i, all) => i > 0 && el.getBoundingClientRect().top + scrollY < bottom(all[i - 1])),
			}));
		});
		for (let i = 0; i < rows.length; i += 2) {
			const [a, b] = [rows[i], rows[i + 1]];
			const at = `at ${width}px, plates ${i + 2} and ${i + 3}`;
			for (const part of ["picture", "title", "notes", "tools"] as const) expect(a[part], `${at}: ${part}`).toBe(b[part]);
			if (a.links !== null && b.links !== null) expect(a.links, at).toBe(b.links);
			expect(a.gap ?? b.gap, at).toBeCloseTo(18.4, 1);
			expect(a.overlap || b.overlap, at).toBe(false);
		}
	}
});

test("every button is drawn in full ink, so none looks switched off", async ({ page }) => {
	await page.goto("./");
	const buttons = await page.locator(".text-link, .links .link, .cta-copy").evaluateAll((els) =>
		els.map((el) => {
			const s = getComputedStyle(el);
			return { name: el.textContent!.trim(), filled: s.backgroundColor === s.borderTopColor, border: s.borderTopColor, text: s.color };
		}),
	);
	const ink = await page.evaluate(() => {
		const probe = document.createElement("i");
		probe.style.color = "var(--color-text-primary)";
		document.body.append(probe);
		return getComputedStyle(probe).color;
	});
	expect(buttons.length).toBeGreaterThan(8);
	for (const b of buttons) {
		expect(b.border, b.name).toBe(ink);
		if (!b.filled) expect(b.text, b.name).toBe(ink);
	}
	// Resume stays the only filled one
	expect(buttons.filter((b) => b.filled).map((b) => b.name)).toEqual(["Resume"]);
});

test("the project pictures in the grid all have the same height", async ({ page }) => {
	await page.goto("./#projects");
	const heights = await page.locator("#projects .plate:not(.plate--featured) .media").evaluateAll((els) =>
		els.map((el) => {
			const img = el.querySelector("img")!;
			return (el.clientWidth * Number(img.getAttribute("height"))) / Number(img.getAttribute("width"));
		})
	);
	expect(heights.length).toBeGreaterThan(1);
	expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
});

test("hatched ground shows above and below the project screenshots", async ({ page }) => {
	await page.goto("./#projects");
	const bands = await page.locator("#projects .plate:not(.plate--featured) .media").evaluateAll((els) =>
		els.map((el) => {
			const img = el.querySelector("img")!;
			// attributes, not naturalWidth: they are there before the lazy image loads
			const picture = (el.clientWidth * Number(img.getAttribute("height"))) / Number(img.getAttribute("width"));
			return {
				band: (el.clientHeight - picture) / 2,
				hatched: getComputedStyle(el, "::before").backgroundImage.includes("repeating-linear-gradient"),
			};
		})
	);
	expect(bands.length).toBeGreaterThan(0);
	for (const b of bands) {
		expect(b.hatched).toBe(true);
		expect(b.band).toBeGreaterThan(12);
	}
});

test("a plate's hatching is drawn before its picture, once it is in view", async ({ page }) => {
	await page.goto("./");
	const frame = page.locator("#projects .media").nth(1);
	const drawn = () => frame.evaluate((el) => parseFloat(getComputedStyle(el, "::before").getPropertyValue("--hatch")));
	const picture = () => frame.locator("img").evaluate((el) => [getComputedStyle(el).maskPosition, getComputedStyle(el).opacity]);
	await expect(frame).toHaveClass(/is-waiting/);
	await expect.poll(drawn).toBe(0);
	await expect.poll(picture).toEqual(["0px 100%", "0"]);

	// Read frame by frame in the page: the lines are done while the picture is still coming in.
	await frame.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
	const pictureLeft = await frame.evaluate(async (el) => {
		const img = el.querySelector("img")!;
		const end = performance.now() + 10_000;
		while (performance.now() < end) {
			await new Promise((r) => requestAnimationFrame(r));
			if (parseFloat(getComputedStyle(el, "::before").getPropertyValue("--hatch")) >= 100) {
				return getComputedStyle(img).maskPosition;
			}
		}
		return "the hatching never finished";
	});
	expect(pictureLeft).not.toBe("0px 0px");
	expect(pictureLeft).toMatch(/%/);
	await expect(frame).not.toHaveClass(/is-waiting/);
	await expect.poll(picture).toEqual(["0px 0px", "1"]);
	await expect.poll(() => frame.evaluate((el) => Number(getComputedStyle(el, "::before").opacity))).toBeCloseTo(1 / 3, 2);
});

test("a slow project picture fades in once it has arrived, it never jumps in", async ({ page }) => {
	// Hold back every project picture until the test lets it go
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route(/timekeeping.*\.webp/, async (route) => {
		await held;
		await route.continue();
	});
	await page.goto("./");
	const frame = page.locator("#projects .media").nth(1);
	const opacity = () => frame.locator("img").evaluate((el) => Number(getComputedStyle(el).opacity));
	await expect(frame).toHaveClass(/is-waiting/);
	// Hidden at once: a picture that arrives now must not be seen fading out
	expect(await opacity()).toBe(0);
	await frame.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));

	// The hatching is drawn in full and settles, and the picture still waits
	await expect(frame).not.toHaveClass(/is-waiting/);
	await expect.poll(() => frame.evaluate((el) => Number(getComputedStyle(el, "::before").opacity))).toBeCloseTo(1 / 3, 2);
	await expect(frame).toHaveClass(/is-undeveloped/);
	expect(await opacity()).toBe(0);

	// Then it fades in: some frames show it half way
	const steps = frame.locator("img").evaluate(async (img) => {
		const seen: number[] = [];
		const end = performance.now() + 10_000;
		while (performance.now() < end && seen.at(-1) !== 1) {
			await new Promise((r) => requestAnimationFrame(r));
			seen.push(Number(getComputedStyle(img).opacity));
		}
		return seen.filter((o) => o > 0 && o < 1).length;
	});
	release();
	expect(await steps).toBeGreaterThan(3);
	await expect(frame).not.toHaveClass(/is-undeveloped/);
});

test("a screenshot opens its project, and one without a link does not act like one", async ({ page }) => {
	await page.goto("./#projects");
	const plates = await page.locator("#projects .plate").evaluateAll((els) =>
		els.map((el) => ({
			title: el.querySelector("h3")?.textContent?.trim(),
			shot: el.querySelector<HTMLAnchorElement>(".media a")?.href ?? null,
			button: el.querySelector<HTMLAnchorElement>(".links a")?.href ?? null,
			locksCursor: Boolean(el.querySelector(".media [data-cursor], .media[data-cursor]")),
		}))
	);
	expect(plates.length).toBeGreaterThan(0);
	for (const p of plates) {
		expect(p.shot, p.title).toBe(p.button);
		expect(p.locksCursor, p.title).toBe(false);
	}
	// Both kinds exist today: linked plates, and Paysera, which has nothing to open
	expect(plates.some((p) => p.shot)).toBe(true);
	expect(plates.some((p) => !p.shot)).toBe(true);
});

test("the cursor's label on a screenshot stays clear of the caption under it", async ({ page, isMobile }) => {
	test.skip(isMobile, "no custom cursor on touch devices");
	await page.goto("./");
	await expect(page.locator("html")).toHaveClass(/has-custom-cursor/);
	const plate = page.locator("#projects .plate:has(.media a)").nth(1);
	await plate.scrollIntoViewIfNeeded();
	await plate.locator(".media a").hover();
	const label = page.locator(".cursor-dims");
	await expect(label).toHaveText("Live site");
	// Polled: the frame eases onto its target
	await expect
		.poll(async () => {
			const l = await label.boundingBox();
			const m = await plate.locator(".media").boundingBox();
			return l && m ? l.y + l.height <= m.y : false;
		})
		.toBe(true);
});

test("the grain lies on the paper, under the text and pictures", async ({ page }) => {
	await page.goto("./");
	expect(await page.evaluate(() => getComputedStyle(document.body, "::after").zIndex)).toBe("-1");
});

for (const theme of ["light", "dark"] as const) {
	test(`hairline rules can be seen on the ${theme} sheet`, async ({ page }) => {
		await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
		await page.goto("./");
		await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
		const ratio = await page.evaluate(() => {
			// Paint the rule over the sheet and read the pixels, so alpha counts
			const root = getComputedStyle(document.documentElement);
			const ctx = document.createElement("canvas").getContext("2d")!;
			const luminance = (...layers: string[]) => {
				for (const c of layers) {
					ctx.fillStyle = root.getPropertyValue(c);
					ctx.fillRect(0, 0, 1, 1);
				}
				const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => {
					const s = v / 255;
					return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
				});
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			};
			const sheet = luminance("--color-background");
			const rule = luminance("--color-background", "--color-border");
			return (Math.max(sheet, rule) + 0.05) / (Math.min(sheet, rule) + 0.05);
		});
		expect(ratio).toBeGreaterThan(1.4);
	});
}

test("the menu button and the contact links are big enough for a finger", async ({ page, isMobile }) => {
	test.skip(!isMobile, "touch sizes apply to small screens and coarse pointers");
	await page.goto("./");
	await expect(page.getByRole("button", { name: "Copy address" })).toBeVisible();
	const targets = page.locator(".menu-btn, .cta-copy, .cta-link, .top-btn");
	await expect(targets).toHaveCount(6);
	for (const t of await targets.all()) {
		const box = await t.boundingBox();
		const name = await t.evaluate((el) => el.className);
		expect(box?.height, name).toBeGreaterThanOrEqual(44);
		expect(box?.width, name).toBeGreaterThanOrEqual(44);
	}
});

test("custom cursor activates only for fine pointers", async ({ page, isMobile }) => {
	await page.goto("./");
	const html = page.locator("html");
	if (isMobile) {
		await page.waitForTimeout(500);
		await expect(html).not.toHaveClass(/has-custom-cursor/);
		await expect(page.locator(".cursor-cross")).toBeHidden();
	} else {
		await expect(html).toHaveClass(/has-custom-cursor/);
		await page.mouse.move(300, 300);
		await expect(page.locator(".cursor-cross")).toBeVisible();
	}
});

test("custom cursor stays under the pointer while pressed", async ({ page, isMobile }) => {
	test.skip(isMobile, "no custom cursor on touch devices");
	await page.goto("./");
	await expect(page.locator("html")).toHaveClass(/has-custom-cursor/);

	const centre = async (selector: string) => {
		const box = await page.locator(selector).boundingBox();
		if (!box) throw new Error(`${selector} has no box`);
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};

	await page.mouse.move(400, 400);
	await page.waitForTimeout(400); // let the lerped frame catch up
	const idle = await centre(".cursor-cross");
	await page.mouse.down();
	await page.waitForTimeout(300); // press transitions (rotate / scale) finish
	const pressedCross = await centre(".cursor-cross");
	const pressedFrame = await centre(".cursor-frame");
	await page.mouse.up();

	for (const c of [idle, pressedCross, pressedFrame]) {
		expect(Math.abs(c.x - 400)).toBeLessThan(4);
		expect(Math.abs(c.y - 400)).toBeLessThan(4);
	}
});

test("web fonts are served and applied", async ({ page }) => {
	const problems = watchForProblems(page);
	await page.goto("./");
	await page.evaluate(() => document.fonts.ready);
	const loaded = await page.evaluate(() =>
		[...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")),
	);
	// The Fonts API hashes family names ("Outfit-d506c…") and adds "… fallback: Arial" faces.
	for (const family of ["Outfit", "JetBrains Mono"]) {
		expect(loaded.some((f) => f.startsWith(family) && !f.includes("fallback"))).toBe(true);
	}
	expect(await page.locator("h1").evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Outfit");
	expect(await page.locator(".tagline").first().evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Outfit");
	// The faces have to reach nested spans too. A `font-family` on `*` resets every
	// child to the body face, so a mono label's inner spans quietly rendered in Outfit.
	const family = (selector: string) =>
		page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
	expect(await family("[data-tb-index]")).toContain("JetBrains Mono");
	expect(await family(".portrait-caption span")).toContain("JetBrains Mono");
	expect(problems).toEqual([]);
});

test("resume button points at a downloadable PDF that exists", async ({ page }) => {
	await page.goto("./");
	const link = page.getByRole("navigation", { name: /resume/i }).getByRole("link", { name: "Resume" });
	await expect(link).toHaveAttribute("download", "");
	const href = await link.getAttribute("href");
	expect(href).toMatch(/\/Ervin_Pangilinan_Resume\.pdf$/);
	const response = await page.request.get(href!);
	expect(response.status()).toBe(200);
	expect(response.headers()["content-type"]).toContain("pdf");
});

test("the share card exists and matches its declared dimensions", async ({ page }) => {
	await page.goto("./");
	const src = await page.locator('meta[property="og:image"]').getAttribute("content");
	expect(src).toMatch(/\/og-card\.png$/);

	// og:image is absolute against the production origin, so fetch it by path locally.
	const response = await page.request.get(new URL(src!).pathname);
	expect(response.status()).toBe(200);

	// A square image under `summary_large_image` gets cropped; the declared size has to
	// be the real size or scrapers letterbox it.
	const png = await response.body();
	expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
	await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
	await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute("content", "630");
	await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
		"content",
		"summary_large_image",
	);
});

test("icons for tabs, search results and home screens exist at the sizes they declare", async ({ page }) => {
	// Each consumer asks for a different file (tabs take the SVG, search engines a PNG
	// larger than 48px, iOS the apple-touch icon, older clients the .ico), so a missing
	// file or a wrong size only shows up in the one place that uses it.
	await page.goto("./");
	const fetchLink = async (selector: string) => {
		const link = page.locator(selector);
		await expect(link, selector).toHaveCount(1);
		const href = (await link.getAttribute("href"))!;
		const response = await page.request.get(href);
		expect(response.status(), href).toBe(200);
		return { response, sizes: await link.getAttribute("sizes") };
	};

	const svg = await fetchLink('link[rel="icon"][type="image/svg+xml"]');
	expect(svg.response.headers()["content-type"]).toContain("image/svg+xml");

	const png = await fetchLink('link[rel="icon"][type="image/png"]');
	const [width, height] = pngSize(await png.response.body());
	expect(png.sizes).toBe(`${width}x${height}`);
	expect(width).toBe(height);
	expect(width).toBeGreaterThan(48);

	const touch = await fetchLink('link[rel="apple-touch-icon"]');
	expect(pngSize(await touch.response.body())).toEqual([180, 180]);

	const ico = await fetchLink('link[rel~="icon"][href$=".ico"]');
	expect(icoSizes(await ico.response.body())).toEqual(expect.arrayContaining([16, 32]));
});

test("the web manifest lists 192 and 512 icons that exist at those sizes", async ({ page }) => {
	// Android and install prompts need both sizes; a manifest entry whose file is
	// missing or a different size is silently skipped.
	await page.goto("./");
	const href = (await page.locator('link[rel="manifest"]').getAttribute("href"))!;
	const manifest = await (await page.request.get(href)).json();
	const pngs: string[] = [];
	for (const icon of manifest.icons as { src: string; sizes: string; type: string }[]) {
		const response = await page.request.get(icon.src);
		expect(response.status(), icon.src).toBe(200);
		if (icon.type === "image/png") {
			const [w, h] = pngSize(await response.body());
			expect(`${w}x${h}`, icon.src).toBe(icon.sizes);
			pngs.push(icon.sizes);
		}
	}
	expect(pngs).toEqual(expect.arrayContaining(["192x192", "512x512"]));
});

test("the home page tells search engines the site's name", async ({ page }) => {
	// Without WebSite data Google guesses the name above the result, and on a shared
	// host it guessed the host ("Vercel"). The data only counts on the home page and
	// must point at the home page URL.
	await page.goto("./");
	const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
	const items = blocks.map((b) => JSON.parse(b)).flatMap((d) => d["@graph"] ?? [d]);
	const site = items.find((d) => d["@type"] === "WebSite");
	expect(site?.name).toBe("Ervin Pangilinan");
	expect(site?.url).toBe(await page.locator('link[rel="canonical"]').getAttribute("href"));
	await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "Ervin Pangilinan");
	// The tab and the search result add the role; the site name above stays bare.
	await expect(page).toHaveTitle("Ervin Pangilinan, Full-stack Engineer");
});

test("the name and the hero results keep their spaces in the HTML", async ({ page }) => {
	// Each part sits on its own line on screen, so a missing space only shows in
	// the source, which is what search engines and link previews read.
	await page.goto("./");
	expect((await page.locator("h1").textContent())?.trim()).toBe("Ervin Pangilinan");
	const first = await page.locator("#welcome .result").first().textContent();
	expect(first?.trim()).toMatch(/^\S+ cut in cloud costs HEQS Group$/);
});

test("removed pages are gone", async ({ page }) => {
	const response = await page.goto("./about/");
	expect(response?.status()).toBe(404);
});

for (const theme of ["light", "dark"] as const) {
	test(`no WCAG 2.1 AA violations in ${theme} mode`, async ({ page }) => {
		// The inline <head> script reads this before first paint.
		await page.addInitScript((t) => {
			try {
				localStorage.setItem("theme", t);
			} catch {
				/* ignore */
			}
		}, theme);
		await page.goto("./");
		await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
		// Reveal the sheets still waiting below the fold so their text is audited
		// too, then wait for every finite animation and transition (the name
		// drawing itself in, the hero fade-in, the reveals) to settle; axe would
		// otherwise sample outlined or half-faded text as low contrast.
		await page.evaluate(async () => {
			document.querySelectorAll(".reveal-pending").forEach((el) => el.classList.remove("reveal-pending"));
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			const finite = document
				.getAnimations()
				.filter((a) => a.effect?.getTiming().iterations !== Infinity);
			await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
		});

		const results = await new AxeBuilder({ page })
			.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
			.analyze();
		const violations = results.violations.map(
			(v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(" | ")}`,
		);
		expect(violations).toEqual([]);
	});
}

test("the title block counts sheets as the page scrolls", async ({ page }) => {
	await page.goto("./");
	const counter = page.locator("[data-tb-index]");
	const name = page.locator("[data-tb-name]");
	await expect(counter).toHaveText("01");
	await expect(name).toHaveText("Cover");

	await page.locator("#experience").scrollIntoViewIfNeeded();
	await expect(counter).toHaveText("03");
	await expect(name).toHaveText("Experience");

	// The last sheet is short, so reaching the end of the page must count as being on it.
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect(counter).toHaveText("06");
	await expect(name).toHaveText("Contact");
});

test("the title block never covers text, on the cover or past it", async ({ page, isMobile }) => {
	test.skip(isMobile, "the block is static on small screens");
	test.setTimeout(120_000); // five screen sizes, every 250px of the page
	// Fixed to the corner, the full block sat on top of project descriptions. It now
	// stays full only while the cover is under it and shrinks to the sheet counter in
	// the margin after that; narrower screens keep it static on the cover.
	// 1440x760 and 1600x800 are a 1440 or 1600 laptop once the browser takes its share
	for (const [width, height] of [
		[1280, 900],
		[1440, 900],
		[1440, 760],
		[1600, 800],
		[1920, 900],
	]) {
		await page.setViewportSize({ width, height });
		await page.goto("./");
		await page.evaluate(() => document.fonts.ready);
		const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
		for (let y = 0; y <= max + 250; y += 250) {
			await page.evaluate((top) => window.scrollTo(0, top), Math.min(y, max));
			// let the rAF-throttled tracker catch up
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			const covered = await page.evaluate(() => {
				const block = document.querySelector(".title-block")!;
				if (getComputedStyle(block).position !== "fixed") return [];
				const box = block.getBoundingClientRect();
				const hits: string[] = [];
				const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
				const range = document.createRange();
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					const text = node.textContent?.trim();
					const el = node.parentElement;
					if (!text || !el || block.contains(el)) continue;
					if (el.closest(".navbar, .visually-hidden, .cursor-frame, .skip-link")) continue;
					range.selectNodeContents(node);
					for (const r of range.getClientRects()) {
						const overlaps =
							r.width > 0 && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
						if (overlaps) hits.push(text.slice(0, 40));
					}
				}
				return hits;
			});
			expect(covered, `${width}x${height}, scrolled to ${Math.min(y, max)}`).toEqual([]);
		}
	}

	// Past the cover on a wide screen, the counter is what remains.
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("./");
	await expect(page.locator(".title-block")).not.toHaveClass(/is-compact/);
	await page.locator("#projects").scrollIntoViewIfNeeded();
	await expect(page.locator(".title-block")).toHaveClass(/is-compact/);
	await expect(page.locator("[data-tb-index]")).toBeVisible();
	await expect(page.locator("[data-tb-name]")).toHaveText("Work");
});

test("the hero's results are figures the page states, visibly, further down", async ({ page }) => {
	// The results column repeats numbers from the experience and project copy. It must
	// never show a number that copy does not, and the copy must show it without a click
	// (innerText leaves out the contents of a closed <details>).
	await page.goto("./");
	// The figures count up on load; they must land on exactly these.
	await expect(page.locator("#welcome .results .fig")).toHaveText(["~45%", "30%+", "~2,000+"]);
	const figures = await page.locator("#welcome .results .fig").allTextContents();
	const below = (await page.locator("#experience, #projects").allInnerTexts()).join(" ");
	for (const figure of figures) expect(below).toContain(figure);
});

test("the page says, from the first line, that the work spans countries", async ({ page }) => {
	await page.goto("./");
	// Hero: a status line right above the name.
	const status = page.locator("#welcome .hero-status");
	// Present tense names the current team only: Sydney (HEQS) was the previous job.
	await expect(status).toHaveText("Full-stack engineer in Manila, remote for a team in Berlin");
	expect(await status.evaluate((el) => el.nextElementSibling?.tagName)).toBe("H1");
	// The city it names is the current entry's (no invented offices).
	await expect(page.locator("#experience .entry--current .location")).toContainText("Berlin");

	// Experience head and About copy say the same.
	await expect(page.locator("#experience .s-meta")).toHaveText("Teams in Germany, Australia and the Philippines");
	const about = page.locator("#introduction .introduction-description");
	await expect(about).toContainText("Cosmic Society, a Berlin company");
	await expect(about).toContainText(
		"I've worked remotely from Manila, first with a team in Sydney and now with one in Berlin.",
	);

	// The longer note must not run off a phone screen.
	const overflow = await page
		.locator("#experience .s-rule")
		.evaluate((el) => el.scrollWidth - el.clientWidth);
	expect(overflow).toBeLessThanOrEqual(0);
});

test("experience entries lead with the employer and show every highlight", async ({ page }) => {
	await page.goto("./");
	const entries = page.locator("#experience .entry");
	await expect(entries).toHaveCount(4);
	await expect(entries.nth(0).locator("h3")).toHaveText("Cosmic Society");
	await expect(entries.nth(1).locator("h3")).toHaveText("HEQS Group");
	await expect(entries.nth(0).locator(".role")).toHaveText("Full-stack Engineer");

	// Logos stay in full colour on their plates, above the employer name: the owner
	// rejected an ink-drawn (grayscale, inverted in the dark theme) treatment in the rail.
	const logo = entries.nth(0).locator(".entry-head > .entry-logo");
	await expect(logo).toBeVisible();
	expect(await logo.locator("img").evaluate((el) => getComputedStyle(el).filter)).toBe("none");
	expect(
		await logo.evaluate((el) => el.nextElementSibling?.tagName),
		"the logo sits directly above the employer heading",
	).toBe("H3");

	// No fold: the owner wants every highlight in view, with no "Show more" control.
	await expect(page.locator("#experience details, #experience summary")).toHaveCount(0);
	await expect(entries.nth(0).locator(".highlights > li:visible")).toHaveCount(5);
	await expect(entries.nth(1).locator(".highlights > li:visible")).toHaveCount(5);
});

test("the experience line is drawn as the page is read, and stays drawn", async ({ page }) => {
	await page.goto("./");
	const ledger = page.locator("#experience .ledger");
	const reached = ledger.locator(".entry-tick.is-reached");
	await expect(ledger).toHaveClass(/is-lined/);
	await expect(reached).toHaveCount(0);

	const readTo = (n: number) =>
		ledger.evaluate((el, i) => {
			const tick = el.querySelectorAll(".entry-tick")[i].getBoundingClientRect();
			scrollBy({ top: tick.top - innerHeight / 2, behavior: "instant" });
		}, n);
	await readTo(1);
	await expect(reached).toHaveCount(2);
	await readTo(3);
	await expect(reached).toHaveCount(4);
	await expect.poll(() => ledger.evaluate((el) => el.style.getPropertyValue("--line-drawn"))).toBe("1");
	await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
	await page.waitForTimeout(300);
	await expect(reached).toHaveCount(4);
});

test("the experience line runs through every square and clear of the text", async ({ page }) => {
	await page.goto("./");
	for (const width of [360, 768, 850, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		const read = () =>
			page.locator("#experience .ledger").evaluate((el) => {
				const box = el.getBoundingClientRect();
				const line = getComputedStyle(el, "::after");
				const x = box.left + parseFloat(line.left) + 0.5;
				const ticks = [...el.querySelectorAll(".entry-tick")].map((t) => t.getBoundingClientRect());
				const text = [...el.querySelectorAll(".entry-period, .entry-body")].map((t) => t.getBoundingClientRect().left);
				return {
					centred: Math.max(...ticks.map((t) => Math.abs(t.left + t.width / 2 - x))) < 0.75,
					onScreen: Math.min(...ticks.map((t) => t.left)) >= 2,
					clearOfText: Math.min(...text) - x > 8,
				};
			});
		// Polled: the line is measured again after a resize
		await expect.poll(read, `at ${width}px`).toEqual({ centred: true, onScreen: true, clearOfText: true });
	}
});

test("About lists what I build as ruled rows and keeps what I'm exploring", async ({ page }) => {
	await page.goto("./");
	const about = page.locator("#introduction");
	await expect(about.locator(".build-row")).toHaveCount(4);
	await expect(about.locator(".skill-card")).toHaveCount(0);
	await expect(about).toContainText("AI automation pipelines");
});

test("on phones the hero links sit in two even rows", async ({ page, isMobile }) => {
	test.skip(!isMobile, "the desktop links sit in one row");
	await page.goto("./");
	const boxes = await page
		.locator(".text-links a")
		.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), width: Math.round(r.width) })));
	expect(boxes).toHaveLength(4);
	expect(new Set(boxes.map((b) => b.top)).size).toBe(2);
	expect(Math.max(...boxes.map((b) => b.width)) - Math.min(...boxes.map((b) => b.width))).toBeLessThanOrEqual(1);
});

test("sheets draw in once as they scroll into view", async ({ page }) => {
	await page.goto("./");
	// Below the fold a plate waits: faded, its screenshot not yet developed.
	const plate = page.locator("#projects .plate").first();
	await expect(plate).toHaveClass(/reveal-pending/);
	const shot = plate.locator("img[data-develop]");
	const mask = () => shot.evaluate((el) => getComputedStyle(el).maskPosition);
	// Polled: the class starts a transition, so the first reads are mid-way.
	await expect.poll(mask).toBe("0px 100%");

	await plate.scrollIntoViewIfNeeded();
	await expect(plate).not.toHaveClass(/reveal-pending/);
	await expect.poll(() => plate.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
	await expect.poll(mask).toBe("0px 0px");
	// The portrait on the way there has developed too.
	const portrait = page.locator(".intro-portrait");
	await portrait.scrollIntoViewIfNeeded();
	await expect.poll(() => portrait.evaluate((el) => getComputedStyle(el).clipPath)).toBe("inset(0px)");
	await plate.scrollIntoViewIfNeeded();
	// The section rule draws itself to full length.
	const rule = page.locator("#projects .s-line");
	await expect.poll(() => rule.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
});

test("with reduced motion nothing waits and the figures are final at once", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("./");
	await expect(page.locator(".reveal-pending, .is-waiting, .is-undeveloped")).toHaveCount(0);
	await expect(page.locator("#experience .entry-tick.is-reached")).toHaveCount(4);
	expect(await page.locator("#welcome .results .fig").allTextContents()).toEqual(["~45%", "30%+", "~2,000+"]);
});

test("the colophon keeps the space between the year and the name", async ({ page }) => {
	// Astro trims the whitespace at a line break that touches a tag: "© 2026Ervin".
	await page.goto("./");
	const footer = await page.locator("footer").innerText();
	expect(footer).toMatch(/© \d{4} Ervin Pangilinan/);
});

test("the contact sheet ends on the address, large, on one line and copyable", async ({
	page,
	context,
	isMobile,
}) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto("./");
	const mail = page.locator(".cta-mail");
	await mail.scrollIntoViewIfNeeded();
	await expect(mail).toHaveAttribute("href", "mailto:pangilinanervin22@gmail.com");
	const fit = await mail.evaluate((el) => {
		const r = el.getBoundingClientRect();
		const size = parseFloat(getComputedStyle(el).fontSize);
		return { size, oneLine: r.height < size * 1.8, inside: r.left >= 0 && r.right <= document.documentElement.clientWidth };
	});
	expect(fit.oneLine).toBe(true);
	expect(fit.inside).toBe(true);
	if (!isMobile) expect(fit.size).toBeGreaterThanOrEqual(56);

	await page.getByRole("button", { name: "Copy address" }).click();
	await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("pangilinanervin22@gmail.com");
});

test("the name fills one line of the column, or two on a phone, and is measured", async ({ page, isMobile }) => {
	test.skip(isMobile, "sets its own screen sizes");
	// The line draws itself on load; measure it finished
	await page.emulateMedia({ reducedMotion: "reduce" });
	for (const width of [360, 390, 599, 600, 768, 820, 1024, 1280, 1440, 1920]) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto("./");
		await page.evaluate(() => document.fonts.ready);
		await expect(page.locator(".name-dim-wrap .dim-label")).toHaveText(/^\d+ px$/);
		const m = await page.evaluate(() => {
			const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
			const [first, last] = Array.from(document.querySelectorAll(".name-line"), (l) => l.getBoundingClientRect());
			// The ink of a line, from the font's own metrics rather than its box
			const style = getComputedStyle(document.querySelector(".name")!);
			const size = parseFloat(style.fontSize);
			const pen = document.createElement("canvas").getContext("2d")!;
			pen.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
			const range = document.createRange();
			const word = document.querySelectorAll(".name-line")[1].firstChild!;
			range.setStart(word, 3);
			range.setEnd(word, 4);
			const g = range.getBoundingClientRect();
			const metrics = pen.measureText("g");
			const baseline = g.bottom - metrics.fontBoundingBoxDescent;
			return {
				lines: Math.abs(first.top - last.top) < 1 ? 1 : 2,
				inkLeft: first.left - pen.measureText("E").actualBoundingBoxLeft,
				right: Math.max(first.right, last.right),
				column: box(".content"),
				line: box(".name-dim-wrap .dim"),
				label: box(".name-dim-wrap .dim-label"),
				text: Number(document.querySelector(".name-dim-wrap .dim-label")!.textContent!.replace(" px", "")),
				g: { left: g.left, right: g.right, bottom: baseline + metrics.actualBoundingBoxDescent },
				overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			};
		});
		const at = `at ${width}px`;
		expect(m.lines, at).toBe(width >= 600 ? 1 : 2);
		expect(m.overflow, at).toBeLessThanOrEqual(0);
		if (width >= 600) {
			expect(Math.abs(m.inkLeft - m.column.left), `${at}: the E starts on the column's edge`).toBeLessThan(1.5);
			expect(Math.abs(m.right - m.column.right), `${at}: the last n ends on it`).toBeLessThan(2);
		}
		// The line under the name is as long as the name, and says so
		expect(Math.abs(m.line.right - m.right), at).toBeLessThan(2);
		expect(Math.abs(m.text - m.line.width), at).toBeLessThan(1);
		// Its label never touches the g hanging down from the name
		const beside = m.label.right < m.g.left || m.label.left > m.g.right;
		expect(beside || m.label.top - m.g.bottom >= 3, `${at}: label ${m.label.top}, g ends ${m.g.bottom}`).toBe(true);
	}
});

test("the phone menu is a full sheet that lists every numbered sheet", async ({ page, isMobile }) => {
	test.skip(!isMobile, "the menu only exists on small screens");
	await page.goto("./");
	const nav = page.getByRole("navigation", { name: "Main navigation" });
	const menu = page.locator("#nav-menu");
	await page.getByRole("button", { name: "Menu" }).click();

	// It covers the screen below the bar, and the page under it stays put
	const box = (await menu.boundingBox())!;
	const bar = (await page.locator(".navbar").boundingBox())!;
	const height = page.viewportSize()!.height;
	expect(Math.abs(box.y - (bar.y + bar.height))).toBeLessThan(2);
	expect(Math.abs(box.y + box.height - height)).toBeLessThan(2);
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe("hidden");
	await expect(page.locator("#welcome")).toHaveJSProperty("inert", true);

	// The numbers and names are those of the sheets themselves
	const numbers = await menu.locator(".nav-n").allTextContents();
	expect(numbers).toEqual(await page.locator("[data-sheet]").evaluateAll((s) => s.map((e) => (e as HTMLElement).dataset.sheet)));
	for (const target of await menu.locator("a, button").all()) {
		expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	}
	// Exactly one row is marked as the current sheet
	await expect(menu.locator(".nav-here:visible")).toHaveCount(1);
	await expect(nav.getByRole("link", { name: "Resume" })).toHaveAttribute("href", /\/Ervin_Pangilinan_Resume\.pdf$/);

	// Readable in both themes, once it has drawn itself
	for (let i = 0; i < 2; i++) {
		await page.evaluate(() =>
			Promise.all(
				document
					.getAnimations()
					.filter((a) => a.effect?.getTiming().iterations !== Infinity)
					.map((a) => a.finished.catch(() => undefined)),
			),
		);
		const { violations } = await new AxeBuilder({ page })
			.include(".navbar")
			.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
			.analyze();
		expect(violations.map((v) => v.id)).toEqual([]);
		// axe only calls text in its own background's colour "incomplete"
		for (const button of await menu.locator(".menu-resume, .theme-toggle").all()) {
			const [ink, ground] = await button.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
			expect(ink).not.toBe(ground);
		}
		await menu.getByRole("button", { name: /switch to .* theme/i }).click();
		await expect(page.locator("html")).not.toHaveClass(/is-wiping/);
	}

	await nav.getByRole("link", { name: "Work" }).click();
	await expect(menu).toBeHidden();
	await expect(page.locator("#welcome")).toHaveJSProperty("inert", false);
	await expect(page.locator("#projects")).toBeInViewport();

	// A tablet turned sideways leaves the phone layout: nothing stays locked
	await page.getByRole("button", { name: "Menu" }).click();
	await page.setViewportSize({ width: 1024, height: 768 });
	await expect(page.locator("#welcome")).toHaveJSProperty("inert", false);
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe("scroll");
	await expect(page.locator(".nav-n:visible, .nav-here:visible, .menu-resume:visible, .theme-word:visible")).toHaveCount(0);
});

test("the stack says where each tool was used", async ({ page, isMobile }) => {
	await page.goto("./");
	const table = page.locator(".tiers");
	const name = table.locator(".where-tool");
	const where = table.locator(".where-list");
	await expect(name).toHaveText("Where used");
	const redis = table.getByRole("button", { name: "Redis", exact: true });
	await redis.scrollIntoViewIfNeeded();
	if (!isMobile) {
		await redis.hover();
		await expect(name).toHaveText("Redis");
		await expect(where).toHaveText("Paysera");
		await page.mouse.move(2, 300);
		await expect(name).toHaveText("Where used");
	}
	// A tap or click keeps it, the same one again lets it go
	await redis.click();
	await page.mouse.move(2, 300);
	await expect(where).toHaveText("Paysera");
	await expect(redis).toHaveClass(/is-on/);
	await expect(where).toBeInViewport();
	await redis.click();
	await page.mouse.move(2, 300);
	await expect(where).toHaveText(/a tool to see where I used it/);

	// Every tool named under a job or a project points back at it
	const missing = await page.evaluate(() => {
		const answers = new Map(
			Array.from(document.querySelectorAll<HTMLElement>(".skill"), (s) => [s.textContent!.trim(), s.dataset.where!]),
		);
		const short = (title: string) => title.split(/ (?:IT|Furniture|Timekeeping|Thrift|\(|Mobile)/)[0].replace("Self-Employed", "freelance work");
		const lists = Array.from(document.querySelectorAll<HTMLElement>(".entry, .card, article")).flatMap((el) => {
			const title = el.querySelector("h3")?.textContent?.trim();
			const list = Array.from(el.querySelectorAll("p, ul")).find((p) => /^\S[^.]*(React|TypeScript|Svelte), /.test(p.textContent!.trim()));
			return title && list ? [{ title, tools: list.textContent!.split(",").map((t) => t.trim()) }] : [];
		});
		return {
			lists: lists.length,
			wrong: lists.flatMap(({ title, tools }) =>
				tools.filter((t) => answers.has(t) && !answers.get(t)!.toLowerCase().includes(short(title).toLowerCase())).map((t) => `${title}: ${t}`),
			),
		};
	});
	expect(missing.wrong).toEqual([]);
	expect(missing.lists).toBeGreaterThanOrEqual(8);
});

test("the stack is a table of even cells, and a plain list on phones", async ({ page, isMobile }) => {
	test.skip(isMobile, "sets its own screen sizes");
	await page.goto("./");
	for (const width of [360, 390, 600, 768, 850, 1024, 1180, 1181, 1440]) {
		await page.setViewportSize({ width, height: 900 });
		const m = await page.evaluate(() => {
			const grids = Array.from(document.querySelectorAll<HTMLElement>(".tier-skills"));
			return {
				table: grids.every((g) => getComputedStyle(g).display === "grid"),
				tight: Array.from(document.querySelectorAll<HTMLElement>(".skill"))
					.filter((s) => s.scrollWidth > s.clientWidth || s.scrollHeight > s.clientHeight)
					.map((s) => s.textContent!.trim()),
				// The cells, hatched ones included, fill every row to its end
				ragged: grids.filter((g) => {
					const cells = Array.from(g.children).filter((c) => (c as HTMLElement).offsetWidth);
					const end = cells.at(-1)!.getBoundingClientRect().right;
					return Math.abs(end - g.getBoundingClientRect().right) > 2;
				}).length,
				overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			};
		});
		const at = `at ${width}px`;
		expect(m.table, at).toBe(width >= 600);
		expect(m.tight, at).toEqual([]);
		if (width >= 600) expect(m.ragged, at).toBe(0);
		expect(m.overflow, at).toBeLessThanOrEqual(0);
	}
});
