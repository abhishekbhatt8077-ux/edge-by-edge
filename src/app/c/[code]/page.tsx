import type { Metadata } from "next";
import Toy from "@/components/Toy";
import { decodeBattle } from "@/lib/codec";
import { personaOf } from "@/lib/personality";

// A challenge link. It lands straight in the ring (never the homepage) with the challenger's brand
// already in the rival corner. The visitor just types their own brand. Their play is credited to ?ref.
export async function generateMetadata({ params }: PageProps<"/c/[code]">): Promise<Metadata> {
  const { code } = await params;
  const b = decodeBattle(code);
  if (!b) return { title: "the brand fight · edge by edge" };
  const title = `${b.a.name} wants a fight · the brand fight`;
  const description = `${b.a.name} is ${personaOf(b.a).persona.name}. think your brand would win? 30 seconds, no sign-up. a game by jammie.`;
  const image = `/api/og/${code}?format=challenge`;
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630, alt: title }], type: "website" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ChallengePage({ params, searchParams }: PageProps<"/c/[code]">) {
  const { code } = await params;
  const sp = await searchParams;
  const b = decodeBattle(code);
  const ref = typeof sp.ref === "string" ? sp.ref.slice(0, 40) : null;
  return <Toy refFrom={ref} challenge={b ? { name: b.a.name, domain: b.a.domain, persona: personaOf(b.a).persona.name } : null} />;
}
