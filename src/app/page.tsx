import type { Metadata } from "next";
import { Home } from "@/components/home/Home";

export const metadata: Metadata = {
  title: "edge by edge · find your edge before your rival does",
  description: "a sparring ring for brands, by jammie. build a fighter, learn the five edges, then put your brand in the brand fight.",
};

export default function Page() {
  return <Home />;
}
