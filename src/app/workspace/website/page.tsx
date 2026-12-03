import type { Metadata } from "next";
import { WebsiteSettings } from "@/features/website/website-settings";
import "./website.css";

export const metadata: Metadata = {
  title: "My website",
  robots: { index: false, follow: false },
};

export default function WebsitePage() {
  return <WebsiteSettings />;
}
