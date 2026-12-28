import Setup from "@/components/setup";
export default async function Page({
  params,
}: {
  params: Promise<{ challengeId: string }>;
}) {
  return <Setup edit id={(await params).challengeId} />;
}
