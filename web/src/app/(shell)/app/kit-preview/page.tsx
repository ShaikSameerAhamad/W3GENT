import { notFound } from "next/navigation";
import KitPreview from "./KitPreview";

// The building blocks on one page, for the browser tests only (NEXT_PUBLIC_E2E=1). 404 everywhere else.
export default function Page() {
  if (process.env.NEXT_PUBLIC_E2E !== "1") notFound();
  return <KitPreview />;
}
