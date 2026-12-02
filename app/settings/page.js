import { redirect } from "next/navigation";
export default async function SettingsIndex({ searchParams }) {
  redirect(
    "/settings/account" +
      ((await searchParams).guest === "1" ? "?guest=1" : ""),
  );
}
