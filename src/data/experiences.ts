import cosmicSocietyLogo from "../assets/experience/Cosmic_Society.jpg";
import heqsLogo from "../assets/experience/HEQS.png";
import fiveTwentyLogo from "../assets/experience/520_IT_SERVICE.png";

export interface ExperienceItem {
	role: string;
	company: string;
	short?: string; // the name the Stack table uses, when it differs
	period: string;
	location: string;
	summary: string;
	highlights: string[];
	tech?: string[];
	logo?: ImageMetadata;
	logoAlt?: string;
}

export const experiences: ExperienceItem[] = [
	{
		role: "Full-stack Engineer",
		company: "Cosmic Society",
		logo: cosmicSocietyLogo,
		logoAlt: "Cosmic Society company logo",
		period: "Mar 2026 – Present",
		location: "Berlin, Germany, remote (via Penbrothers, Manila)",
		summary: "Building a multi-brand event and retail-activation platform on Next.js, Supabase and Tailwind.",
		highlights: [
			"Sped up admin pages by rewriting PostgreSQL row-level security policies, virtualising long lists and moving heavy statistics to Deno edge functions",
			"Strengthened access control between brands and moved event and raffle registration to server-side functions",
			"Expanded the raffle system and rebuilt admin analytics with leaderboards, a live activity feed, date-range filtering and CSV export",
			"Built Apple Wallet membership passes, Twilio SMS delivery and cost tracking, and features for self-service sampling kiosks",
			"Run production releases and maintain E2E and integration tests with Vitest and Puppeteer; every schema change ships as a repeatable migration",
		],
		tech: [
			"TypeScript",
			"Next.js",
			"Supabase",
			"PostgreSQL",
			"Tailwind",
			"Deno",
			"Netlify",
			"Vitest",
			"Puppeteer",
		],
	},
	{
		role: "Full-stack Developer",
		company: "HEQS Group",
		logo: heqsLogo,
		logoAlt: "HEQS Group company logo",
		period: "Sep 2025 – Mar 2026",
		location: "Sydney, Australia, remote",
		summary: "Built and optimized production web applications across TypeScript, Next.js, NestJS, and Laravel.",
		highlights: [
			"Migrated legacy Pages Router to App Router: 30%+ faster page loads and improved Core Web Vitals",
			"Cut cloud costs ~45% with CDN-based asset caching and SSR strategies",
			"Technical SEO and dynamic sitemaps drove ~2,000+ additional organic page visits per month",
			"CI/CD pipelines via GitHub Actions across Vercel, Heroku, AWS, and Azure",
			"Cross-functional collaboration with IT, marketing, SEO, and sales on UI/UX and production design",
		],
		tech: [
			"TypeScript",
			"Next.js",
			"NestJS",
			"Laravel",
			"GitHub Actions",
			"Vercel",
			"AWS",
			"Azure",
			"Heroku",
		],
	},
	{
		role: "Full-stack Developer",
		company: "FiveTwenty IT Services",
		short: "FiveTwenty",
		logo: fiveTwentyLogo,
		logoAlt: "FiveTwenty IT Services company logo",
		period: "Jun 2024 – Jun 2025",
		location: "Alabang, Muntinlupa, hybrid (started as IT Intern, on-site)",
		summary: "Built enterprise-grade applications end-to-end; started as an IT intern and was promoted to full-stack developer.",
		highlights: [
			"Engineered enterprise apps in TypeScript, React, Express, and PostgreSQL; containerized with Docker on DigitalOcean",
			"Contributed to several other company projects alongside Paysera, including ones led by other developers",
			"Introduced E2E testing with Playwright + Jest, reducing regression bugs and improving reliability",
			"Active in Agile workflow: sprint planning, debugging, QA, and code reviews",
			"Provided basic IT troubleshooting (hardware, software, network) during the intern period",
		],
		tech: [
			"TypeScript",
			"React",
			"Express",
			"PostgreSQL",
			"Docker",
			"DigitalOcean",
			"Playwright",
			"Jest",
		],
	},
	{
		role: "Freelance Developer",
		company: "Self-Employed",
		short: "freelance work",
		period: "2023 – 2025",
		location: "Remote",
		summary: "Custom web and mobile apps for students and small businesses, academic workflows and automated business processes.",
		highlights: [
			"Built and deployed solutions with React, Express, React Native, Supabase, and PostgreSQL, with scalability and efficiency in mind",
			"Secured and optimized client applications: authentication flows and database policies",
			"Translated client requirements into shipped implementations with full project-delivery satisfaction",
			"Provided ongoing support and maintenance for long-term usability and client trust",
		],
		tech: ["React", "Express", "React Native", "Supabase", "PostgreSQL"],
	},
];
