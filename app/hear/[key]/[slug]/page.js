import Listener from "../../listener";
export const metadata = {
  title: "Private listening · Afterbounce",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Page({ params }) {
  const { key } = await params;
  return <Listener token={key} />;
}
