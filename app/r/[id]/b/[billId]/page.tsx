import { Suspense } from "react";
import BillView from "@/components/BillView";
import FreshOnNavigate from "@/components/FreshOnNavigate";

export default function Page({ params }: PageProps<"/r/[id]/b/[billId]">) {
  return (
    <FreshOnNavigate>
      <Suspense fallback={<p className="py-16 text-center text-xl text-teal-900">Opening bill…</p>}>
        {params.then(({ id, billId }) => <BillView roomId={id} billId={billId} />)}
      </Suspense>
    </FreshOnNavigate>
  );
}
