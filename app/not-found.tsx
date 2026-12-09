import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty-state py-24">
      <h1 className="text-3xl font-semibold mb-3">Page not found</h1>
      <p className="mb-6">This page does not exist.</p>
      <Link className="primary-link" href="/">
        Back to dashboard
      </Link>
    </div>
  );
}
