import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { getAllRecipes } from "@/lib/contentStore";

export const metadata: Metadata = {
  title: "Recipes",
  description:
    "Nourishing Ayurvedic recipes and rituals from Mackensie Satya Priya: Kitchari, Agni Nectar, Ghee-Soaked Dates, Digestive Teas, and Abhyanga.",
};

// Include admin-added recipes; refresh at most hourly.
export const revalidate = 3600;

export default async function RecipesPage() {
  const recipes = await getAllRecipes();
  return (
    <>
      <PageHero
        title={
          <>
            Recipes <em className="text-copper-800">&amp; rituals</em>
          </>
        }
        lead="The most-loved pages from years of practice: simple, warming nourishment to tend your digestive fire and build deep reserves."
      />

      <section className="px-6 pb-[clamp(64px,9vw,110px)]">
        <div className="mx-auto max-w-container">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recipes.map((r) => (
              <Link
                key={r.slug}
                href={`/recipes/${r.slug}`}
                className="group flex flex-col rounded-xl border border-[color:var(--border)] bg-paper-2 p-8 transition hover:border-[color:var(--border-strong)] hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 className="font-serif text-[30px] leading-[1.1] text-ink-900 transition group-hover:text-copper-900">
                    {r.title}
                  </h2>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/mandala.png"
                    alt=""
                    width={28}
                    height={28}
                    className="mt-0.5 flex-none opacity-30 transition group-hover:rotate-45 group-hover:opacity-60"
                  />
                </div>
                {r.tag && (
                  <p className="mt-1.5 font-sans text-[18px] leading-[1.5] text-copper-800">{r.tag}</p>
                )}
                <p className="mt-3 flex-1 font-sans text-[18px] leading-[1.65] text-ink-500">
                  {r.intro[0]}
                </p>
                <span className="mt-5 inline-block font-sans text-[15px] font-semibold uppercase tracking-[0.16em] text-copper-800">
                  Open recipe →
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
