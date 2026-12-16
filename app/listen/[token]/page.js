import ProjectListener from "../project-listener";

export const metadata = {
  title: "Shared project · Afterbounce",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params }) {
  const { token } = await params;
  return <ProjectListener key={token} token={token} />;
}
