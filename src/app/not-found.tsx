import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <div className="font-mono text-xs text-brand-soft">404</div>
        <h1 className="mt-2 text-2xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-muted">That customer or page doesn&apos;t exist.</p>
        <Link href="/" className="btn-primary mt-6">Back to overview</Link>
      </div>
    </div>
  );
}
