import type { Metadata } from "next";
import Toy from "@/components/Toy";

export const metadata: Metadata = {
  title: "the brand fight · edge by edge",
  description: "type your brand and your rival. jammie turns both into fighters and makes them fight five rounds. who's got the edge?",
};

// The game. A name typed on the homepage arrives as ?a= so the fighter you built is already in the ring.
export default async function FightPage({ searchParams }: PageProps<"/fight">) {
  const sp = await searchParams;
  const a = typeof sp.a === "string" ? sp.a.trim().slice(0, 60) : "";
  return <Toy initialA={a} />;
}
