import type { Metadata } from "next";
import Toy from "@/components/Toy";
import { decodeBattle, loserName, score, winnerName } from "@/lib/codec";

export async function generateMetadata({ params }: PageProps<"/b/[code]">): Promise<Metadata> {
  const { code } = await params;
  const b = decodeBattle(code);
  if (!b) return { title: "edge by edge" };
  const win = winnerName(b);
  const { wa, wb } = score(b);
  const title = win ? `${win} beat ${loserName(b)}${b.onPoints ? " on points" : ` ${Math.max(wa, wb)}–${Math.min(wa, wb)}`} · edge by edge` : `${b.a.name} vs ${b.b.name}: dead heat · edge by edge`;
  const description = `${b.a.name} "${b.a.title}" vs ${b.b.name} "${b.b.title}". think your brand would do better? fight back. a free web toy by jammie.`;
  const image = `/api/og/${code}`;
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630, alt: title }], type: "website" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SharedFight({ params, searchParams }: PageProps<"/b/[code]">) {
  const { code } = await params;
  const sp = await searchParams;
  const battle = decodeBattle(code);
  const ref = typeof sp.ref === "string" ? sp.ref.slice(0, 40) : null;
  return <Toy initial={battle} initialCode={battle ? code : undefined} refFrom={ref} />;
}
