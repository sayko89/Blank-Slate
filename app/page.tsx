import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { getState, publicState } from "@/lib/service";
import Workspace from "@/components/Workspace";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUser();
  if (!user) redirect("/giris");
  const state = publicState(await getState(user.id));
  return <Workspace initial={state} user={user} />;
}
