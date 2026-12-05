import { NextRequest, NextResponse } from "next/server";
import { predict } from "@/lib/predict";
import type { CustomerInput } from "@/lib/knn";

export const runtime = "nodejs";

const MAX_BATCH = 5000;

function parse(raw: unknown): CustomerInput | string {
  if (!raw || typeof raw !== "object") return "customer must be an object";
  const r = raw as Record<string, unknown>;
  const n = (k: string, lo: number, hi: number) => {
    const v = Number(r[k]);
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`${k} must be between ${lo} and ${hi}`);
    return v;
  };
  try {
    const geography = String(r.geography);
    const gender = String(r.gender);
    if (!["France", "Germany", "Spain"].includes(geography)) return "geography must be France, Germany or Spain";
    if (!["Male", "Female"].includes(gender)) return "gender must be Male or Female";
    return {
      geography: geography as CustomerInput["geography"],
      gender: gender as CustomerInput["gender"],
      creditScore: n("creditScore", 300, 900),
      age: n("age", 18, 100),
      tenure: n("tenure", 0, 10),
      balance: n("balance", 0, 1e7),
      numProducts: Math.round(n("numProducts", 1, 4)),
      hasCrCard: Boolean(r.hasCrCard),
      isActive: Boolean(r.isActive),
      estimatedSalary: n("estimatedSalary", 0, 1e7),
    };
  } catch (e) {
    return (e as Error).message;
  }
}

/**
 * POST /api/predict
 *   { customer: {...}, whatIf?: true }  → one prediction (+ retention scenarios)
 *   { customers: [{...}, ...] }         → batch predictions (max 5,000)
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  if (Array.isArray(body.customers)) {
    if (body.customers.length > MAX_BATCH) return NextResponse.json({ error: `Up to ${MAX_BATCH} customers per request.` }, { status: 413 });
    const results = body.customers.map((raw: unknown, i: number) => {
      const c = parse(raw);
      if (typeof c === "string") return { row: i + 1, error: c };
      const p = predict(c);
      return { row: i + 1, probability: Math.round(p.probability * 1000) / 1000, risk: p.risk, predictedChurn: p.predictedChurn };
    });
    return NextResponse.json({ results });
  }

  const c = parse(body.customer);
  if (typeof c === "string") return NextResponse.json({ error: c }, { status: 400 });
  const base = predict(c);
  const scenarios = body.whatIf
    ? [
        { label: "Becomes an active member", c: { ...c, isActive: true } },
        { label: "Holds 2 products", c: { ...c, numProducts: 2 } },
        { label: "Same profile, based in France", c: { ...c, geography: "France" as const } },
        { label: "10 years younger", c: { ...c, age: Math.max(18, c.age - 10) } },
      ]
        .filter((s) => JSON.stringify(s.c) !== JSON.stringify(c))
        .map((s) => ({ label: s.label, probability: predict(s.c).probability }))
    : [];
  return NextResponse.json({ ...base, scenarios });
}
