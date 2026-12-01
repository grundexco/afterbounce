import Workspace from "../../workspace";
export default async function Page({ params }) {
  const { token } = await params;
  return <Workspace shareToken={token} />;
}
