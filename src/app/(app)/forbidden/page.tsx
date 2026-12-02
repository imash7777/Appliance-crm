import Link from "next/link";

export const metadata = { title: "No access" };

export default function Forbidden() {
  return (
    <div className="card mx-auto mt-10 max-w-md text-center">
      <h1 className="mb-2 text-xl font-semibold">You don&apos;t have access to this page</h1>
      <p className="mb-4 text-sm text-slate-500">Ask an admin if you think you should.</p>
      <Link href="/" className="btn">Back to dashboard</Link>
    </div>
  );
}
