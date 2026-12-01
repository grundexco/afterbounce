export default function AccountMenu({ account }) {
  if (!account) return null;
  return (
    <a className="button secondary" href="/account">
      Account
    </a>
  );
}
