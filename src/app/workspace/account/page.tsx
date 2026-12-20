import type { Metadata } from "next";
import { AccountSettings } from "@/features/account/account-settings";
import "./account.css";

export const metadata: Metadata = {
  title: "Account & security",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <AccountSettings />;
}
