import type { Metadata } from "next";
import { getI18n } from "@/i18n/dictionaries";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { setIdDocumentStatus } from "@/app/actions/admin";
import { AdminNav } from "@/components/AdminNav";
import { Card } from "@/components/ui";

// Depends on the logged-in user / URL, so it renders on every request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.admin.nav.idDocs, robots: { index: false } };
}

export default async function AdminIdDocumentsPage() {
  const { t, locale } = await getI18n();
  await requireAdmin(locale, "/admin/id-documents");
  const supabase = await createClient();
  const { data: docs } = await supabase
    .from("id_documents")
    .select("id, storage_path, status, created_at, user:profiles!id_documents_user_id_fkey(full_name, role)")
    .order("created_at", { ascending: false })
    .limit(100);

  // Short-lived (5 min) links; the storage policy only allows admins to create them.
  const paths = (docs ?? []).map((d) => d.storage_path);
  const { data: signed } = paths.length
    ? await supabase.storage.from("id-documents").createSignedUrls(paths, 300)
    : { data: [] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const a = t.admin;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-6 text-3xl font-extrabold text-navy">{a.title}</h1>
      <AdminNav t={a} current="idDocs" />
      {!docs?.length ? (
        <Card className="text-center text-muted">—</Card>
      ) : (
        <ul className="space-y-3">
          {docs.map((d) => {
            const user = Array.isArray(d.user) ? d.user[0] : d.user;
            const url = urlFor.get(d.storage_path);
            return (
              <li key={d.id}>
                <Card className="!p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-bold text-navy">{user?.full_name} <span className="font-normal text-muted">({user?.role})</span></p>
                      <p className="text-muted">
                        {t.listingForm.idStatus[d.status as "submitted" | "verified" | "rejected"]} ·{" "}
                        {new Date(d.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 font-semibold">
                      {url && <a href={url} target="_blank" rel="noopener noreferrer" className="text-navy underline">{a.viewId}</a>}
                      {d.status === "submitted" &&
                        (["verified", "rejected"] as const).map((s) => (
                          <form key={s} action={setIdDocumentStatus}>
                            <input type="hidden" name="doc_id" value={d.id} />
                            <input type="hidden" name="status" value={s} />
                            <button className={`underline ${s === "rejected" ? "text-red-700" : "text-navy"}`}>
                              {s === "verified" ? a.markVerified : a.markRejected}
                            </button>
                          </form>
                        ))}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
