import {z} from "zod";
import {computeTakeoffMeasures} from "./takeoff/measure";
import {summarizeMeasures} from "./takeoff/quantities";

// Austin 2026 whole-home retail planning bands (House Doctors Austin guide).
// Do not add contractor overhead to retail benchmarks or expose internal catalog data.
const bands = {refresh:[20,60],remodel:[85,150],rebuild:[150,300]} as const;
const dimension = z.number().min(1).max(150);
const area = z.discriminatedUnion("mode",[
  z.object({mode:z.literal("total"),feet:z.number().int().min(300).max(12000)}).strict(),
  z.object({mode:z.literal("rooms"),rooms:z.array(z.tuple([dimension,dimension])).min(1).max(30)}).strict()
]);
const input = z.object({scope:z.enum(["refresh","remodel","rebuild"]),area}).strict();
export function planningRange(raw:unknown) {
  const parsed=input.safeParse(raw);
  if(!parsed.success)return null;
  const {scope,area}=parsed.data;
  const feet=area.mode==="total"?area.feet:Math.round(summarizeMeasures(computeTakeoffMeasures(
    area.rooms.map(([length,width],i)=>({name:"Area "+(i+1),lengthIn:length*12,widthIn:width*12}))
  )).floorSqFt);
  if(feet<300||feet>12000)return null;
  const [low,high]=bands[scope];
  const step=feet>=1500?10000:5000;
  return {feet,low:Math.floor(feet*low/step)*step,high:Math.ceil(feet*high/step)*step,open:scope==="rebuild"};
}
