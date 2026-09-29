"use client";

import type { ClientSelectionItem } from "@/lib/selections";
import { useState } from "react";

const money = (value: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value));

/**
 * One selection, decided by the client: pick an option, or ask for something else.
 *
 * The allowance and each option's effect on it are shown before the choice, and an over-allowance choice says
 * plainly that a change order will be prepared rather than appearing as a hidden consequence afterwards.
 */
export function ClientSelectionForm({ token, item }: { token: string; item: ClientSelectionItem }) {
  const [optionId, setOptionId] = useState("");
  const [signerName, setSignerName] = useState("");
  const [mode, setMode] = useState<"choose" | "other">("choose");
  const [request, setRequest] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  if (item.decided) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm">
        <p className="font-bold text-green-800">Decided: {money(item.chosen)}</p>
        <p className="mt-1 text-green-700">{item.decision}{Number(item.variance) > 0 ? ` · ${money(item.variance)} over the ${money(item.allowance)} allowance` : ` · within the ${money(item.allowance)} allowance`}{item.changeOrderNeeded ? " · a change order is being prepared" : ""}</p>
      </div>
    );
  }

  const chosen = item.options.find((option) => option.id === optionId);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    try {
      const response = await fetch(`/api/portal/${token}/selections`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "choose" ? { selectionItemId: item.id, optionId, signerName } : { selectionItemId: item.id, signerName, customRequest: request }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(body.error ?? "That did not go through. Please try again."); setStatus("error"); return; }
      setMessage(body.status === "APPROVED"
        ? `Recorded: ${body.optionName}.${body.changeOrderNeeded ? " That is over the allowance, so a change order will be prepared for your approval." : ""}`
        : "Your request has been sent to your contractor. This selection stays open until they respond.");
      setStatus("done");
    } catch {
      setMessage("That did not go through. Please try again.");
      setStatus("error");
    }
  }

  if (status === "done") {
    return <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{message}</div>;
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <p className="text-sm text-slate-600">
        Allowance {money(item.allowance)}
        {item.latestOrderDate ? ` · needs to be ordered by ${item.latestOrderDate}` : " · no order date recorded yet"}
        {item.overdue ? " · this is past its order date" : ""}
      </p>
      {mode === "choose" ? (
        <div className="grid gap-2">
          {item.options.length === 0 && <p className="text-sm text-slate-500">Your contractor has not added options to this item yet. You can still describe what you would like below.</p>}
          {item.options.map((option) => (
            <label key={option.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${optionId === option.id ? "border-[#183d29] bg-[#f4f7f4]" : "border-slate-200"}`}>
              <input type="radio" name={`option-${item.id}`} value={option.id} checked={optionId === option.id} onChange={() => setOptionId(option.id)} className="mt-1" />
              <span className="grid gap-0.5">
                <span className="font-semibold text-[#0f172a]">{option.optionName} <span className="font-normal text-slate-500">· {option.tier.toLowerCase()}{option.recommended ? " · contractor recommends" : ""}</span></span>
                <span>{money(option.cost)} <span className={option.overAllowance ? "text-amber-700" : "text-green-700"}>({option.overAllowance ? `${money(option.variance)} over` : `${money(String(Math.abs(Number(option.variance))))} under or at`} the allowance)</span></span>
                {option.vendor && <span className="text-slate-500">{option.vendor}{option.productUrl ? " · product link available" : ""}</span>}
                {option.pros && <span className="text-slate-600">{option.pros}</span>}
                {option.cons && <span className="text-slate-600">{option.cons}</span>}
              </span>
            </label>
          ))}
        </div>
      ) : (
        <label className="grid gap-1 text-sm font-medium text-[#0f172a]">
          What would you like instead?
          <textarea value={request} onChange={(e) => setRequest(e.target.value)} rows={3} maxLength={2000}
            placeholder="Describe the look, product or budget you have in mind."
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#183d29] focus:outline-none" />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setMode(mode === "choose" ? "other" : "choose")} className="text-sm font-semibold text-[#183d29] underline">
          {mode === "choose" ? "I want something else" : "Back to the options"}
        </button>
      </div>
      <label className="grid gap-1 text-sm font-medium text-[#0f172a]">
        Your name
        <input value={signerName} onChange={(e) => setSignerName(e.target.value)} required minLength={2} maxLength={120}
          className="h-10 rounded-lg border border-slate-200 px-3 text-sm focus:border-[#183d29] focus:outline-none" />
      </label>
      {chosen && Number(chosen.variance) > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          This choice is {money(chosen.variance)} over the allowance for {item.itemName}. Choosing it starts a change order, which your contractor will send for your approval before any work proceeds.
        </p>
      )}
      {status === "error" && <p className="text-sm text-red-600">{message}</p>}
      <button type="submit" disabled={status === "sending" || !signerName.trim() || (mode === "choose" ? !optionId : request.trim().length < 10)}
        className="justify-self-start rounded-md bg-[#183d29] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#143322] disabled:cursor-not-allowed disabled:opacity-50">
        {status === "sending" ? "Sending..." : mode === "choose" ? "Confirm this choice" : "Send my request"}
      </button>
    </form>
  );
}
