import { redirect } from "next/navigation";
import { AnprConsole } from "@/components/guard/AnprConsole";
import { SyncStatusBar } from "@/components/guard/SyncStatusBar";
import { AppError } from "@/lib/errors";
import { requireSession } from "@/server/session";

export const metadata = { title: "ANPR · Gatehouse" };
export const dynamic = "force-dynamic";

export default async function AnprPage() {
  try {
    await requireSession(["GUARD", "ADMIN"]);
  } catch (e) {
    if (e instanceof AppError) redirect("/login");
    throw e;
  }
  return (
    <>
      <h1 className="mb-4 text-3xl font-black">Licence plate</h1>
      <SyncStatusBar />
      <AnprConsole />
    </>
  );
}
