import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ProjectDashboard } from "./project-dashboard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your projects", robots: { index: false, follow: false } };

export default async function DashboardPage({ searchParams }: {
  searchParams: Promise<{ draft?: string; template?: string }>;
}) {
  const params = await searchParams;
  const imported = params.draft === "import";
  const workshop = params.template === "workshop-feedback";
  const destination = imported ? "/dashboard?draft=import" : workshop ? "/dashboard?template=workshop-feedback" : "/dashboard";
  if (!(await auth()).userId) redirect(`/sign-in?redirect_url=${encodeURIComponent(destination)}`);
  return <ProjectDashboard key={destination} imported={imported} workshop={workshop} />;
}
