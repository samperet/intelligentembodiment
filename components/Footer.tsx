import Link from "next/link";
import { giftSales } from "@/lib/giftSales";
import { site } from "@/lib/site";
import { Icon } from "./Icon";

const explore = [
  { label: "About", href: "/about" },
  { label: "Share your experience", href: "/share" },
];

const library = [
  { label: "Recipes", href: "/recipes" },
  { label: "Writings", href: "/writings" },
  { label: "Videos", href: "/videos" },
];

function FooterNav({
  heading,
  links,
}: {
  heading: string;
  links: { label: string; href: string }[];
}) {
  return (
    <nav>
      <h3 className="font-serif text-[23px] leading-[1.2] text-ink-900">{heading}</h3>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="font-sans text-[18px] text-ink-700 transition hover:text-copper-800"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Footer() {
  const links =
    giftSales() === "on" ? [...explore, { label: "Gift certificates", href: "/gift" }] : explore;
  return (
    <footer
      id="contact"
      className="bg-paper px-6 pb-12 pt-[clamp(56px,9vw,104px)]"
    >
      <div className="mx-auto max-w-container">
        <div className="grid gap-x-8 gap-y-12 border-b border-[color:var(--border)] pb-[clamp(40px,6vw,64px)] md:grid-cols-[1.5fr_1fr_1fr_1.4fr]">
          {/* Brand */}
          <div>
            <Link href="/#top" className="inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/wordmark-copper.png"
                alt="Intelligent Embodiment"
                height={44}
                className="h-[44px] w-auto"
              />
            </Link>
            <p className="mt-5 max-w-[30ch] font-serif text-[20px] italic leading-[1.5] text-ink-500">
              {site.tagline}. Intuitive massage therapy in Shelburne, VT.
            </p>
          </div>

          <FooterNav heading="Explore" links={links} />
          <FooterNav heading="Library" links={library} />

          {/* Connect */}
          <div>
            <h3 className="font-serif text-[23px] leading-[1.2] text-ink-900">Connect</h3>
            <ul className="mt-4 space-y-3 font-sans text-[18px] text-ink-700">
              <li>
                <a
                  href={site.phoneHref}
                  className="inline-flex items-center gap-2.5 transition hover:text-copper-800"
                >
                  <span className="text-copper-800">
                    <Icon name="phone" size={15} />
                  </span>
                  {site.phone}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${site.email}`}
                  className="inline-flex items-center gap-2.5 transition hover:text-copper-800"
                >
                  <span className="text-copper-800">
                    <Icon name="mail" size={15} />
                  </span>
                  {/* Too long for a very narrow phone: let it wrap after the @. */}
                  <span>
                    {site.email.split("@")[0]}@<wbr />
                    {site.email.split("@")[1]}
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="/#location"
                  className="inline-flex items-start gap-2.5 transition hover:text-copper-800"
                >
                  <span className="mt-[2px] text-copper-800">
                    <Icon name="map-pin" size={15} />
                  </span>
                  {site.town}
                </a>
              </li>
            </ul>
            <div className="mt-4 flex gap-4">
              <a
                href="https://www.paypal.com/paypalme/mackensiegrant"
                target="_blank"
                rel="noreferrer"
                className="font-sans text-[15px] uppercase tracking-[0.14em] text-ink-500 transition hover:text-copper-800"
              >
                PayPal
              </a>
              <a
                href="https://venmo.com/u/mackensie-grant"
                target="_blank"
                rel="noreferrer"
                className="font-sans text-[15px] uppercase tracking-[0.14em] text-ink-500 transition hover:text-copper-800"
              >
                Venmo
              </a>
            </div>
          </div>
        </div>

        <p className="mt-[26px] font-sans text-[15px] text-ink-400">
          © {new Date().getFullYear()} {site.name} · {site.tagline}
        </p>
      </div>
    </footer>
  );
}
