import Setup from "@/components/setup";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ copy?: string }>;
}) {
  const { copy } = await searchParams;
  return <Setup id={typeof copy === "string" ? copy : undefined} />;
}
