import { Entry, Query } from "@/components/entry";
export default function Page({ searchParams }: { searchParams: Query }) {
  return <Entry mode="login" query={searchParams} />;
}
