import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { GUIDES } from "@/lib/guides";

export const dynamicParams = false;
export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const g = GUIDES.find((x) => x.slug === slug);
  if (!g) return {};
  // Guide titles are full questions, so the brand is added only when it still fits.
  const meta = pageMetadata({ title: g.title, description: g.description, path: `/guides/${g.slug}` });
  return g.title.length > 49 ? { ...meta, title: { absolute: g.title } } : meta;
}

export default async function Guide({ params }) {
  const { slug } = await params;
  const g = GUIDES.find((x) => x.slug === slug);
  if (!g) notFound();
  return (
    <section className="sec">
      <div className="wrap w820">
        <h1>{g.title}</h1>
        <p className="lead">{g.answer}</p>
        <h2 className="h2-md">Key points</h2>
        <ul>{g.points.map((p) => <li key={p}>{p}</li>)}</ul>
        <p><Link href={g.link[0]} className="lk">{g.link[1]}</Link></p>
        <h2 className="h2-md">More guides</h2>
        <ul>
          {GUIDES.filter((x) => x.slug !== g.slug).map((x) => (
            <li key={x.slug}><Link href={`/guides/${x.slug}`} className="lk">{x.title}</Link></li>
          ))}
        </ul>
        <p><Link href="/signup" className="btn p">Start 15-day free trial</Link></p>
      </div>
    </section>
  );
}
