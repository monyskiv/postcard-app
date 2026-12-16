import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getPostcard, PostcardNotFoundError, type PostcardDetail } from "../api/postcards";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { pageTabTitle, SITE_TAB_TITLE } from "../siteTitle";

type Status = "loading" | "not-found" | "error" | "ready";

// Rows shown beside the image, in display order; empty values are omitted.
function detailRows(postcard: PostcardDetail): { label: string; value: string }[] {
  const rows = [
    { label: "Publisher", value: postcard.author },
    { label: "Date", value: postcard.year != null ? String(postcard.year) : null },
    { label: "Color", value: postcard.color === "COLOR" ? "Color" : "Black and white" },
  ];
  return rows.filter((row): row is { label: string; value: string } => !!row.value?.trim());
}

export function PostcardDetailPage() {
  const { id } = useParams<{ id: string }>();
  // The browse page passes its URL (page + search) so Back returns there;
  // direct visits have no state and fall back to the list start.
  const from = (useLocation().state as { from?: unknown } | null)?.from;
  const backTo = typeof from === "string" && from.startsWith("/") ? from : "/";
  const [postcard, setPostcard] = useState<PostcardDetail | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  useDocumentTitle(status === "ready" && postcard ? pageTabTitle(postcard.title) : SITE_TAB_TITLE);

  useEffect(() => {
    if (!id) {
      setStatus("not-found");
      return;
    }

    let cancelled = false;
    setStatus("loading");

    getPostcard(id)
      .then((data) => {
        if (cancelled) return;
        setPostcard(data);
        setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof PostcardNotFoundError) {
          setStatus("not-found");
        } else {
          setError(err instanceof Error ? err.message : "Something went wrong");
          setStatus("error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="detail-page">
      <Link to={backTo} className="back-link">
        ← Back to browse
      </Link>

      {status === "loading" && <p className="status-message">Loading postcard…</p>}

      {status === "not-found" && (
        <p className="status-message">Postcard not found. It may have been removed.</p>
      )}

      {status === "error" && (
        <p className="status-message status-error">Couldn't load postcard: {error}</p>
      )}

      {status === "ready" && postcard && (
        <div className="detail-layout">
          <div className="detail-image-wrap">
            <img src={postcard.frontImageUrl} alt={postcard.title} className="detail-image" />
          </div>

          <div className="detail-info">
            <h1>{postcard.title}</h1>

            <dl className="detail-meta">
              {detailRows(postcard).map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
