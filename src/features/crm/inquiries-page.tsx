"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ChevronUp, Inbox, Mail, MailOpen, Phone, RefreshCw } from "lucide-react";
import { listInquiries, markInquiryViewed, type Inquiry } from "@/lib/api/client";
import { toast } from "@/components/ui/toast";
import { formatBsDate } from "@/lib/formatting/nepal";
import styles from "./inquiries-page.module.css";

type Filter = "all" | "unread" | "viewed";
const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All messages" },
  { value: "unread", label: "Unread" },
  { value: "viewed", label: "Viewed" },
];
function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

export function InquiriesPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const inquiries = useQuery({
    queryKey: ["inquiries", page, filter],
    queryFn: () => listInquiries(page, filter),
  });
  const mark = useMutation({
    mutationFn: markInquiryViewed,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["inquiries"] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not mark inquiry as viewed."),
  });

  function chooseFilter(next: Filter) {
    setFilter(next);
    setPage(1);
    setOpenId(null);
  }

  function renderInquiry(item: Inquiry) {
    const unread = !item.viewedAt;
    const open = openId === item.id;
    const preview = item.message.length > 170 ? `${item.message.slice(0, 170).trimEnd()}…` : item.message;
    return (
      <article key={item.id} className={`${styles.card} ${unread ? styles.unreadCard : ""}`}>
        <div className={styles.cardMain}>
          <div className={styles.avatar} aria-hidden="true">{initials(item.name)}</div>
          <div className={styles.cardContent}>
            <div className={styles.cardTop}>
              <div className={styles.sender}>
                <h3>{item.name}</h3>
                <span className={`${styles.status} ${unread ? styles.unreadStatus : styles.viewedStatus}`}>
                  <span aria-hidden="true" />{unread ? "Unread" : "Viewed"}
                </span>
              </div>
              <time dateTime={item.createdAt}>{formatBsDate(item.createdAt, true)}</time>
            </div>
            <p className={styles.message}>{open ? item.message : preview}</p>
            {open && (
              <div className={styles.contact}>
                {item.email && <a href={`mailto:${item.email}`}><Mail size={15} />{item.email}</a>}
                {item.phone && <a href={`tel:${item.phone}`}><Phone size={15} />{item.phone}</a>}
                {!item.email && !item.phone && <span>No contact details provided</span>}
              </div>
            )}
            <div className={styles.cardFooter}>
              <button
                type="button"
                aria-expanded={open}
                disabled={mark.isPending}
                onClick={() => {
                  setOpenId(open ? null : item.id);
                  if (!open && unread) mark.mutate(item.id);
                }}
                className={styles.viewButton}
              >
                {open ? "Close message" : "Read message"}
                {open ? <ChevronUp size={16} /> : <ArrowRight size={16} />}
              </button>
              <span className={styles.source}>Sent from your website</span>
            </div>
          </div>
        </div>
      </article>
    );
  }

  const pagination = inquiries.data?.pagination;
  const unreadCount = inquiries.data?.unreadCount;
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <div className={styles.eyebrow}><span className={styles.eyebrowLine} /> WEBSITE INBOX / YOUR CONVERSATIONS</div>
          <h1>Inquiries<span className={styles.headingDot}>.</span></h1>
          <p>Every new conversation from your public website, all in one place.</p>
        </div>
        <div className={styles.unreadSummary} aria-label={`${unreadCount ?? "Unknown number of"} unread messages`}>
          <span className={styles.summaryIcon}><Mail size={21} strokeWidth={1.8} /></span>
          <div><strong>{unreadCount ?? "—"}</strong><span>Unread messages</span></div>
        </div>
      </header>

      <section className={styles.inbox} aria-label="Website inquiries">
        <div className={styles.toolbar}>
          <div className={styles.toolbarTitle}>
            <span className={styles.toolbarIcon}><Inbox size={20} strokeWidth={1.8} /></span>
            <div><h2>Messages</h2><p>{pagination ? `${pagination.total} ${pagination.total === 1 ? "inquiry" : "inquiries"} in this view` : "From your public website"}</p></div>
          </div>
          <div className={styles.filters} role="group" aria-label="Filter inquiries">
            {filters.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => chooseFilter(value)} className={filter === value ? styles.activeFilter : ""}>
                {label}
                {value === "unread" && unreadCount !== undefined && unreadCount > 0 && <span className={styles.filterCount}>{unreadCount}</span>}
              </button>
            ))}
          </div>
        </div>

        {inquiries.isPending ? (
          <div className={styles.state} role="status"><span className={styles.stateIcon}><RefreshCw size={24} className={styles.spin} /></span><h3>Loading messages</h3><p>Getting your latest website inquiries…</p></div>
        ) : inquiries.error ? (
          <div className={styles.state} role="alert"><span className={styles.stateIcon}><Inbox size={25} /></span><h3>Messages aren’t available</h3><p>We couldn’t load your inquiries right now.</p><button type="button" onClick={() => void inquiries.refetch()} className={styles.stateAction}><RefreshCw size={15} /> Try again</button></div>
        ) : inquiries.data?.items.length ? (
          <div className={styles.list}>{inquiries.data.items.map(renderInquiry)}</div>
        ) : (
          <div className={styles.state}><span className={styles.stateIcon}>{filter === "viewed" ? <MailOpen size={26} /> : <Inbox size={26} />}</span><h3>{filter === "all" ? "Your inbox is ready" : `No ${filter} messages`}</h3><p>{filter === "all" ? "When someone contacts you through your website, their message will appear here." : `You don’t have any ${filter} inquiries right now.`}</p></div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <nav className={styles.pagination} aria-label="Inquiries pages">
            <span>Page <strong>{page}</strong> of {pagination.totalPages}</span>
            <div>
              <button type="button" disabled={page <= 1} onClick={() => { setPage(page - 1); setOpenId(null); }} aria-label="Previous page"><ArrowLeft size={16} /> Previous</button>
              <button type="button" disabled={page >= pagination.totalPages} onClick={() => { setPage(page + 1); setOpenId(null); }} aria-label="Next page">Next <ArrowRight size={16} /></button>
            </div>
          </nav>
        )}
      </section>
    </main>
  );
}
