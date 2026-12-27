"use client";

import React, { useCallback, useEffect, useState } from "react";
import { listDemoAccounts, listUnsubmittedListings, setDemoAccountsLive, setUnsubmittedListingsLive } from "@/app/actions/seed";
import * as ui from "./ui";

type Row = { id: string; name: string; detail: string; live: boolean; demo: boolean };

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

const loadListings = async (): Promise<Row[]> =>
  (await listUnsubmittedListings()).map((r) => ({ id: r.id, name: r.name, detail: `${r.owner} · ${plural(r.votes, "vote")}`, live: r.live, demo: r.isDemo }));

// An account someone has submitted a product from isn't ticked for you.
const loadAccounts = async (): Promise<Row[]> =>
  (await listDemoAccounts()).map((u) => ({
    id: u.id,
    name: u.name,
    detail: [`@${u.username}`, plural(u.comments, "comment"), u.submissions > 0 && plural(u.submissions, "submission")].filter(Boolean).join(" · "),
    live: u.live,
    demo: u.submissions === 0,
  }));

/** Hides or restores the seed script's products and the maker accounts behind them. */
export default function DemoContent({ onChanged }: { onChanged: () => void }) {
  return (
    <>
      <PickList
        title="Listings without a submission"
        help="Demo products and anything added by hand. Demo ones are ticked for you. Hiding takes a listing off the public site. Nothing is deleted, and real launches never appear here."
        empty="Every listing came from a real submission."
        noun="listing"
        load={loadListings}
        save={setUnsubmittedListingsLive}
        onChanged={onChanged}
      />
      <PickList
        title="Demo maker accounts"
        help="Accounts the demo data created, some under real people's names. Hiding one takes its founder page and comments off the public site. Nothing is deleted, and people who signed up themselves never appear here."
        empty="There are no demo accounts."
        noun="account"
        load={loadAccounts}
        save={setDemoAccountsLive}
        onChanged={onChanged}
      />
    </>
  );
}

function PickList({ title, help, empty, noun, load, save, onChanged }: {
  title: string;
  help: string;
  empty: string;
  noun: string;
  load: () => Promise<Row[]>;
  save: (ids: string[], live: boolean) => Promise<{ count: number }>;
  onChanged: () => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    try {
      const next = await load();
      setRows(next);
      setPicked(new Set(next.filter((r) => r.demo && r.live).map((r) => r.id)));
    } catch (e) {
      setRows([]);
      setNote((e as Error).message || `Couldn't load the ${noun}s.`);
    }
  }, [load, noun]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const apply = async (live: boolean) => {
    const targets = (rows ?? []).filter((r) => picked.has(r.id) && r.live !== live);
    if (targets.length === 0) return;
    if (!live && !confirm(`Hide ${plural(targets.length, noun)} from the site?\n\n${targets.map((t) => t.name).join(", ")}`)) return;
    setBusy(true);
    try {
      const { count } = await save(targets.map((t) => t.id), live);
      setNote(`${plural(count, noun)} ${live ? "restored" : "hidden"}.`);
      await refresh();
      onChanged();
    } catch (e) {
      setNote((e as Error).message || "That didn't work. Nothing was changed.");
    } finally {
      setBusy(false);
    }
  };

  const chosen = (rows ?? []).filter((r) => picked.has(r.id));
  const toHide = chosen.filter((r) => r.live).length;
  const toRestore = chosen.length - toHide;

  return (
    <section className={ui.cardList}>
      <div className="p-4 sm:p-5 border-b border-hairline">
        <h4 className="text-sm font-bold text-ink">{title}</h4>
        <p className={`${ui.help} mt-1`}>{help}</p>
      </div>

      {rows === null ? (
        <p className={ui.emptyState}>Loading {noun}s…</p>
      ) : rows.length === 0 ? (
        <p className={ui.emptyState}>{empty}</p>
      ) : (
        <ul className="divide-y divide-hairline max-h-[420px] overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id}>
              <label className="flex items-center gap-3 px-4 sm:px-5 py-2.5 cursor-pointer hover:bg-surface/60">
                <input type="checkbox" className={ui.checkbox} checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{r.name}</span>
                  <span className="block truncate text-xs text-ink-dim">{r.detail}</span>
                </span>
                {r.demo && <span className={ui.pill("signal")}>Demo</span>}
                <span className={ui.pill(r.live ? "good" : undefined)}>{r.live ? "Live" : "Hidden"}</span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <div className="p-4 sm:p-5 border-t border-hairline flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => apply(false)} disabled={busy || toHide === 0} className={ui.cx(ui.btn, ui.primary)}>
          Hide {toHide} from the site
        </button>
        <button type="button" onClick={() => apply(true)} disabled={busy || toRestore === 0} className={ui.cx(ui.btn, ui.secondary)}>
          Restore {toRestore}
        </button>
        <span role="status" className="text-xs text-ink-dim">{note}</span>
      </div>
    </section>
  );
}
