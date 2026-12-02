import { redirect } from "next/navigation";

export default async function AccountPage({ searchParams }) {
  const recovery = (await searchParams).reset === "1";
  redirect("/settings/account" + (recovery ? "?reset=1" : ""));
}
