export interface SkillTier {
	label: string;       // Core, Often, Sometimes, Tools
	context: string;     // "daily", "regular reach", "shipped at least once", "daily workflow"
	skills: string[];
}

export const skillTiers: SkillTier[] = [
	{
		label: "Core",
		context: "daily",
		skills: [
			"TypeScript",
			"Next.js",
			"React",
			"Tailwind",
			"Supabase",
			"PostgreSQL",
			"Vitest",
			"Puppeteer",
		],
	},
	{
		label: "Often",
		context: "regular reach",
		skills: [
			"Node.js",
			"Express",
			"NestJS",
			"Prisma",
			"Deno",
			"Docker",
			"GitHub Actions",
			"Netlify",
			"Vercel",
			"Playwright",
			"Jest",
			"Supertest",
			"shadcn/ui",
			"SCSS",
			"Python",
			"FastAPI",
			"React Native",
			"Expo",
			"Redis",
			"Heroku",
			"DigitalOcean",
		],
	},
	{
		label: "Sometimes",
		context: "shipped at least once",
		skills: [
			"Laravel",
			"AWS",
			"Azure",
			"MongoDB",
			"MySQL",
			"Firebase",
			"Twilio",
			"C#",
			"Unity",
			"n8n",
		],
	},
	{
		label: "Tools",
		context: "daily workflow",
		skills: [
			"Git",
			"Figma",
			"Postman",
			"Draw.io",
			"Ollama",
			"OpenAI API",
			"Claude Code",
			"MCP servers",
		],
	},
];

// Flat list retained for SEO structured data and any other consumers.
export interface Skill {
	label: string;
}

export const allSkills: Skill[] = skillTiers.flatMap((t) =>
	t.skills.map((label) => ({ label }))
);
