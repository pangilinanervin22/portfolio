import timekeeping from "../assets/projects/timekeeping.png";
import greenCycle from "../assets/projects/greenCycle.png";
import fairWrite from "../assets/projects/fairwrite.png";
import priceworth from "../assets/projects/priceworth.jpg";
import reflair from "../assets/projects/reflair.jpg";

export interface ProjectItem {
        title: string;
        short: string; // the name the Stack table uses
        description: string;
        stack: string[];
        repo?: string;
        demo?: string;
        year?: string;
        image?: ImageMetadata;
        imageAlt?: string;
}

export const projects: ProjectItem[] = [
        {
                title: "Priceworth Furniture",
                short: "Priceworth",
                description:
                        "Storefront and back office for an Australian furniture retailer, selling mostly to homes and sometimes to larger companies. A Next.js front end over a NestJS API. Because it is a live commercial site, the App Router migration had to land incrementally with no downtime, which meant picking a rendering strategy per page type instead of converting everything at once.",
                stack: [
                        "Next.js",
                        "NestJS",
                        "TypeScript",
                        "PostgreSQL",
                        "GitHub Actions",
                        "Vercel",
                        "Azure",
                        "AWS",
                        "Heroku",
                ],
                year: "2025",
                demo: "https://www.priceworth.com.au/",
                image: priceworth,
                imageAlt: "Priceworth Furniture storefront showing best-selling sofas, beds and wardrobes with prices",
        },
        {
                title: "Paysera Timekeeping System",
                short: "Paysera",
                description:
                        "Built at FiveTwenty: led most of the development of a corporate timekeeping platform used by 40+ employees, and built almost all of its backend (role-based access, audit logging, API design, Redis caching). Also worked on the frontend and DevOps, including Jest, Supertest and Playwright coverage plus Docker on DigitalOcean with CI/CD. FiveTwenty uses it today.",
                stack: [
                        "React",
                        "shadcn/ui",
                        "Express",
                        "Prisma",
                        "PostgreSQL",
                        "Redis",
                        "TypeScript",
                        "Docker",
                        "Jest",
                        "Supertest",
                        "Playwright",
                        "DigitalOcean",
                ],
                year: "2024 – 2025",
                image: timekeeping,
                imageAlt: "Paysera attendance list with each employee's schedule, time in, time out and hours worked for the day",
        },
        {
                title: "ReFlair Thrift Store",
                short: "ReFlair",
                description:
                        "Started as a school project for a small thrift store. I later made my own version, redesigned it, and now use it to try new things in Next.js and React. Every piece exists only once, so checkout claims the whole bag in a single database transaction and two shoppers can never buy the same item. An admin side handles products, orders and customers.",
                stack: ["Next.js", "React", "TypeScript", "Prisma", "MongoDB", "NextAuth", "Zod", "SCSS", "Vitest"],
                year: "2023 – 2026",
                repo: "https://github.com/pangilinanervin22/reflair_thrift_store",
                demo: "https://reflair-thrift-store.vercel.app",
                image: reflair,
                imageAlt: "ReFlair home page: black and white thrift shop photos behind the words Unearth the hidden flair of timeless fashion",
        },
        {
                title: "Fair Write (Gender Fair Revision)",
                short: "Fair Write",
                description:
                        "Group thesis project, a writing tool that flags biased terms and suggests inclusive alternatives in real time. I worked on the backend and NLP side: REST APIs, the bias-detection pipeline, and the LanguageTool + spaCy integration, tuned for concurrent requests. The live demo is still online.",
                stack: [
                        "Svelte",
                        "Tailwind",
                        "ProseMirror",
                        "FastAPI",
                        "LanguageTool",
                        "spaCy",
                ],
                year: "2024 – 2025",
                demo: "https://fairwrite.netlify.app/",
                image: fairWrite,
                imageAlt: "Fair Write editor highlighting gendered words such as firemen, with a suggested replacement in the side panel",
        },
        {
                title: "GreenCycle Mobile App",
                short: "GreenCycle",
                description:
                        "Freelance project, built solo: a React Native app for discovering ways to reuse and recycle fruit and vegetable waste, with liked posts and an admin dashboard for reviewing pending submissions. Online-first backend with offline support, cloud↔local sync tested on Android and iOS.",
                stack: ["React Native", "Expo", "Supabase", "TypeScript"],
                year: "2025",
                repo: "https://github.com/pangilinanervin22/GreenCycle",
                image: greenCycle,
                imageAlt: "GreenCycle app screens: recycling ideas, a recipe, liked posts and the admin dashboard",
        },
];
