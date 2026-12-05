"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  tableFeatures,
  useTable,
  type CellContext,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  ArrowLeft,
  ArrowRight,
  Archive,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DeleteDialog } from "@/components/ui/delete-dialog";
import { RowActions } from "@/components/ui/row-actions";
import { toast } from "@/components/ui/toast";
import {
  actionRecord,
  ApiError,
  getPropertyImages,
  listRecords,
  writeRecord,
  type RecordRow,
} from "@/lib/api/client";
import { formatBsDate, formatNpr, label, nprInWords } from "@/lib/formatting/nepal";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { provinceNamesByNumber, type ColumnConfig, type ResourceConfig } from "./config";
import { RecordForm } from "./record-form";
import { uploadPropertyImages, type PropertyImageDraft } from "./property-images";
import { parsePreferredLocations } from "./preferred-locations";
import { landSearchSqM, landSearchSqMm, landSearchUnits, priceSearchNpr, type LandSearchUnit, type PriceSearchUnit } from "./property-search";
import { LoadingIndicator } from "@/features/app/loading-indicator";

type Lookups = Record<string, RecordRow[]>;

const features = tableFeatures({});
const PAGE_SIZE = 20;

function valueFor(row: RecordRow, column: ColumnConfig, lookups: Lookups) {
  const value = row[column.key];
  if (column.key === "buyerName" && !value && row.clientId) {
    const client = lookups.clients?.find((item) => item.id === row.clientId);
    return client ? String(client.name || client.id) : `Record ${String(row.clientId).slice(0, 8)}`;
  }
  if (column.kind === "money") return formatNpr(value);
  if (column.key === "propertyType") return label(value);
  if (column.kind === "date" || column.kind === "datetime")
    return formatBsDate(value, column.kind === "datetime");
  if (column.kind === "land")
    return value
      ? `${value} ${label(row.landAreaUnit)}`
      : "—";
  if (column.kind === "reference") {
    const match = lookups[column.reference || ""]?.find(
      (item) => item.id === value,
    );
    return match
      ? String(
          match[column.reference === "clients" ? "name" : "title"] || match.id,
        )
      : value
        ? `Record ${String(value).slice(0, 8)}`
        : "—";
  }
  if (column.kind === "status")
    return (
      <span
        className={`app-status status-${String(value || "").toLowerCase()}`}
      >
        {label(value)}
      </span>
    );
  if (Array.isArray(value)) return value.join(", ") || "—";
  return value === null || value === undefined || value === ""
    ? "—"
    : String(value);
}

export function EntityPage({ config }: { config: ResourceConfig }) {
  const router = useRouter();
  const rowOpensDetail = ["requirements", "properties", "archived"].includes(config.key);
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchBy, setSearchBy] = useState<"details" | "location" | "client">("details");
  const debouncedSearch = useDebouncedValue(search.trim());
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("newest");
  const [location, setLocation] = useState("");
  const debouncedLocation = useDebouncedValue(location.trim());
  const [propertyType, setPropertyType] = useState("");
  const [transactionType, setTransactionType] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [priceUnit, setPriceUnit] = useState<PriceSearchUnit>("NPR");
  const [minLand, setMinLand] = useState("");
  const [maxLand, setMaxLand] = useState("");
  const [landUnit, setLandUnit] = useState<LandSearchUnit>("KATTHA");
  const rangeValues = useMemo(() => ({ minPrice, maxPrice, minLand, maxLand }), [minPrice, maxPrice, minLand, maxLand]);
  const debouncedRanges = useDebouncedValue(rangeValues);
  const [selected, setSelected] = useState<RecordRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecordRow | null>(null);
  const [open, setOpen] = useState(false);
  const selectedImages = useQuery({
    queryKey: ["property-images", selected?.id],
    queryFn: () => getPropertyImages(selected!.id),
    enabled: config.key === "properties" && open && Boolean(selected?.id),
  });
  const refs = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...config.fields.map((field) => field.reference),
            ...config.columns.map((column) => column.reference),
          ].filter((item): item is "clients" | "properties" | "requirements" =>
            Boolean(item),
          ),
        ),
      ),
    [config],
  );
  const lookupQueries = useQueries({
    queries: refs.map((name) => ({
      queryKey: ["records", name, "lookup"],
      queryFn: () => listRecords<RecordRow>(name, { page: 1, pageSize: 100 }),
      staleTime: 60_000,
    })),
  });
  const lookups = useMemo(
    () =>
      Object.fromEntries(
        refs.map((name, index) => [
          name,
          lookupQueries[index]?.data?.items || [],
        ]),
      ) as Lookups,
    [refs, lookupQueries],
  );
  const params = {
    page,
    pageSize: PAGE_SIZE,
    sort,
    ...(config.searchable && debouncedSearch ? { search: debouncedSearch } : {}),
    ...(config.key === "requirements" && debouncedSearch ? { searchBy } : {}),
    ...(status
      ? { [config.key === "activities" ? "type" : "status"]: status }
      : {}),
    ...(config.key === "properties" ? {
      location: debouncedLocation || undefined,
      propertyType: propertyType || undefined,
      minPriceNpr: priceSearchNpr(debouncedRanges.minPrice, priceUnit),
      maxPriceNpr: priceSearchNpr(debouncedRanges.maxPrice, priceUnit),
      minLandAreaSqM: landSearchSqM(debouncedRanges.minLand, landUnit, "min"),
      maxLandAreaSqM: landSearchSqM(debouncedRanges.maxLand, landUnit, "max"),
    } : {}),
    ...(config.key === "requirements" ? {
      location: debouncedLocation || undefined,
      propertyType: propertyType || undefined,
      transactionType: transactionType || undefined,
      budgetAtLeastNpr: priceSearchNpr(debouncedRanges.minPrice, priceUnit),
      budgetAtMostNpr: priceSearchNpr(debouncedRanges.maxPrice, priceUnit),
      minLandAreaSqMm: landSearchSqMm(debouncedRanges.minLand, landUnit, "min"),
      maxLandAreaSqMm: landSearchSqMm(debouncedRanges.maxLand, landUnit, "max"),
    } : {}),
    ...config.fixedFilter,
  };
  const hasListingFilters = ["properties", "requirements"].includes(config.key) && Boolean(location || propertyType || transactionType || minPrice || maxPrice || minLand || maxLand);
  function clearListingFilters() {
    setLocation("");
    setPropertyType("");
    setTransactionType("");
    setMinPrice("");
    setMaxPrice("");
    setMinLand("");
    setMaxLand("");
    setPage(1);
  }
  const query = useQuery({
    queryKey: ["records", config.endpoint, config.key, params],
    queryFn: () => listRecords<RecordRow>(config.listEndpoint ?? config.endpoint, params),
  });
  const save = useMutation({
    mutationFn: async ({ payload, images }: { payload: Record<string, unknown>; images: PropertyImageDraft }) => {
      const record = await writeRecord<RecordRow>(
        config.endpoint,
        selected ? "PATCH" : "POST",
        payload,
        selected?.id,
      );
      let uploadError: string | null = null;
      if (config.key === "properties" && (images.cover || images.gallery.length)) {
        try { await uploadPropertyImages(record.id, images, Boolean(selectedImages.data?.some((image) => image.isCover))); }
        catch (error) { uploadError = error instanceof Error ? error.message : "Photo upload failed."; }
      }
      return { record, uploadError };
    },
    onSuccess: async ({ record, uploadError }) => {
      setOpen(false);
      if (uploadError) toast.error(`${config.singular} saved. ${uploadError}`);
      else toast.success(selected ? `${config.singular} updated.` : `${config.singular} added.`);
      if (config.key === "properties") await client.invalidateQueries({ queryKey: ["property-images", record.id] });
      await client.invalidateQueries({
        queryKey: ["records", config.endpoint],
      });
      await client.invalidateQueries({ queryKey: ["reference"] });
      await client.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      if (
        (config.key === "properties" || config.key === "clients") &&
        !selected &&
        error instanceof ApiError &&
        error.status === 409
      ) {
        void client.invalidateQueries({ queryKey: ["next-code", config.key] });
        toast.error("That reference code was taken. Fetching the next code.");
      } else toast.error(error.message);
    },
  });
  const action = useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: "delete" | "archive" | "permanent-delete" }) =>
      actionRecord(
        config.endpoint,
        id,
        kind === "archive" ? "archive" : kind === "permanent-delete" || config.key === "requirements" ? "delete" : "",
        kind === "archive" ? "POST" : "DELETE",
      ),
    onSuccess: async () => {
      setOpen(false);
      setDeleteTarget(null);
      toast.success(
        config.deleteAction === "archive"
          ? "Property archived."
          : `${config.singular} deleted.`,
      );
      await client.invalidateQueries({
        queryKey: ["records", config.endpoint],
      });
      await client.invalidateQueries({ queryKey: ["reference"] });
      await client.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const columns = useMemo<Array<ColumnDef<typeof features, RecordRow>>>(
    () => [
      {
        id: "serial",
        header: "S.N",
        cell: (info) => (page - 1) * PAGE_SIZE + info.row.index + 1,
      },
      ...config.columns.map((column) => ({
        accessorKey: column.key,
        header: column.label,
        cell: (info: CellContext<typeof features, RecordRow>) => {
          const row = info.row.original;
          if (config.key === "clients" && column.key === "phone") {
            const alternate = String(row.alternatePhone || "").trim();
            return (
              <span className="client-phone-stack">
                <span>{valueFor(row, column, lookups)}</span>
                {alternate && <span>{alternate}</span>}
              </span>
            );
          }
          if (config.key === "clients" && column.key === "notes") {
            const notes = String(row.notes || "").trim();
            return (
              <span className="cell-clip client-notes" title={notes || undefined} tabIndex={notes ? 0 : undefined}>
                {notes || "—"}
              </span>
            );
          }
          if (config.key === "properties" && ["district", "municipality", "locality"].includes(column.key)) {
            const part = (value: unknown) => typeof value === "string" ? value.trim() : "";
            const province = part(row.province);
            const district = part(row.district);
            const value = column.key === "district"
              ? [provinceNamesByNumber[province] || province, district].filter(Boolean).join(", ")
              : part(row[column.key]);
            return <span className="property-location-value">{value || "—"}</span>;
          }
          if (config.key === "requirements" && ["district", "municipality", "localities"].includes(column.key)) {
            const values = parsePreferredLocations(row.preferredLocations)
              .map((location) => {
                if (column.key === "district")
                  return [location.province.trim(), location.district.trim()].filter(Boolean).join(", ");
                if (column.key === "municipality") return location.municipality.trim();
                return location.localities.map((locality) => locality.trim()).filter(Boolean).join(", ");
              })
              .filter(Boolean);
            return values.length ? (
              <span className="requirement-location-list">
                {values.map((value, index) => <span key={index}>{value}</span>)}
              </span>
            ) : "—";
          }
          if ((config.key === "properties" || config.key === "requirements") && column.kind === "money") {
            const words = nprInWords(row[column.key]);
            return (
              <span className="npr-amount">
                <span>{formatNpr(row[column.key])}</span>
                {words && <small>{words}</small>}
              </span>
            );
          }
          return (
            <span className={column.key === "notes" ? "cell-clip" : ""}>
              {config.key === "requirements" && column.key === "title"
                ? String(row.title || "Untitled requirement")
                : valueFor(row, column, lookups)}
            </span>
          );
        },
      })),
      {
        id: "actions",
        header: "Actions",
        cell: (info) => (
          <RowActions
            actions={[
              {
                label: "Edit",
                icon: <Pencil size={15} />,
                onClick: () => {
                  setSelected(info.row.original);
                  setOpen(true);
                },
              },
              ...(config.deleteAction
                ? [{
                    label:
                      config.deleteAction === "archive"
                        ? "Archive property"
                        : `Delete ${config.singular}`,
                    icon:
                      config.deleteAction === "archive" ? (
                        <Archive size={15} />
                      ) : (
                        <Trash2 size={15} />
                      ),
                    onClick: () => setDeleteTarget(info.row.original),
                    destructive: true,
                  }]
                : []),
            ]}
          />
        ),
      },
    ],
    [config, lookups, page],
  );
  const table = useTable({ features, data: query.data?.items || [], columns });
  function startNew() {
    setSelected(null);
    setOpen(true);
  }
  return (
    <div className="resource-page">
      <div className="app-page-heading">
        <div>
          <div className="app-eyebrow">
            {config.eyebrow} <span>/ RECORDS</span>
          </div>
          <h1>
            {config.title}
            <span>.</span>
          </h1>
          <p>{config.description}</p>
        </div>
        {config.allowCreate !== false && (
          <Button onClick={startNew}>
            <Plus size={17} /> Add {config.singular}
          </Button>
        )}
      </div>
      <div className="resource-toolbar">
        {config.searchable && (
          <label className="resource-search">
            <Search size={17} />
            <span className="sr-only">Search {config.title}</span>
            <Input
              maxLength={["properties", "requirements"].includes(config.key) ? 100 : undefined}
              placeholder={config.key === "requirements"
                ? searchBy === "client" ? "Search buyer or saved client name…"
                    : "Search title or notes…"
                : config.key === "properties" ? "Search title, code, or details…"
                : `Search ${config.title.toLowerCase()}…`}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
        )}
        <div className="toolbar-filters">
          {config.key === "requirements" && (
            <label>
              <span className="sr-only">Search by</span>
              <select
                aria-label="Search by"
                value={searchBy}
                onChange={(event) => {
                  setSearchBy(event.target.value as typeof searchBy);
                  setPage(1);
                }}
              >
                <option value="details">Title or notes</option>
                <option value="client">Buyer or client name</option>
              </select>
            </label>
          )}
          {config.statuses && (
            <label>
              <span className="sr-only">Filter by status</span>
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {config.statuses.map((item) => (
                  <option key={item} value={item}>
                    {label(item)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {config.key === "activities" && (
            <label>
              <span className="sr-only">Filter by activity type</span>
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All activity types</option>
                {[
                  "NOTE",
                  "CALL",
                  "MEETING",
                  "FOLLOW_UP",
                  "EMAIL",
                  "MESSAGE",
                ].map((item) => (
                  <option key={item} value={item}>
                    {label(item)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span className="sr-only">Sort records</span>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              {config.key === "clients" && (
                <>
                  <option value="name_asc">Name A–Z</option>
                  <option value="name_desc">Name Z–A</option>
                </>
              )}
              {(config.key === "properties" || config.key === "archived") && (
                <>
                  <option value="price_asc">Price: low to high</option>
                  <option value="price_desc">Price: high to low</option>
                </>
              )}
            </select>
          </label>
        </div>
      </div>
      {["properties", "requirements"].includes(config.key) && (
        <div className={`property-search-filters${config.key === "requirements" ? " requirement-search-filters" : ""}`} aria-label={config.key === "requirements" ? "Requirement filters" : "Property filters"}>
          <label className="property-search-field">
            <span>{config.key === "requirements" ? "Preferred location" : "Location"}</span>
            <Input value={location} maxLength={100} placeholder="District, city, or locality" onChange={(event) => { setLocation(event.target.value); setPage(1); }} />
          </label>
          <label className="property-search-field">
            <span>Property type</span>
            <select value={propertyType} onChange={(event) => { setPropertyType(event.target.value); setPage(1); }}>
              <option value="">Any type</option>
              {config.fields.find((field) => field.key === "propertyType")?.options?.map((type) => <option key={type} value={type}>{label(type)}</option>)}
            </select>
          </label>
          {config.key === "requirements" && (
            <label className="property-search-field">
              <span>Buyer wants to</span>
              <select value={transactionType} onChange={(event) => { setTransactionType(event.target.value); setPage(1); }}>
                <option value="">Buy or rent</option>
                <option value="BUY">Buy</option>
                <option value="RENT">Rent</option>
              </select>
            </label>
          )}
          <div className="property-search-field">
            <span>{config.key === "requirements" ? "Matching budget" : "Price range"}</span>
            <div className="property-search-range">
              <Input type="number" min="0" step="any" inputMode="decimal" aria-label={config.key === "requirements" ? "Minimum matching budget" : "Minimum price"} placeholder="Min" value={minPrice} onChange={(event) => { setMinPrice(event.target.value); setPage(1); }} />
              <span aria-hidden="true">–</span>
              <Input type="number" min="0" step="any" inputMode="decimal" aria-label={config.key === "requirements" ? "Maximum matching budget" : "Maximum price"} placeholder="Max" value={maxPrice} onChange={(event) => { setMaxPrice(event.target.value); setPage(1); }} />
              <select aria-label={config.key === "requirements" ? "Budget unit" : "Price unit"} value={priceUnit} onChange={(event) => { setPriceUnit(event.target.value as PriceSearchUnit); setPage(1); }}>
                <option value="NPR">NPR</option>
                <option value="LAKH">Lakh</option>
                <option value="CRORE">Crore</option>
              </select>
            </div>
          </div>
          <div className="property-search-field">
            <span>{config.key === "requirements" ? "Matching land size" : "Land size"}</span>
            <div className="property-search-range">
              <Input type="number" min="0" step="any" inputMode="decimal" aria-label="Minimum land size" placeholder="Min" value={minLand} onChange={(event) => { setMinLand(event.target.value); setPage(1); }} />
              <span aria-hidden="true">–</span>
              <Input type="number" min="0" step="any" inputMode="decimal" aria-label="Maximum land size" placeholder="Max" value={maxLand} onChange={(event) => { setMaxLand(event.target.value); setPage(1); }} />
              <select aria-label="Land unit" value={landUnit} onChange={(event) => { setLandUnit(event.target.value as LandSearchUnit); setPage(1); }}>
                {landSearchUnits.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
              </select>
            </div>
          </div>
          {hasListingFilters && <button type="button" className="property-search-clear" onClick={clearListingFilters}>Clear filters</button>}
        </div>
      )}
      <div className="resource-card">
        <div className="resource-card-top">
          <span>
            {query.data ? `${query.data.pagination.total} RECORDS` : "RECORDS"}
          </span>
          <span>YOUR PRIVATE WORKSPACE</span>
        </div>
        {query.isPending ? (
          <div className="resource-state">
            <LoadingIndicator label={`Loading ${config.title.toLowerCase()}`} />
          </div>
        ) : query.error ? (
          <div className="resource-state">
            <strong>Couldn’t load these records.</strong>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : query.data?.items.length === 0 ? (
          <div className="resource-state empty">
            <span className="empty-symbol">✳</span>
            <strong>
              {search || status || hasListingFilters
                ? "No records match those filters."
                : config.key === "archived"
                  ? "No archived properties yet."
                  : `Your ${config.title.toLowerCase()} start here.`}
            </strong>
            <p>
              {search || status || hasListingFilters
                ? "Try a different search or clear the filters."
                : config.key === "archived"
                  ? "Properties you archive will appear here."
                  : `Add your first ${config.singular} to keep the details close.`}
            </p>
            {!search && !status && !hasListingFilters && config.allowCreate !== false && (
              <Button variant="outline" onClick={startNew}>
                <Plus size={16} /> Add {config.singular}
              </Button>
            )}
          </div>
        ) : (
          <>
          <div className="table-scroll desktop-table">
            <table className="data-table">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => (
                      <th key={header.id}>
                        <table.FlexRender header={header} />
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className={rowOpensDetail ? "cursor-pointer focus-visible:bg-[var(--app-soft)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--app-accent)]" : undefined}
                    tabIndex={rowOpensDetail ? 0 : undefined}
                    aria-label={rowOpensDetail ? `Open ${config.key === "requirements" ? "requirement" : "property"} ${String(row.original.title || "Untitled record")}` : undefined}
                    onClick={(event) => {
                      if (!rowOpensDetail || (event.target as HTMLElement).closest("button, a, input, select, textarea")) return;
                      router.push(`/workspace/${config.key === "requirements" ? "requirements" : "properties"}/${row.original.id}`);
                    }}
                    onKeyDown={(event) => {
                      if (!rowOpensDetail || event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;
                      event.preventDefault();
                      router.push(`/workspace/${config.key === "requirements" ? "requirements" : "properties"}/${row.original.id}`);
                    }}
                  >
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id}>
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mobile-record-list" aria-label={`${config.title} records`}>
            {table.getRowModel().rows.map((row) => {
              const cells = row.getAllCells();
              const statusIndex = config.columns.findIndex((column) => column.key === "status");
              const detailHref = `/workspace/${config.key === "requirements" ? "requirements" : "properties"}/${row.original.id}`;
              return (
                <article className="mobile-record-card" key={row.id}>
                  <div className="mobile-record-topline">
                    <span className="mobile-record-number">#{(page - 1) * PAGE_SIZE + row.index + 1}</span>
                    <div className="mobile-record-top-actions">
                      {statusIndex > 0 && <table.FlexRender cell={cells[statusIndex + 1]} />}
                      <table.FlexRender cell={cells[cells.length - 1]} />
                    </div>
                  </div>
                  <h2 className="mobile-record-title"><table.FlexRender cell={cells[1]} /></h2>
                  <div className="mobile-record-details">
                    {config.columns.slice(1).map((column, index) => column.key === "status" ? null : (
                      <div className="mobile-record-detail" key={column.key}>
                        <span className="mobile-record-label">{column.label}</span>
                        <div className="mobile-record-value"><table.FlexRender cell={cells[index + 2]} /></div>
                      </div>
                    ))}
                  </div>
                  <button type="button" className="mobile-record-open" onClick={() => {
                    if (rowOpensDetail) router.push(detailHref);
                    else {
                      setSelected(row.original);
                      setOpen(true);
                    }
                  }}>
                    {rowOpensDetail ? `View ${config.singular}` : `Edit ${config.singular}`} <ArrowRight size={17} />
                  </button>
                </article>
              );
            })}
          </div>
          </>
        )}
        <div className="resource-pagination">
          <span>
            Page {query.data?.pagination.page || page} of{" "}
            {Math.max(query.data?.pagination.totalPages || 1, 1)}
          </span>
          <div>
            <button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              aria-label="Previous page"
            >
              <ArrowLeft size={18} />
            </button>
            <button
              disabled={page >= (query.data?.pagination.totalPages || 1)}
              onClick={() => setPage(page + 1)}
              aria-label="Next page"
            >
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="record-dialog">
          <div className="dialog-heading">
            <div className="app-eyebrow">
              {selected ? "EDIT RECORD" : "NEW RECORD"}
            </div>
            <DialogTitle>
              {selected ? `Edit ${config.singular}` : `Add ${config.singular}`}
            </DialogTitle>
            <DialogDescription>
              {selected
                ? "Update the details below. Changes are saved to your private workspace."
                : "Add the details you know now. You can come back to complete the rest."}
            </DialogDescription>
          </div>
          <RecordForm
            key={selected?.id || "new"}
            config={config}
            row={selected || undefined}
            onSave={(payload, images) => save.mutate({ payload, images })}
            saving={save.isPending}
            existingImages={Array.isArray(selectedImages.data) ? selectedImages.data : []}
            imagesLoading={Boolean(selected) && selectedImages.isPending}
            imagesError={Boolean(selected) && selectedImages.isError}
          />
        </DialogContent>
      </Dialog>
      <DeleteDialog
        key={deleteTarget?.id || "none"}
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title={
          config.deleteAction === "archive"
            ? "Archive this property?"
            : `Delete this ${config.singular}?`
        }
        description={
          config.deleteAction === "archive"
            ? "This property will be moved to archived records. You can find it in Archived."
            : `This ${config.singular} will be permanently deleted. This action cannot be undone.`
        }
        confirmationText={
          config.key === "clients" || config.endpoint === "properties"
            ? "yes"
            : undefined
        }
        confirmLabel={
          config.deleteAction === "archive"
            ? "Archive property"
            : `Delete ${config.singular}`
        }
        pending={action.isPending}
        onConfirm={() => {
          if (deleteTarget && config.deleteAction)
            action.mutate({ id: deleteTarget.id, kind: config.deleteAction });
        }}
      />
    </div>
  );
}
