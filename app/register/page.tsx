import { Entry, Query } from "@/components/entry";
export default function Page({ searchParams }: { searchParams: Query }) {
  return <Entry mode="register" query={searchParams} />;
}
