import { Suspense } from "react";
import FreshOnNavigate from "@/components/FreshOnNavigate";
import RoomApp from "@/components/RoomApp";

const Loading = () => <p className="py-16 text-center text-xl text-teal-900">Opening room…</p>;

export default function Page({ params }: PageProps<"/r/[id]">) {
  return (
    <FreshOnNavigate>
      <Suspense fallback={<Loading />}>{params.then(({ id }) => <RoomApp id={id} />)}</Suspense>
    </FreshOnNavigate>
  );
}
