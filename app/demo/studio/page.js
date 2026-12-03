import { redirect } from "next/navigation";
import { demoListeningPath } from "../../../lib/demo-listening.js";

export const dynamic = "force-dynamic";

export default function DemoStudioPage() {
  redirect(demoListeningPath() || "/try");
}
