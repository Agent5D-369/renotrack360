import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { DEFAULT_ORG_ID } from "./constants";
export const roles = ["Homeowner","Remote owner","Estate representative","Real estate agent","Investor"] as const;
export const projects = ["Whole-home renovation","Pre-sale renovation","Renovation rescue","Other substantial remodel"] as const;
export const budgets = ["Under $50,000","$50,000 to $99,999","$100,000 to $149,999","$150,000 to $249,999","$250,000 or more","Still planning"] as const;
export const timings = ["Exploring options","Within 90 days","3 to 6 months","6 months or later"] as const;
const schema = z.object({
  guide:z.enum(["Whole-home planning","Inherited home","Estimator"]).optional(),
  estimate:z.string().max(140).regex(/^[^\r\n]*$/).optional(),
  callWindow:z.enum(["","Morning","Afternoon"]).optional(),
  receipt:z.literal("yes").optional(),
  name:z.string().trim().min(2).max(100),email:z.string().trim().email().max(200),phone:z.string().trim().max(30),
  zip:z.string().regex(/^\d{5}$/),role:z.enum(roles),project:z.enum(projects),budget:z.enum(budgets),
  timing:z.enum(timings),details:z.string().trim().min(10).max(2000),website:z.literal("")
});
export async function captureInquiry(db: PrismaClient, input: unknown, source: string, notify?: (id: string, receiptTo?:string) => Promise<void>) {
  const result = schema.safeParse(input);
  if (!result.success) return false;
  const v = result.data;
  if(v.callWindow && !v.phone)return false;
  const notes = [v.email,v.phone,v.role,v.zip,v.budget,v.timing,v.details,v.guide && "Inquiry page: "+v.guide, v.estimate && "Visitor planning scenario: "+v.estimate, v.callWindow && "Call requested: "+v.callWindow+" (Central)"].filter(Boolean).join("\n");
  const where = { organizationId: DEFAULT_ORG_ID, source, leadName:v.name, leadType:v.project, notes };
  const created = await db.$transaction(async tx => {
    // Serialize simultaneous retries of the same inquiry without persisting browser identifiers.
    const lock = JSON.stringify(where);
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${lock}, 0))`;
    if (await tx.lead.findFirst({ where:{...where,createdAt:{gte:new Date(Date.now()-86400000)}} })) return null;
    return tx.lead.create({data:{...where, nextAction:v.callWindow?"Qualify scope and confirm a call time":"Review project and contact owner",
      followUpDate:new Date(Date.now()+86400000),
      urgency:v.timing==="Within 90 days"?85:50,jobFitScore:v.budget===budgets[0]?20:60},select:{id:true}});
  });
  if (created && notify) {
    try { await notify(created.id,v.receipt ? v.email : undefined); }
    catch { console.error("Website inquiry stored. Staff email alert failed.", created.id); }
  }
  return true;
}
