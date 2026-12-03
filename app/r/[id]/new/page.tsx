import { Suspense } from "react";
import FreshOnNavigate from "@/components/FreshOnNavigate";
import NewBill from "@/components/NewBill";

export default function Page({ params }: PageProps<"/r/[id]/new">) {
  return (
    <FreshOnNavigate>
      <Suspense fallback={<p className="py-16 text-center text-xl text-teal-900">Opening…</p>}>
        {params.then(({ id }) => <NewBill roomId={id} />)}
      </Suspense>
    </FreshOnNavigate>
  );
}
